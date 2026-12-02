import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { SharedSkillEntry } from '@bantai/shared';
import { config } from '../../config/env';
import { writeJsonAtomic } from '../../utils/atomic_fs';
import { stateStore } from '../state/state_store.service';
import { ragService } from '../rag/rag.service';
import { learningService } from './learning.service';

const PERSONAL_OR_SENSITIVE_QUERY_RE =
  /\b(my name|mera naam|who am i|my password|my email|my phone|my address|my salary|aadhaar|pan card|my memory|meri memory|kya yaad hai|local\s+file|c:\\users\\|\/users\/|\/home\/)\b/i;

const PRIVATE_CONTEXT_LEAK_RE =
  /(USER PERSONAL MEMORY|RELEVANT KNOWLEDGE BASE PASSAGES|USER DISPLAY NAME|SHARED COLLECTIVE GUIDANCE|mongodb(?:\+srv)?:\/\/|postgres(?:ql)?:\/\/|redis:\/\/)/i;

const GREETING_PREFIX_RE = /^(?:namaste|hello|hi|hey)\s+[^,!.\n]{1,32}[,!.]\s*/i;

const CACHE_KEY_PREFIX = 'collective_skill:q:';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour Redis + disk L1 cache

function normalizeQueryKey(query: string): string {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hashNormalizedQuery(normalized: string): string {
  return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 24);
}

/**
 * Privacy-Safe Collective Skill Engine
 *
 * Allows verified, generalized problem-solving patterns contributed by opted-in users
 * (via positive feedback or corrections) to benefit all users without exposing raw prompts,
 * user IDs, personal memories, private documents, or sensitive details.
 */
export class CollectiveSkillService {
  private skillsFile: string;
  private skills: Map<string, SharedSkillEntry> = new Map();

