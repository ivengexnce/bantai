import { connectorVaultService } from '../backend/src/services/connectors/connector_vault.service';
import { stateStore } from '../backend/src/services/state/state_store.service';
import { toolRegistryService } from '../backend/src/services/agent/tool_registry.service';
import { inferenceService } from '../backend/src/services/ai/inference.service';
import { TOOL_NAMES } from '@bantai/shared';

describe('Connector Vault & External Tool Approval Gating', () => {
  const uid = 'test_uid_connectors';
  const originalFetch = global.fetch;

  afterEach(async () => {
    global.fetch = originalFetch;
    await connectorVaultService.disconnectProvider(uid, 'github');
    await connectorVaultService.disconnectProvider(uid, 'notion');
    await connectorVaultService.disconnectProvider(uid, 'slack');
  });

  it('encrypts secrets at rest in stateStore and never returns raw tokens in listConnections', async () => {
    const rawToken = 'ghp_1234567890abcdefSUPERSECRET9999';
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ login: 'octodev' })
    })) as unknown as typeof fetch;

    const status = await connectorVaultService.connectProvider(uid, 'github', rawToken);
    expect(status.connected).toBe(true);
    expect(status.accountLabel).toBe('@octodev');
    expect(status.maskedSecret).toBe('ghp_••••9999');

    const stored = await stateStore.get<Record<string, { encryptedSecret: string }>>(`connector_vault:${uid}`);
    expect(stored?.github?.encryptedSecret).toBeTruthy();
    expect(stored?.github?.encryptedSecret).not.toContain('SUPERSECRET');

    const listed = await connectorVaultService.listConnections(uid);
    const serialized = JSON.stringify(listed);
    expect(serialized).not.toContain('SUPERSECRET');
    expect(serialized).toContain('@octodev');

    const decrypted = await connectorVaultService.getDecryptedSecret(uid, 'github');
    expect(decrypted).toBe(rawToken);
  });

  it('blocks SSRF / non-Slack webhook URLs and allows official hooks.slack.com URLs', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const badWebhooks = [
      'http://hooks.slack.com/services/T1/B1/secret',
      'https://127.0.0.1/services/T1/B1/secret',
      'https://evil.com/hooks.slack.com/services/T1/B1/secret',
      'https://hooks.slack.com/wrongpath/T1/B1/secret'
    ];
    for (const url of badWebhooks) {
      await expect(connectorVaultService.verifyCredential('slack', url)).rejects.toThrow();
    }
    expect(fetchMock).not.toHaveBeenCalled();

    const verified = await connectorVaultService.verifyCredential(
      'slack',
      'https://hooks.slack.com/services/T0001/B0002/SECRET12345'
    );
    expect(verified.accountLabel).toBe('Incoming Webhook');
  });

  it('rejects GitHub path traversal slugs and requires valid Notion UUIDs before calling upstream APIs', async () => {
    global.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s.includes('api.github.com/user')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ login: 'octodev' }) };
      }
      if (s.includes('api.notion.com/v1/users/me')) {
        return { ok: true, status: 200, text: async () => JSON.stringify({ id: 'bot-1', name: 'WorkspaceBot' }) };
      }
      throw new Error(`Unexpected network call: ${s}`);
    }) as unknown as typeof fetch;

    await connectorVaultService.connectProvider(uid, 'github', 'ghp_validtokenvalue12345');
    await connectorVaultService.connectProvider(uid, 'notion', 'ntn_validtokenvalue12345');

    await expect(
      connectorVaultService.executeAction(uid, 'github', 'create_issue', {
        owner: '../escape',
        repo: 'bantai',
        title: 'Should block'
      })
    ).rejects.toThrow(/Invalid owner name/i);

    await expect(
      connectorVaultService.executeAction(uid, 'notion', 'create_page', {
        parentId: 'not-a-uuid',
        title: 'Bad UUID'
      })
    ).rejects.toThrow(/Notion Page ID/i);
  });

  it('enforces mandatory approval gating on ToolRegistryService external write actions', async () => {
    const fetchMock = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s === 'https://api.github.com/user') {
        return { ok: true, status: 200, text: async () => JSON.stringify({ login: 'octodev' }) };
      }
      if (s === 'https://api.github.com/repos/ivengexnce/bantai/issues') {
        return {
          ok: true,
          status: 201,
          text: async () => JSON.stringify({ number: 42, title: 'Ship connectors', html_url: 'https://github.com/ivengexnce/bantai/issues/42' })
        };
      }
      if (s.startsWith('https://hooks.slack.com/services/')) {
        return { ok: true, status: 200, text: async () => 'ok' };
      }
      throw new Error(`Unexpected URL: ${s}`);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await connectorVaultService.connectProvider(uid, 'github', 'ghp_validtokenvalue12345');
    await connectorVaultService.connectProvider(
      uid,
      'slack',
      'https://hooks.slack.com/services/T111/B222/SECRETTOKEN99'
    );

    const callsBeforeBlocked = fetchMock.mock.calls.length;

    const unapprovedGh = await toolRegistryService.executeTool(
      TOOL_NAMES.GITHUB_CONNECTOR,
      { action: 'create_issue', owner: 'ivengexnce', repo: 'bantai', title: 'Ship connectors' },
      { userId: uid, userApproved: false }
    );
    expect(unapprovedGh.success).toBe(false);
    expect(unapprovedGh.requiresApproval).toBe(true);

    const unapprovedSlack = await toolRegistryService.executeTool(
      TOOL_NAMES.SLACK_CONNECTOR,
      { action: 'post_message', text: 'Deploy finished' },
      { userId: uid, userApproved: false }
    );
    expect(unapprovedSlack.success).toBe(false);
    expect(unapprovedSlack.requiresApproval).toBe(true);
    expect(fetchMock.mock.calls.length).toBe(callsBeforeBlocked);

    const approvedGh = await toolRegistryService.executeTool(
      TOOL_NAMES.GITHUB_CONNECTOR,
      { action: 'create_issue', owner: 'ivengexnce', repo: 'bantai', title: 'Ship connectors' },
      { userId: uid, userApproved: true }
    );
    expect(approvedGh.success).toBe(true);
    expect((approvedGh.data as { number: number }).number).toBe(42);

    const approvedSlack = await toolRegistryService.executeTool(
      TOOL_NAMES.SLACK_CONNECTOR,
      { action: 'post_message', text: 'Deploy finished' },
      { userId: uid, userApproved: true }
    );
    expect(approvedSlack.success).toBe(true);
    expect((approvedSlack.data as { sent: boolean }).sent).toBe(true);
  });

  it('routes natural-language and slash connector intents cleanly through inferenceService.streamChat', async () => {
    const fetchMock = jest.fn(async (url: RequestInfo | URL) => {
      const s = String(url);
      if (s === 'https://api.github.com/user') {
        return { ok: true, status: 200, text: async () => JSON.stringify({ login: 'octodev' }) };
      }
      if (s.startsWith('https://api.github.com/user/repos')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify([{ full_name: 'octodev/bantai', private: false, html_url: 'https://github.com/octodev/bantai', updated_at: '2026-12-25T00:00:00Z' }])
        };
      }
      throw new Error(`Unexpected URL: ${s}`);
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    await connectorVaultService.connectProvider(uid, 'github', 'ghp_validtokenvalue12345');

    // Read intent executes immediately and formats real repo links
    const readChunks: Array<{ type: string; toolCall?: { status?: string; toolName?: string } }> = [];
    const readReply = await inferenceService.streamChat(
      {
        conversationId: 'conv_chat_connector_1',
        userId: uid,
        personalityMode: 'balanced',
        modelId: 'pro',
        messages: [
          {
            id: 'm1',
            conversationId: 'conv_chat_connector_1',
            userId: uid,
            role: 'user',
            content: 'list my github repos',
            personalityMode: 'balanced',
            createdAt: new Date().toISOString()
          }
        ]
      },
      chunk => {
        readChunks.push(chunk as { type: string; toolCall?: { status?: string; toolName?: string } });
      }
    );

    expect(readReply).toContain('octodev/bantai');
    expect(readChunks.some(c => c.type === 'tool_result' && c.toolCall?.status === 'completed')).toBe(true);

    // Write intent pauses behind human approval gate with planId + stepIndex
    const callsAfterRead = fetchMock.mock.calls.length;
    const writeChunks: Array<{ type: string; toolCall?: { status?: string; planId?: string; stepIndex?: number } }> = [];
    const writeReply = await inferenceService.streamChat(
      {
        conversationId: 'conv_chat_connector_1',
        userId: uid,
        personalityMode: 'balanced',
        modelId: 'pro',
        messages: [
          {
            id: 'm2',
            conversationId: 'conv_chat_connector_1',
            userId: uid,
            role: 'user',
            content: 'Create github issue in octodev/bantai: Inline chat approval check',
            personalityMode: 'balanced',
            createdAt: new Date().toISOString()
          }
        ]
      },
      chunk => {
        writeChunks.push(chunk as { type: string; toolCall?: { status?: string; planId?: string; stepIndex?: number } });
      }
    );

    expect(fetchMock.mock.calls.length).toBe(callsAfterRead);
    expect(writeReply).toContain('Approve & Run');
    const approvalChunk = writeChunks.find(c => c.type === 'tool_call' && c.toolCall?.status === 'requires_approval');
    expect(approvalChunk?.toolCall?.planId).toBeTruthy();
    expect(approvalChunk?.toolCall?.stepIndex).toBe(0);
  });
});
