import { FirestoreMemory, MemoryCategory } from '@bantai/shared';
import { firebaseFirestoreService } from '../database/firebase.service';
import { mongoUserService } from '../database/mongo.service';
import { ragService } from '../rag/rag.service';
import crypto from 'crypto';

const MEMORY_STOPWORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'on', 'and', 'or', 'to', 'for', 'with', 'a', 'an',
  'i', 'my', 'me', 'prefer', 'preference', 'project', 'goal', 'building', 'working',
  'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'mein', 'me', 'aur', 'mera', 'meri', 'mere',
  'yaad', 'rakhna', 'rakh', 'mujhe', 'ab', 'se'
]);

const TOPIC_SLOT_PATTERNS: Array<{ slot: string; regex: RegExp }> = [
  { slot: 'database', regex: /\b(mongo|mongodb|postgres|postgresql|mysql|sqlite|redis|firestore|dynamodb)\b/i },
  { slot: 'framework', regex: /\b(next\.?js|react|vue|angular|express|fastify|nestjs|django|flask|expo)\b/i },
  { slot: 'language', regex: /\b(typescript|javascript|python|rust|go|golang|java|hinglish|hindi|english)\b/i },
  { slot: 'model', regex: /\b(qwen|llama|mistral|ollama|vllm|chhotu|bhai)\b/i },
  { slot: 'deploy', regex: /\b(docker|kubernetes|k8s|vercel|railway|aws|gcp|port\s+\d+)\b/i }
];

const SUBCOMPONENT_QUALIFIERS = ['backend', 'frontend', 'mobile', 'web', 'cli', 'training', 'worker', 'api'];

const REPLACEMENT_CUE_RE = /\b(instead of|rather than|switched (?:from|to)|migrated to|ke bajay|ke badle|ab se|nahi)\b/i;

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

function cosineSim(a: number[], b: number[]): number {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

function extractSlots(text: string): Set<string> {
  const slots = new Set<string>();
  for (const item of TOPIC_SLOT_PATTERNS) {
    if (item.regex.test(text)) slots.add(item.slot);
  }
  return slots;
}

function extractComponentQualifiers(text: string): Set<string> {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const q of SUBCOMPONENT_QUALIFIERS) {
    if (new RegExp(`\\b${q}\\b`, 'i').test(lower)) found.add(q);
  }
  return found;
}

/**
 * BANTAI Personal Memory Engine
 *
 * Manages user-isolated memories with:
 * - Bilingual English + Hinglish extraction
 * - Slot-aware contradiction & update tombstoning (`deprecated` + `supersededBy`)
 * - Cross-script semantic/lexical Progressive Hydration under a strict token budget
 * - Cue-dependent decay (`missedCues` -> auto-archive below 0.25)
 */
export class PersonalMemoryService {
  private lastSurfacedByUser = new Map<string, string[]>();

  async isMemoryEnabled(userId: string): Promise<boolean> {
    const user = await mongoUserService.findById(userId);
    return user?.learningConsent?.personalMemoryEnabled ?? true;
  }

  /**
   * Determines whether `newContent` genuinely contradicts or updates `prevContent`
   * (e.g., same entity slot like database/framework, or explicit replacement phrase)
   * without falsely deprecating distinct subcomponents (e.g., backend vs mobile app).
   */
  public isContradictingOrSuperseding(prevContent: string, newContent: string): boolean {
    const prevComp = extractComponentQualifiers(prevContent);
    const nextComp = extractComponentQualifiers(newContent);
    if (prevComp.size > 0 && nextComp.size > 0) {
      let sharesComponent = false;
      for (const c of nextComp) {
        if (prevComp.has(c)) sharesComponent = true;
      }
      if (!sharesComponent) return false;
    }

    if (REPLACEMENT_CUE_RE.test(newContent)) {
      const prevSlots = extractSlots(prevContent);
      const nextSlots = extractSlots(newContent);
      for (const s of nextSlots) {
        if (prevSlots.has(s)) return true;
      }
    }

    const prevSlots = extractSlots(prevContent);
    const nextSlots = extractSlots(newContent);
    if (prevSlots.size > 0 && nextSlots.size > 0) {
      for (const s of nextSlots) {
        if (prevSlots.has(s) && prevContent.toLowerCase() !== newContent.toLowerCase()) {
          return true;
        }
      }
    }

    return jaccardSimilarity(tokenizeMemory(prevContent), tokenizeMemory(newContent)) >= 0.65;
  }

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

