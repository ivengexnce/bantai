import { NextFunction, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator, Options, Store, ClientRateLimitInfo } from 'express-rate-limit';
import { config } from '../config/env';
import { MinimalRedisClient } from '../services/state/redis_client';
import { authSecurityService, getNormalizedClientIp } from '../services/auth/auth_security.service';

interface AuthenticatedLikeRequest extends Request {
  user?: { userId?: string };
}

let sharedRedisClient: MinimalRedisClient | null | undefined;

function getRedisClient(): MinimalRedisClient | null {
  if (sharedRedisClient !== undefined) return sharedRedisClient;
  const url = (process.env.REDIS_URL || config.redisUrl || '').trim();
  if (!url) {
    sharedRedisClient = null;
    return null;
  }
  try {
    sharedRedisClient = new MinimalRedisClient(url, 1200);
  } catch {
    sharedRedisClient = null;
  }
  return sharedRedisClient;
}

/**
 * Distributed fixed-window rate-limit store backed by Redis when `REDIS_URL`
 * is configured, falling back seamlessly to an isolated in-memory window map.
 */
class HybridRateLimitStore implements Store {
  public prefix: string;
  public localKeys: boolean;
  private windowMs = 60_000;
  private localHits = new Map<string, { totalHits: number; expiresAt: number }>();

  constructor(prefix: string) {
    this.prefix = `rl:${prefix}:`;
    this.localKeys = !getRedisClient();
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private fullKey(key: string): string {
    return `${this.prefix}${key}`;
  }

  private pruneLocal(now: number): void {
    if (this.localHits.size < 256) return;
    for (const [k, entry] of this.localHits.entries()) {
      if (entry.expiresAt <= now) {
        this.localHits.delete(k);
      }
    }
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const now = Date.now();
    const local = this.localHits.get(key);
    if (local && local.expiresAt > now) {
      return { totalHits: local.totalHits, resetTime: new Date(local.expiresAt) };
    }
    return undefined;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const redis = getRedisClient();
    const namespaced = this.fullKey(key);
    if (redis) {
      try {
        const { totalHits, ttlMs } = await redis.incrementWindow(namespaced, this.windowMs);
        return {
          totalHits,
          resetTime: new Date(Date.now() + Math.max(1000, ttlMs))
        };
      } catch {
        // Degrade safely to local window counter if Redis is temporarily unavailable
      }
    }

    const now = Date.now();
    this.pruneLocal(now);
    const existing = this.localHits.get(key);
    if (!existing || existing.expiresAt <= now) {
      const expiresAt = now + this.windowMs;
      this.localHits.set(key, { totalHits: 1, expiresAt });
      return { totalHits: 1, resetTime: new Date(expiresAt) };
    }
    existing.totalHits += 1;
    return { totalHits: existing.totalHits, resetTime: new Date(existing.expiresAt) };
  }

  async decrement(key: string): Promise<void> {
    const redis = getRedisClient();
    if (redis) {
      try {
        await redis.incrByWithTtl(this.fullKey(key), -1, Math.ceil(this.windowMs / 1000));
        return;
      } catch {
        // Fallback below
      }
    }
    const existing = this.localHits.get(key);
    if (existing && existing.totalHits > 0) {
      existing.totalHits -= 1;
    }
  }

  async resetKey(key: string): Promise<void> {
    this.localHits.delete(key);
    const redis = getRedisClient();
    if (redis) {
      await redis.del(this.fullKey(key)).catch(() => {});
    }
  }

  resetAll(): void {
    this.localHits.clear();
  }
}

function ipOrUserKeyGenerator(prefix: string) {
  return (req: Request): string => {
    const authReq = req as AuthenticatedLikeRequest;
    if (authReq.user?.userId) {
      return `${prefix}:user:${authReq.user.userId}`;
    }
    return `${prefix}:ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`;
  };
}

function ipOnlyKeyGenerator(prefix: string) {
  return (req: Request): string => `${prefix}:ip:${ipKeyGenerator(req.ip || '127.0.0.1')}`;
}

/**
 * Auth login/oauth/password brute-force guard: 10 failed attempts per 15 minutes per IP.
 * skipSuccessfulRequests prevents locking out legitimate users behind shared NAT IPs.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOnlyKeyGenerator('auth'),
  store: new HybridRateLimitStore('auth'),
  message: { success: false, error: 'Too many requests, please try again later.' }
});

/**
 * Account creation rate limiter: 20 signups per 15 minutes per IP.
 */
export const signupRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOnlyKeyGenerator('signup'),
  store: new HybridRateLimitStore('signup'),
  message: { success: false, error: 'Too many account creation attempts, please try again later.' }
});

