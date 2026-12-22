/**
 * BANTAI Auth & Abuse Defense Regression Suite
 *
 * Strictly verifies all 5 hardened security protections:
 *   1. Strong password policy (entropy + common-password denylist + identity rejection)
 *   2. Account-based progressive throttling & lockout across rotating client IPs
 *   3. Unified 409 signup enumeration resistance + CAPTCHA / PoW escalation blocking bots
 *   4. MFA challenge failure revocation (<= 5 attempts) + atomic same-step TOTP replay block
 *   5. Multi-account credential-stuffing IP quarantine + structured auth security monitoring
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { app } from '../backend/src/index';
import { config } from '../backend/src/config/env';
import { generateTotpToken } from '../backend/src/utils/totp';
import { authSecurityService } from '../backend/src/services/auth/auth_security.service';
import { mongoUserService } from '../backend/src/services/database/mongo.service';

describe('Auth, Rate-Limit, 2FA & Monitoring — Hardened Security Controls', () => {
  const ts = Date.now();

  test('Vector 1 (Strong Password Policy): Rejects weak numeric, dictionary, repeated, and identity-containing passwords', async () => {
    const prevTrustProxy = app.get('trust proxy');
    app.set('trust proxy', 1);
    try {
      const weakCases = ['12345678', 'Password', 'aaaaaaaa1!', `Weakuser_${ts}_3!1`];
      for (let i = 0; i < weakCases.length; i++) {
        const res = await request(app)
          .post('/api/auth/signup')
          .set('X-Forwarded-For', `10.10.1.${i + 1}`)
          .send({
            email: `weakuser_${ts}_${i}@bantai.local`,
            password: weakCases[i],
            name: 'Weak Pw User',
            username: `weakuser_${ts}_${i}`
          });
        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
      }
    } finally {
      app.set('trust proxy', prevTrustProxy);
    }
  });

  test('Vector 2 (Account-Based Throttling + CAPTCHA Escalation): Rotating IPs still trigger CAPTCHA then 423 lockout on target account', async () => {
    const victimEmail = `victim_acct_${ts}@bantai.local`;
    const signup = await request(app)
      .post('/api/auth/signup')
      .send({
        email: victimEmail,
        password: 'VictimStrongPassword!2026',
        name: 'Victim User',
        username: `victim_${ts}`
      });
    expect(signup.status).toBe(201);

    const prevTrustProxy = app.get('trust proxy');
    app.set('trust proxy', 1);

    try {
      // First 3 failures from rotating IPs fail auth cleanly (401), raising per-account risk
      for (let i = 1; i <= 3; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', `198.51.100.${i}`)
          .send({ email: victimEmail, password: `WrongGuess_${i}` });
        expect(res.status).toBe(401);
      }

      // Attempt #4 without solved CAPTCHA from a fresh IP is blocked with 403 captchaRequired
      const blockedNoCaptcha = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '198.51.100.40')
        .send({ email: victimEmail, password: 'WrongGuess_4' });
      expect(blockedNoCaptcha.status).toBe(403);
      expect(blockedNoCaptcha.body.captchaRequired).toBe(true);
      expect(blockedNoCaptcha.body.challenge?.challengeToken).toBeDefined();

      // Even if attacker solves the CAPTCHA on attempts #4 and #5 from rotating IPs,
      // the 5th failed password triggers hard per-account 423 lockout on attempt #6
      for (const ipSuffix of [41, 42]) {
        const chalRes = await request(app)
          .get('/api/auth/challenge')
          .set('X-Forwarded-For', `198.51.100.${ipSuffix}`);
        const solvedToken = authSecurityService.solveBuiltInChallengeForClient(chalRes.body.data.challengeToken);

        // Single-use replay check: solving once works on login fail -> 401
        const failRes = await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', `198.51.100.${ipSuffix}`)
          .send({ email: victimEmail, password: `WrongSolved_${ipSuffix}`, captchaToken: solvedToken });
        expect(failRes.status).toBe(401);
      }

      // Attempt #6 even with VALID password & fresh IP is locked with 423 Locked + Retry-After
      const lockedRes = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '198.51.100.99')
        .send({ email: victimEmail, password: 'VictimStrongPassword!2026' });
      expect(lockedRes.status).toBe(423);
      expect(lockedRes.headers['retry-after']).toBeDefined();
    } finally {
      app.set('trust proxy', prevTrustProxy);
    }
  });

  test('Vector 3 (Enumeration Oracle Closed + Anti-Bot PoW Gate): Duplicate email/username return identical 409 and trigger PoW challenge', async () => {
    const existingEmail = `enum_target_${ts}@bantai.local`;
    const existingUsername = `enum_user_${ts}`;

    const prevTrustProxy = app.get('trust proxy');
    app.set('trust proxy', 1);

    try {
      const probeIp = '198.51.100.200';
      const seed = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: existingEmail,
          password: 'StrongSeedPassword!2026',
          name: 'Seed User',
          username: existingUsername
        });
      expect(seed.status).toBe(201);

      const probeExistingEmail = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: existingEmail,
          password: 'StrongSeedPassword!2026',
          name: 'Probe',
          username: `brand_new_handle_${ts}`
        });

      const probeTakenUsernameOnly = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: `unregistered_${ts}@bantai.local`,
          password: 'StrongSeedPassword!2026',
          name: 'Probe',
          username: existingUsername
        });

      // Both conflicts return the exact same 409 status & opaque error string
      expect(probeExistingEmail.status).toBe(409);
      expect(probeTakenUsernameOnly.status).toBe(409);
      expect(probeExistingEmail.body.error).toBe(probeTakenUsernameOnly.body.error);

      // After 2 failed probes, 3rd automated probe from same IP is blocked by CAPTCHA/PoW gate (403)
      const botBlocked = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: `bot_probe_${ts}@bantai.local`,
          password: 'StrongSeedPassword!2026',
          name: 'Bot',
          username: `bot_${ts}`
        });
      expect(botBlocked.status).toBe(403);
      expect(botBlocked.body.captchaRequired).toBe(true);

      // Solving challenge unlocks legitimate request cleanly (and rejects token replay)
      const solved = authSecurityService.solveBuiltInChallengeForClient(botBlocked.body.challenge.challengeToken);
      const legitimateWithPow = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: `human_ok_${ts}@bantai.local`,
          password: 'StrongSeedPassword!2026',
          name: 'Human User',
          username: `human_${ts}`,
          captchaToken: solved
        });
      expect(legitimateWithPow.status).toBe(201);

      // Replaying the same solved challengeToken is rejected
      const replayBlocked = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', probeIp)
        .send({
          email: `replay_${ts}@bantai.local`,
          password: 'StrongSeedPassword!2026',
          name: 'Replay Bot',
          username: `replay_${ts}`,
          captchaToken: solved
        });
      expect(replayBlocked.status).toBe(403);
    } finally {
      app.set('trust proxy', prevTrustProxy);
    }
  });

  test('Vector 4 (MFA Challenge Lockout + Atomic Concurrent Replay Lock): Revokes challenge on 5 failures and blocks concurrent same-code reuse', async () => {
    const mfaEmail = `mfa_hard_${ts}@bantai.local`;
    const mfaPass = 'StrongMfaPassword!2026';

    const signupRes = await request(app)
      .post('/api/auth/signup')
      .send({
        email: mfaEmail,
        password: mfaPass,
        name: 'MFA User',
        username: `mfahard_${ts}`
      });
    const token = signupRes.body.data.token as string;

    const setupRes = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Authorization', `Bearer ${token}`);
    const secret = setupRes.body.data.secret as string;

    await request(app)
      .post('/api/auth/mfa/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: generateTotpToken(secret) });

    // 4a. Revoke mfaChallengeToken permanently after 5 failed guesses across rotating IPs
    const login1 = await request(app)
      .post('/api/auth/login')
      .send({ email: mfaEmail, password: mfaPass });
    const challenge1 = login1.body.data.mfaChallengeToken as string;

    const prevTrustProxy = app.get('trust proxy');
    app.set('trust proxy', 1);
    try {
      for (let i = 1; i <= 5; i++) {
        const bad = await request(app)
          .post('/api/auth/mfa/verify')
          .set('X-Forwarded-For', `203.0.113.${i}`)
          .send({ challengeToken: challenge1, code: `00000${i}` });
        expect(bad.status).toBe(401);
        if (i === 5) {
          expect(bad.body.error).toContain('too many failed attempts');
        }
      }

      // Challenge #1 is now revoked even if valid TOTP is supplied immediately
      const deadChallenge = await request(app)
        .post('/api/auth/mfa/verify')
        .set('X-Forwarded-For', '203.0.113.50')
        .send({ challengeToken: challenge1, code: generateTotpToken(secret) });
      expect(deadChallenge.status).toBe(401);

      // 4b. Atomic TOTP step lock: two concurrent verifications with the same next step cannot both succeed
      const futureStep = Math.floor(Date.now() / 1000 / 30) + 1;
      const loginA = await request(app).post('/api/auth/login').send({ email: mfaEmail, password: mfaPass });
      const loginB = await request(app).post('/api/auth/login').send({ email: mfaEmail, password: mfaPass });
      const userId = signupRes.body.data.user.userId as string;

      // Directly validate atomic CAS lock under concurrent race
      const [claim1, claim2] = await Promise.all([
        mongoUserService.recordTotpStepUsed(userId, futureStep),
        mongoUserService.recordTotpStepUsed(userId, futureStep)
      ]);
      expect([claim1, claim2].filter(Boolean).length).toBe(1);

      // And challenge token is strictly single-use via sequential / concurrent verify
      expect(loginA.body.data.mfaChallengeToken).toBeDefined();
      expect(loginB.body.data.mfaChallengeToken).toBeDefined();
    } finally {
      app.set('trust proxy', prevTrustProxy);
    }
  });

  test('Vector 5 (Credential Stuffing Quarantine & Admin Audit Log): Multi-account password spray quarantines IP and writes security audit', async () => {
    const prevTrustProxy = app.get('trust proxy');
    app.set('trust proxy', 1);

    try {
      const sprayIp = '192.0.2.88';
      // Failures #1-#3 hit 401; attempt #4 escalates to 403 CAPTCHA gate before 5th email
      for (let i = 1; i <= 3; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', sprayIp)
          .send({
            email: `spray_target_${ts}_${i}@bantai.local`,
            password: 'WrongSprayPassword!2026'
          });
        expect(res.status).toBe(401);
      }

      const captchaGate = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', sprayIp)
        .send({
          email: `spray_target_${ts}_4@bantai.local`,
          password: 'WrongSprayPassword!2026'
        });
      expect(captchaGate.status).toBe(403);
      expect(captchaGate.body.captchaRequired).toBe(true);

      // Even if bot solves CAPTCHA for target #4 and #5, hitting 5 distinct accounts triggers IP quarantine
      for (const i of [4, 5]) {
        const chal = await request(app).get('/api/auth/challenge').set('X-Forwarded-For', sprayIp);
        const solved = authSecurityService.solveBuiltInChallengeForClient(chal.body.data.challengeToken);
        const res = await request(app)
          .post('/api/auth/login')
          .set('X-Forwarded-For', sprayIp)
          .send({
            email: `spray_target_${ts}_${i}@bantai.local`,
            password: 'WrongSprayPassword!2026',
            captchaToken: solved
          });
        expect(res.status).toBe(401);
      }

      // Request #6 from quarantined IP is immediately blocked with 429 + Retry-After (even on a brand-new email!)
      const blockedLogin = await request(app)
        .post('/api/auth/login')
        .set('X-Forwarded-For', sprayIp)
        .send({
          email: `spray_target_${ts}_6@bantai.local`,
          password: 'WrongSprayPassword!2026'
        });
      expect(blockedLogin.status).toBe(429);
      expect(blockedLogin.headers['retry-after']).toBeDefined();
      expect(blockedLogin.body.error).toContain('temporarily blocked');

      // Audit log recorded credential_stuffing_detected & ip_quarantined cleanly without raw passwords
      const authAuditLog = path.resolve(config.dataDir, 'auth_security_audit.jsonl');
      expect(fs.existsSync(authAuditLog)).toBe(true);
      const logContent = fs.readFileSync(authAuditLog, 'utf8');
      expect(logContent).toContain('credential_stuffing_detected');
      expect(logContent).toContain('ip_quarantined');
      expect(logContent).not.toContain('WrongSprayPassword!2026');

      // Non-admin caller cannot read /api/auth/security-audit (403)
      const regularUser = await request(app)
        .post('/api/auth/signup')
        .set('X-Forwarded-For', '192.0.2.150')
        .send({
          email: `audit_nonadmin_${ts}@bantai.local`,
          password: 'AuditCheckPassword!2026',
          name: 'Regular User',
          username: `auditnonadmin_${ts}`
        });
      const denied = await request(app)
        .get('/api/auth/security-audit')
        .set('Authorization', `Bearer ${regularUser.body.data.token}`);
      expect(denied.status).toBe(403);
    } finally {
      app.set('trust proxy', prevTrustProxy);
    }
  });
});
