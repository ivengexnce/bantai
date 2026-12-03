import {
  computeTurnQualityScore,
  detectNextTurnComplaint,
  learningService,
  QUALITY_EXPORT_THRESHOLD
} from '../backend/src/services/learning/learning.service';
import { mongoUserService } from '../backend/src/services/database/mongo.service';
import { personalMemoryService } from '../backend/src/services/memory/memory.service';
import { MongoUser } from '@bantai/shared';
import { spawn } from 'child_process';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';

describe('Consent Management, PII Scrubbing & Fine-Tuning Pipeline', () => {
  const ts = Date.now();
  const userIdOptIn = `user_opt_in_${ts}`;
  const userIdOptOut = `user_opt_out_${ts}`;
  const createdSplitDirs: string[] = [];

  afterAll(() => {
    for (const dir of createdSplitDirs) {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  beforeAll(async () => {
    // User who opted in
    const userIn: MongoUser = {
      userId: userIdOptIn,
      email: `optin_${ts}@bantai.ai`,
      name: 'OptIn User',
      username: `optinuser_${ts}`,
      phone: '+91-91234-56789',
      address: '42 Marine Drive, Mumbai',
      role: 'user',
      status: 'active',
      preferences: {
        theme: 'dark',
        language: 'hinglish',
        defaultPersonalityMode: 'balanced',
        voiceSpeed: 1.0,
        voiceGender: 'male',
        soundEffectsEnabled: true,
        proactiveBriefingEnabled: true
      },
      learningConsent: {
        personalMemoryEnabled: true,
        crossUserTrainingOptIn: true, // EXPLICIT OPT-IN
        consentTimestamp: new Date().toISOString(),
        policyVersion: '1.0.0-2026',
        allowAnalytics: true,
        withdrawnAt: null
      },
      subscriptionPlan: 'free',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };

    // User who did NOT opt in (default)
    const userOut: MongoUser = {
      userId: userIdOptOut,
      email: `optout_${ts}@bantai.ai`,
      name: 'OptOut User',
      username: `optoutuser_${ts}`,
      role: 'user',
      status: 'active',
      preferences: {
        theme: 'light',
        language: 'english',
        defaultPersonalityMode: 'professional',
        voiceSpeed: 1.0,
        voiceGender: 'female',
        soundEffectsEnabled: false,
        proactiveBriefingEnabled: false
      },
      learningConsent: {
        personalMemoryEnabled: false, // Memory disabled
        crossUserTrainingOptIn: false, // STRICTLY DISABLED BY DEFAULT
        consentTimestamp: null,
        policyVersion: '1.0.0-2026',
        allowAnalytics: false,
        withdrawnAt: null
      },
      subscriptionPlan: 'free',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString()
    };

    await mongoUserService.createUser(userIn);
    await mongoUserService.createUser(userOut);
  });

  test('PII Scrubbing correctly removes emails, phones, API tokens, IDs, and local paths', () => {
    const raw =
      'My email is secret_ceo@megacorp.com, call +91 9876543210, PAN ABCDE1234F, Aadhaar 2345 6789 0123, ' +
      'path C:\\Users\\DevUser\\secret.txt and /home/devuser/notes.md with key sk-1234567890abcdef12345678 ' +
      '(keep https://example.com/home/docs intact)';
    const scrubbed = learningService.scrubPII(raw);

    expect(scrubbed.hadPII).toBe(true);
    expect(scrubbed.cleanText).toContain('[REDACTED_EMAIL]');
    expect(scrubbed.cleanText).toContain('[REDACTED_PHONE]');
    expect(scrubbed.cleanText).toContain('[REDACTED_TOKEN]');
    expect(scrubbed.cleanText).toContain('[REDACTED_ID]');
    expect(scrubbed.cleanText).toContain('C:\\Users\\[REDACTED_USER]\\secret.txt');
    expect(scrubbed.cleanText).toContain('/home/[REDACTED_USER]/notes.md');
    expect(scrubbed.cleanText).toContain('https://example.com/home/docs');
    expect(scrubbed.cleanText).not.toContain('secret_ceo@megacorp.com');
    expect(scrubbed.cleanText).not.toContain('ABCDE1234F');
    expect(scrubbed.cleanText).not.toContain('2345 6789 0123');
    expect(scrubbed.cleanText).not.toContain('DevUser');
    expect(scrubbed.cleanText).not.toContain('devuser');
  });

  test('Disallows collecting training data if user has NOT opted in', async () => {
    const check = await learningService.canIngestForTraining(userIdOptOut);
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('NOT given explicit opt-in consent');

    // Ingest attempt must return null
    const example = await learningService.recordTrainingExample(
      userIdOptOut,
      'Query from opt-out user',
      'Response',
      'up'
    );
    expect(example).toBeNull();
  });

  test('Allows collecting scrubbed training data for opted-in user', async () => {
    const check = await learningService.canIngestForTraining(userIdOptIn);
    expect(check.allowed).toBe(true);

    const example = await learningService.recordTrainingExample(
      userIdOptIn,
      'What is Mumbai known for? Reach me at user@test.com',
      'Mumbai is the financial capital of India, known for its commerce and vada pav!',
      'up'
    );

    expect(example).not.toBeNull();
    expect(example?.messages[0].content).toContain('[REDACTED_EMAIL]');
  });

  test('Blocks training ingestion when usedPrivateContext is true even for opted-in users, and scrubs profile address/phone', async () => {
    const blocked = await learningService.recordTrainingExample(
      userIdOptIn,
      'Summarize my private notes about my startup pitch',
      'Your startup pitch notes mention your private Seed round valuation.',
      'up',
      undefined,
      'balanced',
      true
    );
    expect(blocked).toBeNull();

    const scrubbedProfileEx = await learningService.recordTrainingExample(
      userIdOptIn,
      'Ship package to 42 Marine Drive, Mumbai and call +91-91234-56789',
      'Sure, I will note the delivery instructions for your order.',
      'up',
      undefined,
      'balanced',
      false
    );
    expect(scrubbedProfileEx).not.toBeNull();
    expect(scrubbedProfileEx?.messages[0].content).toContain('[REDACTED_ADDRESS]');
    expect(scrubbedProfileEx?.messages[0].content).toContain('[REDACTED_PHONE]');
    expect(scrubbedProfileEx?.messages[0].content).not.toContain('42 Marine Drive, Mumbai');
  });

  test('Personal memory respects personalMemoryEnabled toggle', async () => {
    const isOptInEnabled = await personalMemoryService.isMemoryEnabled(userIdOptIn);
    expect(isOptInEnabled).toBe(true);

    const isOptOutEnabled = await personalMemoryService.isMemoryEnabled(userIdOptOut);
    expect(isOptOutEnabled).toBe(false);

    // Extraction should return empty for disabled memory
    const extracted = await personalMemoryService.extractAndStoreMemories(
      userIdOptOut,
      'I prefer TypeScript over Python',
      'conv_mem_test'
    );
    expect(extracted.length).toBe(0);
  });

  test('Exporting dataset generates train/val/test splits and manifest', async () => {
    const manifest = await learningService.exportDatasetSplits(`test_split_${Date.now()}`);
    createdSplitDirs.push(path.dirname(manifest.trainFile));
    expect(manifest.totalExamples).toBeGreaterThan(0);
    expect(manifest.trainCount).toBeGreaterThanOrEqual(0);
    expect(manifest.valCount).toBeGreaterThanOrEqual(0);
    expect(manifest.testCount).toBeGreaterThanOrEqual(0);
    expect(manifest.trainFile).toBeDefined();

    // Purging withdrawn user examples removes them from buffer
    const purgedCount = learningService.purgeUserExamples(userIdOptIn);
    expect(purgedCount).toBeGreaterThanOrEqual(1);
  });

  test('Numeric qualityScore formula & Hinglish/English complaint detection match spec', () => {
    expect(QUALITY_EXPORT_THRESHOLD).toBe(0.75);
    expect(computeTurnQualityScore({})).toBe(0.5);
    expect(computeTurnQualityScore({ copied: true })).toBe(0.85);
    expect(computeTurnQualityScore({ thumbs: 'up' })).toBe(0.8);
    expect(computeTurnQualityScore({ userContinuedNextTurn: true })).toBe(0.75);
    expect(computeTurnQualityScore({ agentStepApproved: true })).toBe(0.75);
    expect(computeTurnQualityScore({ stopEarly: true })).toBe(0.2);
    expect(computeTurnQualityScore({ regeneratedAway: true })).toBe(0.15);
    expect(computeTurnQualityScore({ thumbs: 'down' })).toBe(0.1);
    expect(computeTurnQualityScore({ nextTurnComplained: true })).toBe(0.1);
    expect(computeTurnQualityScore({ thumbs: 'down', hasCorrection: true })).toBe(0.92);
    expect(computeTurnQualityScore({ copied: true, thumbs: 'up', userContinuedNextTurn: true })).toBe(1.0);

    expect(detectNextTurnComplaint('ye galat hai, dobara likh')).toBe(true);
    expect(detectNextTurnComplaint('TypeError: Cannot read properties of undefined')).toBe(true);
    expect(detectNextTurnComplaint('nahi samjha bhai, fix this')).toBe(true);
    expect(detectNextTurnComplaint('Nice! Ab Docker Compose volumes bhi samjha do.')).toBe(false);
  });

  test('Behavioral upsert creates regenerate DPO pairs when >= 0.75, updates score in-place, and skips neutral 0.50 exports', async () => {
    const neutralId = `msg_neutral_${ts}`;
    const regenWinnerId = `msg_regen_win_${ts}`;

    // 1. Neutral 0.50 turn should NOT pass >= 0.75 SFT export gate
    await learningService.syncBehavioralTurn({
      userId: userIdOptIn,
      messageId: neutralId,
      userQuery: 'Explain event loop briefly',
      assistantResponse: 'The JavaScript event loop schedules microtasks before macrotasks.',
      signals: {}
    });

    // 2. Regenerated winner (attempt #2) with Copy click (+0.35 -> 0.85) becomes a DPO pair with Attempt #1
    const dpoWinner = await learningService.syncBehavioralTurn({
      userId: userIdOptIn,
      messageId: regenWinnerId,
      userQuery: 'Write a quick TypeScript debounce function',
      assistantResponse: '```ts\nexport function debounce<T extends (...args: any[]) => void>(fn: T, ms: number) {\n  let t: ReturnType<typeof setTimeout>;\n  return (...args: Parameters<T>) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };\n}\n```',
      signals: { copied: true, iterationCount: 2 },
      rejectedAttempt: 'Use setInterval in a loop to debounce calls.'
    });

    expect(dpoWinner).not.toBeNull();
    expect(dpoWinner?.qualityScore).toBe(0.85);
    expect(dpoWinner?.feedbackType).toBe('dpo');
    expect(dpoWinner?.rejectedResponse).toContain('setInterval');

    // 3. Re-syncing the same messageId with extra continuation updates score without duplicate line
    const upgraded = await learningService.syncBehavioralTurn({
      userId: userIdOptIn,
      messageId: regenWinnerId,
      userQuery: 'Write a quick TypeScript debounce function',
      assistantResponse: dpoWinner!.messages[1].content,
      signals: { copied: true, userContinuedNextTurn: true, iterationCount: 2 },
      rejectedAttempt: 'Use setInterval in a loop to debounce calls.'
    });
    expect(upgraded?.qualityScore).toBe(1.0);

    // 4. Private context turn must STILL be blocked even on copy
    const privateBlocked = await learningService.syncBehavioralTurn({
      userId: userIdOptIn,
      messageId: `msg_priv_${ts}`,
      userQuery: 'What was in my secret doc?',
      assistantResponse: 'Your private document mentions Project Apollo.',
      usedPrivateContext: true,
      signals: { copied: true }
    });
    expect(privateBlocked).toBeNull();

    const manifest = await learningService.exportDatasetSplits(`behavioral_split_${ts}`);
    createdSplitDirs.push(path.dirname(manifest.trainFile));
    const allExportedText = [manifest.trainFile, manifest.valFile, manifest.testFile]
      .map(f => fs.readFileSync(f, 'utf8'))
      .join('\n');
    const dpoText = fs.readFileSync(manifest.dpoFile, 'utf8');

    expect(allExportedText).not.toContain(neutralId);
    expect(allExportedText).toContain(regenWinnerId);
    expect(dpoText).toContain('setInterval');

    learningService.purgeUserExamples(userIdOptIn);
  });

  test('Offline batch filter drops syntax errors & low judge scores, keeping only 4/5+ Gold examples', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bantai-gold-filter-'));
    createdSplitDirs.push(tmpRoot);
    const inputJsonl = path.join(tmpRoot, 'buffer.jsonl');
    const outDir = path.join(tmpRoot, 'gold_out');

    const rows = [
      {
        id: 'ex_bad_py',
        sourceUserId: userIdOptIn,
        qualityScore: 0.85,
        piiScrubbed: false,
        messages: [
          { role: 'user', content: 'Add two numbers in Python' },
          { role: 'assistant', content: '```python\ndef add(a, b:\n  return a + b\n```' }
        ]
      },
      {
        id: 'ex_bad_ts',
        sourceUserId: userIdOptIn,
        qualityScore: 0.85,
        piiScrubbed: false,
        messages: [
          { role: 'user', content: 'Add types in TS' },
          { role: 'assistant', content: '```ts\nconst x: number = ;\n```' }
        ]
      },
      {
        id: 'ex_low_judge',
        sourceUserId: userIdOptIn,
        qualityScore: 0.5,
        piiScrubbed: false,
        messages: [
          { role: 'user', content: 'What is async/await?' },
          { role: 'assistant', content: '```python\ndef ok():\n    return 42\n```\nVague low quality reply.' }
        ]
      },
      {
        id: 'ex_gold_winner',
        sourceUserId: userIdOptIn,
        qualityScore: 0.85,
        piiScrubbed: true,
        rejectedResponse: 'Old bad TS draft',
        messages: [
          { role: 'user', content: 'Write TS sum helper' },
          { role: 'assistant', content: '```ts\nexport const sum = (a: number, b: number): number => a + b;\n```' }
        ]
      }
    ];
    fs.writeFileSync(inputJsonl, rows.map(r => JSON.stringify(r)).join('\n') + '\n', 'utf8');

    // Spin up ephemeral local mock Ollama /api/chat judge server
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
      });
      req.on('end', () => {
        const isLow = body.includes('Vague low quality reply');
        const payload = isLow
          ? { accuracy: 2, clarity: 2, no_hallucination: 3, overall_score: 2, reason: 'Too vague' }
          : { accuracy: 5, clarity: 5, no_hallucination: 5, overall_score: 5, reason: 'Clean TS code' };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: { content: JSON.stringify(payload) } }));
      });
    });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;

    try {
      const scriptPath = path.resolve(process.cwd(), '..', 'training', 'scripts', 'offline_batch_filter.py');
      const exitCode = await new Promise<number | null>((resolve, reject) => {
        const child = spawn(
          'python',
          [scriptPath, '--input', inputJsonl, '--output-dir', outDir, '--ollama-url', `http://127.0.0.1:${port}`],
          { stdio: 'pipe' }
        );
        child.on('error', reject);
        child.on('close', code => resolve(code));
      });
      expect(exitCode).toBe(0);

      const report = JSON.parse(fs.readFileSync(path.join(outDir, 'gold_filter_report.json'), 'utf8'));
      expect(report.total_read).toBe(4);
      expect(report.dropped_code_syntax).toBe(2);
      expect(report.dropped_judge_low).toBe(1);
      expect(report.gold_sft_count).toBe(1);
      expect(report.gold_dpo_count).toBe(1);

      const goldSft = fs.readFileSync(path.join(outDir, 'gold_sft.jsonl'), 'utf8');
      expect(goldSft).toContain('ex_gold_winner');
      expect(goldSft).not.toContain('ex_bad_py');
      expect(goldSft).not.toContain('ex_bad_ts');
      expect(goldSft).not.toContain('ex_low_judge');
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
});
