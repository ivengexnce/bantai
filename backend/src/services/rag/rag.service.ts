import { FirestoreKnowledgeDoc, MULTILINGUAL_EMBEDDING_CONFIG } from '@bantai/shared';
import fs from 'fs';
import path from 'path';
import { config } from '../../config/env';
import { writeTextAtomic } from '../../utils/atomic_fs';

export const SHARED_SKILL_PARTITION = '__bantai_collective_skills__';

interface VectorChunk {
  id: string;
  userId: string;
  documentId: string;
  filename: string;
  text: string;
  embedding: number[];
  tokens?: string[];
  crossScriptTokens?: string[];
}

const STOPWORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'on', 'and', 'or', 'to', 'for', 'with', 'a', 'an', 'by', 'be', 'it', 'as', 'that', 'this',
  'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'me', 'mein', 'se', 'par', 'aur', 'ya', 'kya', 'ye', 'woh', 'tha', 'thi', 'thee',
  'है', 'हैं', 'का', 'की', 'के', 'को', 'में', 'से', 'पर', 'और', 'या', 'क्या', 'यह', 'वह'
]);

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'क़': 'q', 'ख़': 'kh',
  'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f'
};

const DEVANAGARI_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u',
  'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': ''
};

const BILINGUAL_CANONICAL_MAP: Record<string, string> = {
  kiraya: 'rent', rent: 'rent', bhada: 'rent',
  khata: 'account', account: 'account', hisab: 'account', invoice: 'invoice', bill: 'invoice', raseed: 'invoice',
  paisa: 'money', paise: 'money', rupay: 'money', budget: 'budget', kharch: 'expense', expense: 'expense', cost: 'expense',
  kaam: 'task', task: 'task', karya: 'task',
  samay: 'time', time: 'time', waqt: 'time', tarikh: 'date', date: 'date',
  baithak: 'meeting', meeting: 'meeting',
  dastavez: 'document', document: 'document', kagaz: 'document', agreement: 'agreement', contract: 'agreement',
  suraksha: 'security', security: 'security',
  jaankari: 'info', jankari: 'info', summary: 'summary', saransh: 'summary',
  ghar: 'home', makaan: 'home', home: 'home'
};

