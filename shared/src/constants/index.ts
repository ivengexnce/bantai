import { AIModelDescriptor } from '../types';

export const APP_NAME = 'BANTAI';
export const APP_TAGLINE = 'Apna Model. Apna Dimaag. Apna AI.';
export const APP_VERSION = '1.0.0';

export const SUPPORTED_MODELS: AIModelDescriptor[] = [
  {
    id: 'lite',
    name: 'BANTAI Lite',
    shortName: 'Lite',
    displayName: 'BANTAI Lite ⚡',
    baseModel: 'qwen2.5:3b',
    icon: '⚡',
    color: '#f0b232',
    tagline: 'Fast & lightweight for everyday questions.',
    description: 'Optimized for instant replies, quick summaries, and smooth performance on 4 GB RAM laptops without a dedicated GPU.',
    useCase: 'Quick replies, mobile, low-RAM laptops',
    hardware: 'Runs anywhere (4 GB RAM / CPU)',
    ramRequirement: '4 GB',
    vramRequirement: 'None required',
    speedRating: 12,
    powerRating: 4,
    speedLabel: 'Fastest',
    powerLabel: 'Light',
    switchMessage: 'Switched to BANTAI Lite ⚡ Running fast and lightweight.',
    backend: 'ollama',
    parameters: '3B',
    contextLength: 32768,
    quantization: 'Q4_K_M',
    isDownloaded: true,
    isLoaded: true,
    vramRequiredMB: 2048,
    isDefault: false,
    license: 'Apache 2.0',
    family: 'qwen'
  },
  {
    id: 'pro',
    name: 'BANTAI Pro',
    shortName: 'Pro',
    displayName: 'BANTAI Pro 🧠',
    baseModel: 'qwen2.5:7b',
    icon: '🧠',
    color: '#10B981',
    tagline: 'Balanced intelligence for coding & deep work.',
    description: 'Default model for accurate software engineering, structured reasoning, document Q&A, and natural bilingual English/Hinglish.',
    useCase: 'Daily engineering, coding & reasoning',
    hardware: '8 GB RAM · 6 GB VRAM GPU',
    ramRequirement: '8 GB',
    vramRequirement: '6 GB',
    speedRating: 9,
    powerRating: 8,
    speedLabel: 'Fast',
    powerLabel: 'Strong',
    switchMessage: 'Switched to BANTAI Pro 🧠 Ready for deep work.',
    backend: 'ollama',
    parameters: '7B',
    contextLength: 32768,
    quantization: 'Q4_K_M',
    isDownloaded: true,
    isLoaded: true,
    vramRequiredMB: 5120,
    isDefault: true,
    license: 'Apache 2.0',
    family: 'qwen'
  }
];

export const DEFAULT_MODEL_ID = 'pro';

export function resolveModel(modelId?: string): AIModelDescriptor {
  if (!modelId) return SUPPORTED_MODELS[1];
  const normalized = modelId.toLowerCase().trim();
  if (normalized === 'chhotu' || normalized.includes('3b') || normalized.includes('lite')) {
    return SUPPORTED_MODELS[0];
  }
  if (normalized === 'bhai' || normalized.includes('7b') || normalized.includes('pro')) {
    return SUPPORTED_MODELS[1];
  }
  const found = SUPPORTED_MODELS.find(
    m => m.id === normalized ||
         m.baseModel.toLowerCase() === normalized ||
         m.shortName.toLowerCase() === normalized ||
         m.name.toLowerCase() === normalized
  );
  return found || SUPPORTED_MODELS[1];
}

export const LOCAL_EMBEDDING_MODEL = {
  id: 'BAAI/bge-small-en-v1.5',
  dimensions: 384,
  maxSequenceLength: 512,
  description: 'Fast, high-accuracy, 100% locally executed text embeddings for RAG and personal memory search.'
};

export const TOOL_NAMES = {
  CALCULATOR: 'calculator',
  DOCUMENT_READER: 'document_reader',
  FILE_SEARCH: 'file_search',
  DATABASE_RETRIEVAL: 'database_retrieval',
  RAG_RETRIEVAL: 'rag_retrieval',
  SANDBOX_CODE_EXECUTOR: 'sandbox_code_executor',
  TASK_MANAGER: 'task_manager',
  REMINDER_SCHEDULER: 'reminder_scheduler',
  CALENDAR_CONNECTOR: 'calendar_connector',
  EMAIL_CONNECTOR: 'email_connector',
  GITHUB_CONNECTOR: 'github_connector',
  NOTION_CONNECTOR: 'notion_connector',
  SLACK_CONNECTOR: 'slack_connector'
} as const;

export const DEFAULT_USER_PREFERENCES = {
  theme: 'dark' as const,
  language: 'hinglish' as const,
  defaultPersonalityMode: 'balanced' as const,
  voiceSpeed: 1.0,
  voiceGender: 'male' as const,
  soundEffectsEnabled: true,
  proactiveBriefingEnabled: true
};

export const DEFAULT_LEARNING_CONSENT = {
  personalMemoryEnabled: true,
  crossUserTrainingOptIn: false,
  consentTimestamp: null,
  policyVersion: '1.0.0-2026',
  allowAnalytics: false,
  withdrawnAt: null
};

export const TOOL_RISK_LEVELS: Record<string, 'low' | 'medium' | 'high'> = {
  [TOOL_NAMES.CALCULATOR]: 'low',
  [TOOL_NAMES.DOCUMENT_READER]: 'low',
  [TOOL_NAMES.FILE_SEARCH]: 'low',
  [TOOL_NAMES.DATABASE_RETRIEVAL]: 'low',
  [TOOL_NAMES.RAG_RETRIEVAL]: 'low',
  [TOOL_NAMES.TASK_MANAGER]: 'medium',
  [TOOL_NAMES.REMINDER_SCHEDULER]: 'medium',
  [TOOL_NAMES.CALENDAR_CONNECTOR]: 'medium',
  [TOOL_NAMES.EMAIL_CONNECTOR]: 'high',
  [TOOL_NAMES.SANDBOX_CODE_EXECUTOR]: 'high',
  [TOOL_NAMES.GITHUB_CONNECTOR]: 'high',
  [TOOL_NAMES.NOTION_CONNECTOR]: 'high',
  [TOOL_NAMES.SLACK_CONNECTOR]: 'high'
};

export const MULTILINGUAL_EMBEDDING_CONFIG = {
  id: 'hybrid-cross-script-rrf-v2',
  ollamaEmbeddingModel: 'nomic-embed-text',
  dimensions: 384,
  supportedScripts: ['Latin', 'Devanagari', 'Hinglish-Romanized']
} as const;

export const MIN_ADAPTER_PROMOTION_SCORE = 65;
