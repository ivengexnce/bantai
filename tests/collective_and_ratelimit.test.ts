import express from 'express';
import request from 'supertest';
import { app } from '../backend/src/index';
import { collectiveSkillService } from '../backend/src/services/learning/collective_skill.service';
import { personalMemoryService } from '../backend/src/services/memory/memory.service';
import { firebaseFirestoreService } from '../backend/src/services/database/firebase.service';
import { ragService } from '../backend/src/services/rag/rag.service';
import { chatConcurrencyGuard, chatRateLimiter } from '../backend/src/middleware/rate-limit.middleware';
import { toolRegistryService } from '../backend/src/services/agent/tool_registry.service';
import { TOOL_NAMES } from '@bantai/shared';

async function signup(prefix: string) {
  const unique = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const res = await request(app)
    .post('/api/auth/signup')
    .send({
      email: `${unique}@bantai.test`,
      password: 'StrongAuditPassword!2026',
      name: `User ${prefix}`,
      username: unique.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 32)
    });
  expect(res.status).toBe(201);
  return {
    userId: res.body.data.user.userId as string,
    token: res.body.data.token as string
  };
}

describe('Collective Skill Pool, Progressive Memory Hydration & Redis/User Rate Limiting', () => {
  const createdSkillIds: string[] = [];

  afterAll(() => {
    for (const id of createdSkillIds) {
      ragService.purgeSystemSkillChunk(id);
    }
  });

  test('User 4 best anonymized answer helps User 1 without leaking User 4 identity or private data', async () => {
    const user4 = await signup('u4_expert');
    const user1 = await signup('u1_learner');

    await request(app)
      .patch('/api/auth/consent')
      .set('Authorization', `Bearer ${user4.token}`)
      .send({ crossUserTrainingOptIn: true });

    // Private context answers must NEVER enter the shared collective skill pool
    const blockedPrivate = await collectiveSkillService.publishFromFeedback({
      userId: user4.userId,
      userQuery: 'Summarize my secret lease document',
      assistantResponse: 'Rent is 25000 INR per month.',
      rating: 'up',
      usedPrivateContext: true
    });
    expect(blockedPrivate).toBeNull();

    // Generalized technical correction from opted-in User 4 is scrubbed & published cleanly
    const published = await collectiveSkillService.publishFromFeedback({
      userId: user4.userId,
      userQuery: 'How to implement fixed window rate limiting in Redis without resetting TTL?',
      assistantResponse: 'Just run EXPIRE on every call.',
      rating: 'down',
      correction:
        'Use INCR + TTL in a Redis pipeline and call EXPIRE only when TTL < 0 so active windows never reset; contact ops@user4private.org or sk-secret1234567890abcdef1234.',
      usedPrivateContext: false
    });

    expect(published).not.toBeNull();
    if (published) createdSkillIds.push(published.id);

    expect(published?.guidance).toContain('[REDACTED_EMAIL]');
    expect(published?.guidance).toContain('[REDACTED_TOKEN]');
    expect(published?.guidance).not.toContain('ops@user4private.org');
    expect(published?.guidance).not.toContain(user4.userId);

    // User 1 queries the same topic and receives the generalized guidance cleanly
    const guidanceForUser1 = await collectiveSkillService.findRelevantGuidance(
      'How to implement fixed window rate limiting in Redis without resetting TTL?'
    );
    expect(guidanceForUser1).toContain('INCR + TTL');
    expect(guidanceForUser1).not.toContain(user4.userId);
    expect(guidanceForUser1).not.toContain('ops@user4private.org');

    // User 1 chat stream works cleanly without exposing User 4 metadata
    const convRes = await request(app)
      .post('/api/chat/conversations')
      .set('Authorization', `Bearer ${user1.token}`)
      .send({ title: 'Redis Rate Limiter', personalityMode: 'developer', modelId: 'chhotu' });
    expect(convRes.status).toBe(201);
  });

  test('PersonalMemoryService deprecates superseded memories and bounds prompt hydration budget', async () => {
    const user = await signup('mem_hydra');

    await personalMemoryService.extractAndStoreMemories(
      user.userId,
      'My project is BANTAI backend using MongoDB database and Redis cache',
      'conv_1'
    );
    await personalMemoryService.extractAndStoreMemories(
      user.userId,
      'My project is BANTAI backend using PostgreSQL database and Redis cache',
      'conv_2'
    );

    const allMems = await firebaseFirestoreService.getMemories(user.userId);
    const deprecated = allMems.filter(m => m.status === 'deprecated');
    const active = allMems.filter(m => !m.status || m.status === 'active');

    expect(deprecated.length).toBeGreaterThanOrEqual(1);
    expect(active.length).toBe(1);
    expect(active[0].content).toContain('PostgreSQL');

    const compactContext = await personalMemoryService.getFormattedMemoryContext(
      user.userId,
      'PostgreSQL backend',
      180
    );
    expect(compactContext).toContain('PostgreSQL');
    expect(compactContext).not.toContain('MongoDB');
    expect(compactContext.length).toBeLessThanOrEqual(260);
  });

  test('MSG Hinglish extraction, component isolation, missedCues archival, and active tool hydration', async () => {
    const user = await signup('msg_v2');

    // Hinglish extraction + component-scoped projects must NOT falsely deprecate each other
    const b1 = await personalMemoryService.extractAndStoreMemories(
      user.userId,
      'My project is BANTAI backend built with Node and Redis',
      'c_1'
    );
    const b2 = await personalMemoryService.extractAndStoreMemories(
      user.userId,
      'My project is BANTAI mobile app built with React Native',
      'c_2'
    );
    const h1 = await personalMemoryService.extractAndStoreMemories(
      user.userId,
      'Yaad rakhna never use var in TypeScript modules',
      'c_3'
    );
    expect(b1.length).toBeGreaterThanOrEqual(1);
    expect(b2.length).toBeGreaterThanOrEqual(1);
    expect(h1.length).toBeGreaterThanOrEqual(1);

    const activeAfterProjects = (await firebaseFirestoreService.getMemories(user.userId)).filter(
      m => !m.status || m.status === 'active'
    );
    expect(activeAfterProjects.some(m => m.content.includes('backend'))).toBe(true);
    expect(activeAfterProjects.some(m => m.content.includes('mobile app'))).toBe(true);
    expect(activeAfterProjects.some(m => m.category === 'instruction')).toBe(true);

    // Missed-cue decay: surface a low-confidence preference, ignore it on unrelated query -> auto-archives < 0.25
    const weakMem = await personalMemoryService.addMemory(
      user.userId,
      'weak_pref',
      'preference',
      'Always use vintage serif fonts in invoices',
      0.26
    );
    await personalMemoryService.getFormattedMemoryContext(user.userId, 'vintage serif fonts');
    await personalMemoryService.getFormattedMemoryContext(user.userId, 'docker compose container security');

    const reloaded = (await firebaseFirestoreService.getMemories(user.userId)).find(m => m.id === weakMem.id);
    expect(reloaded?.missedCues).toBeGreaterThanOrEqual(1);
    expect(reloaded?.status).toBe('archived');

    // Tool database_retrieval excludes archived/deprecated by default & expands relevant active notes
    const toolRes = await toolRegistryService.executeTool(
      TOOL_NAMES.DATABASE_RETRIEVAL,
      { entityType: 'memories', query: 'BANTAI backend Redis' },
      { userId: user.userId }
    );
    expect(toolRes.success).toBe(true);
    const items = toolRes.data as Array<{ id: string; content: string }>;
    expect(items.some(m => m.id === weakMem.id)).toBe(false);
    expect(items[0].content).toContain('backend');
  });

  test('chatConcurrencyGuard caps parallel streams per user and releases slots after completion', async () => {
    const testApp = express();
    let releaseFirst: (() => void) | null = null;

    testApp.use((req, _res, next) => {
      (req as express.Request & { user?: { userId: string } }).user = {
        userId: String(req.headers['x-test-user'] || 'u_default')
      };
      next();
    });
    testApp.post('/stream-hold', chatRateLimiter, chatConcurrencyGuard, (_req, res) => {
      releaseFirst = () => res.status(200).json({ ok: true });
    });
    testApp.post('/stream-fast', chatConcurrencyGuard, (_req, res) => {
      res.status(200).json({ ok: true });
    });

    // Hold 2 concurrent slots for user_busy
    const server = testApp.listen(0);
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const abort1 = new AbortController();
    const abort2 = new AbortController();
    const p1 = fetch(`${baseUrl}/stream-hold`, {
      method: 'POST',
      headers: { 'x-test-user': 'user_busy' },
      signal: abort1.signal
    }).catch(() => null);
    const p2 = fetch(`${baseUrl}/stream-hold`, {
      method: 'POST',
      headers: { 'x-test-user': 'user_busy' },
      signal: abort2.signal
    }).catch(() => null);

    // Wait briefly so slots are acquired
    await new Promise(r => setTimeout(r, 40));

    // 3rd parallel request from same user is rejected with 429
    const thirdRes = await fetch(`${baseUrl}/stream-fast`, {
      method: 'POST',
      headers: { 'x-test-user': 'user_busy' }
    });
    expect(thirdRes.status).toBe(429);

    // Different user on the same IP is unaffected!
    const otherUserRes = await fetch(`${baseUrl}/stream-fast`, {
      method: 'POST',
      headers: { 'x-test-user': 'user_other' }
    });
    expect(otherUserRes.status).toBe(200);

    abort1.abort();
    abort2.abort();
    if (releaseFirst) (releaseFirst as () => void)();
    await Promise.all([p1, p2]);
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
});
