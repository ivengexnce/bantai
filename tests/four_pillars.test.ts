import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from '../backend/src/index';
import { learningService } from '../backend/src/services/learning/learning.service';
import { modelGovernanceService, OLLAMA_MODEL_OVERRIDE_KEY } from '../backend/src/services/learning/governance.service';
import { ragService } from '../backend/src/services/rag/rag.service';
import { actionAuditService } from '../backend/src/services/agent/audit.service';
import { mongoUserService } from '../backend/src/services/database/mongo.service';
import { stateStore } from '../backend/src/services/state/state_store.service';
import { generateTotpToken } from '../backend/src/utils/totp';

async function signupTestUser(prefix: string) {
  const unique = `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `${unique}@bantai.test`;
  const password = 'StrongPillarPassword!2026';
  const res = await request(app)
    .post('/api/auth/signup')
    .send({
      email,
      password,
      name: `Pillar ${prefix}`,
      username: unique.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 32)
    });
  expect(res.status).toBe(201);
  return {
    userId: res.body.data.user.userId as string,
    email,
    password,
    token: res.body.data.token as string
  };
}

describe('BANTAI 4 Differentiator Pillars — Verification Suite', () => {
  const cleanupDirs: string[] = [];

  afterAll(() => {
    for (const dir of cleanupDirs) {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  test('Pillar 1: Captures scrubbed DPO pairs, mixes golden replay, and enforces eval gate + rollback', async () => {
    const u = await signupTestUser('pillar1_dpo');
    await request(app)
      .patch('/api/auth/consent')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ crossUserTrainingOptIn: true });

    const example = await learningService.recordTrainingExample(
      u.userId,
      'How do I connect Redis?',
      'Old broken reply with secret sk-1234567890abcdef12345678',
      'down',
      'Use REDIS_URL in env and StateStoreService with [safe] atomic persistence, never hardcode secret@corp.com.',
      'developer'
    );

    expect(example).not.toBeNull();
    expect(example?.feedbackType).toBe('dpo');
    expect(example?.rejectedResponse).toContain('[REDACTED_TOKEN]');
    expect(example?.messages[1].content).toContain('[REDACTED_EMAIL]');

    const manifest = await learningService.exportDatasetSplits(`pillar1_${Date.now()}`);
    cleanupDirs.push(path.dirname(manifest.trainFile));
    expect(manifest.dpoCount).toBeGreaterThanOrEqual(1);
    expect(manifest.goldenReplayCount).toBeGreaterThanOrEqual(2);
    expect(fs.existsSync(manifest.dpoFile)).toBe(true);

    // Register low-scoring adapter -> promotion blocked by eval gate
    modelGovernanceService.registerAdapter({
      version: 'v-weak-test',
      baseModel: 'Qwen/Qwen2.5-3B-Instruct',
      evalScore: 42,
      datasetVersion: manifest.version
    });
    await expect(modelGovernanceService.promoteVersion('v-weak-test')).rejects.toThrow(/evaluation gate/i);

    // Register high-scoring adapter -> promotes cleanly, sets override, and rolls back cleanly
    modelGovernanceService.registerAdapter({
      version: 'v-strong-test',
      baseModel: 'Qwen/Qwen2.5-3B-Instruct',
      evalScore: 88.5,
      datasetVersion: manifest.version,
      adapterId: 'bantai-chhotu:v-strong'
    });
    const promoted = await modelGovernanceService.promoteVersion('v-strong-test');
    expect(promoted.registry.active_version).toBe('v-strong-test');
    expect(promoted.modelfileContent).toContain('FROM qwen2.5:3b');
    expect(stateStore.getSync<string>(`${OLLAMA_MODEL_OVERRIDE_KEY}bantai-chhotu`)).toBe('bantai-chhotu:v-strong');

    const rolledBack = await modelGovernanceService.rollbackVersion('v1.0-default');
    expect(rolledBack.active_version).toBe('v1.0-default');
    expect(stateStore.getSync<string>(`${OLLAMA_MODEL_OVERRIDE_KEY}bantai-chhotu`)).toBeNull();
  });

  test('Pillar 2: Enforces modifiedParameters diff approval, TOTP step-up for high risk, audit trail, and in-chat /calc', async () => {
    const u = await signupTestUser('pillar2_agent');

    // Enable TOTP MFA on user account
    const setupRes = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Authorization', `Bearer ${u.token}`)
      .send({});
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.data.secret as string;
    const stepNow = Math.floor(Date.now() / 1000 / 30);
    const code1 = generateTotpToken(secret, stepNow);

    const confirmRes = await request(app)
      .post('/api/auth/mfa/confirm')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ code: code1 });
    expect(confirmRes.status).toBe(200);

    // Create email send plan (step 0 = draft, step 1 = send high-risk)
    const planRes = await request(app)
      .post('/api/assistant/agent/plan')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ goal: 'Draft and send weekly status email to lead@bantai.local' });
    expect(planRes.status).toBe(201);
    const planId = planRes.body.data.planId as string;
    expect(planRes.body.data.steps[1].riskLevel).toBe('high');
    expect(planRes.body.data.steps[1].previewSummary).toContain('lead@bantai.local');

    await request(app)
      .post(`/api/assistant/agent/execute/${planId}`)
      .set('Authorization', `Bearer ${u.token}`);

    // Missing TOTP code must block high-risk step execution cleanly
    const blockedApprove = await request(app)
      .post('/api/assistant/agent/approve-step')
      .set('Authorization', `Bearer ${u.token}`)
      .send({
        planId,
        stepIndex: 1,
        approved: true,
        modifiedParameters: { subject: 'Edited Subject', to: 'edited@bantai.local' }
      });
    expect(blockedApprove.status).toBeGreaterThanOrEqual(400);

    // Valid next TOTP code approves + executes with edited parameters
    const code2 = generateTotpToken(secret, stepNow + 1);
    const okApprove = await request(app)
      .post('/api/assistant/agent/approve-step')
      .set('Authorization', `Bearer ${u.token}`)
      .send({
        planId,
        stepIndex: 1,
        approved: true,
        modifiedParameters: { subject: 'Edited Subject', to: 'edited@bantai.local' },
        totpCode: code2
      });
    expect(okApprove.status).toBe(200);
    expect(okApprove.body.data.status).toBe('completed');
    expect(okApprove.body.data.steps[1].result.to).toBe('edited@bantai.local');
    expect(okApprove.body.data.steps[1].result.subject).toBe('Edited Subject');

    // Audit trail recorded both blocked_mfa and approved execution
    const auditRes = await request(app)
      .get('/api/assistant/agent/audit')
      .set('Authorization', `Bearer ${u.token}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(auditRes.body.data.some((a: { decision: string }) => a.decision === 'blocked_mfa')).toBe(true);
    expect(auditRes.body.data.some((a: { decision: string }) => a.decision === 'approved')).toBe(true);

    // Cleanup user check via mongo + audit purge
    await actionAuditService.purgeUserAuditLogs(u.userId);
    const afterPurge = await actionAuditService.listAuditLogs(u.userId);
    expect(afterPurge.length).toBe(0);

    // Verify in-chat explicit /calc tool streams tool_result cleanly
    const convRes = await request(app)
      .post('/api/chat/conversations')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ title: 'Tool Chat Test', personalityMode: 'balanced', modelId: 'chhotu' });
    const streamRes = await request(app)
      .post('/api/chat/stream')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ conversationId: convRes.body.data.id, content: '/calc (15 * 4) + 12' });
    expect(streamRes.status).toBe(200);
    expect(streamRes.text).toContain('"type":"tool_result"');
    expect(streamRes.text).toContain('72');
  });

  test('Pillar 3 & 4: Cross-script Hinglish<->Devanagari RAG retrieval, voice quota, and mobile pairing guide', async () => {
    const u = await signupTestUser('pillar3_rag');

    // Index Hindi Devanagari rent agreement vs unrelated English deployment notes
    const uploadHindi = await request(app)
      .post('/api/assistant/knowledge/upload')
      .set('Authorization', `Bearer ${u.token}`)
      .send({
        filename: 'kiraya_contract.txt',
        mimeType: 'text/plain',
        rawText: 'घर का किराया एग्रीमेंट: हर महीने 18000 रुपये किराया और बिजली खाता विवरण।'
      });
    expect(uploadHindi.status).toBe(201);

    await request(app)
      .post('/api/assistant/knowledge/upload')
      .set('Authorization', `Bearer ${u.token}`)
      .send({
        filename: 'docker_guide.md',
        mimeType: 'text/markdown',
        rawText: 'Docker compose container hardening checklist using Alpine non-root user.'
      });

    // Query in Romanized Hinglish / English — cross-script RRF retrieves Hindi doc #1
    const queryRes = await request(app)
      .post('/api/assistant/knowledge/query')
      .set('Authorization', `Bearer ${u.token}`)
      .send({ query: 'kiraya rent agreement khata', topK: 2 });
    expect(queryRes.status).toBe(200);
    expect(queryRes.body.data.length).toBeGreaterThan(0);
    expect(queryRes.body.data[0].filename).toBe('kiraya_contract.txt');

    // Verify Voice Quota & Local Voices endpoints + Runtime Pairing Guide endpoint
    const quotaRes = await request(app)
      .get('/api/voice/quota')
      .set('Authorization', `Bearer ${u.token}`);
    expect(quotaRes.status).toBe(200);
    expect(typeof quotaRes.body.data.remainingCharsToday).toBe('number');
    expect(quotaRes.body.data.zeroKeyLocal).toBe(true);
    expect(quotaRes.body.data.freeLocalFallback).toContain('web-speech');

    const voicesRes = await request(app)
      .get('/api/voice/voices')
      .set('Authorization', `Bearer ${u.token}`);
    expect(voicesRes.status).toBe(200);
    expect(voicesRes.body.data.zeroKeyLocal).toBe(true);
    expect(Array.isArray(voicesRes.body.data.voices)).toBe(true);
    expect(voicesRes.body.data.voices.length).toBeGreaterThan(0);

    const guideRes = await request(app)
      .get('/api/learning/runtime-guide')
      .set('Authorization', `Bearer ${u.token}`);
    expect(guideRes.status).toBe(200);
    expect(Array.isArray(guideRes.body.data.mobilePairingUrls)).toBe(true);
    expect(guideRes.body.data.setupCommands.pullBhai).toContain('ollama');

    // Ensure user record untouched cleanly
    const stored = await mongoUserService.findById(u.userId);
    expect(stored?.userId).toBe(u.userId);
    ragService.purgeUserVectors(u.userId);
  });
});
