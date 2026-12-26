import { stateStore } from '../state/state_store.service';
import { decryptPii, encryptPii } from '../database/mongo.service';

export type ExternalConnectorProvider = 'github' | 'notion' | 'slack';

export interface ConnectorPublicStatus {
  provider: ExternalConnectorProvider;
  connected: boolean;
  accountLabel?: string;
  maskedSecret?: string;
  connectedAt?: string;
}

interface StoredConnectorEntry {
  provider: ExternalConnectorProvider;
  encryptedSecret: string;
  maskedSecret: string;
  accountLabel: string;
  connectedAt: string;
}

const VAULT_KEY_PREFIX = 'connector_vault:';
const VAULT_TTL_MS = 180 * 24 * 3600 * 1000;
const PROVIDERS: ExternalConnectorProvider[] = ['github', 'notion', 'slack'];

const SLUG_RE = /^[a-zA-Z0-9._-]+$/;
const NOTION_ID_RE = /^[a-fA-F0-9-]{32,36}$/;

function maskSecret(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function validateSlug(val: unknown, label: string): string {
  const s = String(val || '').trim();
  if (!s || s.length > 100 || !SLUG_RE.test(s) || s.includes('..')) {
    throw new Error(`Invalid ${label} name.`);
  }
  return s;
}

function normalizeNotionId(val: unknown): string {
  const raw = String(val || '').trim();
  const match = raw.match(/[a-fA-F0-9]{8}-?[a-fA-F0-9]{4}-?[a-fA-F0-9]{4}-?[a-fA-F0-9]{4}-?[a-fA-F0-9]{12}/);
  const candidate = match ? match[0] : raw;
  if (!NOTION_ID_RE.test(candidate)) {
    throw new Error('Provide a valid Notion Page ID or Database UUID (or paste a Notion page URL).');
  }
  return candidate;
}

function isAllowedSlackWebhook(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' && u.hostname === 'hooks.slack.com' && u.pathname.startsWith('/services/');
  } catch {
    return false;
  }
}

async function fetchJsonWithTimeout(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(9000) });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

export class ConnectorVaultService {
  private getKey(userId: string): string {
    return `${VAULT_KEY_PREFIX}${userId}`;
  }

  private async loadMap(userId: string): Promise<Partial<Record<ExternalConnectorProvider, StoredConnectorEntry>>> {
    return (await stateStore.get<Partial<Record<ExternalConnectorProvider, StoredConnectorEntry>>>(this.getKey(userId))) || {};
  }

  private async saveMap(
    userId: string,
    map: Partial<Record<ExternalConnectorProvider, StoredConnectorEntry>>
  ): Promise<void> {
    await stateStore.set(this.getKey(userId), map, VAULT_TTL_MS);
  }

  async listConnections(userId: string): Promise<ConnectorPublicStatus[]> {
    const map = await this.loadMap(userId);
    return PROVIDERS.map(provider => {
      const entry = map[provider];
      if (!entry) {
        return { provider, connected: false };
      }
      return {
        provider,
        connected: true,
        accountLabel: entry.accountLabel,
        maskedSecret: entry.maskedSecret,
        connectedAt: entry.connectedAt
      };
    });
  }

  async verifyCredential(provider: ExternalConnectorProvider, rawSecret: string): Promise<{ accountLabel: string }> {
    const token = rawSecret.trim();
    if (token.length < 10 || token.length > 512) {
      throw new Error('Credential must be between 10 and 512 characters.');
    }

    if (provider === 'github') {
      const { ok, data } = await fetchJsonWithTimeout('https://api.github.com/user', {
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'BANTAI-Assistant'
        }
      });
      if (!ok || !data?.login) {
        throw new Error(data?.message || 'GitHub rejected this token. Check token scopes and expiry.');
      }
      return { accountLabel: `@${String(data.login)}` };
    }