function transliterateDevanagariToLatin(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (DEVANAGARI_CONSONANTS[ch] !== undefined) {
      out += DEVANAGARI_CONSONANTS[ch];
      const next = input[i + 1];
      if (next && DEVANAGARI_VOWELS[next] === undefined && (DEVANAGARI_CONSONANTS[next] !== undefined || next === ' ')) {
        out += 'a';
      }
    } else if (DEVANAGARI_VOWELS[ch] !== undefined) {
      out += DEVANAGARI_VOWELS[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

function foldHinglishPhonetics(token: string): string {
  const latinized = /[\u0900-\u097f]/.test(token) ? transliterateDevanagariToLatin(token) : token;
  const lowered = latinized.toLowerCase();
  const mappedDirect = BILINGUAL_CANONICAL_MAP[lowered];
  if (mappedDirect) return mappedDirect;

  const folded = lowered
    .replace(/aa+/g, 'a')
    .replace(/(ee|ii)+/g, 'i')
    .replace(/(oo|uu)+/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/w/g, 'v')
    .replace(/(kh|gh|bh|dh|th|ch|sh|zh)/g, m => m[0])
    .replace(/([a-z])\1+/g, '$1');

  return BILINGUAL_CANONICAL_MAP[folded] || folded;
}

/**
 * Sovereign Cross-Script Hybrid RAG Vector & BM25 Retrieval Service
 * Strict user-partitioned document chunking, persistence, cross-script Hinglish/Devanagari
 * canonicalization, and Reciprocal Rank Fusion (BM25 + canonical + cosine) scoring.
 */
export class RagService {
  private vectorStorePath: string;
  private chunks: VectorChunk[] = [];
  private readonly dimension = MULTILINGUAL_EMBEDDING_CONFIG.dimensions;
  private persistChain: Promise<void> = Promise.resolve();

  constructor(baseDir: string = process.env.DATA_DIR || config.dataDir) {
    const resolvedDir = path.resolve(baseDir);
    if (!fs.existsSync(resolvedDir)) {
      fs.mkdirSync(resolvedDir, { recursive: true, mode: 0o700 });
    }
    this.vectorStorePath = path.join(resolvedDir, 'rag_vectors.json');
    this.loadVectors();
  }

  private loadVectors() {
    try {
      if (fs.existsSync(this.vectorStorePath)) {
        const raw = fs.readFileSync(this.vectorStorePath, 'utf8');
        const loaded = JSON.parse(raw) as VectorChunk[];
        this.chunks = loaded.map(c => ({
          ...c,
          embedding: Array.isArray(c.embedding) && c.embedding.length === this.dimension
            ? c.embedding
            : this.computeEmbedding(c.text),
          tokens: c.tokens && c.tokens.length > 0 ? c.tokens : this.tokenize(c.text),
          crossScriptTokens: c.crossScriptTokens && c.crossScriptTokens.length > 0
            ? c.crossScriptTokens
            : this.tokenizeCrossScript(c.text)
        }));
      }
    } catch {
      console.warn('[RagService] Could not parse stored vectors, initializing empty.');
      this.chunks = [];
    }
  }

  private persistVectors() {
    try {
      writeTextAtomic(this.vectorStorePath, JSON.stringify(this.chunks));
    } catch (err) {
      console.error('[RagService] Save error:', err);
    }
    this.persistChain = this.persistChain.then(() => undefined).catch(() => undefined);
  }

  private tokenize(text: string): string[] {
    return (text.toLowerCase().match(/[a-z0-9\u0900-\u097f_+#.-]{2,}/g) || [])
      .map(t => t.replace(/^[.-]+|[.-]+$/g, ''))
      .filter(t => t.length >= 2 && !STOPWORDS.has(t));
  }

  public tokenizeCrossScript(text: string): string[] {
    const rawTokens = this.tokenize(text);
    const expanded = new Set<string>();
    for (const tok of rawTokens) {
      expanded.add(tok);
      const canonical = foldHinglishPhonetics(tok);
      if (canonical && canonical.length >= 2) {
        expanded.add(canonical);
      }
    }
    return Array.from(expanded);
  }

  /**
   * Hash-projected 384-dim bilingual embedding (English + Devanagari + Hinglish canonical stems + char 3-grams)
   */
  public computeEmbedding(text: string): number[] {
    const vec = new Array(this.dimension).fill(0);
    const words = this.tokenizeCrossScript(text);

    for (const word of words) {
      let hash = 5381;
      for (let i = 0; i < word.length; i++) {
        hash = ((hash << 5) + hash) + word.charCodeAt(i);
      }
      const idx = Math.abs(hash) % this.dimension;
      vec[idx] += 1.0;

      for (let i = 0; i <= word.length - 3; i++) {
        const trigram = word.slice(i, i + 3);
        let tHash = 5381;
        for (let j = 0; j < 3; j++) {
          tHash = ((tHash << 5) + tHash) + trigram.charCodeAt(j);
        }
        const tIdx = Math.abs(tHash) % this.dimension;
        vec[tIdx] += 0.35;
      }
    }

    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
    if (norm > 0) {
      for (let i = 0; i < vec.length; i++) {
        vec[i] = vec[i] / norm;
      }
    }
    return vec;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dot = 0;
    const len = Math.min(a.length, b.length);
    for (let i = 0; i < len; i++) {
      dot += a[i] * b[i];
    }
    return dot;
  }

  /**
   * Chunk text recursively with overlap preserving contextual boundaries
   */
  public chunkText(text: string, chunkSize = 550, overlap = 100): string[] {
    const cleanText = text.replace(/\r\n/g, '\n').trim();
    if (!cleanText) return [];
    if (cleanText.length <= chunkSize) return [cleanText];

    const result: string[] = [];
    let start = 0;
    while (start < cleanText.length) {
      let end = Math.min(start + chunkSize, cleanText.length);
      if (end < cleanText.length) {
        const lastPeriod = cleanText.lastIndexOf('.', end);
        const lastNewline = cleanText.lastIndexOf('\n', end);
        const splitPoint = Math.max(lastPeriod, lastNewline);
        if (splitPoint > start + chunkSize * 0.45) {
          end = splitPoint + 1;
        }
      }
      const slice = cleanText.slice(start, end).trim();
      if (slice) result.push(slice);
      if (end >= cleanText.length) break;
      start = Math.max(start + 1, end - overlap);
    }
    return result;
  }

  /**
   * Ingest and index a document cleanly isolated to `userId`
   */
  async ingestDocument(
    userId: string,
    doc: FirestoreKnowledgeDoc,
    rawText: string
  ): Promise<number> {
    const textChunks = this.chunkText(rawText);
    const created: VectorChunk[] = textChunks.map((t, idx) => ({
      id: `${doc.id}_chunk_${idx}`,
      userId,
      documentId: doc.id,
      filename: doc.originalName,
      text: t,
      embedding: this.computeEmbedding(t),
      tokens: this.tokenize(t),
      crossScriptTokens: this.tokenizeCrossScript(t)
    }));

    this.chunks.push(...created);
    this.persistVectors();
    return created.length;
  }

  /**
   * Remove all indexed chunks for a specific user (called on account wipe / GDPR erase)
   */
  public purgeUserVectors(userId: string): number {
    const before = this.chunks.length;
    this.chunks = this.chunks.filter(c => c.userId !== userId);
    const removed = before - this.chunks.length;
    if (removed > 0) {
      this.persistVectors();
    }
    return removed;
  }

  /**
   * Index or update a sanitized collective skill entry inside the isolated system skill partition.
   */
  public upsertSystemSkillChunk(skillId: string, canonicalText: string, title = 'collective_skill'): void {
    const chunkId = `skill_${skillId}`;
    this.chunks = this.chunks.filter(c => !(c.userId === SHARED_SKILL_PARTITION && c.id === chunkId));
    this.chunks.push({
      id: chunkId,
      userId: SHARED_SKILL_PARTITION,
      documentId: skillId,
      filename: title,
      text: canonicalText,
      embedding: this.computeEmbedding(canonicalText),
      tokens: this.tokenize(canonicalText),
      crossScriptTokens: this.tokenizeCrossScript(canonicalText)
    });
    this.persistVectors();
  }

  public purgeSystemSkillChunk(skillId: string): number {
    const chunkId = `skill_${skillId}`;
    const before = this.chunks.length;
    this.chunks = this.chunks.filter(c => !(c.userId === SHARED_SKILL_PARTITION && c.id === chunkId));
    const removed = before - this.chunks.length;
    if (removed > 0) this.persistVectors();
    return removed;
  }

  /**
   * Searches only the isolated collective-skill partition (never any real user's private documents).
   */
  public async searchCollectiveSkills(query: string, topK = 2) {
    return this.searchRelevant(SHARED_SKILL_PARTITION, query, topK);
  }

  /**
   * Hybrid BM25 + Cosine semantic retrieval strictly scoped to `userId`
   */
  async searchRelevant(
    userId: string,
    query: string,
    topK = 3
  ): Promise<
    Array<{
      chunk: { id: string; docId: string; userId: string; filename: string; text: string };
      text: string;
      score: number;
      documentId: string;
      filename: string;
    }>
  > {
    const userChunks = this.chunks.filter(c => c.userId === userId);
    if (userChunks.length === 0) return [];

    const queryVec = this.computeEmbedding(query);
    const queryTokens = Array.from(new Set(this.tokenize(query)));
    const queryCanonicalTokens = Array.from(new Set(this.tokenizeCrossScript(query)));
    const queryTokenSet = new Set(queryTokens);

    const docTfMaps: Array<Map<string, number>> = [];
    const docTokenLengths: number[] = [];
    const docCrossSets: Array<Set<string>> = [];
    const dfMap = new Map<string, number>();

    let totalLen = 0;
    for (const c of userChunks) {
      const toks = c.tokens && c.tokens.length > 0 ? c.tokens : this.tokenize(c.text);
      const cross = c.crossScriptTokens && c.crossScriptTokens.length > 0
        ? c.crossScriptTokens
        : this.tokenizeCrossScript(c.text);
      docTokenLengths.push(toks.length);
      totalLen += toks.length;
      docCrossSets.push(new Set(cross));

      const tfMap = new Map<string, number>();
      for (const t of toks) {
        tfMap.set(t, (tfMap.get(t) || 0) + 1);
      }
      docTfMaps.push(tfMap);

      for (const qTok of queryTokenSet) {
        if (tfMap.has(qTok)) {
          dfMap.set(qTok, (dfMap.get(qTok) || 0) + 1);
        }
      }
    }

    const avgDocLen = totalLen / Math.max(1, userChunks.length);
    const k1 = 1.5;
    const b = 0.75;
    const N = userChunks.length;

    const rawScored = userChunks.map((c, idx) => {
      const tfMap = docTfMaps[idx];
      const crossSet = docCrossSets[idx];
      const dl = Math.max(1, docTokenLengths[idx]);
      let bm25 = 0;

      if (queryTokens.length > 0) {
        for (const qTok of queryTokens) {
          const tf = tfMap.get(qTok) || 0;
          if (tf === 0) continue;
          const df = dfMap.get(qTok) || 0;
          const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
          const num = tf * (k1 + 1);
          const den = tf + k1 * (1 - b + (b * dl) / Math.max(1, avgDocLen));
          bm25 += idf * (num / den);
        }
      }

      let crossMatches = 0;
      for (const qCross of queryCanonicalTokens) {
        if (crossSet.has(qCross)) crossMatches++;
      }
      const crossCoverage = queryCanonicalTokens.length > 0 ? crossMatches / queryCanonicalTokens.length : 0;
      const cos = Math.max(0, this.cosineSimilarity(queryVec, c.embedding));

      return { idx, chunk: c, bm25, crossCoverage, cos };
    });

    // Reciprocal Rank Fusion (RRF) combined with normalized magnitude to boost multi-signal hits
    const byBm25 = [...rawScored].sort((a, b2) => b2.bm25 - a.bm25);
    const byCos = [...rawScored].sort((a, b2) => b2.cos - a.cos);
    const byCross = [...rawScored].sort((a, b2) => b2.crossCoverage - a.crossCoverage);
    const rrfK = 10;

    const bm25Rank = new Map<number, number>();
    const cosRank = new Map<number, number>();
    const crossRank = new Map<number, number>();
    byBm25.forEach((r, rank) => bm25Rank.set(r.idx, rank + 1));
    byCos.forEach((r, rank) => cosRank.set(r.idx, rank + 1));
    byCross.forEach((r, rank) => crossRank.set(r.idx, rank + 1));

    const maxBm25 = rawScored.reduce((m, r) => Math.max(m, r.bm25), 0);
    const maxRrfTheoretical = 3 / (rrfK + 1);

    const hybrid = rawScored.map(r => {
      const normBm25 = maxBm25 > 0 ? r.bm25 / maxBm25 : 0;
      const rrfRaw =
        (r.bm25 > 0 ? 1 / (rrfK + (bm25Rank.get(r.idx) || N)) : 0) +
        (r.cos > 0 ? 1 / (rrfK + (cosRank.get(r.idx) || N)) : 0) +
        (r.crossCoverage > 0 ? 1 / (rrfK + (crossRank.get(r.idx) || N)) : 0);
      const normRrf = rrfRaw / maxRrfTheoretical;
      const magnitudeScore = 0.45 * normBm25 + 0.3 * r.cos + 0.25 * r.crossCoverage;
      const hasAnyMatch = r.bm25 > 0 || r.crossCoverage > 0 || r.cos > 0.12;
      const score = hasAnyMatch ? 0.55 * magnitudeScore + 0.45 * normRrf : r.cos * 0.4;

      return {
        chunk: {
          id: r.chunk.id,
          docId: r.chunk.documentId,
          userId: r.chunk.userId,
          filename: r.chunk.filename,
          text: r.chunk.text
        },
        text: r.chunk.text,
        score: Number(score.toFixed(4)),
        documentId: r.chunk.documentId,
        filename: r.chunk.filename
      };
    });

    hybrid.sort((a, bScore) => bScore.score - a.score);
    return hybrid.slice(0, topK).filter(item => item.score > 0.05);
  }
}

export const ragService = new RagService();
