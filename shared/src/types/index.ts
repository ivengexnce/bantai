
export type PersonalityMode = 'balanced' | 'professional' | 'developer' | 'academic';

export type UserRole = 'user' | 'admin' | 'moderator';

export type AccountStatus = 'active' | 'suspended' | 'pending_verification' | 'deleted';

export type UserSex = 'male' | 'female' | 'other' | 'prefer_not_to_say';

export interface UserPreferences {
  theme: 'dark' | 'light' | 'system';
  language: 'hinglish' | 'hindi' | 'english';
  defaultPersonalityMode: PersonalityMode;
  voiceSpeed: number;
  voiceGender: 'male' | 'female';
  soundEffectsEnabled: boolean;
  proactiveBriefingEnabled: boolean;
}

export interface LearningConsent {
  personalMemoryEnabled: boolean;
  crossUserTrainingOptIn: boolean;
  consentTimestamp: string | null;
  policyVersion: string;
  allowAnalytics: boolean;
  withdrawnAt: string | null;
}

export interface MongoUser {
  userId: string;
  email: string;
  name: string;
  username: string;
  phone?: string;
  phoneHash?: string;
  phoneVerified?: boolean;
  sex?: UserSex;
  address?: string;
  passwordHash?: string;
  avatarUrl?: string;
  role: UserRole;
  status: AccountStatus;
  preferences: UserPreferences;
  learningConsent: LearningConsent;
  subscriptionPlan: 'free' | 'pro' | 'enterprise';
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
  oauthProvider?: 'google' | 'local' | 'phone';
  isDemo?: boolean;
  oauthId?: string;
  tokenVersion?: number;
  mfaEnabled?: boolean;
  mfaSecret?: string;
  mfaPendingSecret?: string;
  mfaLastUsedStep?: number;
  mfaRecoveryCodeHashes?: string[];
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: string;
}

export type SafeUserProfile = Omit<
  MongoUser,
  | 'passwordHash'
  | 'phoneHash'
  | 'tokenVersion'
  | 'mfaSecret'
  | 'mfaPendingSecret'
  | 'mfaLastUsedStep'
  | 'mfaRecoveryCodeHashes'
  | 'passwordResetTokenHash'
  | 'passwordResetExpiresAt'
> & {
  hasPassword?: boolean;
};

export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';

export interface Attachment {
  id: string;
  filename: string;
  fileType: string;
  mimeType: string;
  sizeBytes: number;
  storageUrl: string;
  uploadedAt: string;
  extractedTextSnippet?: string;
}

export type ToolRiskLevel = 'low' | 'medium' | 'high';

export interface ToolCallExecution {
  id: string;
  toolName: string;
  parameters: Record<string, unknown>;
  status: 'pending' | 'requires_approval' | 'approved' | 'rejected' | 'executing' | 'completed' | 'failed';
  riskLevel?: ToolRiskLevel;
  planId?: string;
  stepIndex?: number;
  previewSummary?: string;
  result?: unknown;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

export interface MessageFeedback {
  rating: 'up' | 'down';
  reason?: 'inaccurate' | 'unhelpful' | 'out_of_character' | 'hallucination' | 'other';
  correctionText?: string;
  submittedAt: string;
}

export interface MessageSignals {
  copied?: boolean;
  copiedAt?: string;
  stopEarly?: boolean;
  userContinuedNextTurn?: boolean;
  nextTurnComplained?: boolean;
  agentStepApproved?: boolean;
  iterationCount?: number;
  replacedByMessageId?: string;
  qualityScore?: number;
  updatedAt?: string;
}

export interface FirestoreMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: MessageRole;
  content: string;
  personalityMode: PersonalityMode;
  modelUsed?: string;
  toolCalls?: ToolCallExecution[];
  attachments?: Attachment[];
  feedback?: MessageFeedback;
  signals?: MessageSignals;
  usedPrivateContext?: boolean;
  tokensPrompt?: number;
  tokensCompletion?: number;
  totalTokens?: number;
  createdAt: string;
}