/**
 * Chat & streaming LLM inference: 30 requests per minute per authenticated user (fallback IP).
 */
export const chatRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOrUserKeyGenerator('chat'),
  store: new HybridRateLimitStore('chat'),
  message: { success: false, error: 'Chat rate limit exceeded, please slow down.' }
});

/**
 * Assistant mutations (knowledge ingestion, agent plan execution): 60 requests per minute per user.
 */
export const assistantRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOrUserKeyGenerator('assistant'),
  store: new HybridRateLimitStore('assistant'),
  message: { success: false, error: 'Assistant rate limit exceeded, please slow down.' }
});

/**
 * General API: 200 requests per minute per IP.
 * Applied globally to all /api routes.
 */
export const generalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipOnlyKeyGenerator('general'),
  store: new HybridRateLimitStore('general'),
  message: { success: false, error: 'Rate limit exceeded.' }
});

const MAX_INFLIGHT_STREAMS_PER_USER = 2;
const INFLIGHT_LOCK_TTL_MS = 65_000;
const localInflightStreams = new Map<string, number>();

/**
 * Prevents one user from opening parallel LLM streams and starving the shared local GPU/Ollama queue.
 * Uses Redis slot locks across instances when `REDIS_URL` is set, with local Map fallback.
 */
export async function chatConcurrencyGuard(req: Request, res: Response, next: NextFunction) {
  const userId = (req as AuthenticatedLikeRequest).user?.userId;
  if (!userId) return next();

  const redis = getRedisClient();
  let acquiredRedisSlotKey: string | null = null;

  if (redis) {
    try {
      for (let slot = 0; slot < MAX_INFLIGHT_STREAMS_PER_USER; slot++) {
        const key = `rl:gpu:inflight:${userId}:slot:${slot}`;
        if (await redis.acquireSlot(key, `${process.pid}:${Date.now()}`, INFLIGHT_LOCK_TTL_MS)) {
          acquiredRedisSlotKey = key;
          break;
        }
      }
      if (!acquiredRedisSlotKey) {
        return res.status(429).json({
          success: false,
          error: 'An active reply stream is already running for your account. Please wait for it to finish.'
        });
      }
    } catch {
      acquiredRedisSlotKey = null; // Fall back to local tracking on Redis error
    }
  }

  let usedLocalSlot = false;
  if (!acquiredRedisSlotKey) {
    const active = localInflightStreams.get(userId) ?? 0;
    if (active >= MAX_INFLIGHT_STREAMS_PER_USER) {
      return res.status(429).json({
        success: false,
        error: 'An active reply stream is already running for your account. Please wait for it to finish.'
      });
    }
    localInflightStreams.set(userId, active + 1);
    usedLocalSlot = true;
  }

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    if (acquiredRedisSlotKey && redis) {
      redis.del(acquiredRedisSlotKey).catch(() => {});
    }
    if (usedLocalSlot) {
      const curr = localInflightStreams.get(userId) ?? 1;
      if (curr <= 1) localInflightStreams.delete(userId);
      else localInflightStreams.set(userId, curr - 1);
    }
  };

  res.on('finish', release);
  res.on('close', release);
  return next();
}

/**
 * Blocks IPs quarantined for credential stuffing or high-velocity auth abuse.
 */
export function suspiciousIpGuard(req: Request, res: Response, next: NextFunction) {
  const ip = getNormalizedClientIp(req);
  const verdict = authSecurityService.isIpQuarantined(ip);
  if (verdict.blocked) {
    if (verdict.retryAfterSec) {
      res.setHeader('Retry-After', String(verdict.retryAfterSec));
    }
    return res.status(429).json({
      success: false,
      error: verdict.reason || 'Too many suspicious authentication attempts from this network.',
      retryAfterSec: verdict.retryAfterSec
    });
  }
  return next();
}