  constructor(baseDir: string = process.env.DATA_DIR || config.dataDir) {
    const resolved = path.resolve(baseDir);
    this.skillsFile = path.join(resolved, 'collective_skills.json');
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.skillsFile)) return;
      const list = JSON.parse(fs.readFileSync(this.skillsFile, 'utf8')) as SharedSkillEntry[];
      for (const item of list) {
        if (item?.id && item.canonicalQuery && item.guidance) {
          this.skills.set(item.id, item);
          ragService.upsertSystemSkillChunk(
            item.id,
            `Query Pattern: ${item.canonicalQuery}\nVerified Guidance: ${item.guidance}`,
            `skill:${item.id}`
          );
        }
      }
    } catch {
      this.skills.clear();
    }
  }

  private persist(): void {
    writeJsonAtomic(this.skillsFile, Array.from(this.skills.values()));
  }

  /**
   * Sanitizes and de-personalizes text before allowing it into the shared collective pool.
   * Returns null if the content is personal, low-signal, or contains private system markers.
   */
  public sanitizeForCollectivePool(
    userQuery: string,
    candidateAnswer: string
  ): { canonicalQuery: string; guidance: string } | null {
    const trimmedQ = userQuery.trim();
    const trimmedA = candidateAnswer.trim();

    if (trimmedQ.length < 8 || trimmedA.length < 24) {
      return null;
    }
    if (PERSONAL_OR_SENSITIVE_QUERY_RE.test(trimmedQ)) {
      return null;
    }
    if (PRIVATE_CONTEXT_LEAK_RE.test(trimmedQ) || PRIVATE_CONTEXT_LEAK_RE.test(trimmedA)) {
      return null;
    }

    const qScrubbed = learningService.scrubPII(trimmedQ);
    const aScrubbed = learningService.scrubPII(trimmedA);

    // Strip any greeting addressed to a specific user name ("Namaste Rahul! ...")
    const depersonalizedAnswer = aScrubbed.cleanText.replace(GREETING_PREFIX_RE, '').trim();
    if (depersonalizedAnswer.length < 24) {
      return null;
    }

    // Reject if personal identity disclosure phrases survived into the answer
    if (/\b(your (?:registered )?(?:display )?name is|aapka naam)\b/i.test(depersonalizedAnswer)) {
      return null;
    }

    return {
      canonicalQuery: qScrubbed.cleanText.slice(0, 260),
      guidance: depersonalizedAnswer.slice(0, 750)
    };
  }

  /**
   * Publishes an anonymized, generalized skill entry from explicit opted-in feedback.
   * Never records userId, conversationId, or private memory/document attributions.
   */
  async publishFromFeedback(params: {
    userId: string;
    userQuery: string;
    assistantResponse: string;
    rating: 'up' | 'down';
    correction?: string;
    usedPrivateContext?: boolean;
  }): Promise<SharedSkillEntry | null> {
    if (params.usedPrivateContext) {
      return null; // Never generalize responses grounded in private user notes or private docs
    }

    const consent = await learningService.canIngestForTraining(params.userId);
    if (!consent.allowed) {
      return null;
    }

    const hasCorrection = Boolean(params.correction && params.correction.trim().length >= 24);
    if (params.rating === 'down' && !hasCorrection) {
      return null;
    }

    const bestAnswer = hasCorrection ? params.correction!.trim() : params.assistantResponse;
    const sanitized = this.sanitizeForCollectivePool(params.userQuery, bestAnswer);
    if (!sanitized) {
      return null;
    }

    const normalized = normalizeQueryKey(sanitized.canonicalQuery);
    if (!normalized) return null;

    const skillId = hashNormalizedQuery(normalized);
    const now = new Date().toISOString();
    const existing = this.skills.get(skillId);
    const incomingScore = hasCorrection ? 0.96 : 0.9;

    const entry: SharedSkillEntry = existing
      ? {
          ...existing,
          guidance: incomingScore >= existing.qualityScore ? sanitized.guidance : existing.guidance,
          qualityScore: Math.max(existing.qualityScore, incomingScore),
          feedbackCount: existing.feedbackCount + 1,
          updatedAt: now
        }
      : {
          id: skillId,
          canonicalQuery: sanitized.canonicalQuery,
          guidance: sanitized.guidance,
          qualityScore: incomingScore,
          feedbackCount: 1,
          createdAt: now,
          updatedAt: now
        };

    this.skills.set(skillId, entry);
    this.persist();

    ragService.upsertSystemSkillChunk(
      entry.id,
      `Query Pattern: ${entry.canonicalQuery}\nVerified Guidance: ${entry.guidance}`,
      `skill:${entry.id}`
    );

    await stateStore.set(
      `${CACHE_KEY_PREFIX}${skillId}`,
      { canonicalQuery: entry.canonicalQuery, guidance: entry.guidance },
      CACHE_TTL_MS
    );

    return entry;
  }

  /**
   * Retrieves anonymized collective guidance matching the caller's query.
   * Uses Redis-backed exact L1 cache first, then isolated system RAG retrieval.
   */
  async findRelevantGuidance(query: string, topK = 2, maxChars = 700): Promise<string> {
    if (this.skills.size === 0) return '';
    const normalized = normalizeQueryKey(query);
    if (!normalized || PERSONAL_OR_SENSITIVE_QUERY_RE.test(query)) {
      return '';
    }

    const queryHash = hashNormalizedQuery(normalized);
    const cached = await stateStore.get<{ canonicalQuery: string; guidance: string }>(
      `${CACHE_KEY_PREFIX}${queryHash}`
    );
    if (cached?.guidance) {
      return `COLLECTIVE VERIFIED GUIDANCE (Anonymized, zero user identity):\n- ${cached.guidance.slice(0, maxChars)}`;
    }

    const hits = await ragService.searchCollectiveSkills(query, topK);
    const strongHits = hits.filter(h => h.score >= 0.28);
    if (strongHits.length === 0) return '';

    const lines: string[] = [];
    let used = 0;
    for (const hit of strongHits) {
      const snippet = hit.text.slice(0, Math.max(120, maxChars - used));
      if (!snippet) break;
      lines.push(`- ${snippet}`);
      used += snippet.length;
      if (used >= maxChars) break;
    }

    if (lines.length === 0) return '';
    return `COLLECTIVE VERIFIED GUIDANCE (Anonymized, zero user identity):\n${lines.join('\n')}`;
  }

  public countSkills(): number {
    return this.skills.size;
  }
}

export const collectiveSkillService = new CollectiveSkillService();
