import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Request } from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import { config } from '../../config/env';
import { stateStore } from '../state/state_store.service';
import { sanitizeForLog } from '../../utils/security';

export type AuthSecurityEventType =
  | 'signup_success'
  | 'signup_rejected'
  | 'login_failed'
  | 'login_success'
  | 'account_locked'
  | 'mfa_failed'
  | 'mfa_challenge_locked'
  | 'mfa_replay_blocked'
  | 'ip_quarantined'
  | 'credential_stuffing_detected'
  | 'captcha_failed'
  | 'password_changed'
  | 'password_reset'
  | 'phone_otp_sent'
  | 'phone_otp_failed'
  | 'phone_otp_locked';

export interface AuthSecurityAuditEvent {
  id: string;
  timestamp: string;
  eventType: AuthSecurityEventType;
  severity: 'info' | 'medium' | 'high' | 'critical';
  ip: string;
  targetMasked?: string;
  userId?: string;
  detail: string;
}

interface AccountThrottleState {
  failures: number;
  lockoutCount: number;
  lockedUntil?: number;
  firstFailureAt: number;
}

interface IpRiskState {
  failures: number;
  signupRequests: number;
  signupFailures: number;
  distinctEmails: string[];
  quarantinedUntil?: number;
  windowStart: number;
}

interface BuiltInChallengePayload {
  id: string;
  ip: string;
  difficulty: number;
  exp: number;
}

const WINDOW_MS = 15 * 60 * 1000;
const BASE_LOCKOUT_MS = 5 * 60 * 1000;
const MAX_LOCKOUT_MS = 30 * 60 * 1000;
const IP_QUARANTINE_MS = 15 * 60 * 1000;
const ACCOUNT_FAILURE_CAPTCHA_THRESHOLD = 3;
const ACCOUNT_FAILURE_LOCK_THRESHOLD = 5;
const IP_SPRAY_DISTINCT_EMAIL_THRESHOLD = 5;
const IP_TOTAL_FAILURE_QUARANTINE_THRESHOLD = 15;
const IP_SIGNUP_FAILURE_CAPTCHA_THRESHOLD = 2;
const IP_SIGNUP_VOLUME_CAPTCHA_THRESHOLD = 10;
const MFA_CHALLENGE_MAX_FAILURES = 5;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

export function getNormalizedClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || '127.0.0.1';
  try {
    return ipKeyGenerator(raw);
  } catch {
    return String(raw).trim() || '127.0.0.1';
  }
}

