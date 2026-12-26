import crypto from 'crypto';
import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { mongoUserService, computePhoneHash } from '../services/database/mongo.service';
import { signToken, signMfaChallengeToken, verifyToken, revokeToken } from '../utils/jwt';
import { AuthenticatedRequest, validateCsrfForCookieRequest } from '../middleware/auth.middleware';
import { config } from '../config/env';
import { sanitizeForLog, sendInternalError } from '../utils/security';
import { SESSION_COOKIE_NAME, clearAuthCookies, parseCookies, setAuthCookies } from '../utils/cookies';
import { mailerService } from '../services/mail/mailer.service';
import { maskPhone, normalizePhoneE164, SmsConfigurationError, smsService } from '../services/sms/sms.service';
import { stateStore } from '../services/state/state_store.service';
import { learningService } from '../services/learning/learning.service';
import { DEMO_USER_EMAIL, DEMO_USER_ID, seedDemoWorkspace } from '../services/demo/demo-seed.service';
import {
  authSecurityService,
  getNormalizedClientIp,
  isPasswordContainingIdentity,
  maskEmailForAudit
} from '../services/auth/auth_security.service';
import {
  buildOtpAuthUri,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPasswordResetToken,
  hashSecretToken,
  verifyTotpToken
} from '../utils/totp';
import {
  SignupRequestSchema,
  LoginRequestSchema,
  ChangePasswordSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  MfaVerifyChallengeSchema,
  MfaCodeSchema,
  MfaDisableSchema,
  GoogleAuthRequestSchema,
  PhoneSendOtpSchema,
  PhoneVerifyOtpSchema,
  UpdatePreferencesSchema,
  UpdateConsentSchema,
  UpdateProfileSchema,
  DEFAULT_USER_PREFERENCES,
  DEFAULT_LEARNING_CONSENT,
  MongoUser
} from '@bantai/shared';

const BCRYPT_ROUNDS = 12;
const PHONE_OTP_TTL_MS = 5 * 60 * 1000;
const PHONE_OTP_COOLDOWN_MS = 60 * 1000;
const PHONE_OTP_MAX_ATTEMPTS = 5;

interface PhoneOtpChallengeRecord {
  phoneHash: string;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
}

function hashPhoneOtp(challengeId: string, phoneHash: string, otp: string): string {
  return crypto
    .createHmac('sha256', `${config.jwtSecret}:bantai-phone-otp-v1`)
    .update(`${challengeId}:${phoneHash}:${otp}`)
    .digest('hex');
}

export class AuthController {
  async issueChallenge(req: Request, res: Response) {
    const ip = getNormalizedClientIp(req);
    return res.json({
      success: true,
      data: authSecurityService.issueBuiltInChallenge(ip)
    });
  }

  async getSecurityAudit(_req: AuthenticatedRequest, res: Response) {
    return res.json({
      success: true,
      data: authSecurityService.getRecentAuditEvents(100)
    });
  }

  private async enforceCaptcha(
    req: Request,
    res: Response,
    action: 'signup' | 'login' | 'forgot',
    email: string | undefined,
    captchaToken: string | undefined
  ): Promise<boolean> {
    const ip = getNormalizedClientIp(req);
    if (!authSecurityService.isCaptchaRequiredForRequest(action, ip, email)) {
      return true;
    }

    const ok = await authSecurityService.verifyCaptchaSubmission(captchaToken, ip);
    if (!ok) {
      authSecurityService.logAuditEvent({
        eventType: 'captcha_failed',
        severity: 'medium',
        ip,
        targetMasked: maskEmailForAudit(email),
        detail: `Bot/CAPTCHA challenge missing or invalid on ${action}`
      });
      res.status(403).json({
        success: false,
        error: 'Human verification challenge required.',
        captchaRequired: true,
        challenge: authSecurityService.issueBuiltInChallenge(ip)
      });
      return false;
    }
    return true;
  }