export interface FirestoreConversation {
  id: string;
  userId: string;
  title: string;
  personalityMode: PersonalityMode;
  modelId: string;
  messageCount: number;
  isArchived: boolean;
  isPinned: boolean;
  tags?: string[];
  summary?: string;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface FirestoreTask {
  id: string;
  userId: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate?: string;
  subtasks?: TaskSubtask[];
  tags?: string[];
  recurring?: 'none' | 'daily' | 'weekly' | 'monthly';
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreReminder {
  id: string;
  userId: string;
  title: string;
  scheduledTime: string;
  timezone: string;
  recurring?: 'none' | 'daily' | 'weekly' | 'monthly';
  status: 'scheduled' | 'fired' | 'dismissed' | 'cancelled';
  channel: 'in_app' | 'push' | 'both';
  createdAt: string;
}

export type MemoryCategory = 'preference' | 'fact' | 'project' | 'goal' | 'instruction';

export interface FirestoreMemory {
  id: string;
  userId: string;
  key: string;
  category: MemoryCategory;
  content: string;
  summary?: string;
  status?: 'active' | 'deprecated' | 'archived';
  supersededBy?: string;
  missedCues?: number;
  lastReferencedAt?: string;
  confidence: number;
  sourceConversationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedSkillEntry {
  id: string;
  canonicalQuery: string;
  guidance: string;
  qualityScore: number;
  feedbackCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreCalendarEvent {
  id: string;
  userId: string;
  title: string;
  description?: string;
  startTime: string;
  endTime: string;
  location?: string;
  attendees?: string[];
  isAllDay?: boolean;
  hasConflict?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreEmailDraft {
  id: string;
  userId: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'sent' | 'cancelled';
  sourcePrompt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FirestoreKnowledgeDoc {
  id: string;
  userId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageUrl: string;
  chunkCount: number;
  embeddingModel: string;
  summary?: string;
  extractedKeywords?: string[];
  createdAt: string;
}

export interface FirestoreUserSkill {
  id: string;
  userId: string;
  name: string;
  desc: string;
  instruction: string;
  enabled: boolean;
  sourceUrl?: string;
  builtinKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentPlanStep {
  stepIndex: number;
  action: string;
  toolName: string;
  arguments: Record<string, unknown>;
  requiresApproval: boolean;
  riskLevel?: ToolRiskLevel;
  previewSummary?: string;
  rationale: string;
  status: 'pending' | 'approved' | 'in_progress' | 'completed' | 'failed' | 'skipped';
  result?: unknown;
  error?: string;
}

export interface AgentExecutionPlan {
  planId: string;
  userId: string;
  conversationId: string;
  goal: string;
  steps: AgentPlanStep[];
  currentStepIndex: number;
  status: 'planning' | 'waiting_approval' | 'executing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, unknown>;
    required?: string[];
  };
  requiresApproval: boolean;
  riskLevel?: ToolRiskLevel;
  category: 'system' | 'assistant' | 'productivity' | 'retrieval' | 'execution';
}

export interface ActionAuditEntry {
  id: string;
  userId: string;
  planId?: string;
  conversationId?: string;
  toolName: string;
  riskLevel: ToolRiskLevel;
  decision: 'auto_executed' | 'approved' | 'rejected' | 'blocked_mfa';
  parametersSummary: string;
  outcome: 'success' | 'failed' | 'pending_approval';
  timestamp: string;
}

export type InferenceBackend = 'ollama' | 'local_engine';

export interface ModelAdapterEntry {
  adapter_id: string;
  base_model: string;
  status: string;
  registered_at: string;
  eval_score: number;
  dataset_version: string;
  rollback_target: string | null;
}

export interface ModelRegistryState {
  active_version: string;
  models: Record<string, ModelAdapterEntry>;
  history: Array<{
    action: string;
    version?: string;
    from_version?: string;
    to_version?: string;
    timestamp: string;
  }>;
}

export interface EvalBenchmarkReport {
  timestamp?: string;
  base_model?: string;
  adapter_path?: string;
  summary?: Record<string, number>;
  cases_evaluated?: number;
  overall_score?: number;
  category_scores?: Record<string, number>;
}

export interface LearningGovernanceSummary {
  bufferStats: {
    totalExamples: number;
    sftExamples: number;
    dpoPairs: number;
    userExamples: number;
  };
  registry: ModelRegistryState;
  latestEvalReport: EvalBenchmarkReport | null;
  modelfilePreview: string;
}

export interface AIModelDescriptor {
  id: string;
  name: string;
  shortName: string;
  displayName: string;
  baseModel: string;
  icon: string;
  color: string;
  tagline: string;
  description: string;
  useCase: string;
  hardware: string;
  ramRequirement: string;
  vramRequirement: string;
  speedRating: number;
  powerRating: number;
  speedLabel: string;
  powerLabel: string;
  switchMessage: string;
  backend: InferenceBackend;
  parameters: string;
  contextLength: number;
  quantization?: string;
  isDownloaded: boolean;
  isLoaded: boolean;
  vramRequiredMB: number;
  isDefault: boolean;
  license: string;
  family: 'qwen' | 'llama' | 'gemma' | 'mistral' | 'other';
}

export interface ChatStreamChunk {
  type: 'token' | 'thought' | 'tool_call' | 'tool_result' | 'done' | 'error';
  content?: string;
  toolCall?: ToolCallExecution;
  conversationId?: string;
  messageId?: string;
  planId?: string;
  runtimeProvider?: InferenceBackend;
  fallbackActive?: boolean;
  finishReason?: 'stop' | 'length' | 'tool_calls' | 'error';
  error?: string;
}
