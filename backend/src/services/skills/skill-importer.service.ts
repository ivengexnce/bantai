import dns from 'dns';
import net from 'net';

const MAX_SKILL_FETCH_BYTES = 64 * 1024;
const FETCH_TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

export interface ParsedImportedSkill {
  name: string;
  desc: string;
  instruction: string;
  sourceUrl: string;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(n => Number(n));
  if (parts.length !== 4 || parts.some(n => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && parts[2] === 100) return true;
  if (a === 203 && b === 0 && parts[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const normalized = rawIp.toLowerCase().split('%')[0];
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
  }
  if (/^f[cd][0-9a-f]{2}:/.test(normalized)) return true; // Unique local fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(normalized)) return true; // Link-local fe80::/10
  if (normalized.startsWith('ff')) return true; // Multicast
  return false;
}

function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) return isPrivateIpv4(clean);
  if (net.isIPv6(clean)) return isPrivateIpv6(clean);
  return true;
}

export async function assertSafePublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Enter a valid https:// URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS skill links are permitted.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '443') {
    throw new Error('Only standard HTTPS port 443 is permitted.');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    throw new Error('Local or internal hostnames cannot be imported.');
  }

  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error('Private or loopback IP addresses cannot be imported.');
    }
    return parsed;
  }

  let resolved: dns.LookupAddress[];
  try {
    resolved = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new Error(`Could not resolve host "${host}".`);
  }
  if (!resolved || resolved.length === 0) {
    throw new Error(`Could not resolve host "${host}".`);
  }
  for (const entry of resolved) {
    if (isPrivateIpAddress(entry.address)) {
      throw new Error('Target host resolves to a restricted private IP address.');
    }
  }

  return parsed;
}

export function expandSkillCandidateUrls(rawUrl: string): string[] {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return [rawUrl];
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'github.com' || host === 'www.github.com') {
    if (segments.length >= 4 && segments[2] === 'blob') {
      const [owner, repo, , branch, ...rest] = segments;
      return [`https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${rest.join('/')}`];
    }
    if (segments.length >= 4 && segments[2] === 'tree') {
      const [owner, repo, , branch, ...rest] = segments;
      const prefix = rest.length ? `${rest.join('/')}/` : '';
      return [
        `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${prefix}SKILL.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${prefix}skill.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${prefix}README.md`
      ];
    }
    if (segments.length === 2) {
      const [owner, repoRaw] = segments;
      const repo = repoRaw.replace(/\.git$/i, '');
      return [
        `https://raw.githubusercontent.com/${owner}/${repo}/main/SKILL.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/master/SKILL.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/main/skill.md`,
        `https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`
      ];
    }
  }

  if (host === 'gist.github.com' && segments.length >= 2) {
    return [`https://gist.githubusercontent.com/${segments[0]}/${segments[1]}/raw`];
  }

  return [parsed.toString()];
}

async function readStreamWithLimit(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<string> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
          break;
        }
        chunks.push(value);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder('utf-8', { fatal: false }).decode(merged);
  if (text.includes('\u0000')) {
    throw new Error('Binary content cannot be imported as a text skill.');
  }
  return text;
}

async function safeFetchPublicText(startUrl: string): Promise<{ text: string; finalUrl: string; contentType: string }> {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await assertSafePublicHttpsUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'BANTAI-Skill-Importer/1.0',
          Accept: 'text/plain, text/markdown, application/json, application/yaml, text/html;q=0.8'
        }
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error('Too many or invalid redirects while fetching skill URL.');
      }
      currentUrl = new URL(location, validated.toString()).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !/^text\/|application\/(?:json|x-yaml|yaml|xml|javascript|markdown)|charset=utf-8/.test(contentType)
    ) {
      throw new Error(`Unsupported file type (${contentType}). Provide a Markdown, text, or JSON skill link.`);
    }

    const bodyText = response.body
      ? await readStreamWithLimit(response.body, MAX_SKILL_FETCH_BYTES)
      : (await response.text()).slice(0, MAX_SKILL_FETCH_BYTES);

    return { text: bodyText, finalUrl: validated.toString(), contentType };
  }
  throw new Error('Redirect limit exceeded.');
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/?(?:p|div|li|br|h[1-6]|pre|code)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function deriveNameFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || u.hostname;
    const base = last.replace(/\.(md|txt|json|ya?ml)$/i, '');
    if (/^(skill|readme)$/i.test(base) && parts.length >= 2) {
      return parts[parts.length - 2].replace(/[-_]+/g, ' ').slice(0, 40);
    }
    return base.replace(/[-_]+/g, ' ').slice(0, 40) || 'Imported skill';
  } catch {
    return 'Imported skill';
  }
}

