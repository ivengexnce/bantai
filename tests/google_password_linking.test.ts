import request from 'supertest';
import crypto from 'crypto';
import { app } from '../backend/src/index';
import { mongoUserService } from '../backend/src/services/database/mongo.service';
import { signToken } from '../backend/src/utils/jwt';
import { generateTotpToken } from '../backend/src/utils/totp';
import { DEFAULT_USER_PREFERENCES, DEFAULT_LEARNING_CONSENT } from '@bantai/shared';

describe('Google OAuth Initial Password Linking & Dual Login', () => {
  test('Google OAuth user starts with hasPassword=false, can disable MFA without password, add password, and log in with email+password', async () => {
    const uid = crypto.randomUUID();
    const googleEmail = `google_dual_${Date.now()}@gmail.com`;
    const now = new Date().toISOString();

    await mongoUserService.createUser({
      userId: uid,
      email: googleEmail,
      name: 'Google Dual User',
      username: `gdual_${Date.now().toString().slice(-5)}`,
      role: 'user',
      status: 'active',
      preferences: { ...DEFAULT_USER_PREFERENCES },
      learningConsent: { ...DEFAULT_LEARNING_CONSENT },
      subscriptionPlan: 'free',
      createdAt: now,
      updatedAt: now,
      lastLoginAt: now,
      oauthProvider: 'google',
      oauthId: `sub_${uid}`,
      tokenVersion: 0,
      mfaEnabled: false
    });

    const googleToken = signToken({ userId: uid, email: googleEmail, role: 'user', tokenVersion: 0 });

    const meBefore = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${googleToken}`);
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.data.hasPassword).toBe(false);

    // Password login before setting a password must fail cleanly
    const beforeSetLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: googleEmail, password: 'InitialGooglePass!2026' });
    expect(beforeSetLogin.status).toBe(401);

    // Passwordless Google user can still enroll and disable TOTP MFA cleanly
    const mfaSetup = await request(app)
      .post('/api/auth/mfa/setup')
      .set('Authorization', `Bearer ${googleToken}`)
      .send({});
    expect(mfaSetup.status).toBe(200);

    const stepNow = Math.floor(Date.now() / 30000);
    const mfaConfirm = await request(app)
      .post('/api/auth/mfa/confirm')
      .set('Authorization', `Bearer ${googleToken}`)
      .send({ code: generateTotpToken(mfaSetup.body.data.secret, stepNow) });
    expect(mfaConfirm.status).toBe(200);
    const recoveryCode = mfaConfirm.body.data.recoveryCodes[0] as string;

    const mfaDisable = await request(app)
      .post('/api/auth/mfa/disable')
      .set('Authorization', `Bearer ${googleToken}`)
      .send({ code: recoveryCode });
    expect(mfaDisable.status).toBe(200);
    expect(mfaDisable.body.data.user.mfaEnabled).toBe(false);
    const activeTokenAfterMfa = mfaDisable.body.data.token as string;
    expect(activeTokenAfterMfa).toBeTruthy();

    // Initial password setup succeeds without currentPassword and sets hasPassword=true
    const newPass = 'DualLoginStrongPass!2026';
    const setPassRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${activeTokenAfterMfa}`)
      .send({ newPassword: newPass });
    expect(setPassRes.status).toBe(200);
    expect(setPassRes.body.data.user.hasPassword).toBe(true);
    expect(setPassRes.body.data.user.oauthProvider).toBe('google');
    const rotatedToken = setPassRes.body.data.token as string;

    // Now email + password login works for the same UID while keeping Google OAuth linked
    const passLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: googleEmail, password: newPass });
    expect(passLoginRes.status).toBe(200);
    expect(passLoginRes.body.data.user.userId).toBe(uid);
    expect(passLoginRes.body.data.user.hasPassword).toBe(true);
    expect(passLoginRes.body.data.user.oauthProvider).toBe('google');

    // Once password exists, changing password without currentPassword is strictly blocked (400)
    const missingCurrent = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${rotatedToken}`)
      .send({ newPassword: 'AnotherStrongPass!2027' });
    expect(missingCurrent.status).toBe(400);
  });
});
