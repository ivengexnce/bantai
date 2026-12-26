import {
  SafeUserProfile,
  FirestoreConversation,
  FirestoreMessage,
  FirestoreMemory,
  FirestoreKnowledgeDoc,
  FirestoreUserSkill,
  PersonalityMode,
  ChatStreamChunk,
  AgentExecutionPlan,
  ActionAuditEntry,
  UserSex
} from '@bantai/shared';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const MUTATION_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

class ApiClient {
  private buildHeaders(method: string = 'GET', customHeaders: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...customHeaders
    };
    if (MUTATION_METHODS.has(method.toUpperCase())) {
      const csrf = readCookie('bantai_csrf');
      if (csrf) {
        headers['X-CSRF-Token'] = csrf;
      }
    }
    return headers;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const method = (options.method || 'GET').toUpperCase();
    const headers = this.buildHeaders(method, (options.headers as Record<string, string>) || {});

    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      method,
      headers,
      credentials: 'include'
    });

    if (res.status === 401 && !endpoint.startsWith('/auth/login') && !endpoint.startsWith('/auth/signup')) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('bantai:unauthorized'));
      }
    }

    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || `HTTP error ${res.status}`);
    }

    return data.data;
  }

  async getHealth(): Promise<{
    status: string;
    aiEngine: { provider: string; isAlive: boolean; availableModels: string[]; error?: string };
  }> {
    const res = await fetch(`${API_BASE}/health`, { credentials: 'include' });
    return await res.json();
  }

  private async solveBrowserPowChallenge(challengeToken: string, difficulty: number): Promise<string | null> {
    if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
    const prefix = '0'.repeat(Math.max(2, Math.min(5, difficulty)));
    const encoder = new TextEncoder();
    for (let nonce = 0; nonce < 500_000; nonce++) {
      const buf = await window.crypto.subtle.digest('SHA-256', encoder.encode(`${challengeToken}:${nonce}`));
      const hex = Array.from(new Uint8Array(buf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
      if (hex.startsWith(prefix)) {
        return JSON.stringify({ challengeToken, nonce: String(nonce) });
      }
    }
    return null;
  }

  private async postAuthWithChallenge<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
    const headers = this.buildHeaders('POST');
    const res = await fetch(`${API_BASE}${endpoint}`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (
      res.status === 403 &&
      data?.captchaRequired &&
      data?.challenge?.provider === 'bantai_pow' &&
      data?.challenge?.challengeToken
    ) {
      const solved = await this.solveBrowserPowChallenge(
        String(data.challenge.challengeToken),
        Number(data.challenge.difficulty || 3)
      );
      if (solved) {
        return await this.request<T>(endpoint, {
          method: 'POST',
          body: JSON.stringify({ ...payload, captchaToken: solved })
        });
      }
    }

    if (!res.ok || !data.success) {
      throw new Error(data.error || `HTTP error ${res.status}`);
    }
    return data.data;
  }

  async signup(payload: {
    email: string;
    password: string;
    name: string;
    username: string;
    phone?: string;
    sex?: UserSex;
    address?: string;
    captchaToken?: string;
  }) {
    return await this.postAuthWithChallenge<{ user: SafeUserProfile }>('/auth/signup', payload);
  }

  async login(payload: { email: string; password: string; captchaToken?: string }) {
    return await this.postAuthWithChallenge<{
      user?: SafeUserProfile;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
    }>('/auth/login', payload);
  }

  async googleAuth(idToken: string) {
    return await this.request<{
      user?: SafeUserProfile;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
    }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken })
    });
  }

  async sendPhoneOtp(phone: string) {
    return await this.request<{
      challengeId: string;
      maskedPhone: string;
      expiresInSeconds: number;
      deliveryTransport: string;
    }>('/auth/phone/send-otp', {
      method: 'POST',
      body: JSON.stringify({ phone })
    });
  }

  async verifyPhoneOtp(payload: { challengeId: string; phone: string; code: string; name?: string }) {
    return await this.request<{
      user?: SafeUserProfile;
      mfaRequired?: boolean;
      mfaChallengeToken?: string;
    }>('/auth/phone/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async verifyMfaChallenge(challengeToken: string, code: string) {
    return await this.request<{ user: SafeUserProfile }>('/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code })
    });
  }

  async setupMfa() {
    return await this.request<{ secret: string; otpauthUri: string }>('/auth/mfa/setup', {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async confirmMfa(code: string) {
    return await this.request<{ user: SafeUserProfile; recoveryCodes: string[] }>('/auth/mfa/confirm', {
      method: 'POST',
      body: JSON.stringify({ code })
    });
  }

  async disableMfa(currentPassword: string | undefined, code: string) {
    return await this.request<{ user: SafeUserProfile }>('/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ ...(currentPassword ? { currentPassword } : {}), code })
    });
  }

  async forgotPassword(email: string, captchaToken?: string): Promise<void> {
    await this.postAuthWithChallenge('/auth/forgot-password', { email, ...(captchaToken ? { captchaToken } : {}) });
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    await this.request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword })
    });
  }

  async getSession(): Promise<{
    authenticated: boolean;
    user: SafeUserProfile | null;
    localWorkstationAvailable?: boolean;
    googleOAuthEnabled?: boolean;
    googleClientId?: string | null;
    phoneOtpEnabled?: boolean;
  }> {
    return await this.request('/auth/session');
  }

  async startWorkstationSession(): Promise<{ user: SafeUserProfile }> {
    return await this.request<{ user: SafeUserProfile }>('/auth/workstation-session', {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async startDemoSession(): Promise<{ user: SafeUserProfile }> {
    return await this.request<{ user: SafeUserProfile }>('/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async resetDemoSession(): Promise<{ reset: boolean }> {
    return await this.request<{ reset: boolean }>('/auth/demo-reset', {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async changePassword(
    currentPassword: string | undefined,
    newPassword: string
  ): Promise<{ token?: string; user?: SafeUserProfile }> {
    return await this.request<{ token?: string; user?: SafeUserProfile }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ ...(currentPassword ? { currentPassword } : {}), newPassword })
    });
  }

  async logout(allSessions: boolean = false) {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: this.buildHeaders('POST'),
        credentials: 'include',
        body: JSON.stringify({ allSessions })
      });
    } catch {
      // Ignore network errors while clearing client session
    }
  }

  async updateProfile(profile: {
    name?: string;
    phone?: string;
    sex?: UserSex;
    address?: string;
  }): Promise<SafeUserProfile> {
    return await this.request<SafeUserProfile>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile)
    });
  }

  async updatePreferences(prefs: Partial<SafeUserProfile['preferences']>): Promise<SafeUserProfile> {
    return await this.request<SafeUserProfile>('/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify(prefs)
    });
  }

  async updateConsent(consent: Partial<SafeUserProfile['learningConsent']>): Promise<SafeUserProfile> {
    return await this.request<SafeUserProfile>('/auth/consent', {
      method: 'PATCH',
      body: JSON.stringify(consent)
    });
  }

  async getConversations(includeArchived: boolean = false): Promise<FirestoreConversation[]> {
    return await this.request<FirestoreConversation[]>(
      `/chat/conversations${includeArchived ? '?includeArchived=1' : ''}`
    );
  }

  async updateConversation(
    conversationId: string,
    updates: { title?: string; isArchived?: boolean; isPinned?: boolean }
  ): Promise<FirestoreConversation> {
    return await this.request<FirestoreConversation>(`/chat/conversations/${conversationId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async createConversation(
    title?: string,
    personalityMode: PersonalityMode = 'balanced',
    modelId: string = 'pro'
  ): Promise<FirestoreConversation> {
    return await this.request<FirestoreConversation>('/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, personalityMode, modelId })
    });
  }

  async getMessages(conversationId: string): Promise<FirestoreMessage[]> {
    return await this.request<FirestoreMessage[]>(`/chat/conversations/${conversationId}/messages`);
  }

  async deleteConversation(conversationId: string): Promise<boolean> {
    await fetch(`${API_BASE}/chat/conversations/${conversationId}`, {
      method: 'DELETE',
      headers: this.buildHeaders('DELETE'),
      credentials: 'include'
    }).then(async r => {
      const body = await r.json();
      if (!r.ok || !body.success) throw new Error(body.error || `HTTP error ${r.status}`);
    });
    return true;
  }

  async sendFeedback(messageId: string, rating: 'up' | 'down', correctionText?: string): Promise<boolean> {
    const res = await fetch(`${API_BASE}/chat/feedback`, {
      method: 'POST',
      headers: this.buildHeaders('POST'),
      credentials: 'include',
      body: JSON.stringify({ messageId, rating, correctionText })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || `HTTP error ${res.status}`);
    return true;
  }

  async sendSignal(messageId: string, signal: 'copied' | 'stop_early'): Promise<boolean> {
    const res = await fetch(`${API_BASE}/chat/signals`, {
      method: 'POST',
      headers: this.buildHeaders('POST'),
      credentials: 'include',
      body: JSON.stringify({ messageId, signal })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) return false;
    return true;
  }

  async getUserSkills(): Promise<FirestoreUserSkill[]> {
    return await this.request<FirestoreUserSkill[]>('/chat/skills');
  }

  async upsertUserSkill(payload: {
    id?: string;
    name: string;
    desc?: string;
    instruction: string;
    enabled?: boolean;
    sourceUrl?: string;
    builtinKey?: string;
  }): Promise<FirestoreUserSkill> {
    return await this.request<FirestoreUserSkill>('/chat/skills', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async deleteUserSkill(skillId: string): Promise<boolean> {
    await this.request(`/chat/skills/${skillId}`, { method: 'DELETE' });
    return true;
  }

  async importSkillFromUrl(url: string): Promise<{
    name: string;
    desc: string;
    instruction: string;
    sourceUrl: string;
  }> {
    return await this.request('/chat/skills/import', {
      method: 'POST',
      body: JSON.stringify({ url })
    });
  }

  async streamMessage(
    conversationId: string,
    content: string,
    personalityMode: PersonalityMode,
    modelId: string,
    onChunk: (chunk: ChatStreamChunk) => void,
    signal?: AbortSignal,
    regenerateOfMessageId?: string,
    extraInstructions?: string
  ): Promise<void> {
    const res = await fetch(`${API_BASE}/chat/stream`, {
      method: 'POST',
      headers: this.buildHeaders('POST'),
      credentials: 'include',
      signal,
      body: JSON.stringify({
        conversationId,
        content,
        personalityMode,
        modelId,
        ...(regenerateOfMessageId ? { regenerateOfMessageId } : {}),
        ...(extraInstructions ? { extraInstructions } : {})
      })
    });

    if (res.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('bantai:unauthorized'));
    }

    if (!res.ok || !res.body) {
      throw new Error(`Failed to stream chat: HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const chunk: ChatStreamChunk = JSON.parse(line.substring(6));
            onChunk(chunk);
          } catch {
            // ignore malformed
          }
        }
      }
    }
  }

  async getMemories(): Promise<FirestoreMemory[]> {
    return await this.request<FirestoreMemory[]>('/assistant/memory');
  }

  async createMemory(mem: { key: string; category: string; content: string }): Promise<FirestoreMemory> {
    return await this.request<FirestoreMemory>('/assistant/memory', {
      method: 'POST',
      body: JSON.stringify(mem)
    });
  }

  async updateMemory(
    id: string,
    updates: Partial<Pick<FirestoreMemory, 'key' | 'category' | 'content' | 'confidence' | 'status' | 'missedCues'>>
  ): Promise<FirestoreMemory> {
    return await this.request<FirestoreMemory>(`/assistant/memory/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteMemory(id: string): Promise<boolean> {
    const res = await fetch(`${API_BASE}/assistant/memory/${id}`, {
      method: 'DELETE',
      headers: this.buildHeaders('DELETE'),
      credentials: 'include'
    });
    const body = await res.json();
    if (!res.ok || !body.success) throw new Error(body.error || `HTTP error ${res.status}`);
    return true;
  }

  async getKnowledgeDocs(): Promise<FirestoreKnowledgeDoc[]> {
    return await this.request<FirestoreKnowledgeDoc[]>('/assistant/knowledge/docs');
  }

  async uploadKnowledgeDoc(
    filename: string,
    rawText: string,
    mimeType: 'text/plain' | 'text/markdown' | 'text/csv' | 'application/json' = 'text/plain'
  ): Promise<FirestoreKnowledgeDoc> {
    return await this.request<FirestoreKnowledgeDoc>('/assistant/knowledge/upload', {
      method: 'POST',
      body: JSON.stringify({ filename, rawText, mimeType })
    });
  }

  async uploadKnowledgePdf(filename: string, rawPdfBase64: string): Promise<FirestoreKnowledgeDoc> {
    return await this.request<FirestoreKnowledgeDoc>('/assistant/knowledge/upload', {
      method: 'POST',
      body: JSON.stringify({ filename, rawPdfBase64, mimeType: 'application/pdf' })
    });
  }

  async queryKnowledge(query: string, topK: number = 3): Promise<any[]> {
    return await this.request<any[]>('/assistant/knowledge/query', {
      method: 'POST',
      body: JSON.stringify({ query, topK })
    });
  }

  async listAgentPlans(): Promise<AgentExecutionPlan[]> {
    return await this.request<AgentExecutionPlan[]>('/assistant/agent/plans');
  }

  async createAgentPlan(goal: string, conversationId?: string): Promise<AgentExecutionPlan> {
    return await this.request<AgentExecutionPlan>('/assistant/agent/plan', {
      method: 'POST',
      body: JSON.stringify({ goal, conversationId })
    });
  }

  async executeAgentPlan(planId: string): Promise<AgentExecutionPlan> {
    return await this.request<AgentExecutionPlan>(`/assistant/agent/execute/${planId}`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  }

  async approveAgentStep(
    planId: string,
    stepIndex: number,
    approved: boolean,
    modifiedParameters?: Record<string, unknown>,
    totpCode?: string
  ): Promise<AgentExecutionPlan> {
    return await this.request<AgentExecutionPlan>('/assistant/agent/approve-step', {
      method: 'POST',
      body: JSON.stringify({
        planId,
        stepIndex,
        approved,
        ...(modifiedParameters ? { modifiedParameters } : {}),
        ...(totpCode ? { totpCode } : {})
      })
    });
  }

  async getAgentAuditLogs(): Promise<ActionAuditEntry[]> {
    return await this.request<ActionAuditEntry[]>('/assistant/agent/audit');
  }

  async listConnectors(): Promise<
    Array<{
      provider: 'github' | 'notion' | 'slack';
      connected: boolean;
      accountLabel?: string;
      maskedSecret?: string;
      connectedAt?: string;
    }>
  > {
    return await this.request('/assistant/connectors');
  }

  async connectConnector(provider: 'github' | 'notion' | 'slack', secret: string) {
    return await this.request<{
      provider: 'github' | 'notion' | 'slack';
      connected: boolean;
      accountLabel?: string;
      maskedSecret?: string;
      connectedAt?: string;
    }>(`/assistant/connectors/${provider}/connect`, {
      method: 'POST',
      body: JSON.stringify({ secret })
    });
  }

  async disconnectConnector(provider: 'github' | 'notion' | 'slack') {
    return await this.request<{ provider: string; connected: boolean }>(`/assistant/connectors/${provider}`, {
      method: 'DELETE'
    });
  }

  async runConnectorAction(
    provider: 'github' | 'notion' | 'slack',
    action: string,
    params: Record<string, unknown> = {},
    approved = false
  ) {
    return await this.request<any>(`/assistant/connectors/${provider}/run`, {
      method: 'POST',
      body: JSON.stringify({ action, params, approved })
    });
  }

  async getRuntimeGuide(): Promise<{
    mobilePairingUrls: string[];
  }> {
    return await this.request('/learning/runtime-guide');
  }

  async wipeUserData(): Promise<boolean> {
    await fetch(`${API_BASE}/learning/wipe-data`, {
      method: 'POST',
      headers: this.buildHeaders('POST'),
      credentials: 'include',
      body: JSON.stringify({})
    }).then(async r => {
      const d = await r.json();
      if (!r.ok || !d.success) throw new Error(d.error || 'Wipe failed');
    });
    return true;
  }
}

export const api = new ApiClient();
