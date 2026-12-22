import request from 'supertest';
import fs from 'fs';
import path from 'path';
import { app } from '../backend/src/index';
import { config } from '../backend/src/config/env';

describe('Authentication & Protected Route Endpoints', () => {
  const uniqueEmail = `test_auth_${Date.now()}@bantai.ai`;
  const password = 'BantaiSecurePassword2026!';
  let authToken = '';

  test('POST /api/auth/signup - creates user and returns JWT token', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email: uniqueEmail,
        password,
        name: 'Aarav Sharma',
        username: `aarav_${Date.now().toString().slice(-4)}`
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe(uniqueEmail);
    expect(res.body.data.user.hasPassword).toBe(true);
    authToken = res.body.data.token;
  });

  test('POST /api/auth/login - authenticates valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: uniqueEmail,
        password
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
  });

  test('POST /api/auth/login - rejects invalid password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: uniqueEmail,
        password: 'WrongPassword123'
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/auth/me - requires valid JWT token', async () => {
    // Without token
    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);

    // With valid token
    const authRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${authToken}`);

    expect(authRes.status).toBe(200);
    expect(authRes.body.data.email).toBe(uniqueEmail);
  });

  test('Phone OTP flow - sends masked OTP to outbox, enforces cooldown/attempt limits, logs in with UID, and blocks replay', async () => {
    const suffix = String(Date.now()).slice(-8);
    const e164Phone = `+9191${suffix}`;
    const rawPhone = `+91 91${suffix.slice(0, 3)}-${suffix.slice(3)}`;
    const sendRes = await request(app)
      .post('/api/auth/phone/send-otp')
      .send({ phone: rawPhone });

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.challengeId).toBeDefined();
    expect(sendRes.body.data.maskedPhone).toContain(suffix.slice(-4));
    expect(JSON.stringify(sendRes.body)).not.toMatch(/"otp"\s*:/);

    // Resend within 60s cooldown must be blocked with 429
    const cooldownRes = await request(app)
      .post('/api/auth/phone/send-otp')
      .send({ phone: e164Phone });
    expect(cooldownRes.status).toBe(429);

    const outboxPath = path.join(path.resolve(process.env.DATA_DIR || config.dataDir), 'sms_outbox.jsonl');
    expect(fs.existsSync(outboxPath)).toBe(true);
    const lines = fs.readFileSync(outboxPath, 'utf8').trim().split('\n');
    const lastEntry = JSON.parse(lines[lines.length - 1]) as { to: string; otp: string };
    expect(lastEntry.to).toBe(e164Phone);
    expect(lastEntry.otp).toMatch(/^\d{6}$/);

    // Wrong OTP attempt fails cleanly without authenticating
    const badCode = lastEntry.otp === '000000' ? '111111' : '000000';
    const badRes = await request(app)
      .post('/api/auth/phone/verify-otp')
      .send({
        challengeId: sendRes.body.data.challengeId,
        phone: e164Phone,
        code: badCode
      });
    expect(badRes.status).toBe(401);

    // Correct OTP succeeds and issues UID-backed account & JWT
    const verifyRes = await request(app)
      .post('/api/auth/phone/verify-otp')
      .send({
        challengeId: sendRes.body.data.challengeId,
        phone: e164Phone,
        code: lastEntry.otp,
        name: 'Kabir Phone'
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.token).toBeDefined();
    expect(verifyRes.body.data.user.phone).toBe(e164Phone);
    expect(verifyRes.body.data.user.phoneVerified).toBe(true);
    expect(verifyRes.body.data.user.phoneHash).toBeUndefined();
    expect(verifyRes.body.data.user.hasPassword).toBe(false);
    expect(verifyRes.body.data.user.userId).toBeDefined();

    // Replay of already-used OTP challenge is rejected
    const replayRes = await request(app)
      .post('/api/auth/phone/verify-otp')
      .send({
        challengeId: sendRes.body.data.challengeId,
        phone: e164Phone,
        code: lastEntry.otp
      });
    expect(replayRes.status).toBe(401);
  });

  test('Phone OTP locks challenge after 5 wrong attempts', async () => {
    const lockPhone = `+9192${String(Date.now()).slice(-8)}`;
    const sendRes = await request(app)
      .post('/api/auth/phone/send-otp')
      .send({ phone: lockPhone });
    expect(sendRes.status).toBe(200);
    const { challengeId } = sendRes.body.data;

    for (let i = 0; i < 4; i++) {
      const r = await request(app)
        .post('/api/auth/phone/verify-otp')
        .send({ challengeId, phone: lockPhone, code: '000001' });
      expect(r.status).toBe(401);
    }

    const fifth = await request(app)
      .post('/api/auth/phone/verify-otp')
      .send({ challengeId, phone: lockPhone, code: '000001' });
    expect(fifth.status).toBe(429);
  });
});
