import {
  PersonalityMode,
  ChatStreamChunk,
  getSystemPromptForMode,
  FirestoreMessage,
  TOOL_NAMES
} from '@bantai/shared';
import crypto from 'crypto';
import { config } from '../../config/env';
import { stateStore } from '../state/state_store.service';
import { OLLAMA_MODEL_OVERRIDE_KEY } from '../learning/governance.service';
import { toolRegistryService } from '../agent/tool_registry.service';
import { agentPlannerService } from '../agent/planner.service';
import { actionAuditService, resolveRiskLevel } from '../agent/audit.service';

export interface ChatInferenceParams {
  conversationId: string;
  userId?: string;
  personalityMode: PersonalityMode;
  modelId: string;
  messages: FirestoreMessage[];
  contextAdditions?: string;
  temperature?: number;
  maxTokens?: number;
  userName?: string;
  enableTools?: boolean;
}

/**
 * BANTAI Self-Hosted Inference Service
 *
 * STRICT COMPLIANCE:
 * ZERO calls to third-party hosted AI APIs (no OpenAI, no Anthropic, no Gemini, no Groq, no OpenRouter).
 * Connects directly to local Ollama, llama.cpp, vLLM, or self-hosted local fallback engine.
 */
export class InferenceService {
  private activeProvider: 'ollama' | 'local_engine';

  constructor() {
    this.activeProvider = config.inferenceProvider;
  }

  setProvider(provider: 'ollama' | 'local_engine') {
    this.activeProvider = provider;
  }

  getProvider() {
    return this.activeProvider;
  }