    if (provider === 'notion') {
      const { ok, data } = await fetchJsonWithTimeout('https://api.notion.com/v1/users/me', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': '2022-06-28'
        }
      });
      if (!ok || !data?.id) {
        throw new Error(data?.message || 'Notion rejected this integration token.');
      }
      const label = data.name || data.bot?.workspace_name || 'Notion Workspace';
      return { accountLabel: String(label) };
    }

    // Slack: supports either Incoming Webhook URL or Bot Token (xoxb-...)
    if (/^https?:\/\//i.test(token) || token.includes('://')) {
      if (!isAllowedSlackWebhook(token)) {
        throw new Error('Slack webhook URL must start with https://hooks.slack.com/services/.');
      }
      return { accountLabel: 'Incoming Webhook' };
    }

    const { ok, data } = await fetchJsonWithTimeout('https://slack.com/api/auth.test', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    if (!ok || !data?.ok) {
      throw new Error(data?.error ? `Slack error: ${data.error}` : 'Slack rejected this bot token.');
    }
    return { accountLabel: `${data.team || 'Slack'}${data.user ? ` (@${data.user})` : ''}` };
  }

  async connectProvider(
    userId: string,
    provider: ExternalConnectorProvider,
    rawSecret: string
  ): Promise<ConnectorPublicStatus> {
    const { accountLabel } = await this.verifyCredential(provider, rawSecret);
    const encryptedSecret = encryptPii(rawSecret.trim());
    if (!encryptedSecret) {
      throw new Error('Failed to encrypt credential.');
    }

    const map = await this.loadMap(userId);
    const entry: StoredConnectorEntry = {
      provider,
      encryptedSecret,
      maskedSecret: maskSecret(rawSecret),
      accountLabel,
      connectedAt: new Date().toISOString()
    };
    map[provider] = entry;
    await this.saveMap(userId, map);

    return {
      provider,
      connected: true,
      accountLabel: entry.accountLabel,
      maskedSecret: entry.maskedSecret,
      connectedAt: entry.connectedAt
    };
  }

  async disconnectProvider(userId: string, provider: ExternalConnectorProvider): Promise<void> {
    const map = await this.loadMap(userId);
    delete map[provider];
    await this.saveMap(userId, map);
  }

  async getDecryptedSecret(userId: string, provider: ExternalConnectorProvider): Promise<string | null> {
    const map = await this.loadMap(userId);
    const entry = map[provider];
    if (!entry) return null;
    return decryptPii(entry.encryptedSecret) || null;
  }

  async executeAction(
    userId: string,
    provider: ExternalConnectorProvider,
    action: string,
    args: Record<string, unknown>
  ): Promise<unknown> {
    const secret = await this.getDecryptedSecret(userId, provider);
    if (!secret) {
      throw new Error(`Connect ${provider} in Explore → Plugins with an API token or webhook first.`);
    }

    if (provider === 'github') {
      const headers = {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${secret}`,
        'User-Agent': 'BANTAI-Assistant',
        'Content-Type': 'application/json'
      };
      if (action === 'list_repos') {
        const { ok, data } = await fetchJsonWithTimeout('https://api.github.com/user/repos?sort=updated&per_page=10', {
          method: 'GET',
          headers
        });
        if (!ok || !Array.isArray(data)) throw new Error(data?.message || 'Could not list GitHub repositories.');
        return {
          repos: data.map((r: any) => ({
            fullName: r.full_name,
            private: Boolean(r.private),
            url: r.html_url,
            updatedAt: r.updated_at
          }))
        };
      }
      if (action === 'list_issues') {
        const owner = validateSlug(args.owner, 'owner');
        const repo = validateSlug(args.repo, 'repo');
        const { ok, data } = await fetchJsonWithTimeout(
          `https://api.github.com/repos/${owner}/${repo}/issues?state=open&per_page=10`,
          { method: 'GET', headers }
        );
        if (!ok || !Array.isArray(data)) throw new Error(data?.message || 'Could not fetch GitHub issues.');
        return {
          issues: data.map((i: any) => ({ number: i.number, title: i.title, url: i.html_url, state: i.state }))
        };
      }
      if (action === 'create_issue') {
        const owner = validateSlug(args.owner, 'owner');
        const repo = validateSlug(args.repo, 'repo');
        const title = String(args.title || '').trim();
        if (!title) throw new Error('GitHub issue title is required.');
        const body = String(args.body || '').trim();
        const { ok, data } = await fetchJsonWithTimeout(`https://api.github.com/repos/${owner}/${repo}/issues`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ title: title.slice(0, 240), body: body.slice(0, 8000) })
        });
        if (!ok || !data?.html_url) throw new Error(data?.message || 'Failed to create GitHub issue.');
        return { number: data.number, title: data.title, url: data.html_url };
      }
      if (action === 'comment_issue') {
        const owner = validateSlug(args.owner, 'owner');
        const repo = validateSlug(args.repo, 'repo');
        const num = Number(args.issueNumber);
        if (!Number.isInteger(num) || num <= 0) throw new Error('Valid positive issueNumber is required.');
        const body = String(args.body || '').trim();
        if (!body) throw new Error('Comment body is required.');
        const { ok, data } = await fetchJsonWithTimeout(
          `https://api.github.com/repos/${owner}/${repo}/issues/${num}/comments`,
          { method: 'POST', headers, body: JSON.stringify({ body: body.slice(0, 8000) }) }
        );
        if (!ok || !data?.html_url) throw new Error(data?.message || 'Failed to post GitHub comment.');
        return { id: data.id, url: data.html_url };
      }
      throw new Error(`Unsupported GitHub action '${action}'.`);
    }

    if (provider === 'notion') {
      const headers = {
        Authorization: `Bearer ${secret}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json'
      };
      if (action === 'search') {
        const query = String(args.query || '').trim();
        const { ok, data } = await fetchJsonWithTimeout('https://api.notion.com/v1/search', {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...(query ? { query } : {}), page_size: 10 })
        });
        if (!ok || !Array.isArray(data?.results)) throw new Error(data?.message || 'Notion search failed.');
        return {
          results: data.results.map((r: any) => ({
            id: r.id,
            object: r.object,
            url: r.url,
            title:
              r.properties?.title?.title?.[0]?.plain_text ||
              r.properties?.Name?.title?.[0]?.plain_text ||
              r.title?.[0]?.plain_text ||
              r.id
          }))
        };
      }
      if (action === 'create_page') {
        const parentId = normalizeNotionId(args.parentId);
        const parentType = args.parentType === 'database' ? 'database_id' : 'page_id';
        const title = String(args.title || '').trim();
        if (!title) throw new Error('Notion page title is required.');
        const content = String(args.content || '').trim();
        const payload: any = {
          parent: { [parentType]: parentId },
          properties: {
            [parentType === 'database_id' ? 'Name' : 'title']: {
              title: [{ text: { content: title.slice(0, 200) } }]
            }
          }
        };
        if (content) {
          payload.children = [
            {
              object: 'block',
              type: 'paragraph',
              paragraph: { rich_text: [{ type: 'text', text: { content: content.slice(0, 1900) } }] }
            }
          ];
        }
        const { ok, data } = await fetchJsonWithTimeout('https://api.notion.com/v1/pages', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });
        if (!ok || !data?.url) throw new Error(data?.message || 'Failed to create Notion page.');
        return { id: data.id, url: data.url };
      }
      throw new Error(`Unsupported Notion action '${action}'.`);
    }

    if (provider === 'slack') {
      if (action === 'list_channels') {
        if (/^https?:\/\//i.test(secret) || secret.includes('://')) {
          return { channels: [], note: 'Connected via Incoming Webhook URL (posts go directly to the webhook channel).' };
        }
        const { ok, data } = await fetchJsonWithTimeout(
          'https://slack.com/api/conversations.list?types=public_channel&limit=25',
          { method: 'GET', headers: { Authorization: `Bearer ${secret}` } }
        );
        if (!ok || !data?.ok) throw new Error(data?.error || 'Could not list Slack channels.');
        return { channels: (data.channels || []).map((c: any) => ({ id: c.id, name: c.name })) };
      }
      if (action === 'post_message') {
        const text = String(args.text || '').trim();
        if (!text) throw new Error('Slack message text is required.');
        if (/^https?:\/\//i.test(secret) || secret.includes('://')) {
          if (!isAllowedSlackWebhook(secret)) throw new Error('Stored Slack webhook URL failed host validation.');
          const res = await fetch(secret, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: text.slice(0, 3500) }),
            signal: AbortSignal.timeout(9000)
          });
          if (!res.ok) throw new Error(`Slack webhook failed (${res.status}).`);
          return { sent: true, transport: 'webhook' };
        }
        const channel = String(args.channel || '').trim();
        if (!channel) throw new Error('Slack channel ID or #name is required for Bot Token messages.');
        const { ok, data } = await fetchJsonWithTimeout('https://slack.com/api/chat.postMessage', {
          method: 'POST',
          headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel, text: text.slice(0, 3500) })
        });
        if (!ok || !data?.ok) throw new Error(data?.error || 'Slack chat.postMessage failed.');
        return { sent: true, ts: data.ts, channel: data.channel };
      }
      throw new Error(`Unsupported Slack action '${action}'.`);
    }

    throw new Error(`Unknown connector '${provider}'.`);
  }
}

export const connectorVaultService = new ConnectorVaultService();
