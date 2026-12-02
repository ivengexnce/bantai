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
    id: 'chhotu',
    name: 'BANTAI Chhotu',
    shortName: 'Chhotu',
    displayName: 'BANTAI Chhotu (3B)',
    baseModel: 'qwen2.5:3b',
    parameters: '3B',
    tagline: 'Light & instant replies.',
    consumerLabel: 'Quick & Light — works smoothly on everyday laptops',
    description: 'Fast, lightweight local assistant for quick lookups, summaries, and everyday chat.',
    ramRequirement: '4 GB',
    vramRequirement: 'None',
    hardware: 'Any CPU or basic laptop',
    charsPerSec: 115,
    roadSpeed: 6.8
  },
  {
    id: 'bhai',
    name: 'BANTAI Bhai',
    shortName: 'Bhai',
    displayName: 'BANTAI Bhai (7B - Default)',
    baseModel: 'qwen2.5:7b',
    parameters: '7B',
    tagline: 'Smart & balanced everyday driver.',
    consumerLabel: 'Smart & Balanced — deeper thinking for writing & coding',
    description: 'Your all-round local assistant for nuanced Hinglish/English conversations, planning, and code.',
    ramRequirement: '8 GB',
    vramRequirement: '6 GB',
    hardware: 'Standard laptop GPU / 8 GB+ RAM',
    charsPerSec: 78,
    roadSpeed: 4.5
  }
];

export function resolveModel(modelId?: string): ModelInfo {
  if (!modelId || typeof modelId !== 'string') {
    return APP_MODELS[1] || APP_MODELS[0];
  }

  const normalized = modelId.toLowerCase().trim();

  const directMatch = APP_MODELS.find(m => m.id === normalized);
  if (directMatch) return directMatch;

  const shortMatch = APP_MODELS.find(m => normalized.includes(m.shortName.toLowerCase()));
  if (shortMatch) return shortMatch;

  if (normalized.includes('3b') || normalized.includes('chhotu')) return APP_MODELS[0];

  return APP_MODELS[1] || APP_MODELS[0];
}