  /**
   * Health check to detect if local Ollama or llama.cpp daemon is actively running
   */
  async checkLocalBackendStatus(): Promise<{
    provider: string;
    isAlive: boolean;
    availableModels: string[];
    error?: string;
  }> {
    if (this.activeProvider === 'ollama') {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 2000);
        const res = await fetch(`${config.ollamaBaseUrl}/api/tags`, { signal: controller.signal });
        clearTimeout(timeout);
        if (res.ok) {
          const data = (await res.json()) as { models?: Array<{ name: string }> };
          const models = data.models?.map(m => m.name) || [];
          return { provider: 'ollama', isAlive: true, availableModels: models };
        }
      } catch (err: unknown) {
        return {
          provider: 'ollama',
          isAlive: false,
          availableModels: [],
          error: `Ollama not reachable at ${config.ollamaBaseUrl}: ${(err as Error).message}`
        };
      }
    }

    return {
      provider: 'local_engine',
      isAlive: true,
      availableModels: ['qwen2.5:7b-bantai-pro', 'qwen2.5:3b-bantai-lite']
    };
  }

  private resolveTargetModel(requestedModelId: string): string {
    const MODEL_BASE_MAP: Record<string, string> = {
      lite: 'bantai-lite',
      pro: 'bantai-pro',
      chhotu: 'bantai-lite',
      bhai: 'bantai-pro',
      'qwen2.5:7b': 'bantai-pro',
      'qwen2.5:3b': 'bantai-lite',
      'bantai-pro': 'bantai-pro',
      'bantai-lite': 'bantai-lite',
      'bantai-bhai': 'bantai-pro',
      'bantai-chhotu': 'bantai-lite'
    };
    const mappedBase = MODEL_BASE_MAP[requestedModelId] || requestedModelId || config.defaultModel;
    const promotedOverride = stateStore.getSync<string>(`${OLLAMA_MODEL_OVERRIDE_KEY}${mappedBase}`);
    return promotedOverride || mappedBase;
  }

  private async handleDetectedToolCall(
    toolName: string,
    rawArgs: Record<string, unknown>,
    params: ChatInferenceParams,
    onChunk: (chunk: ChatStreamChunk) => void
  ): Promise<{ executed: boolean; summaryText: string; resultData?: unknown; planId?: string }> {
    const userId = params.userId!;
    const def = toolRegistryService.getTool(toolName);
    if (!def) {
      return { executed: false, summaryText: `Tool '${toolName}' is not registered.` };
    }

    const riskLevel = resolveRiskLevel(toolName, rawArgs);
    const previewSummary = toolRegistryService.getPreviewSummary(toolName, rawArgs);
    const callId = crypto.randomUUID();
    const startedAt = new Date().toISOString();

    if (def.requiresApproval || riskLevel === 'high') {
      const plan = await agentPlannerService.createDirectToolPlan(
        userId,
        params.conversationId,
        `In-chat action request: ${previewSummary}`,
        toolName,
        rawArgs,
        'Sensitive action initiated during conversation; requires explicit approval before dispatch.'
      );

      onChunk({
        type: 'tool_call',
        planId: plan.planId,
        toolCall: {
          id: callId,
          toolName,
          parameters: rawArgs,
          status: 'requires_approval',
          riskLevel,
          planId: plan.planId,
          stepIndex: 0,
          previewSummary,
          startedAt
        }
      });
      return {
        executed: false,
        planId: plan.planId,
        summaryText: `Action paused for authorization: **${previewSummary}**. Review and approve in Agent Actions or below.`
      };
    }

    onChunk({
      type: 'tool_call',
      toolCall: {
        id: callId,
        toolName,
        parameters: rawArgs,
        status: 'executing',
        riskLevel,
        previewSummary,
        startedAt
      }
    });

    const result = await toolRegistryService.executeTool(toolName, rawArgs, {
      userId,
      conversationId: params.conversationId,
      userApproved: false
    });

    await actionAuditService.record({
      userId,
      conversationId: params.conversationId,
      toolName,
      riskLevel,
      decision: 'auto_executed',
      parametersSummary: actionAuditService.summarizeParameters(rawArgs),
      outcome: result.success ? 'success' : 'failed'
    });

    onChunk({
      type: 'tool_result',
      toolCall: {
        id: callId,
        toolName,
        parameters: rawArgs,
        status: result.success ? 'completed' : 'failed',
        riskLevel,
        previewSummary,
        result: result.data,
        error: result.error,
        startedAt,
        completedAt: new Date().toISOString()
      }
    });

    return {
      executed: result.success,
      resultData: result.data,
      summaryText: result.success
        ? JSON.stringify(result.data)
        : `Tool error: ${result.error || 'Unknown failure'}`
    };
  }

  /**
   * Main streaming inference entrypoint.
   * Yields tokens via onChunk callback and resolves with the full assistant response.
   */
  async streamChat(
    params: ChatInferenceParams,
    onChunk: (chunk: ChatStreamChunk) => void
  ): Promise<string> {
    const systemPrompt = getSystemPromptForMode(params.personalityMode, params.contextAdditions);

    // Format prompt messages for the local model
    const formattedMessages = [
      { role: 'system', content: systemPrompt },
      ...params.messages.map(m => ({ role: m.role, content: m.content }))
    ];

    const targetModel = this.resolveTargetModel(params.modelId);

    // Try Ollama first if configured
    if (this.activeProvider === 'ollama') {
      try {
        return await this.streamFromOllama(targetModel, formattedMessages, params, onChunk);
      } catch (err) {
        console.warn('[InferenceService] Ollama stream failed or daemon unavailable. Falling back to offline fallback engine.', (err as Error).message);
      }
    }

    // Deterministic offline fallback engine
    return await this.streamFromLocalEngine(params, formattedMessages, onChunk);
  }

  private hasToolIntent(messages: Array<{ role: string; content: string }>): boolean {
    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    return /\b(github|repo|repositories|issue|issues|notion|slack|channel|webhook|plugin|connector|calculat|compute|math|sqrt|run|execute|eval|task|todo|remind|alarm|schedule|calendar|event|meeting|email|mail|draft|send|post|remember|memory|save|note|search|lookup|doc|file|weather|time|date)\b|[\d\s]+[+\-*/^%][\d\s]+|[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+/i.test(
      lastUser
    );
  }

  /**
   * Parses natural-language or slash commands targeting connected GitHub, Notion, or Slack apps.
   */
  public resolveConnectorIntent(
    query: string
  ): { toolName: string; args: Record<string, unknown>; isRead: boolean } | null {
    const trimmed = query.trim();
    if (!trimmed) return null;

    // 1. GitHub: create issue
    const ghIssueSlash = trimmed.match(/^\/github\s+issue\s+([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)\s*[:\-]\s*(.+)$/i);
    const ghIssueNat = trimmed.match(
      /\b(?:create|open|file|add)\b.*\b(?:github\s+)?issue\b.*?\b([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)\s*(?:titled?|called|:|-)\s*(.+)$/i
    );
    const ghIssueMatch = ghIssueSlash || ghIssueNat;
    if (ghIssueMatch) {
      return {
        toolName: TOOL_NAMES.GITHUB_CONNECTOR,
        args: { action: 'create_issue', owner: ghIssueMatch[1], repo: ghIssueMatch[2], title: ghIssueMatch[3].trim() },
        isRead: false
      };
    }

    // 2. GitHub: list issues
    const ghListIssues = trimmed.match(
      /(?:^\/github\s+issues?\s+([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+)|\b(?:list|show|get|fetch|check)\b.*\bissues?\b.*?\b([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+))/i
    );
    if (ghListIssues) {
      const owner = ghListIssues[1] || ghListIssues[3];
      const repo = ghListIssues[2] || ghListIssues[4];
      return {
        toolName: TOOL_NAMES.GITHUB_CONNECTOR,
        args: { action: 'list_issues', owner, repo },
        isRead: true
      };
    }

    // 3. GitHub: list repos
    if (
      /^\/github\s+repos?\b/i.test(trimmed) ||
      /\b(?:list|show|get|fetch|check)\b.*\bgithub\b.*\brepos?(?:itories)?\b|\bmy\s+github\s+repos?\b/i.test(trimmed)
    ) {
      return { toolName: TOOL_NAMES.GITHUB_CONNECTOR, args: { action: 'list_repos' }, isRead: true };
    }

    // 4. Notion: create page under parentId
    const notionPageSlash = trimmed.match(/^\/notion\s+page\s+([a-fA-F0-9-]{32,36})\s*[:\-]\s*(.+)$/i);
    const notionPageNat = trimmed.match(
      /\bcreate\b.*\bnotion\b.*\bpage\b.*?(?:under|in|parent)\s+([a-fA-F0-9-]{32,36})\s*(?:titled?|called|:|-)\s*(.+)$/i
    );
    const notionPageMatch = notionPageSlash || notionPageNat;
    if (notionPageMatch) {
      return {
        toolName: TOOL_NAMES.NOTION_CONNECTOR,
        args: { action: 'create_page', parentId: notionPageMatch[1], title: notionPageMatch[2].trim() },
        isRead: false
      };
    }

    // 5. Notion: search
    const notionSearchSlash = trimmed.match(/^\/notion\s+search(?:\s+(.+))?$/i);
    const notionSearchNat = trimmed.match(
      /\b(?:search|find|list|show|check)\b.*\bnotion\b(?:\s+(?:pages?|notes?|docs?|workspace|for|about)\s+(.+))?/i
    );
    if (notionSearchSlash || notionSearchNat) {
      const q = (notionSearchSlash?.[1] || notionSearchNat?.[1] || '').trim();
      return { toolName: TOOL_NAMES.NOTION_CONNECTOR, args: { action: 'search', query: q }, isRead: true };
    }

    // 6. Slack: list channels
    if (
      /^\/slack\s+channels?\b/i.test(trimmed) ||
      /\b(?:list|show|get|fetch|check)\b.*\bslack\b.*\bchannels?\b/i.test(trimmed)
    ) {
      return { toolName: TOOL_NAMES.SLACK_CONNECTOR, args: { action: 'list_channels' }, isRead: true };
    }

    // 7. Slack: post message
    const slackSlash = trimmed.match(/^\/slack\s+(?:post|send)(?:\s+#?([a-zA-Z0-9_-]+))?\s*[:\-]\s*(.+)$/i);
    const slackNat = trimmed.match(
      /\b(?:post|send)\b.*?\b(?:to\s+)?(?:slack(?:\s+channel)?\s*(?:#([a-zA-Z0-9_-]+))?|#([a-zA-Z0-9_-]+)\s+on\s+slack)\s*(?:saying|message|update|:|-)\s*(.+)$/i
    );
    const slackSimpleNat = !slackNat
      ? trimmed.match(/\b(?:post|send)\b.*\bslack\b.*?(?:message|update|note)?\s*[:\-]\s*(.+)$/i)
      : null;
    if (slackSlash || slackNat || slackSimpleNat) {
      const channel = (slackSlash?.[1] || slackNat?.[1] || slackNat?.[2] || '').trim();
      const text = (slackSlash?.[2] || slackNat?.[3] || slackSimpleNat?.[1] || '').trim();
      if (text) {
        return {
          toolName: TOOL_NAMES.SLACK_CONNECTOR,
          args: { action: 'post_message', ...(channel ? { channel } : {}), text },
          isRead: false
        };
      }
    }

    return null;
  }

  private formatConnectorOutcome(
    toolName: string,
    outcome: { executed: boolean; summaryText: string; resultData?: unknown; planId?: string }
  ): string {
    if (outcome.planId) {
      return `${outcome.summaryText}\n\nClick **Approve & Run** on the card below to execute it cleanly.`;
    }
    if (!outcome.executed) {
      return `${outcome.summaryText}\n\nTip: Connect **GitHub**, **Notion**, or **Slack** with an encrypted token/webhook in **Explore → Plugins** first.`;
    }
    const data = (outcome.resultData || {}) as Record<string, any>;
    if (toolName === TOOL_NAMES.GITHUB_CONNECTOR && Array.isArray(data.repos)) {
      if (data.repos.length === 0) return 'Connected GitHub account returned 0 repositories.';
      return `Here are your connected **GitHub** repositories:\n${data.repos
        .slice(0, 10)
        .map((r: any) => `- [${r.fullName}](${r.url})${r.private ? ' *(private)*' : ''}`)
        .join('\n')}`;
    }
    if (toolName === TOOL_NAMES.GITHUB_CONNECTOR && Array.isArray(data.issues)) {
      if (data.issues.length === 0) return 'No open issues found in that repository.';
      return `Open **GitHub** issues:\n${data.issues
        .slice(0, 10)
        .map((i: any) => `- [#${i.number} ${i.title}](${i.url})`)
        .join('\n')}`;
    }
    if (toolName === TOOL_NAMES.NOTION_CONNECTOR && Array.isArray(data.results)) {
      if (data.results.length === 0) return 'No matching **Notion** pages or databases found.';
      return `Matching **Notion** results:\n${data.results
        .slice(0, 10)
        .map((p: any) => `- [${p.title || p.id}](${p.url || '#'}) *(type: ${p.object || 'page'})*`)
        .join('\n')}`;
    }
    if (toolName === TOOL_NAMES.SLACK_CONNECTOR && Array.isArray(data.channels)) {
      if (data.channels.length === 0) return data.note || 'No public Slack channels returned.';
      return `Public **Slack** channels:\n${data.channels
        .slice(0, 15)
        .map((c: any) => `- #${c.name} (\`${c.id}\`)`)
        .join('\n')}`;
    }
    return `Result:\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``;
  }

  private async streamFromOllama(
    modelId: string,
    messages: Array<{ role: string; content: string }>,
    params: ChatInferenceParams,
    onChunk: (chunk: ChatStreamChunk) => void
  ): Promise<string> {
    const tools =
      params.userId && params.enableTools !== false && this.hasToolIntent(messages)
        ? toolRegistryService.getOllamaToolsSchema()
        : undefined;

    onChunk({ type: 'thought', content: '', runtimeProvider: 'ollama', fallbackActive: false });

    const runOllamaPass = async (passMessages: Array<{ role: string; content: string }>, allowTools: boolean) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);

      let res: globalThis.Response;
      try {
        res = await fetch(`${config.ollamaBaseUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: modelId || config.defaultModel,
            messages: passMessages,
            ...(allowTools && tools ? { tools } : {}),
            stream: true,
            keep_alive: '30m',
            options: {
              temperature: params.temperature ?? 0.65,
              top_p: 0.9,
              num_ctx: 4096,
              num_predict: params.maxTokens ?? 1024
            }
          })
        });
      } finally {
        clearTimeout(timer);
      }

      if (!res.ok || !res.body) {
        throw new Error(`Ollama returned status ${res.status}`);
      }

      let fullText = '';
      const detectedToolCalls: Array<{ function?: { name?: string; arguments?: Record<string, unknown> } }> = [];
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let lineBuffer = '';

      const handleParsedLine = (trimmed: string) => {
        if (!trimmed) return;
        try {
          const parsed = JSON.parse(trimmed);
          const token = parsed.message?.content || '';
          if (token) {
            fullText += token;
            onChunk({ type: 'token', content: token });
          }
          if (Array.isArray(parsed.message?.tool_calls)) {
            detectedToolCalls.push(...parsed.message.tool_calls);
          }
        } catch {
          // ignore partial JSON chunks
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        lineBuffer += decoder.decode(value, { stream: true });
        const lines = lineBuffer.split('\n');
        lineBuffer = lines.pop() || '';
        for (const line of lines) handleParsedLine(line.trim());
      }
      if (lineBuffer.trim()) handleParsedLine(lineBuffer.trim());

      return { fullText, detectedToolCalls };
    };

    const firstPass = await runOllamaPass(messages, Boolean(tools));
    if (firstPass.detectedToolCalls.length > 0 && params.userId) {
      const toolSummaries: string[] = [];
      let blockedByApproval = false;

      for (const tc of firstPass.detectedToolCalls.slice(0, 3)) {
        const name = tc.function?.name;
        if (!name) continue;
        const outcome = await this.handleDetectedToolCall(name, tc.function?.arguments || {}, params, onChunk);
        toolSummaries.push(`[${name}] ${outcome.summaryText}`);
        if (outcome.planId) blockedByApproval = true;
      }

      if (blockedByApproval && !firstPass.fullText.trim()) {
        const promptNotice = toolSummaries.join('\n');
        onChunk({ type: 'token', content: promptNotice });
        onChunk({ type: 'done', finishReason: 'tool_calls', runtimeProvider: 'ollama', fallbackActive: false });
        return promptNotice;
      }

      if (toolSummaries.length > 0) {
        const followUpMessages = [
          ...messages,
          { role: 'tool', content: toolSummaries.join('\n') }
        ];
        const secondPass = await runOllamaPass(followUpMessages, false);
        const combined = `${firstPass.fullText}${secondPass.fullText}`;
        if (combined.trim()) {
          onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'ollama', fallbackActive: false });
          return combined;
        }
      }
    }

    if (!firstPass.fullText.trim()) {
      throw new Error('Ollama returned empty response stream');
    }

    // Fallback: if Ollama answered conversationally without calling a connector tool even though user gave an explicit connector request
    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const matchedIntent =
      params.userId && params.enableTools !== false ? this.resolveConnectorIntent(lastUser) : null;
    if (matchedIntent && params.userId) {
      const outcome = await this.handleDetectedToolCall(matchedIntent.toolName, matchedIntent.args, params, onChunk);
      const formatted = this.formatConnectorOutcome(matchedIntent.toolName, outcome);
      onChunk({ type: 'token', content: `\n\n${formatted}` });
      onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'ollama', fallbackActive: false });
      return `${firstPass.fullText}\n\n${formatted}`;
    }

    onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'ollama', fallbackActive: false });
    return firstPass.fullText;
  }

  /**
   * Deterministic offline fallback engine when Ollama daemon is not running.
   * Responds cleanly in Balanced, Developer, Academic, or Professional styles without external APIs.
   */
  private async streamFromLocalEngine(
    params: ChatInferenceParams,
    messages: Array<{ role: string; content: string }>,
    onChunk: (chunk: ChatStreamChunk) => void
  ): Promise<string> {
    onChunk({ type: 'thought', content: '', runtimeProvider: 'local_engine', fallbackActive: true });

    const lastUserMsg = messages.filter(m => m.role === 'user').pop()?.content || '';
    const mode = params.personalityMode || 'balanced';

    // Explicit command-prefixed & connector tool triggers in offline fallback mode
    if (params.userId && params.enableTools !== false) {
      const connIntent = this.resolveConnectorIntent(lastUserMsg);
      if (connIntent) {
        const res = await this.handleDetectedToolCall(connIntent.toolName, connIntent.args, params, onChunk);
        const reply = this.formatConnectorOutcome(connIntent.toolName, res);
        onChunk({ type: 'token', content: reply });
        onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'local_engine', fallbackActive: true });
        return reply;
      }

      const calcCmd = lastUserMsg.match(/^\/calc\s+(.+)$/i);
      if (calcCmd?.[1]) {
        const res = await this.handleDetectedToolCall(TOOL_NAMES.CALCULATOR, { expression: calcCmd[1].trim() }, params, onChunk);
        const reply = res.executed
          ? `Calculated result: **${(res.resultData as { result: unknown })?.result}**`
          : res.summaryText;
        onChunk({ type: 'token', content: reply });
        onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'local_engine', fallbackActive: true });
        return reply;
      }

      const docsCmd = lastUserMsg.match(/^\/search\s+(.+)$/i);
      if (docsCmd?.[1]) {
        const res = await this.handleDetectedToolCall(TOOL_NAMES.RAG_RETRIEVAL, { query: docsCmd[1].trim(), topK: 3 }, params, onChunk);
        const hits = Array.isArray(res.resultData) ? res.resultData as Array<{ text: string; score: number }> : [];
        const reply = hits.length > 0
          ? `Found ${hits.length} matching passage(s):\n${hits.map((h, i) => `${i + 1}. (${h.score}) ${h.text.slice(0, 180)}`).join('\n')}`
          : 'No matching passages found in your Knowledge Base.';
        onChunk({ type: 'token', content: reply });
        onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'local_engine', fallbackActive: true });
        return reply;
      }
    }

    const responseContent = this.generateLocalResponse(
      lastUserMsg,
      mode,
      params.modelId,
      params.contextAdditions,
      params.userName
    );

    const tokens = responseContent.split(/(\s+)/);
    let accumulated = '';
    const delay = process.env.NODE_ENV === 'test' ? 0 : 8;

    for (const token of tokens) {
      accumulated += token;
      onChunk({ type: 'token', content: token });
      if (delay > 0) {
        await new Promise(r => setTimeout(r, delay));
      }
    }

    onChunk({ type: 'done', finishReason: 'stop', runtimeProvider: 'local_engine', fallbackActive: true });
    return accumulated;
  }

  private generateLocalResponse(
    query: string,
    mode: PersonalityMode,
    modelId: string = 'pro',
    context?: string,
    passedUserName?: string
  ): string {
    const qLower = query.toLowerCase().trim();
    const isLite = modelId === 'lite' || modelId === 'chhotu' || modelId.includes('3b');
    const modelBadge = isLite ? '⚡ BANTAI Lite' : '🧠 BANTAI Pro';

    let userName = passedUserName;
    if (!userName && context) {
      const match = context.match(/(?:Name|USER DISPLAY NAME):\s*([^\n\r]+)/i);
      if (match && match[1]) {
        userName = match[1].trim();
      }
    }
    const displayName = userName && userName !== 'current' ? userName : 'User';
    const isHinglishQuery = /\b(kya|kaise|kaisa|kaun|mera|meri|naam|bata|batao|samjhao|kyun|ya|aur|mein|hai|hoon|hu)\b/i.test(qLower);

    if (
      qLower.includes('mera naam') ||
      qLower.includes('mera name') ||
      qLower.includes('naam bta') ||
      qLower.includes('naam bata') ||
      qLower.includes('naam kya hai') ||
      qLower.includes('who am i') ||
      qLower.includes('what is my name') ||
      qLower.includes('kya naam hai mera')
    ) {
      if (mode === 'balanced' && isHinglishQuery) {
        return `Aapka naam **${displayName}** hai. Main BANTAI hoon — aapka private local AI assistant. Aaj kis kaam mein madad kar sakta hoon?`;
      }
      if (mode === 'developer') {
        return `Authenticated Session Identity: Name="${displayName}". Profile verified in local store. Ready for instruction.`;
      }
      if (mode === 'academic') {
        return `According to verified session profile records, your registered display name is **${displayName}**.`;
      }
      return `Your registered name is **${displayName}**. How can I assist you today?`;
    }

    // 2. Greetings & general check-ins
    if (
      qLower === 'hi' ||
      qLower === 'hello' ||
      qLower === 'hey' ||
      qLower.includes('kya scene') ||
      qLower.includes('kaisa hai') ||
      qLower.includes('kaise ho') ||
      qLower.includes('wassup') ||
      qLower.includes('namaste')
    ) {
      if (mode === 'balanced' && isHinglishQuery) {
        return `Namaste ${displayName}! Main ready hoon (${modelBadge}). Aaj coding, architecture, ya task planning mein kis cheez pe kaam karna hai?`;
      }
      if (mode === 'developer') {
        return `Status: ONLINE. Model Target: ${modelBadge} (offline deterministic fallback active until Ollama/llama.cpp connects). Awaiting input.`;
      }
      return `Hello ${displayName}! I am ready to assist with engineering, technical writing, documents, and task workflows. What would you like to work on today?`;
    }

    // 3. About BANTAI & Local Models
    if (
      qLower.includes('who are you') ||
      qLower.includes('kaun hai') ||
      qLower.includes('about you') ||
      qLower.includes('what is bantai') ||
      qLower.includes('bantai kya hai')
    ) {
      if (mode === 'balanced' && isHinglishQuery) {
        return `Main **${modelBadge}** hoon (*Apna Model. Apna Dimaag. Apna AI.*) — ek privacy-first, self-hosted agentic AI workbench.\n\n- **Local First:** Zero external cloud LLM APIs.\n- **Isolated Architecture:** Account profile aur chat history separate stores mein rehte hain.\n- **Bilingual Support:** Natural English aur saaf Hindi/Hinglish mein coding, analysis aur tasks.`;
      }
      return `I am **${modelBadge}** (*Apna Model. Apna Dimaag. Apna AI.*), a self-hosted local-first AI workbench built for private engineering, structured reasoning, RAG retrieval, and human-approved tool workflows.`;
    }

    if (qLower.includes('model family') || qLower.includes('models') || qLower.includes('lite') || qLower.includes('pro') || qLower.includes('chhotu') || qLower.includes('bhai')) {
      return `### BANTAI Local Model Lineup\n\n| Model | Parameters | Base Arch | RAM / VRAM | Primary Use Case |\n| :--- | :--- | :--- | :--- | :--- |\n| **⚡ BANTAI Lite** | 3B | Qwen 2.5 3B | 4 GB / None | Fast replies & lightweight laptops |\n| **🧠 BANTAI Pro** | 7B | Qwen 2.5 7B | 8 GB / 6 GB | Daily engineering, reasoning & bilingual writing |\n\n*Runtime Note: Currently using the deterministic offline fallback engine. Start Ollama for live generative LLM inference.*`;
    }

    // 4. Memory lookup
    if (
      qLower.includes('meri memory') ||
      qLower.includes('my memory') ||
      qLower.includes('what do you remember') ||
      qLower.includes('kya yaad hai') ||
      qLower.includes('mere baare me')
    ) {
      return `### Verified Local Personal Memory Profile\n- **User Identifier:** ${displayName}\n- **Memory Storage:** User-Isolated Persistent Store\n${context ? `\n**Contextual Records:**\n${context}` : '\nNo custom memories retrieved yet.'}`;
    }

    if (qLower.includes('rag') || qLower.includes('retrieval augmented') || qLower.includes('vector search') || qLower.includes('embedding')) {
      if (mode === 'balanced' && isHinglishQuery) {
        return `### RAG (Retrieval-Augmented Generation) Kaise Kaam Karta Hai\n\n1. **Chunking:** Documents ko overlapping sections mein split kiya jata hai.\n2. **Hybrid Scoring:** Har chunk par keyword (BM25) aur vector similarity calculate hoti hai.\n3. **Grounding:** Top relevant passages system prompt mein inject hote hain taaki answers accurate aur verifiable rahein.`;
      }
      return `### Retrieval-Augmented Generation (RAG) Architecture\n\n1. **Chunking:** Documents are split into overlapping semantic passages.\n2. **Hybrid Scoring:** Combines lexical relevance with cosine similarity ($\\frac{\\vec{q} \\cdot \\vec{v}_i}{\\|\\vec{q}\\| \\|\\vec{v}_i\\|}$).\n3. **Context Injection:** Top-$k$ relevant passages are safely fenced inside untrusted-data boundaries to prevent prompt injection.`;
    }

    if (qLower.includes('docker') || qLower.includes('container') || qLower.includes('dockerfile')) {
      return `### Docker & Containerization Principles\nContainers package applications with deterministic dependencies while sharing the host kernel.\n\n\`\`\`dockerfile\nFROM node:20-alpine AS build\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci --ignore-scripts\nCOPY . .\nRUN npm run build\n\nFROM node:20-alpine AS production\nWORKDIR /app\nCOPY --from=build /app/dist ./dist\nUSER node\nEXPOSE 4000\nCMD ["node", "dist/index.js"]\n\`\`\``;
    }

    if (qLower.includes('quicksort') || qLower.includes('quick sort')) {
      if (mode === 'balanced' && isHinglishQuery) {
        return `### QuickSort (Divide-and-Conquer)\nQuickSort ek **pivot** element choose karke array ko chhoti aur badi values mein partition karta hai, aur recursively sort karta hai:\n\n\`\`\`typescript\nexport function quickSort<T>(arr: T[]): T[] {\n  if (arr.length <= 1) return arr;\n  const pivot = arr[arr.length >> 1];\n  const left = arr.filter(x => x < pivot);\n  const equal = arr.filter(x => x === pivot);\n  const right = arr.filter(x => x > pivot);\n  return [...quickSort(left), ...equal, ...quickSort(right)];\n}\n\`\`\`\n- **Average:** $O(N \\log N)$, **Worst Case:** $O(N^2)$`;
      }
      return `### QuickSort Algorithm\n\`\`\`typescript\nexport function quickSort<T>(arr: T[]): T[] {\n  if (arr.length <= 1) return arr;\n  const pivot = arr[arr.length >> 1];\n  const left = arr.filter(x => x < pivot);\n  const equal = arr.filter(x => x === pivot);\n  const right = arr.filter(x => x > pivot);\n  return [...quickSort(left), ...equal, ...quickSort(right)];\n}\n\`\`\`\n- **Time Complexity:** $O(N \\log N)$ average, $O(N^2)$ worst case.\n- **Space Complexity:** $O(\\log N)$ recursion depth.`;
    }

    if (qLower.includes('binary search')) {
      return `### Binary Search ($O(\\log N)$)\n\`\`\`typescript\nexport function binarySearch(arr: number[], target: number): number {\n  let low = 0;\n  let high = arr.length - 1;\n  while (low <= high) {\n    const mid = (low + high) >> 1;\n    if (arr[mid] === target) return mid;\n    if (arr[mid] < target) low = mid + 1;\n    else high = mid - 1;\n  }\n  return -1;\n}\n\`\`\``;
    }

    if (qLower.includes('useeffect') || (qLower.includes('react') && qLower.includes('hook'))) {
      return `### React \`useEffect\` Pattern\n\`\`\`tsx\nuseEffect(() => {\n  const controller = new AbortController();\n  fetch(endpoint, { signal: controller.signal })\n    .then(r => r.json())\n    .then(setState)\n    .catch(err => { if (err.name !== 'AbortError') console.error(err); });\n  return () => controller.abort();\n}, [endpoint]);\n\`\`\`\n- Empty \`[]\` runs once on mount; cleanup prevents leaks across unmounts.`;
    }

    if (qLower.includes('react') || qLower.includes('component') || qLower.includes('typescript')) {
      return `### React & TypeScript Component Pattern\n\`\`\`tsx\nimport React, { useState, useCallback } from 'react';\n\nexport const MetricsCounter: React.FC<{ title: string }> = ({ title }) => {\n  const [count, setCount] = useState(0);\n  const increment = useCallback(() => setCount(prev => prev + 1), []);\n  return (\n    <button onClick={increment} className="px-3 py-1.5 rounded bg-indigo-600 text-white text-xs">\n      {title}: {count}\n    </button>\n  );\n};\n\`\`\``;
    }

    const mathMatch = qLower.match(/^(\d+(?:\.\d+)?)\s*([\+\-\*\/])\s*(\d+(?:\.\d+)?)$/);
    if (mathMatch) {
      const a = parseFloat(mathMatch[1]);
      const op = mathMatch[2];
      const b = parseFloat(mathMatch[3]);
      let res = 0;
      if (op === '+') res = a + b;
      else if (op === '-') res = a - b;
      else if (op === '*') res = a * b;
      else if (op === '/') res = b !== 0 ? a / b : NaN;
      return `Result: **${a} ${op} ${b} = ${res}**`;
    }

    // 10. Honest deterministic fallback response
    const cleanSubject = query.replace(/[?]/g, '').trim();
    if (mode === 'developer') {
      return `### Technical Inquiry: "${cleanSubject}"\n\n- **Runtime Notice:** Using deterministic offline fallback (start Ollama/llama.cpp for generative LLM responses).\n- **Next Step:** Share specific error traces, upload files to the Knowledge Base, or trigger an Agent Plan.`;
    }
    if (mode === 'academic') {
      return `### Analytical Overview: ${cleanSubject}\n\n1. Define assumptions and constraints explicitly.\n2. Ground conclusions in uploaded reference materials.\n\n*Note: Offline fallback engine is active; connect Ollama for full generative synthesis.*`;
    }
    if (mode === 'professional') {
      return `### Executive Summary: ${cleanSubject}\n\n- **Status:** Query recorded in isolated session storage.\n- **Runtime Note:** Start a local Ollama or llama.cpp instance for full generative output.`;
    }
    if (isHinglishQuery) {
      return `### Jawaab: "${cleanSubject}"\n\n- **Runtime Note:** Abhi offline fallback mode chal raha hai (full generative AI responses ke liye local Ollama start karein).\n- **Next Step:** Specific code error, document, ya task share karein.`;
    }
    return `### Response: ${cleanSubject}\n\n- **Context:** Processed inside your isolated session.\n- **Runtime Note:** Offline fallback engine active (connect Ollama/llama.cpp for live LLM generation).\n- **Next Steps:** Share specific code, upload docs, or run an Agent workflow.`;
  }
}

export const inferenceService = new InferenceService();
