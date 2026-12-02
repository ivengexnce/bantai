import { FirestoreMemory, MemoryCategory } from '@bantai/shared';
import { firebaseFirestoreService } from '../database/firebase.service';
import { mongoUserService } from '../database/mongo.service';
import crypto from 'crypto';

const MEMORY_STOPWORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'on', 'and', 'or', 'to', 'for', 'with', 'a', 'an',
  'i', 'my', 'me', 'prefer', 'preference', 'project', 'goal', 'building', 'working',
  'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'mein', 'me', 'aur', 'mera', 'meri', 'mere'
]);

function tokenizeMemory(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .match(/[a-z0-9\u0900-\u097f_+#.-]{2,}/g) || [];
  return new Set(tokens.filter(t => !MEMORY_STOPWORDS.has(t)));
}

function summarizeMemory(content: string, maxChars = 140): string {
  const singleLine = content.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxChars) return singleLine;
  return `${singleLine.slice(0, maxChars - 3).trim()}...`;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
}

/**
 * BANTAI Personal Memory Engine
 *
 * Manages user-isolated memories with:
 * - Strict consent checks (`personalMemoryEnabled`)
 * - Contradiction / update tombstoning (`deprecated` + `supersededBy`)
 * - Query-gated Progressive Hydration under a strict prompt token budget
 */
export class PersonalMemoryService {
  /**
   * Check if user has personal memory enabled in their settings
   */
  async isMemoryEnabled(userId: string): Promise<boolean> {
    const user = await mongoUserService.findById(userId);
    return user?.learningConsent?.personalMemoryEnabled ?? true;
  }

  /**
   * Extract potential facts/preferences from message content,
   * deprecating superseded entries in the same category when overlapping topics update.
   */
  async extractAndStoreMemories(
    userId: string,
    messageContent: string,
    conversationId: string
  ): Promise<FirestoreMemory[]> {
    if (!(await this.isMemoryEnabled(userId))) {
      return [];
    }

    const createdMemories: FirestoreMemory[] = [];
    const lower = messageContent.toLowerCase();
    const candidates: Array<{ category: MemoryCategory; keyPrefix: string; confidence: number }> = [];

    if (lower.includes('i prefer') || lower.includes('my preference is')) {
      candidates.push({ category: 'preference', keyPrefix: 'pref', confidence: 0.9 });
    }
    if (lower.includes('i am working on') || lower.includes('my project is') || lower.includes('my goal is')) {
      candidates.push({ category: 'project', keyPrefix: 'project', confidence: 0.95 });
    }
    if (candidates.length === 0) return createdMemories;

    const existing = await firebaseFirestoreService.getMemories(userId);
    const activeExisting = existing.filter(m => !m.status || m.status === 'active');
    const newTokens = tokenizeMemory(messageContent);
    const now = new Date().toISOString();

    for (const cand of candidates) {
      const id = crypto.randomUUID();
      const mem: FirestoreMemory = {
        id,
        userId,
        key: `${cand.keyPrefix}_${Date.now()}`,
        category: cand.category,
        content: messageContent,
        summary: summarizeMemory(messageContent),
        status: 'active',
        confidence: cand.confidence,
        lastReferencedAt: now,
        sourceConversationId: conversationId,
        createdAt: now,
        updatedAt: now
      };
      await firebaseFirestoreService.createMemory(mem);
      createdMemories.push(mem);

      // Tombstone superseded active memories in the same category with high topic overlap
      for (const prev of activeExisting) {
        if (prev.category !== cand.category) continue;
        const sim = jaccardSimilarity(newTokens, tokenizeMemory(prev.content));
        if (sim >= 0.45) {
          await firebaseFirestoreService.updateMemory(userId, prev.id, {
            status: 'deprecated',
            supersededBy: id,
            confidence: Number((prev.confidence * 0.7).toFixed(2))
          });
        }
      }
    }

    return createdMemories;
  }

  /**
   * Retrieve active memories using Progressive Hydration:
   * ranks active memories by query relevance * confidence * recency and caps output
   * strictly within `maxChars` (~275 tokens) to prevent 3B/7B prompt bloat.
   */
  async getFormattedMemoryContext(
    userId: string,
    query?: string,
    maxChars = 1100
  ): Promise<string> {
    if (!(await this.isMemoryEnabled(userId))) {
      return '';
    }

    const memories = (await firebaseFirestoreService.getMemories(userId)).filter(
      m => (!m.status || m.status === 'active') && m.confidence >= 0.25
    );
    if (memories.length === 0) return '';

    const queryTokens = query ? tokenizeMemory(query) : new Set<string>();
    const nowMs = Date.now();

    const scored = memories.map(m => {
      const memTokens = tokenizeMemory(m.summary || m.content);
      let overlap = 0;
      if (queryTokens.size > 0) {
        for (const qt of queryTokens) {
          if (memTokens.has(qt)) overlap++;
        }
      }
      const relevance = queryTokens.size > 0 ? (overlap / queryTokens.size) + 0.15 : 0.5;
      const ageDays = Math.max(0, (nowMs - new Date(m.updatedAt || m.createdAt).getTime()) / 86_400_000);
      const recencyBoost = 1 + 0.4 * Math.exp(-0.15 * ageDays);
      const decayPenalty = Math.pow(0.95, m.missedCues || 0);
      const score = relevance * (m.confidence || 0.8) * decayPenalty * recencyBoost;
      return { m, score };
    });

    scored.sort((a, b) => b.score - a.score);

    const lines: string[] = [];
    let usedChars = 0;
    for (const { m } of scored.slice(0, 6)) {
      const text = m.summary || summarizeMemory(m.content, 160);
      const line = `- [${m.category.toUpperCase()}] ${text}`;
      if (usedChars + line.length > maxChars && lines.length > 0) break;
      lines.push(line);
      usedChars += line.length + 1;
    }

    if (lines.length === 0) return '';
    return `USER PERSONAL MEMORY (Isolated to current user, summary tier):\n${lines.join('\n')}`;
  }

  /**
   * Add explicit memory item
   */
  async addMemory(
    userId: string,
    key: string,
    category: MemoryCategory,
    content: string,
    confidence: number = 1.0
  ): Promise<FirestoreMemory> {
    const now = new Date().toISOString();
    const mem: FirestoreMemory = {
      id: crypto.randomUUID(),
      userId,
      key,
      category,
      content,
      summary: summarizeMemory(content),
      status: 'active',
      confidence,
      lastReferencedAt: now,
      createdAt: now,
      updatedAt: now
    };
    return await firebaseFirestoreService.createMemory(mem);
  }

  /**
   * Update memory item
   */
  async updateMemory(
    userId: string,
    memoryId: string,
    updates: Partial<FirestoreMemory>
  ): Promise<FirestoreMemory> {
    const enriched: Partial<FirestoreMemory> = updates.content && !updates.summary
      ? { ...updates, summary: summarizeMemory(updates.content) }
      : updates;
    return await firebaseFirestoreService.updateMemory(userId, memoryId, enriched);
  }

  /**
   * Delete memory item
   */
  async deleteMemory(userId: string, memoryId: string): Promise<boolean> {
    return await firebaseFirestoreService.deleteMemory(userId, memoryId);
  }

  /**
   * Clear all memories for user
   */
  async clearAll(userId: string): Promise<number> {
    return await firebaseFirestoreService.clearAllMemories(userId);
  }
}

export const personalMemoryService = new PersonalMemoryService();