export function maskEmailForAudit(email?: string): string | undefined {
  if (!email) return undefined;
  const normalized = email.trim().toLowerCase();
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

export function isPasswordContainingIdentity(password: string, email?: string, username?: string): boolean {
  const lowerPw = password.toLowerCase();
  const localPart = email ? email.split('@')[0]?.trim().toLowerCase() : '';
  if (localPart && localPart.length >= 4 && lowerPw.includes(localPart)) {
    return true;
  }
  const cleanUsername = username ? username.trim().toLowerCase() : '';
  if (cleanUsername && cleanUsername.length >= 4 && lowerPw.includes(cleanUsername)) {
    return true;
  }
  return false;
}

/**
 * Centralized Auth Security Monitor, Account-Based Throttling, Suspicious IP Quarantine,
 * MFA Failure Limiter, and Turnstile / Self-Hosted PoW CAPTCHA Verifier.
 */
export class AuthSecurityService {
  private auditFilePath: string;

  constructor(baseDir: string = process.env.DATA_DIR || config.dataDir) {
    const resolved = path.resolve(baseDir);
    if (!fs.existsSync(resolved)) {
      fs.mkdirSync(resolved, { recursive: true, mode: 0o700 });
    }
    this.auditFilePath = path.join(resolved, 'auth_security_audit.jsonl');
  }

  public logAuditEvent(params: Omit<AuthSecurityAuditEvent, 'id' | 'timestamp'>): AuthSecurityAuditEvent {
    const event: AuthSecurityAuditEvent = {
      id: `authsec_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      eventType: params.eventType,
      severity: params.severity,
      ip: sanitizeForLog(params.ip).slice(0, 64),
      ...(params.targetMasked ? { targetMasked: sanitizeForLog(params.targetMasked).slice(0, 120) } : {}),
      ...(params.userId ? { userId: sanitizeForLog(params.userId).slice(0, 128) } : {}),
      detail: sanitizeForLog(params.detail)
    };

    try {
      fs.appendFileSync(this.auditFilePath, JSON.stringify(event) + '\n', { encoding: 'utf8', mode: 0o600 });
    } catch (err) {
      console.error('[AuthSecurityService] Audit append failed:', sanitizeForLog(err));
    }

    if (event.severity === 'high' || event.severity === 'critical') {
      console.warn(
        `[AUTH SECURITY ALERT] [${event.severity.toUpperCase()}] ${event.eventType} ip=${event.ip}${event.targetMasked ? ` target=${event.targetMasked}` : ''} :: ${event.detail}`
      );
    }

    return event;
  }

  public getRecentAuditEvents(limit: number = 100): AuthSecurityAuditEvent[] {
    if (!fs.existsSync(this.auditFilePath)) return [];
    const lines = fs.readFileSync(this.auditFilePath, 'utf8').split('\n').filter(Boolean);
    return lines
      .slice(-Math.max(1, Math.min(limit, 500)))
      .reverse()
      .map(line => {
        try {
          return JSON.parse(line) as AuthSecurityAuditEvent;
        } catch {
          return null;
        }
      })
      .filter((e): e is AuthSecurityAuditEvent => e !== null);
  }

  // ==========================================
  // ACCOUNT-BASED THROTTLING & LOCKOUT
  // ==========================================

  private accountKey(email: string): string {
    return `auth_acct:${crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex')}`;
  }

  public checkAccountLockout(email: string): {
    locked: boolean;
    retryAfterSec?: number;
    failures: number;
    captchaRequired: boolean;
  } {
    const key = this.accountKey(email);
    const state = stateStore.getSync<AccountThrottleState>(key);
    if (!state) {
      return { locked: false, failures: 0, captchaRequired: false };
    }

    const now = Date.now();
    if (state.lockedUntil && state.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((state.lockedUntil - now) / 1000)),
        failures: state.failures,
        captchaRequired: true
      };
    }

    if (now - state.firstFailureAt > WINDOW_MS) {
      return { locked: false, failures: 0, captchaRequired: false };
    }

    return {
      locked: false,
      failures: state.failures,
      captchaRequired: state.failures >= ACCOUNT_FAILURE_CAPTCHA_THRESHOLD
    };
  }

  public recordAccountFailure(email: string, ip: string, detail: string): AccountThrottleState {
    const key = this.accountKey(email);
    const now = Date.now();
    const prev = stateStore.getSync<AccountThrottleState>(key);

    let failures = 1;
    let lockoutCount = prev?.lockoutCount ?? 0;
    let firstFailureAt = now;

    if (prev && now - prev.firstFailureAt <= WINDOW_MS) {
      failures = prev.failures + 1;
      firstFailureAt = prev.firstFailureAt;
    }

    let lockedUntil: number | undefined;
    if (failures >= ACCOUNT_FAILURE_LOCK_THRESHOLD) {
      const durationMs = Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * Math.pow(2, lockoutCount));
      lockedUntil = now + durationMs;
      lockoutCount += 1;

      this.logAuditEvent({
        eventType: 'account_locked',
        severity: 'high',
        ip,
        targetMasked: maskEmailForAudit(email),
        detail: `Account locked for ${Math.round(durationMs / 1000)}s after ${failures} failed attempts (${detail})`
      });
    } else {
      this.logAuditEvent({
        eventType: 'login_failed',
        severity: failures >= ACCOUNT_FAILURE_CAPTCHA_THRESHOLD ? 'medium' : 'info',
        ip,
        targetMasked: maskEmailForAudit(email),
        detail: `Failed auth attempt #${failures}: ${detail}`
      });
    }

    const next: AccountThrottleState = {
      failures,
      lockoutCount,
      firstFailureAt,
      ...(lockedUntil ? { lockedUntil } : {})
    };
    stateStore.setSync(key, next, MAX_LOCKOUT_MS + WINDOW_MS);
    return next;
  }

  public clearAccountFailures(email: string): void {
    stateStore.deleteSync(this.accountKey(email));
  }

  // ==========================================
  // SUSPICIOUS IP BLOCKING & CREDENTIAL STUFFING
  // ==========================================

  private ipKey(ip: string): string {
    return `auth_ip:${ip}`;
  }

  private getOrInitIpState(ip: string): IpRiskState {
    const now = Date.now();
    const existing = stateStore.getSync<IpRiskState>(this.ipKey(ip));
    if (existing && (existing.quarantinedUntil && existing.quarantinedUntil > now || now - existing.windowStart <= WINDOW_MS)) {
      return existing;
    }
    return {
      failures: 0,
      signupRequests: 0,
      signupFailures: 0,
      distinctEmails: [],
      windowStart: now
    };
  }

  public isIpQuarantined(ip: string): { blocked: boolean; retryAfterSec?: number; reason?: string } {
    const state = stateStore.getSync<IpRiskState>(this.ipKey(ip));
    if (!state?.quarantinedUntil) return { blocked: false };
    const now = Date.now();
    if (state.quarantinedUntil > now) {
      return {
        blocked: true,
        retryAfterSec: Math.max(1, Math.ceil((state.quarantinedUntil - now) / 1000)),
        reason: 'IP temporarily blocked due to suspicious authentication activity.'
      };
    }
    return { blocked: false };
  }

  public recordIpFailure(ip: string, targetEmail?: string, source: string = 'login'): IpRiskState {
    const now = Date.now();
    const state = this.getOrInitIpState(ip);
    state.failures += 1;

    if (targetEmail) {
      const emailDigest = crypto.createHash('sha256').update(targetEmail.trim().toLowerCase()).digest('hex').slice(0, 16);
      if (!state.distinctEmails.includes(emailDigest) && state.distinctEmails.length < 32) {
        state.distinctEmails.push(emailDigest);
      }
    }

    if (source === 'signup') {
      state.signupFailures += 1;
    }

    if (!state.quarantinedUntil || state.quarantinedUntil <= now) {
      if (state.distinctEmails.length >= IP_SPRAY_DISTINCT_EMAIL_THRESHOLD) {
        state.quarantinedUntil = now + IP_QUARANTINE_MS;
        this.logAuditEvent({
          eventType: 'credential_stuffing_detected',
          severity: 'critical',
          ip,
          detail: `Multi-account password spray blocked across ${state.distinctEmails.length} distinct accounts`
        });
        this.logAuditEvent({
          eventType: 'ip_quarantined',
          severity: 'high',
          ip,
          detail: `IP quarantined for ${IP_QUARANTINE_MS / 1000}s (credential stuffing threshold exceeded)`
        });
      } else if (state.failures >= IP_TOTAL_FAILURE_QUARANTINE_THRESHOLD) {
        state.quarantinedUntil = now + IP_QUARANTINE_MS;
        this.logAuditEvent({
          eventType: 'ip_quarantined',
          severity: 'high',
          ip,
          detail: `IP quarantined after ${state.failures} auth failures in 15m`
        });
      }
    }

    stateStore.setSync(this.ipKey(ip), state, WINDOW_MS + IP_QUARANTINE_MS);
    return state;
  }

  public recordIpSignupAttempt(ip: string, failed: boolean): IpRiskState {
    const state = this.getOrInitIpState(ip);
    state.signupRequests += 1;
    if (failed) {
      state.signupFailures += 1;
      state.failures += 1;
    }
    stateStore.setSync(this.ipKey(ip), state, WINDOW_MS + IP_QUARANTINE_MS);
    return state;
  }

  public isCaptchaRequiredForRequest(action: 'signup' | 'login' | 'forgot', ip: string, email?: string): boolean {
    if (config.requireAuthCaptcha || Boolean(config.turnstileSecretKey)) {
      return true;
    }

    const ipState = this.getOrInitIpState(ip);
    if (action === 'signup') {
      if (
        ipState.signupFailures >= IP_SIGNUP_FAILURE_CAPTCHA_THRESHOLD ||
        ipState.signupRequests >= IP_SIGNUP_VOLUME_CAPTCHA_THRESHOLD
      ) {
        return true;
      }
    }

    if (action === 'login' && email) {
      const acct = this.checkAccountLockout(email);
      if (acct.captchaRequired) return true;
    }

    return ipState.failures >= ACCOUNT_FAILURE_CAPTCHA_THRESHOLD;
  }

  // ==========================================
  // CAPTCHA / BUILT-IN POW CHALLENGE VERIFIER
  // ==========================================

  private signChallengePayload(payload: BuiltInChallengePayload): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto.createHmac('sha256', config.jwtSecret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  public issueBuiltInChallenge(ip: string): {
    provider: 'turnstile' | 'bantai_pow';
    challengeToken: string;
    difficulty: number;
    expiresInSec: number;
  } {
    const payload: BuiltInChallengePayload = {
      id: crypto.randomUUID(),
      ip,
      difficulty: config.captchaPowDifficulty,
      exp: Date.now() + CHALLENGE_TTL_MS
    };
    return {
      provider: config.turnstileSecretKey ? 'turnstile' : 'bantai_pow',
      challengeToken: this.signChallengePayload(payload),
      difficulty: payload.difficulty,
      expiresInSec: Math.floor(CHALLENGE_TTL_MS / 1000)
    };
  }

  public solveBuiltInChallengeForClient(challengeToken: string): string {
    const [encoded] = challengeToken.split('.');
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as BuiltInChallengePayload;
    const prefix = '0'.repeat(payload.difficulty);
    for (let nonce = 0; nonce < 5_000_000; nonce++) {
      const digest = crypto.createHash('sha256').update(`${challengeToken}:${nonce}`).digest('hex');
      if (digest.startsWith(prefix)) {
        return JSON.stringify({ challengeToken, nonce: String(nonce) });
      }
    }
    throw new Error('Could not solve PoW challenge within bound');
  }

  private verifyBuiltInPowSubmission(rawToken: string, ip: string): boolean {
    try {
      const parsed = JSON.parse(rawToken) as { challengeToken?: string; nonce?: string | number };
      const challengeToken = String(parsed.challengeToken || '');
      const nonce = String(parsed.nonce ?? '');
      const parts = challengeToken.split('.');
      if (parts.length !== 2) return false;

      const [encoded, sig] = parts;
      const expectedSig = crypto.createHmac('sha256', config.jwtSecret).update(encoded).digest('base64url');
      const sigBuf = Buffer.from(sig);
      const expBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return false;
      }

      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as BuiltInChallengePayload;
      if (payload.exp <= Date.now() || payload.ip !== ip) {
        return false;
      }

      const usedKey = `pow_used:${payload.id}`;
      if (stateStore.getSync<boolean>(usedKey)) {
        return false;
      }

      const prefix = '0'.repeat(Math.max(2, Math.min(5, payload.difficulty)));
      const digest = crypto.createHash('sha256').update(`${challengeToken}:${nonce}`).digest('hex');
      if (!digest.startsWith(prefix)) {
        return false;
      }

      // Single-use replay lock
      stateStore.setSync(usedKey, true, CHALLENGE_TTL_MS);
      return true;
    } catch {
      return false;
    }
  }

  public async verifyCaptchaSubmission(captchaToken: string | undefined, ip: string): Promise<boolean> {
    if (!captchaToken || !captchaToken.trim()) {
      return false;
    }

    if (config.turnstileSecretKey) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const form = new URLSearchParams({
            secret: config.turnstileSecretKey,
            response: captchaToken.trim(),
            remoteip: ip
          });
          const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: form.toString(),
            signal: controller.signal
          });
          const body = (await res.json()) as { success?: boolean };
          return Boolean(body.success);
        } finally {
          clearTimeout(timer);
        }
      } catch {
        return false;
      }
    }

    return this.verifyBuiltInPowSubmission(captchaToken.trim(), ip);
  }

  // ==========================================
  // MFA CHALLENGE FAILURE TRACKING
  // ==========================================

  public recordMfaChallengeFailure(jti: string | undefined, email: string, ip: string): {
    locked: boolean;
    attempts: number;
  } {
    const key = `mfa_fail:${jti || 'nojti'}`;
    const prev = stateStore.getSync<number>(key) ?? 0;
    const attempts = prev + 1;
    stateStore.setSync(key, attempts, 10 * 60 * 1000);

    const locked = attempts >= MFA_CHALLENGE_MAX_FAILURES;
    this.logAuditEvent({
      eventType: locked ? 'mfa_challenge_locked' : 'mfa_failed',
      severity: locked ? 'high' : 'medium',
      ip,
      targetMasked: maskEmailForAudit(email),
      detail: locked
        ? `MFA challenge revoked after ${attempts} invalid verification attempts`
        : `Invalid MFA verification attempt #${attempts}`
    });

    return { locked, attempts };
  }

  public clearMfaChallengeFailures(jti: string | undefined): void {
    if (jti) stateStore.deleteSync(`mfa_fail:${jti}`);
  }
}

export const authSecurityService = new AuthSecurityService();
