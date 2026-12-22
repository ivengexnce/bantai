export interface ModelInfo {
  id: string;
  name: string;
  shortName: string;
  displayName: string;
  baseModel: string;
  parameters: string;
  tagline: string;
  consumerLabel: string;
  description: string;
  ramRequirement: string;
  vramRequirement: string;
  hardware?: string;
  charsPerSec: number;
  roadSpeed: number;
}

export const APP_MODELS: ModelInfo[] = [
  {
    id: 'lite',
    name: 'BANTAI Lite',
    shortName: 'Lite',
    displayName: 'BANTAI Lite (3B)',
    baseModel: 'qwen2.5:3b',
    parameters: '3B',
    tagline: 'Fast & lightweight for everyday questions.',
    consumerLabel: 'Fast & Lightweight — smooth on 4 GB RAM laptops',
    description: 'Optimized for instant replies, quick summaries, and smooth performance on 4 GB RAM laptops without a dedicated GPU.',
    ramRequirement: '4 GB',
    vramRequirement: 'None',
    hardware: 'Any CPU or basic laptop',
    charsPerSec: 1600,
    roadSpeed: 6.8
  },
  {
    id: 'pro',
    name: 'BANTAI Pro',
    shortName: 'Pro',
    displayName: 'BANTAI Pro (7B - Default)',
    baseModel: 'qwen2.5:7b',
    parameters: '7B',
    tagline: 'Balanced intelligence for coding & deep work.',
    consumerLabel: 'Deep & Balanced — coding, reasoning & Hinglish',
    description: 'Default model for accurate software engineering, structured reasoning, document Q&A, and natural bilingual English/Hinglish.',
    ramRequirement: '8 GB',
    vramRequirement: '6 GB',
    hardware: 'Standard laptop GPU / 8 GB+ RAM',
    charsPerSec: 1200,
    roadSpeed: 4.5
  }
];

export function resolveModel(modelId?: string): ModelInfo {
  if (!modelId || typeof modelId !== 'string') {
    return APP_MODELS[1] || APP_MODELS[0];
  }

  const normalized = modelId.toLowerCase().trim();
  if (normalized === 'lite' || normalized === 'chhotu' || normalized.includes('3b')) {
    return APP_MODELS[0];
  }
  if (normalized === 'pro' || normalized === 'bhai' || normalized.includes('7b')) {
    return APP_MODELS[1];
  }

  const directMatch = APP_MODELS.find(m => m.id === normalized || m.shortName.toLowerCase() === normalized);
  return directMatch || APP_MODELS[1] || APP_MODELS[0];
}