    if (
      lower.includes('i prefer') ||
      lower.includes('my preference is') ||
      /\b(mujhe\s+pasand|prefer\s+karta|instead\s+of|ke\s+bajay|ke\s+badle)\b/i.test(lower)
    ) {
      candidates.push({ category: 'preference', keyPrefix: 'pref', confidence: 0.9 });
    }
    if (
      lower.includes('i am working on') ||
      lower.includes('my project is') ||
      lower.includes('my goal is') ||
      /\b(mera\s+project|meri\s+app|mera\s+goal|ab\s+se\s+hum|switched\s+to|migrated\s+to)\b/i.test(lower)
    ) {
      candidates.push({
        category: /\bgoal\b/i.test(lower) ? 'goal' : 'project',
        keyPrefix: 'project',
        confidence: 0.95
      });
    }
    if (/\b(yaad\s+rakh(?:na)?|always\s+remember|never\s+use)\b/i.test(lower)) {
      candidates.push({ category: 'instruction', keyPrefix: 'instr', confidence: 0.95 });
    }

    if (candidates.length === 0) return createdMemories;

    const existing = await firebaseFirestoreService.getMemories(userId);
    const activeExisting = existing.filter(m => !m.status || m.status === 'active');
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
        missedCues: 0,
        confidence: cand.confidence,
        lastReferencedAt: now,
        sourceConversationId: conversationId,
        createdAt: now,
        updatedAt: now
      };
      await firebaseFirestoreService.createMemory(mem);
      createdMemories.push(mem);

      for (const prev of activeExisting) {
        if (prev.category !== cand.category) continue;
        if (this.isContradictingOrSuperseding(prev.content, messageContent)) {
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
   * Computes MSG-inspired effective confidence: C_base * lambda^(missedCues)
   */
  public computeEffectiveConfidence(mem: FirestoreMemory): number {
    const base = typeof mem.confidence === 'number' ? mem.confidence : 0.8;
    const misses = Math.max(0, mem.missedCues || 0);
    return base * Math.pow(0.95, misses);
  }

  /**
   * Progressive Hydration + Cue-Dependent Feedback Loop:
   * - Filters active memories above archival threshold (>= 0.25)
   * - Scores via cross-script token overlap + 384-dim cosine similarity * effectiveConfidence * recency
   * - Updates `missedCues` on previously surfaced memories that were ignored vs reinforced
   */
  async getFormattedMemoryContext(
    userId: string,
    query?: string,
    maxChars = 1100
  ): Promise<string> {
    if (!(await this.isMemoryEnabled(userId))) {
      return '';
    }

    const allMemories = await firebaseFirestoreService.getMemories(userId);
    const activeMemories = allMemories.filter(
      m => (!m.status || m.status === 'active') && this.computeEffectiveConfidence(m) >= 0.25
    );
    if (activeMemories.length === 0) return '';

    const queryCrossTokens = query ? new Set(ragService.tokenizeCrossScript(query)) : new Set<string>();
    const queryVec = query ? ragService.computeEmbedding(query) : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const scored = activeMemories.map(m => {
      const text = m.summary || m.content;
      const memTokens = new Set(ragService.tokenizeCrossScript(text));
      let overlap = 0;
      if (queryCrossTokens.size > 0) {
        for (const qt of queryCrossTokens) {
          if (memTokens.has(qt)) overlap++;
        }
      }
      const lexicalRatio = queryCrossTokens.size > 0 ? overlap / queryCrossTokens.size : 0;
      const cos = queryVec ? Math.max(0, cosineSim(queryVec, ragService.computeEmbedding(text))) : 0;
      const relevance = query ? (0.55 * lexicalRatio + 0.45 * cos + 0.12) : 0.5;
      const ageDays = Math.max(0, (nowMs - new Date(m.updatedAt || m.createdAt).getTime()) / 86_400_000);
      const recencyBoost = 1 + 0.4 * Math.exp(-0.15 * ageDays);
      const effectiveConf = this.computeEffectiveConfidence(m);
      const score = relevance * effectiveConf * recencyBoost;
      return { m, score, lexicalRatio, cos };
    });

    scored.sort((a, b) => b.score - a.score);

    // Update cue-dependent forgetting state on previously surfaced memories when a query is present
    if (query) {
      const prevSurfaced = new Set(this.lastSurfacedByUser.get(userId) || []);
      const scoreById = new Map(scored.map(s => [s.m.id, s]));
      for (const prevId of prevSurfaced) {
        const item = scoreById.get(prevId);
        if (!item) continue;
        const isRelevantHit = item.lexicalRatio >= 0.25 || item.cos >= 0.28;
        if (isRelevantHit) {
          if ((item.m.missedCues || 0) > 0) {
            await firebaseFirestoreService.updateMemory(userId, prevId, {
              missedCues: 0,
              lastReferencedAt: nowIso
            }).catch(() => {});
          }
        } else {
          const nextMisses = (item.m.missedCues || 0) + 1;
          const nextEffective = (item.m.confidence ?? 0.8) * Math.pow(0.95, nextMisses);
          await firebaseFirestoreService.updateMemory(userId, prevId, {
            missedCues: nextMisses,
            ...(nextEffective < 0.25 ? { status: 'archived' as const } : {})
          }).catch(() => {});
        }
      }
    }

    const lines: string[] = [];
    const surfacedIds: string[] = [];
    let usedChars = 0;
    for (const { m } of scored.slice(0, 6)) {
      const text = m.summary || summarizeMemory(m.content, 160);
      const line = `- [${m.category.toUpperCase()}] ${text}`;
      if (usedChars + line.length > maxChars && lines.length > 0) break;
      lines.push(line);
      surfacedIds.push(m.id);
      usedChars += line.length + 1;
    }

    if (query) {
      this.lastSurfacedByUser.set(userId, surfacedIds);
    }

    if (lines.length === 0) return '';
    return `USER PERSONAL MEMORY (Isolated to current user, summary tier):\n${lines.join('\n')}`;
  }

  /**
   * Tier-2/3 on-demand hydration helper for agent tools: returns full memory records
   * filtered to active entries (unless `includeDeprecated` is explicitly true).
   */
  async expandMemories(
    userId: string,
    opts?: { query?: string; memoryId?: string; includeDeprecated?: boolean; limit?: number }
  ): Promise<FirestoreMemory[]> {
    const all = await firebaseFirestoreService.getMemories(userId);
    const pool = opts?.includeDeprecated
      ? all
      : all.filter(m => !m.status || m.status === 'active');

    if (opts?.memoryId) {
      return pool.filter(m => m.id === opts.memoryId);
    }

    if (!opts?.query || !opts.query.trim()) {
      return pool.slice(0, opts?.limit ?? 10);
    }

    const qVec = ragService.computeEmbedding(opts.query);
    const qTokens = new Set(ragService.tokenizeCrossScript(opts.query));
    return pool
      .map(m => {
        const memTokens = new Set(ragService.tokenizeCrossScript(m.content));
        let overlap = 0;
        for (const t of qTokens) if (memTokens.has(t)) overlap++;
        const lex = qTokens.size > 0 ? overlap / qTokens.size : 0;
        const cos = Math.max(0, cosineSim(qVec, ragService.computeEmbedding(m.content)));
        return { m, score: 0.55 * lex + 0.45 * cos };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, opts?.limit ?? 5)
      .map(item => item.m);
  }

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
      missedCues: 0,
      confidence,
      lastReferencedAt: now,
      createdAt: now,
      updatedAt: now
    };
    return await firebaseFirestoreService.createMemory(mem);
  }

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

  async deleteMemory(userId: string, memoryId: string): Promise<boolean> {
    return await firebaseFirestoreService.deleteMemory(userId, memoryId);
  }

  async clearAll(userId: string): Promise<number> {
    this.lastSurfacedByUser.delete(userId);
    return await firebaseFirestoreService.clearAllMemories(userId);
  }
}

export const personalMemoryService = new PersonalMemoryService();