  async signup(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = SignupRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        authSecurityService.recordIpSignupAttempt(ip, true);
        authSecurityService.logAuditEvent({
          eventType: 'signup_rejected',
          severity: 'info',
          ip,
          detail: parsed.error.issues[0].message
        });
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const { email, password, name, username, phone, sex, address, captchaToken } = parsed.data;

      if (!(await this.enforceCaptcha(req, res, 'signup', email, captchaToken))) {
        return;
      }

      if (isPasswordContainingIdentity(password, email, username)) {
        authSecurityService.recordIpSignupAttempt(ip, true);
        return res.status(400).json({
          success: false,
          error: 'Password cannot contain your email address or username'
        });
      }

      let normalizedPhone: string | undefined;
      if (phone && phone.trim()) {
        const parsedPhone = normalizePhoneE164(phone);
        if (!parsedPhone) {
          return res.status(400).json({
            success: false,
            error: 'Enter a valid phone number with country code (e.g. +919876543210).'
          });
        }
        normalizedPhone = parsedPhone;
      }

      // Check email, username, and phone cleanly and emit identical 409 response to prevent account enumeration
      const [existingEmail, existingUsername, existingPhone] = await Promise.all([
        mongoUserService.findByEmail(email),
        mongoUserService.findByUsername(username),
        normalizedPhone ? mongoUserService.findByPhone(normalizedPhone) : Promise.resolve(null)
      ]);
      if (existingEmail || existingUsername || existingPhone) {
        authSecurityService.recordIpSignupAttempt(ip, false);
        authSecurityService.recordIpFailure(ip, email, 'signup');
        authSecurityService.logAuditEvent({
          eventType: 'signup_rejected',
          severity: 'medium',
          ip,
          targetMasked: maskEmailForAudit(email),
          detail: 'Duplicate email, username, or phone during registration'
        });
        return res.status(409).json({
          success: false,
          error: 'Unable to complete registration with provided credentials.'
        });
      }

      const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
      const passwordHash = await bcrypt.hash(password, salt);

      const userId = crypto.randomUUID();
      const now = new Date().toISOString();

      const newUser: MongoUser = {
        userId,
        email: email.toLowerCase(),
        name,
        username: username.toLowerCase(),
        ...(normalizedPhone ? { phone: normalizedPhone, phoneVerified: false } : {}),
        ...(sex ? { sex } : {}),
        ...(address && address.trim() ? { address: address.trim() } : {}),
        passwordHash,
        role: 'user',
        status: 'active',
        preferences: { ...DEFAULT_USER_PREFERENCES },
        learningConsent: { ...DEFAULT_LEARNING_CONSENT },
        subscriptionPlan: 'free',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
        oauthProvider: 'local',
        tokenVersion: 0,
        mfaEnabled: false
      };

      const safeProfile = await mongoUserService.createUser(newUser);
      const token = signToken({
        userId: safeProfile.userId,
        email: safeProfile.email,
        role: safeProfile.role,
        tokenVersion: 0
      });
      setAuthCookies(res, token, req);
      authSecurityService.recordIpSignupAttempt(ip, false);
      authSecurityService.logAuditEvent({
        eventType: 'signup_success',
        severity: 'info',
        ip,
        userId: safeProfile.userId,
        targetMasked: maskEmailForAudit(safeProfile.email),
        detail: 'Account registered'
      });

      return res.status(201).json({
        success: true,
        data: { user: safeProfile, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.signup', err);
    }
  }

  async login(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = LoginRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const { email, password, captchaToken } = parsed.data;

      // Account-based progressive lockout check (independent of caller IP)
      const acctLock = authSecurityService.checkAccountLockout(email);
      if (acctLock.locked) {
        if (acctLock.retryAfterSec) {
          res.setHeader('Retry-After', String(acctLock.retryAfterSec));
        }
        return res.status(423).json({
          success: false,
          error: 'Account temporarily locked due to repeated failed sign-in attempts. Try again later or reset your password.',
          retryAfterSec: acctLock.retryAfterSec
        });
      }

      if (!(await this.enforceCaptcha(req, res, 'login', email, captchaToken))) {
        return;
      }

      const user = await mongoUserService.findByEmail(email);

      if (!user || !user.passwordHash) {
        await bcrypt.compare(password, '$2a$12$invalidhashplaceholderpadding0000000000000000000000000');
        authSecurityService.recordAccountFailure(email, ip, 'unknown_or_oauth_account');
        authSecurityService.recordIpFailure(ip, email, 'login');
        return res.status(401).json({ success: false, error: 'Invalid email or password' });
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid || user.status !== 'active') {
        authSecurityService.recordAccountFailure(email, ip, 'invalid_password_or_inactive');
        authSecurityService.recordIpFailure(ip, email, 'login');
        return res.status(401).json({ success: false, error: 'Invalid email or password' });
      }

      if (user.mfaEnabled && user.mfaSecret) {
        const mfaChallengeToken = signMfaChallengeToken({
          userId: user.userId,
          email: user.email,
          role: user.role,
          tokenVersion: user.tokenVersion ?? 0
        });
        return res.json({
          success: true,
          data: { mfaRequired: true, mfaChallengeToken }
        });
      }

      authSecurityService.clearAccountFailures(email);
      await mongoUserService.updateLastLogin(user.userId);
      const safeProfile = await mongoUserService.findSafeProfileById(user.userId);
      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      authSecurityService.logAuditEvent({
        eventType: 'login_success',
        severity: 'info',
        ip,
        userId: user.userId,
        targetMasked: maskEmailForAudit(user.email),
        detail: 'Password login succeeded'
      });

      return res.json({
        success: true,
        data: { user: safeProfile, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.login', err);
    }
  }

  async mfaVerifyChallenge(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = MfaVerifyChallengeSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      let decoded;
      try {
        decoded = verifyToken(parsed.data.challengeToken, 'mfa_challenge');
      } catch {
        return res.status(401).json({ success: false, error: 'Invalid or expired MFA challenge token.' });
      }

      const user = await mongoUserService.findById(decoded.userId);
      if (!user || !user.mfaEnabled || !user.mfaSecret || user.status !== 'active') {
        return res.status(401).json({ success: false, error: 'MFA verification failed.' });
      }
      if ((decoded.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
        return res.status(401).json({ success: false, error: 'MFA challenge invalidated.' });
      }

      const code = parsed.data.code.trim();
      const totpRes = verifyTotpToken(user.mfaSecret, code, user.mfaLastUsedStep);
      let verified = false;

      if (totpRes.valid && totpRes.matchedStep !== undefined) {
        const claimed = await mongoUserService.recordTotpStepUsed(user.userId, totpRes.matchedStep);
        if (!claimed) {
          authSecurityService.logAuditEvent({
            eventType: 'mfa_replay_blocked',
            severity: 'high',
            ip,
            userId: user.userId,
            targetMasked: maskEmailForAudit(user.email),
            detail: `Blocked concurrent TOTP step replay (step=${totpRes.matchedStep})`
          });
        } else {
          verified = true;
        }
      } else {
        verified = await mongoUserService.consumeRecoveryCode(user.userId, hashSecretToken(code));
      }

      if (!verified) {
        const mfaFail = authSecurityService.recordMfaChallengeFailure(decoded.jti, user.email, ip);
        authSecurityService.recordIpFailure(ip, user.email, 'mfa');
        if (mfaFail.locked) {
          revokeToken(decoded.jti, decoded.exp);
          return res.status(401).json({
            success: false,
            error: 'MFA challenge invalidated after too many failed attempts. Please log in again.'
          });
        }
        return res.status(401).json({ success: false, error: 'Invalid or already-used verification code.' });
      }

      // Single-use MFA challenge consumption + reset lockout counters
      authSecurityService.clearMfaChallengeFailures(decoded.jti);
      revokeToken(decoded.jti, decoded.exp);
      authSecurityService.clearAccountFailures(user.email);

      await mongoUserService.updateLastLogin(user.userId);
      const safeProfile = await mongoUserService.findSafeProfileById(user.userId);
      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      authSecurityService.logAuditEvent({
        eventType: 'login_success',
        severity: 'info',
        ip,
        userId: user.userId,
        targetMasked: maskEmailForAudit(user.email),
        detail: 'MFA login succeeded'
      });

      return res.json({
        success: true,
        data: { user: safeProfile, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.mfaVerifyChallenge', err);
    }
  }

  async mfaSetup(req: AuthenticatedRequest, res: Response) {
    try {
      const user = await mongoUserService.findById(req.user!.userId);
      if (!user) return res.status(404).json({ success: false, error: 'User not found' });

      const secret = generateTotpSecret();
      await mongoUserService.setPendingMfaSecret(user.userId, secret);
      const otpauthUri = buildOtpAuthUri(user.email, secret, 'BANTAI');

      return res.json({
        success: true,
        data: { secret, otpauthUri }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.mfaSetup', err);
    }
  }

  async mfaConfirm(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = MfaCodeSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const user = await mongoUserService.findById(req.user!.userId);
      if (!user || !user.mfaPendingSecret) {
        return res.status(400).json({ success: false, error: 'Initiate MFA setup before confirming.' });
      }

      const check = verifyTotpToken(user.mfaPendingSecret, parsed.data.code);
      if (!check.valid) {
        return res.status(400).json({ success: false, error: 'Invalid 6-digit authenticator code.' });
      }

      const recoveryCodes = generateRecoveryCodes(8);
      const hashes = recoveryCodes.map(c => hashSecretToken(c));
      const updatedUser = await mongoUserService.enableMfa(user.userId, user.mfaPendingSecret, hashes);
      if (check.matchedStep !== undefined) {
        await mongoUserService.recordTotpStepUsed(user.userId, check.matchedStep);
      }

      return res.json({
        success: true,
        data: { user: updatedUser, recoveryCodes }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.mfaConfirm', err);
    }
  }

  async mfaDisable(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = MfaDisableSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const user = await mongoUserService.findById(req.user!.userId);
      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      if (user.passwordHash) {
        if (!parsed.data.currentPassword) {
          return res.status(400).json({ success: false, error: 'Current password is required' });
        }
        const pwOk = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
        if (!pwOk) {
          return res.status(401).json({ success: false, error: 'Current password is incorrect' });
        }
      }

      if (user.mfaEnabled && user.mfaSecret) {
        const totpRes = verifyTotpToken(user.mfaSecret, parsed.data.code, user.mfaLastUsedStep);
        let codeOk = totpRes.valid;
        if (!codeOk) {
          codeOk = await mongoUserService.consumeRecoveryCode(user.userId, hashSecretToken(parsed.data.code));
        }
        if (!codeOk) {
          return res.status(401).json({ success: false, error: 'Invalid MFA or recovery code' });
        }
      }

      const updatedUser = await mongoUserService.disableMfa(user.userId);
      const freshUser = await mongoUserService.findById(user.userId);
      const freshToken = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: freshUser?.tokenVersion ?? ((user.tokenVersion ?? 0) + 1)
      });
      setAuthCookies(res, freshToken, req);

      return res.json({
        success: true,
        data: { user: updatedUser, token: freshToken }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.mfaDisable', err);
    }
  }

  async createPasswordResetTokenForUser(email: string): Promise<string | null> {
    const user = await mongoUserService.findByEmail(email);
    if (!user || user.status !== 'active') return null;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashPasswordResetToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await mongoUserService.setPasswordResetToken(user.userId, tokenHash, expiresAt);
    return rawToken;
  }

  async forgotPassword(req: Request, res: Response) {
    try {
      const parsed = ForgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      if (!(await this.enforceCaptcha(req, res, 'forgot', parsed.data.email, parsed.data.captchaToken))) {
        return;
      }

      // Never return reset tokens in HTTP responses or distinguish existing vs non-existing emails
      const rawToken = await this.createPasswordResetTokenForUser(parsed.data.email);
      if (rawToken) {
        try {
          await mailerService.sendPasswordResetEmail(parsed.data.email.trim().toLowerCase(), rawToken, 15);
        } catch (mailErr) {
          // Log sanitized error without leaking email existence externally
          console.error('[AuthController.forgotPassword] Delivery error:', sanitizeForLog(mailErr));
        }
      }

      return res.json({
        success: true,
        message: 'If an account matches that email, password reset instructions have been sent.'
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.forgotPassword', err);
    }
  }

  async resetPassword(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = ResetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const tokenHash = hashPasswordResetToken(parsed.data.token);
      const user = await mongoUserService.findByValidPasswordResetToken(tokenHash);
      if (!user || user.status !== 'active') {
        return res.status(400).json({ success: false, error: 'Invalid or expired password reset token.' });
      }

      if (isPasswordContainingIdentity(parsed.data.newPassword, user.email, user.username)) {
        return res.status(400).json({
          success: false,
          error: 'New password cannot contain your email address or username'
        });
      }

      const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
      const newHash = await bcrypt.hash(parsed.data.newPassword, salt);
      await mongoUserService.completePasswordReset(user.userId, newHash);
      authSecurityService.clearAccountFailures(user.email);
      authSecurityService.logAuditEvent({
        eventType: 'password_reset',
        severity: 'medium',
        ip,
        userId: user.userId,
        targetMasked: maskEmailForAudit(user.email),
        detail: 'Password reset completed via verified single-use token'
      });

      return res.json({
        success: true,
        message: 'Password has been reset and existing sessions invalidated.'
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.resetPassword', err);
    }
  }

  async changePassword(req: AuthenticatedRequest, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = ChangePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const user = await mongoUserService.findById(req.user!.userId);
      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      const hadPassword = Boolean(user.passwordHash);
      if (hadPassword && user.passwordHash) {
        if (!parsed.data.currentPassword) {
          return res.status(400).json({ success: false, error: 'Current password is required' });
        }
        const validCurrent = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
        if (!validCurrent) {
          return res.status(401).json({ success: false, error: 'Current password is incorrect' });
        }
      }

      if (isPasswordContainingIdentity(parsed.data.newPassword, user.email, user.username)) {
        return res.status(400).json({
          success: false,
          error: 'New password cannot contain your email address or username'
        });
      }

      const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
      const newHash = await bcrypt.hash(parsed.data.newPassword, salt);
      const newTokenVersion = await mongoUserService.updatePasswordHash(user.userId, newHash);

      const newToken = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: newTokenVersion
      });
      setAuthCookies(res, newToken, req);
      authSecurityService.logAuditEvent({
        eventType: 'password_changed',
        severity: 'medium',
        ip,
        userId: user.userId,
        targetMasked: maskEmailForAudit(user.email),
        detail: hadPassword
          ? 'Password changed and prior sessions revoked'
          : 'Initial password added to OAuth/OTP account and prior sessions revoked'
      });

      const updatedUser = await mongoUserService.findSafeProfileById(user.userId);
      return res.json({
        success: true,
        message: hadPassword
          ? 'Password updated and previous sessions invalidated.'
          : 'Account password set. You can now sign in with email and password as well.',
        data: { token: newToken, user: updatedUser }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.changePassword', err);
    }
  }

  async googleAuth(req: Request, res: Response) {
    try {
      const parsed = GoogleAuthRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const googleClientId = (process.env.GOOGLE_CLIENT_ID || config.googleClientId || '').trim();
      let verifiedEmail = '';
      let verifiedName = 'Google User';
      let verifiedSub = '';
      let verifiedPicture: string | undefined;

      if (googleClientId) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        try {
          const verifyRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(parsed.data.idToken)}`,
            { signal: controller.signal }
          );
          if (!verifyRes.ok) {
            return res.status(401).json({ success: false, error: 'Invalid or expired Google ID token.' });
          }
          const info = (await verifyRes.json()) as {
            aud?: string;
            iss?: string;
            sub?: string;
            email?: string;
            email_verified?: string | boolean;
            name?: string;
            picture?: string;
            exp?: string;
          };
          const validIssuer = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
          const emailVerified = info.email_verified === true || info.email_verified === 'true';
          const notExpired = !info.exp || Number(info.exp) * 1000 > Date.now();
          if (!validIssuer || !emailVerified || !notExpired || info.aud !== googleClientId || !info.email || !info.sub) {
            return res.status(401).json({ success: false, error: 'Google token verification failed.' });
          }
          verifiedEmail = info.email.toLowerCase();
          verifiedName = (info.name || verifiedEmail.split('@')[0] || 'Google User').slice(0, 100);
          verifiedSub = info.sub;
          verifiedPicture = info.picture;
        } catch {
          return res.status(401).json({ success: false, error: 'Unable to verify Google token.' });
        } finally {
          clearTimeout(timeout);
        }
      } else if (config.enableDevMockOAuth) {
        verifiedEmail = `google_dev_${Date.now()}@bantai.local`;
        verifiedName = 'Google User (Dev)';
        verifiedSub = parsed.data.idToken.substring(0, 20);
      } else {
        return res.status(501).json({
          success: false,
          error: 'Google OAuth verification is not configured. Set GOOGLE_CLIENT_ID in environment variables.'
        });
      }

      let user = await mongoUserService.findByEmail(verifiedEmail);

      if (!user) {
        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        const baseHandle = verifiedEmail
          .split('@')[0]
          .replace(/[^a-zA-Z0-9_]/g, '_')
          .slice(0, 24) || 'user';
        let handle = baseHandle.length >= 3 ? baseHandle : `u_${baseHandle}`;
        if (await mongoUserService.findByUsername(handle)) {
          handle = `${handle.slice(0, 28)}_${crypto.randomBytes(3).toString('hex')}`;
        }

        const newUser: MongoUser = {
          userId,
          email: verifiedEmail,
          name: verifiedName,
          username: handle.toLowerCase(),
          ...(verifiedPicture ? { avatarUrl: verifiedPicture } : {}),
          role: 'user',
          status: 'active',
          preferences: { ...DEFAULT_USER_PREFERENCES },
          learningConsent: { ...DEFAULT_LEARNING_CONSENT },
          subscriptionPlan: 'free',
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
          oauthProvider: 'google',
          oauthId: verifiedSub,
          tokenVersion: 0,
          mfaEnabled: false
        };
        await mongoUserService.createUser(newUser);
        user = newUser;
      } else {
        if (user.status !== 'active') {
          return res.status(403).json({ success: false, error: 'Account is not active.' });
        }
        await mongoUserService.linkGoogleAccount(user.userId, verifiedSub, verifiedPicture);
        if (user.mfaEnabled && user.mfaSecret) {
          const mfaChallengeToken = signMfaChallengeToken({
            userId: user.userId,
            email: user.email,
            role: user.role,
            tokenVersion: user.tokenVersion ?? 0
          });
          return res.json({
            success: true,
            data: { mfaRequired: true, mfaChallengeToken }
          });
        }
      }

      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      const safe = await mongoUserService.findSafeProfileById(user.userId);

      return res.json({
        success: true,
        data: { user: safe, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.googleAuth', err);
    }
  }

  async sendPhoneOtp(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = PhoneSendOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const normalizedPhone = normalizePhoneE164(parsed.data.phone);
      if (!normalizedPhone) {
        return res.status(400).json({
          success: false,
          error: 'Enter a valid phone number with country code (e.g. +919876543210).'
        });
      }

      const phoneHash = computePhoneHash(normalizedPhone);
      if (!phoneHash) {
        return res.status(400).json({ success: false, error: 'Invalid phone number.' });
      }

      const cooldownKey = `phone_otp_cooldown:${phoneHash}`;
      const activeCooldown = await stateStore.get<{ until: number }>(cooldownKey);
      if (activeCooldown && activeCooldown.until > Date.now()) {
        const retryAfterSec = Math.max(1, Math.ceil((activeCooldown.until - Date.now()) / 1000));
        return res.status(429).json({
          success: false,
          error: `Please wait ${retryAfterSec}s before requesting another OTP.`
        });
      }

      const challengeId = crypto.randomUUID();
      const otp = String(crypto.randomInt(100000, 1000000));
      const challengeKey = `phone_otp:${challengeId}`;
      const record: PhoneOtpChallengeRecord = {
        phoneHash,
        otpHash: hashPhoneOtp(challengeId, phoneHash, otp),
        attempts: 0,
        maxAttempts: PHONE_OTP_MAX_ATTEMPTS
      };

      await stateStore.set(challengeKey, record, PHONE_OTP_TTL_MS);

      let dispatch;
      try {
        dispatch = await smsService.sendOtpSms(normalizedPhone, otp);
      } catch (err) {
        await stateStore.delete(challengeKey);
        if (err instanceof SmsConfigurationError) {
          return res.status(501).json({ success: false, error: err.message });
        }
        throw err;
      }

      await stateStore.set(cooldownKey, { until: Date.now() + PHONE_OTP_COOLDOWN_MS }, PHONE_OTP_COOLDOWN_MS);
      const maskedPhone = maskPhone(normalizedPhone);
      authSecurityService.logAuditEvent({
        eventType: 'phone_otp_sent',
        severity: 'info',
        ip,
        targetMasked: maskedPhone,
        detail: `Phone OTP dispatched via ${dispatch.transport}`
      });

      return res.json({
        success: true,
        data: {
          challengeId,
          maskedPhone,
          expiresInSeconds: Math.floor(PHONE_OTP_TTL_MS / 1000),
          deliveryTransport: dispatch.transport
        }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.sendPhoneOtp', err);
    }
  }

  async verifyPhoneOtp(req: Request, res: Response) {
    try {
      const ip = getNormalizedClientIp(req);
      const parsed = PhoneVerifyOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const normalizedPhone = normalizePhoneE164(parsed.data.phone);
      const phoneHash = normalizedPhone ? computePhoneHash(normalizedPhone) : undefined;
      if (!normalizedPhone || !phoneHash) {
        return res.status(400).json({
          success: false,
          error: 'Enter a valid phone number with country code (e.g. +919876543210).'
        });
      }

      const maskedPhone = maskPhone(normalizedPhone);
      const challengeKey = `phone_otp:${parsed.data.challengeId}`;
      const record = await stateStore.get<PhoneOtpChallengeRecord>(challengeKey);
      if (!record) {
        authSecurityService.recordIpFailure(ip, maskedPhone, 'login');
        return res.status(401).json({ success: false, error: 'Invalid or expired OTP challenge.' });
      }

      if (record.phoneHash !== phoneHash) {
        authSecurityService.recordIpFailure(ip, maskedPhone, 'login');
        return res.status(401).json({ success: false, error: 'Phone number does not match this OTP request.' });
      }

      if (record.attempts >= record.maxAttempts) {
        await stateStore.delete(challengeKey);
        return res.status(429).json({ success: false, error: 'Too many failed OTP attempts. Request a new OTP.' });
      }

      const expectedBuf = Buffer.from(record.otpHash, 'hex');
      const actualBuf = Buffer.from(hashPhoneOtp(parsed.data.challengeId, phoneHash, parsed.data.code.trim()), 'hex');
      const isMatch = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

      if (!isMatch) {
        const nextAttempts = record.attempts + 1;
        authSecurityService.recordIpFailure(ip, maskedPhone, 'login');
        if (nextAttempts >= record.maxAttempts) {
          await stateStore.delete(challengeKey);
          authSecurityService.logAuditEvent({
            eventType: 'phone_otp_locked',
            severity: 'high',
            ip,
            targetMasked: maskedPhone,
            detail: 'Phone OTP challenge invalidated after max failed attempts'
          });
          return res.status(429).json({
            success: false,
            error: 'Too many failed OTP attempts. Please request a new OTP.'
          });
        }
        await stateStore.set(challengeKey, { ...record, attempts: nextAttempts }, PHONE_OTP_TTL_MS);
        authSecurityService.logAuditEvent({
          eventType: 'phone_otp_failed',
          severity: 'medium',
          ip,
          targetMasked: maskedPhone,
          detail: `Invalid phone OTP (${record.maxAttempts - nextAttempts} attempts left)`
        });
        return res.status(401).json({
          success: false,
          error: `Invalid verification code (${record.maxAttempts - nextAttempts} attempts left).`
        });
      }

      // Single-use OTP: invalidate immediately on match
      await stateStore.delete(challengeKey);
      await stateStore.delete(`phone_otp_cooldown:${phoneHash}`);

      // Optional: if already authenticated, link & verify phone onto existing UID
      let authedUserId: string | null = null;
      try {
        const authHeader = req.headers.authorization;
        const cookies = parseCookies(req);
        const existingToken = authHeader?.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : cookies[SESSION_COOKIE_NAME] || '';
        if (existingToken) {
          const decoded = verifyToken(existingToken, 'session');
          const owner = await mongoUserService.findById(decoded.userId);
          if (owner && owner.status === 'active' && (decoded.tokenVersion ?? 0) === (owner.tokenVersion ?? 0)) {
            authedUserId = owner.userId;
          }
        }
      } catch {
        authedUserId = null;
      }

      if (authedUserId) {
        try {
          const safeLinked = await mongoUserService.linkVerifiedPhone(authedUserId, normalizedPhone);
          return res.json({ success: true, data: { user: safeLinked } });
        } catch (err) {
          return res.status(409).json({ success: false, error: (err as Error).message });
        }
      }

      let user = await mongoUserService.findByPhone(normalizedPhone);

      if (user) {
        if (user.status !== 'active') {
          return res.status(403).json({ success: false, error: 'Account is not active.' });
        }
        await mongoUserService.linkVerifiedPhone(user.userId, normalizedPhone);
        if (user.mfaEnabled && user.mfaSecret) {
          const mfaChallengeToken = signMfaChallengeToken({
            userId: user.userId,
            email: user.email,
            role: user.role,
            tokenVersion: user.tokenVersion ?? 0
          });
          return res.json({
            success: true,
            data: { mfaRequired: true, mfaChallengeToken }
          });
        }
      } else {
        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        const suffix = phoneHash.slice(0, 12);
        let handle = `phone_${suffix}`;
        if (await mongoUserService.findByUsername(handle)) {
          handle = `p_${suffix}_${crypto.randomBytes(2).toString('hex')}`;
        }

        const created = await mongoUserService.createUser({
          userId,
          email: `phone_${suffix}@phone.bantai.local`,
          name: parsed.data.name?.trim() || `User ${normalizedPhone.slice(-4)}`,
          username: handle,
          phone: normalizedPhone,
          phoneVerified: true,
          role: 'user',
          status: 'active',
          preferences: { ...DEFAULT_USER_PREFERENCES },
          learningConsent: { ...DEFAULT_LEARNING_CONSENT },
          subscriptionPlan: 'free',
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
          oauthProvider: 'phone',
          tokenVersion: 0,
          mfaEnabled: false
        });
        user = await mongoUserService.findById(created.userId);
      }

      if (!user) {
        return res.status(500).json({ success: false, error: 'Unable to complete phone login.' });
      }

      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      const safe = await mongoUserService.findSafeProfileById(user.userId);
      authSecurityService.logAuditEvent({
        eventType: 'login_success',
        severity: 'info',
        ip,
        userId: user.userId,
        targetMasked: maskedPhone,
        detail: 'Phone OTP authentication succeeded'
      });

      return res.json({
        success: true,
        data: { user: safe, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.verifyPhoneOtp', err);
    }
  }

  private isLoopbackWorkstationRequest(req: Request): boolean {
    if (!config.localWorkstationMode) return false;
    if (req.headers['x-forwarded-for']) return false;
    const remote = (req.socket?.remoteAddress || req.ip || '').trim();
    return remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  }

  async workstationSession(req: Request, res: Response) {
    try {
      if (!this.isLoopbackWorkstationRequest(req)) {
        return res.status(403).json({
          success: false,
          error: 'Local workstation session is disabled or restricted to direct loopback connections.'
        });
      }

      const workstationEmail = 'workstation@localhost.bantai';
      let user = await mongoUserService.findByEmail(workstationEmail);
      if (!user) {
        const now = new Date().toISOString();
        const created = await mongoUserService.createUser({
          userId: 'local_workstation_owner',
          email: workstationEmail,
          name: 'Local Workstation',
          username: 'local_workstation',
          role: 'user',
          status: 'active',
          preferences: { ...DEFAULT_USER_PREFERENCES },
          learningConsent: { ...DEFAULT_LEARNING_CONSENT },
          subscriptionPlan: 'free',
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
          oauthProvider: 'local',
          tokenVersion: 0,
          mfaEnabled: false
        });
        user = await mongoUserService.findById(created.userId);
      } else {
        await mongoUserService.updateLastLogin(user.userId);
      }

      if (!user || user.status !== 'active') {
        return res.status(403).json({ success: false, error: 'Local workstation profile unavailable.' });
      }

      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      const safeUser = await mongoUserService.findSafeProfileById(user.userId);

      return res.json({
        success: true,
        data: { user: safeUser, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.workstationSession', err);
    }
  }

  async demoSession(req: Request, res: Response) {
    try {
      let user = await mongoUserService.findById(DEMO_USER_ID);
      if (!user) {
        const now = new Date().toISOString();
        const created = await mongoUserService.createUser({
          userId: DEMO_USER_ID,
          email: DEMO_USER_EMAIL,
          name: 'Aarav Sharma',
          username: 'aarav_demo',
          role: 'user',
          status: 'active',
          preferences: { ...DEFAULT_USER_PREFERENCES },
          learningConsent: { ...DEFAULT_LEARNING_CONSENT },
          subscriptionPlan: 'free',
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
          oauthProvider: 'local',
          isDemo: true,
          tokenVersion: 0,
          mfaEnabled: false
        });
        user = await mongoUserService.findById(created.userId);
      } else {
        await mongoUserService.updateLastLogin(user.userId);
      }

      if (!user || user.status !== 'active') {
        return res.status(403).json({ success: false, error: 'Demo profile is unavailable.' });
      }

      await seedDemoWorkspace(user.userId, false);

      const token = signToken({
        userId: user.userId,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0
      });
      setAuthCookies(res, token, req);
      const safeUser = await mongoUserService.findSafeProfileById(user.userId);

      return res.json({
        success: true,
        data: { user: safeUser, token }
      });
    } catch (err) {
      return sendInternalError(res, 'AuthController.demoSession', err);
    }
  }

  async demoReset(req: AuthenticatedRequest, res: Response) {
    try {
      const current = await mongoUserService.findById(req.user!.userId);
      if (!current || (!current.isDemo && current.userId !== DEMO_USER_ID)) {
        return res.status(403).json({ success: false, error: 'Reset is restricted to the Demo profile.' });
      }
      await seedDemoWorkspace(current.userId, true);
      return res.json({ success: true, data: { reset: true } });
    } catch (err) {
      return sendInternalError(res, 'AuthController.demoReset', err);
    }
  }

  async session(req: Request, res: Response) {
    const localWorkstationAvailable = this.isLoopbackWorkstationRequest(req);
    const googleClientId = (process.env.GOOGLE_CLIENT_ID || config.googleClientId || '').trim() || null;
    const googleOAuthEnabled = Boolean(googleClientId);
    const phoneOtpEnabled = smsService.isDeliveryAvailable();
    try {
      const authHeader = req.headers.authorization;
      const cookies = parseCookies(req);
      let token = '';
      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7).trim();
      } else if (cookies[SESSION_COOKIE_NAME]) {
        token = cookies[SESSION_COOKIE_NAME];
      }

      if (!token) {
        return res.json({
          success: true,
          data: {
            authenticated: false,
            user: null,
            localWorkstationAvailable,
            googleOAuthEnabled,
            googleClientId,
            phoneOtpEnabled
          }
        });
      }

      const decoded = verifyToken(token, 'session');
      const fullUser = await mongoUserService.findById(decoded.userId);
      if (!fullUser || fullUser.status !== 'active' || (decoded.tokenVersion ?? 0) !== (fullUser.tokenVersion ?? 0)) {
        return res.json({
          success: true,
          data: {
            authenticated: false,
            user: null,
            localWorkstationAvailable,
            googleOAuthEnabled,
            googleClientId,
            phoneOtpEnabled
          }
        });
      }

      const safeUser = await mongoUserService.findSafeProfileById(decoded.userId);
      return res.json({
        success: true,
        data: {
          authenticated: Boolean(safeUser),
          user: safeUser,
          localWorkstationAvailable,
          googleOAuthEnabled,
          googleClientId,
          phoneOtpEnabled
        }
      });
    } catch {
      return res.json({
        success: true,
        data: {
          authenticated: false,
          user: null,
          localWorkstationAvailable,
          googleOAuthEnabled,
          googleClientId,
          phoneOtpEnabled
        }
      });
    }
  }

  async me(req: AuthenticatedRequest, res: Response) {
    try {
      const user = await mongoUserService.findSafeProfileById(req.user!.userId);
      if (!user) return res.status(404).json({ success: false, error: 'User not found' });
      return res.json({ success: true, data: user });
    } catch (err) {
      return sendInternalError(res, 'AuthController.me', err);
    }
  }

  async updateProfile(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = UpdateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const payload = { ...parsed.data };
      if (payload.phone !== undefined && payload.phone.trim() !== '') {
        const normalized = normalizePhoneE164(payload.phone);
        if (!normalized) {
          return res.status(400).json({
            success: false,
            error: 'Enter a valid phone number with country code (e.g. +919876543210).'
          });
        }
        payload.phone = normalized;
      }

      const updated = await mongoUserService.updateProfile(req.user!.userId, payload);
      return res.json({ success: true, data: updated });
    } catch (err) {
      const msg = (err as Error).message || '';
      if (msg.includes('already associated')) {
        return res.status(409).json({ success: false, error: msg });
      }
      return sendInternalError(res, 'AuthController.updateProfile', err);
    }
  }

  async updatePreferences(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = UpdatePreferencesSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const updated = await mongoUserService.updatePreferences(req.user!.userId, parsed.data);
      return res.json({ success: true, data: updated });
    } catch (err) {
      return sendInternalError(res, 'AuthController.updatePreferences', err);
    }
  }

  async updateConsent(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = UpdateConsentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const updated = await mongoUserService.updateLearningConsent(req.user!.userId, parsed.data);
      if (parsed.data.crossUserTrainingOptIn === false) {
        learningService.purgeUserExamples(req.user!.userId);
      }
      return res.json({ success: true, data: updated });
    } catch (err) {
      return sendInternalError(res, 'AuthController.updateConsent', err);
    }
  }

  async logout(req: Request, res: Response) {
    try {
      const authHeader = req.headers.authorization;
      const cookies = parseCookies(req);
      let token = '';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        token = authHeader.slice(7).trim();
      } else if (cookies[SESSION_COOKIE_NAME]) {
        const csrfError = validateCsrfForCookieRequest(req);
        if (csrfError) {
          return res.status(403).json({ success: false, error: csrfError });
        }
        token = cookies[SESSION_COOKIE_NAME];
      }

      if (token) {
        try {
          const decoded = verifyToken(token, 'session');
          revokeToken(decoded.jti, decoded.exp);
          if (req.body && req.body.allSessions === true) {
            await mongoUserService.incrementTokenVersion(decoded.userId);
          }
        } catch {
          // Ignore invalid/expired tokens during logout
        }
      }
      clearAuthCookies(res, req);
      return res.json({ success: true, message: 'Successfully logged out' });
    } catch (err) {
      return sendInternalError(res, 'AuthController.logout', err);
    }
  }
}

export const authController = new AuthController();