export function parseSkillPayload(
  rawText: string,
  sourceUrl: string,
  contentType: string = ''
): ParsedImportedSkill {
  const cleanedRaw = contentType.includes('text/html') ? stripHtmlTags(rawText) : rawText.trim();
  if (!cleanedRaw) {
    throw new Error('The linked file did not contain readable skill text.');
  }

  // 1. JSON skill format
  if (cleanedRaw.startsWith('{')) {
    try {
      const obj = JSON.parse(cleanedRaw) as Record<string, unknown>;
      const rawName = typeof obj.name === 'string' ? obj.name : typeof obj.title === 'string' ? obj.title : deriveNameFromUrl(sourceUrl);
      const rawDesc =
        typeof obj.desc === 'string'
          ? obj.desc
          : typeof obj.description === 'string'
          ? obj.description
          : `Imported from ${new URL(sourceUrl).hostname}`;
      const rawInst =
        typeof obj.instruction === 'string'
          ? obj.instruction
          : typeof obj.instructions === 'string'
          ? obj.instructions
          : typeof obj.prompt === 'string'
          ? obj.prompt
          : cleanedRaw;
      return {
        name: rawName.trim().slice(0, 40) || 'Imported skill',
        desc: rawDesc.trim().slice(0, 120),
        instruction: rawInst.trim().slice(0, 1500),
        sourceUrl
      };
    } catch {
      // Fall through to Markdown parser if JSON isn't valid
    }
  }

  // 2. SKILL.md YAML Frontmatter + Markdown body
  let body = cleanedRaw;
  let fmName = '';
  let fmDesc = '';
  const fmMatch = cleanedRaw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n?([\s\S]*)$/);
  if (fmMatch) {
    const yamlBlock = fmMatch[1];
    body = fmMatch[2].trim();
    const nameMatch = yamlBlock.match(/^name:\s*['"]?([^\r\n'"]+)['"]?/im);
    const descMatch = yamlBlock.match(/^description:\s*['"]?([^\r\n'"]+)['"]?/im);
    if (nameMatch) fmName = nameMatch[1].trim();
    if (descMatch) fmDesc = descMatch[1].trim();
  }

  // 3. Markdown heading & first summary line fallback
  const headingMatch = body.match(/^#\s+([^\r\n]+)/m);
  const name = (fmName || headingMatch?.[1]?.replace(/[*`]/g, '').trim() || deriveNameFromUrl(sourceUrl))
    .slice(0, 40)
    .trim();

  const hostname = (() => {
    try {
      return new URL(sourceUrl).hostname;
    } catch {
      return 'external link';
    }
  })();

  const firstParagraph = body
    .split(/\r?\n/)
    .map(l => l.trim())
    .find(l => l && !l.startsWith('#') && !l.startsWith('---') && !l.startsWith('```'));

  const desc = (fmDesc || firstParagraph || `Imported from ${hostname}`).slice(0, 120).trim();
  const instruction = (body || fmDesc || cleanedRaw).trim().slice(0, 1500);

  return {
    name: name || 'Imported skill',
    desc: desc || `Imported from ${hostname}`,
    instruction: instruction || desc,
    sourceUrl
  };
}

export async function importSkillFromExternalUrl(rawUrl: string): Promise<ParsedImportedSkill> {
  await assertSafePublicHttpsUrl(rawUrl);
  const candidates = expandSkillCandidateUrls(rawUrl);
  let lastError: Error | null = null;

  for (const candidate of candidates) {
    try {
      const { text, finalUrl, contentType } = await safeFetchPublicText(candidate);
      return parseSkillPayload(text, finalUrl, contentType);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (/restricted|credentials|internal|loopback|protocol|port|Binary|Unsupported/i.test(lastError.message)) {
        throw lastError;
      }
    }
  }

  throw new Error(
    lastError?.message
      ? `Could not import skill from URL (${lastError.message}). Paste a direct raw Markdown/text/JSON link or GitHub file URL.`
      : 'Could not find a readable skill file at that URL.'
  );
}
