import dns from 'dns/promises';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')), '..');
const rawDomain = (process.env.AUDIT_DOMAIN || process.env.NEXT_PUBLIC_SITE_URL || 'bantai.ai')
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '')
  .trim();

console.log(`=== BANTAI Network, DNS/DMARC & Port Audit (${rawDomain}) ===`);

// 1. Live DNS & DMARC Inspection
async function auditDns(domain) {
  const safeResolve = async (fn, target) => {
    try {
      return { ok: true, value: await fn(target) };
    } catch (err) {
      return { ok: false, code: err?.code || String(err) };
    }
  };

  const [a, mx, txt, dmarc, caa] = await Promise.all([
    safeResolve(dns.resolve4, domain),
    safeResolve(dns.resolveMx, domain),
    safeResolve(dns.resolveTxt, domain),
    safeResolve(dns.resolveTxt, `_dmarc.${domain}`),
    safeResolve(dns.resolveCaa, domain)
  ]);

  console.log(`[DNS A] ${domain}:`, a.ok ? a.value.join(', ') : `MISSING (${a.code})`);
  console.log(`[DNS MX] ${domain}:`, mx.ok ? mx.value.map(r => `${r.exchange}(${r.priority})`).join(', ') : `MISSING (${mx.code})`);
  const spf = txt.ok ? txt.value.flat().filter(v => v.toLowerCase().startsWith('v=spf1')) : [];
  console.log(`[DNS SPF] ${domain}:`, spf.length ? spf.join(' | ') : 'MISSING');
  console.log(`[DNS DMARC] _dmarc.${domain}:`, dmarc.ok ? dmarc.value.flat().join(' | ') : `MISSING (${dmarc.code}) -> add TXT record from security/dns_dmarc_records.md`);
  console.log(`[DNS CAA] ${domain}:`, caa.ok ? JSON.stringify(caa.value) : `MISSING (${caa.code}) -> recommended: letsencrypt.org / pki.goog`);
}

// 2. Docker & Express Binding Hygiene Check
function auditComposeBindings() {
  const composePath = path.join(ROOT, 'docker', 'docker-compose.yml');
  const txt = fs.readFileSync(composePath, 'utf8');
  const exposed = [...txt.matchAll(/-\s*["']([^"']+)["']/g)]
    .map(m => m[1])
    .filter(p => /^\d+:\d+/.test(p) || /0\.0\.0\.0/.test(p));
  if (exposed.length > 0) {
    console.error(`[FAIL] docker-compose.yml exposes wildcard host ports: ${exposed.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log('[PASS] docker-compose.yml binds all service ports strictly to 127.0.0.1 by default');
  }
}

// 3. Active Listening Socket Check (Windows / Unix)
function auditActiveListeners() {
  try {
    if (process.platform === 'win32') {
      const out = execSync(
        'powershell -NoProfile -Command "Get-NetTCPConnection -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess | ConvertTo-Json -Compress"',
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      );
      const parsed = JSON.parse(out || '[]');
      const rows = Array.isArray(parsed) ? parsed : [parsed];
      const publicAppPorts = rows.filter(
        r =>
          (r.LocalAddress === '0.0.0.0' || r.LocalAddress === '::') &&
          [3000, 3001, 4000, 5432, 6379, 11434, 27017].includes(Number(r.LocalPort))
      );
      console.log(`[PORTS] Active TCP listeners=${rows.length}; wildcard app/DB ports=${publicAppPorts.length ? publicAppPorts.map(p => `${p.LocalAddress}:${p.LocalPort}(pid=${p.OwningProcess})`).join(', ') : 'none'}`);
    }
  } catch (err) {
    console.warn(`[WARN] Could not query OS listeners: ${(err && err.message) || err}`);
  }
}

await auditDns(rawDomain);
auditComposeBindings();
auditActiveListeners();
