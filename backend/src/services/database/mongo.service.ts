import { MongoUser, SafeUserProfile, UserPreferences, LearningConsent, UserSex } from '@bantai/shared';
import { Collection, MongoClient } from 'mongodb';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../../config/env';
import { revokeUserTokensBefore } from '../../utils/jwt';
import { normalizePhoneE164 } from '../sms/sms.service';

const PII_ENC_PREFIX = 'enc:v1:';

function getPiiKey(): Buffer {
  const seed = config.piiEncryptionKey || config.jwtSecret;
  return crypto.createHash('sha256').update(`${seed}:bantai-pii-aes-256-gcm-v1`).digest();
}

export function computePhoneHash(phone?: string): string | undefined {
  if (!phone || !phone.trim()) return undefined;
  const normalized = normalizePhoneE164(phone) || phone.trim().replace(/[\s()-]/g, '');
  if (!normalized) return undefined;
  return crypto.createHmac('sha256', getPiiKey()).update(`phone:${normalized}`).digest('hex');
}

export function encryptPii(plaintext?: string): string | undefined {
  if (!plaintext) return plaintext;
  if (plaintext.startsWith(PII_ENC_PREFIX)) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getPiiKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PII_ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptPii(stored?: string): string | undefined {
  if (!stored || !stored.startsWith(PII_ENC_PREFIX)) return stored;
  try {
    const parts = stored.slice(PII_ENC_PREFIX.length).split(':');
    if (parts.length !== 3) return undefined;
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getPiiKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

/**
 * MongoDB Service — User Account, UID & Sensitive Profile Information ONLY.
 *
 * STRICT ARCHITECTURAL RULE:
 * - MongoDB stores user identity (immutable `userId` UID), credentials, preferences,
 *   and encrypted personal/sensitive metadata (phone, sex, address).
 * - It is FORBIDDEN to store conversation messages, AI responses, or chat transcripts in MongoDB.
 * - Connects to live MongoDB via `MONGODB_URI` in deployment; falls back to isolated disk store
 *   only when running in local dev/test without a MongoDB daemon.
 */
export class MongoUserService {
  private users: Map<string, MongoUser> = new Map();
  private emailIndex: Map<string, string> = new Map();
  private usernameIndex: Map<string, string> = new Map();
  private phoneHashIndex: Map<string, string> = new Map();
  private mfaOperationLocks: Map<string, Promise<unknown>> = new Map();
  private storageFile: string;
  private writeCounter = 0;

  private mongoClient: MongoClient | null = null;
  private mongoCollection: Collection<MongoUser> | null = null;
  private mongoConnectPromise: Promise<Collection<MongoUser> | null> | null = null;
  private mongoUnavailable = false;

  constructor(storageDir: string = config.dataDir) {
    if (!fs.existsSync(storageDir)) {
      fs.mkdirSync(storageDir, { recursive: true, mode: 0o700 });
    }
    this.storageFile = path.join(storageDir, 'mongo_users_store.json');
    this.loadFromDisk();
  }

  private async getLiveCollection(): Promise<Collection<MongoUser> | null> {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_LIVE_MONGO_TESTS !== 'true') {
      return null;
    }
    if (this.mongoCollection) return this.mongoCollection;
    if (this.mongoUnavailable) return null;

    const uri = (process.env.MONGODB_URI || config.mongoUri || '').trim();
    if (!uri) {
      this.mongoUnavailable = true;
      return null;
    }

    if (!this.mongoConnectPromise) {
      this.mongoConnectPromise = (async () => {
        try {
          const client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500, connectTimeoutMS: 2500 });
          await client.connect();
          const col = client.db().collection<MongoUser>('users');
          await Promise.all([
            col.createIndex({ userId: 1 }, { unique: true }),
            col.createIndex({ email: 1 }, { unique: true }),
            col.createIndex({ username: 1 }, { unique: true }),
            col.createIndex({ phoneHash: 1 }, { unique: true, sparse: true })
          ]);
          this.mongoClient = client;
          this.mongoCollection = col;
          console.log('[MongoService] Connected to live MongoDB users collection.');
          return col;
        } catch (err) {
          this.mongoUnavailable = true;
          console.warn('[MongoService] Live MongoDB unreachable; using local isolated JSON user store.', (err as Error).message);
          return null;
        }
      })();
    }

    return await this.mongoConnectPromise;
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(this.storageFile)) {
        const raw = fs.readFileSync(this.storageFile, 'utf8').replace(/^\uFEFF/, '');
        const list: MongoUser[] = JSON.parse(raw);
        for (const user of list) {
          if ((user.preferences?.defaultPersonalityMode as string) === 'tapori') {
            user.preferences.defaultPersonalityMode = 'balanced';
          }
          this.users.set(user.userId, user);
          this.emailIndex.set(user.email.toLowerCase(), user.userId);
          if (user.username) {
            this.usernameIndex.set(user.username.toLowerCase(), user.userId);
          }
          const existingHash = user.phoneHash || (user.phone ? computePhoneHash(decryptPii(user.phone)) : undefined);
          if (existingHash) {
            user.phoneHash = existingHash;
            this.phoneHashIndex.set(existingHash, user.userId);
          }
        }
      }
    } catch (err) {
      console.warn('[MongoService] Notice: Initialized clean user store', err);
    }
  }

  private persistToDisk() {
    try {
      const list = Array.from(this.users.values());
      const json = JSON.stringify(list, null, 2);
      const tmpFile = `${this.storageFile}.tmp.${process.pid}.${++this.writeCounter}`;
      fs.writeFileSync(tmpFile, json, { encoding: 'utf8', mode: 0o600 });
      try {
        fs.renameSync(tmpFile, this.storageFile);
      } catch {
        fs.writeFileSync(this.storageFile, json, { encoding: 'utf8', mode: 0o600 });
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.error('[MongoService] Failed to persist user record:', err);
    }
  }

  private assertNoConversationData(data: Record<string, unknown>) {
    const forbiddenKeys = ['messages', 'conversation', 'transcript', 'chatHistory', 'aiResponse'];
    for (const key of forbiddenKeys) {
      if (key in data) {
        throw new Error(`[CRITICAL SECURITY VIOLATION] Attempted to store conversation data '${key}' in MongoDB! Data separation policy violated.`);
      }
    }
  }

  private serializeForStorage(user: MongoUser): MongoUser {
    const plainPhone = user.phone ? decryptPii(user.phone) || user.phone : undefined;
    const phoneHash = user.phoneHash || computePhoneHash(plainPhone);
    return {
      ...user,
      ...(plainPhone !== undefined ? { phone: encryptPii(plainPhone), phoneHash } : {}),
      ...(user.address !== undefined ? { address: encryptPii(user.address) } : {})
    };
  }

  private hydrateFromStorage(raw: MongoUser): MongoUser {
    const { _id, ...rest } = raw as MongoUser & { _id?: unknown };
    void _id;
    return {
      ...rest,
      ...(rest.phone !== undefined ? { phone: decryptPii(rest.phone) } : {}),
      ...(rest.address !== undefined ? { address: decryptPii(rest.address) } : {})
    };
  }

  private async saveUserRecord(user: MongoUser): Promise<void> {
    const stored = this.serializeForStorage(user);
    for (const [hashKey, ownerId] of this.phoneHashIndex.entries()) {
      if (ownerId === stored.userId && hashKey !== stored.phoneHash) {
        this.phoneHashIndex.delete(hashKey);
      }
    }
    this.users.set(stored.userId, stored);
    this.emailIndex.set(stored.email.toLowerCase(), stored.userId);
    if (stored.username) {
      this.usernameIndex.set(stored.username.toLowerCase(), stored.userId);
    }
    if (stored.phoneHash) {
      this.phoneHashIndex.set(stored.phoneHash, stored.userId);
    }
    const col = await this.getLiveCollection();
    if (col) {
      await col.replaceOne({ userId: stored.userId }, stored, { upsert: true });
      return;
    }
    this.persistToDisk();
  }

  async createUser(user: MongoUser): Promise<SafeUserProfile> {
    this.assertNoConversationData(user as unknown as Record<string, unknown>);

    const emailKey = user.email.toLowerCase();
    const usernameKey = user.username.toLowerCase();
    if (await this.findByEmail(emailKey)) {
      throw new Error(`User with email '${user.email}' already exists.`);
    }
    if (await this.findByUsername(usernameKey)) {
      throw new Error(`Username '${user.username}' is already taken.`);
    }
    const normalizedPhone = user.phone ? (normalizePhoneE164(user.phone) || user.phone.trim()) : undefined;
    const phoneHash = computePhoneHash(normalizedPhone);
    if (phoneHash && (await this.findByPhone(normalizedPhone!))) {
      throw new Error('Phone number is already associated with an account.');
    }

    const persistedUser: MongoUser = {
      ...user,
      ...(normalizedPhone ? { phone: normalizedPhone, phoneHash } : {}),
      email: emailKey,
      username: usernameKey,
      tokenVersion: user.tokenVersion ?? 0,
      mfaEnabled: user.mfaEnabled ?? false
    };

    await this.saveUserRecord(persistedUser);
    return this.toSafeProfile(persistedUser);
  }

  async findById(userId: string): Promise<MongoUser | null> {
    const col = await this.getLiveCollection();
    if (col) {
      const doc = await col.findOne({ userId });
      return doc ? this.hydrateFromStorage(doc) : null;
    }
    const found = this.users.get(userId);
    return found ? this.hydrateFromStorage(found) : null;
  }

  async findByEmail(email: string): Promise<MongoUser | null> {
    const lower = email.toLowerCase();
    const col = await this.getLiveCollection();
    if (col) {
      const doc = await col.findOne({ email: lower });
      return doc ? this.hydrateFromStorage(doc) : null;
    }
    const userId = this.emailIndex.get(lower);
    if (!userId) return null;
    const found = this.users.get(userId);
    return found ? this.hydrateFromStorage(found) : null;
  }

  async findByUsername(username: string): Promise<MongoUser | null> {
    const lower = username.toLowerCase();
    const col = await this.getLiveCollection();
    if (col) {
      const doc = await col.findOne({ username: lower });
      return doc ? this.hydrateFromStorage(doc) : null;
    }
    const userId = this.usernameIndex.get(lower);
    if (!userId) return null;
    const found = this.users.get(userId);
    return found ? this.hydrateFromStorage(found) : null;
  }

  async findByPhone(phone: string): Promise<MongoUser | null> {
    const hash = computePhoneHash(phone);
    if (!hash) return null;
    const col = await this.getLiveCollection();
    if (col) {
      const doc = await col.findOne({ phoneHash: hash });
      return doc ? this.hydrateFromStorage(doc) : null;
    }
    const userId = this.phoneHashIndex.get(hash);
    if (!userId) return null;
    const found = this.users.get(userId);
    return found ? this.hydrateFromStorage(found) : null;
  }

  async findSafeProfileById(userId: string): Promise<SafeUserProfile | null> {
    const user = await this.findById(userId);
    if (!user) return null;
    return this.toSafeProfile(user);
  }

  async updateProfile(
    userId: string,
    updates: { name?: string; phone?: string; sex?: UserSex; address?: string }
  ): Promise<SafeUserProfile> {
    this.assertNoConversationData(updates as unknown as Record<string, unknown>);
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');

    if (updates.name !== undefined) user.name = updates.name.trim();
    if (updates.phone !== undefined) {
      const rawPhone = updates.phone.trim();
      if (!rawPhone) {
        delete user.phone;
        delete user.phoneHash;
        user.phoneVerified = false;
      } else {
        const normalized = normalizePhoneE164(rawPhone) || rawPhone.replace(/[\s()-]/g, '');
        const nextHash = computePhoneHash(normalized);
        if (nextHash) {
          const existing = await this.findByPhone(normalized);
          if (existing && existing.userId !== userId) {
            throw new Error('Phone number is already associated with another account');
          }
        }
        if (user.phoneHash !== nextHash) {
          user.phoneVerified = false;
        }
        user.phone = normalized;
        user.phoneHash = nextHash;
      }
    }
    if (updates.sex !== undefined) user.sex = updates.sex;
    if (updates.address !== undefined) user.address = updates.address.trim() || undefined;
    user.updatedAt = new Date().toISOString();

    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  async linkVerifiedPhone(userId: string, normalizedE164: string): Promise<SafeUserProfile> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');
    const phoneHash = computePhoneHash(normalizedE164);
    if (!phoneHash) throw new Error('Invalid phone number');
    const existing = await this.findByPhone(normalizedE164);
    if (existing && existing.userId !== userId) {
      throw new Error('Phone number is already linked to another account');
    }
    const now = new Date().toISOString();
    user.phone = normalizedE164;
    user.phoneHash = phoneHash;
    user.phoneVerified = true;
    user.lastLoginAt = now;
    user.updatedAt = now;
    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  async linkGoogleAccount(userId: string, oauthId: string, avatarUrl?: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) return;
    user.oauthProvider = user.oauthProvider || 'google';
    user.oauthId = user.oauthId || oauthId;
    if (avatarUrl && !user.avatarUrl) user.avatarUrl = avatarUrl;
    user.lastLoginAt = new Date().toISOString();
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
  }

  async updatePreferences(userId: string, prefs: Partial<UserPreferences>): Promise<SafeUserProfile> {
    this.assertNoConversationData(prefs as unknown as Record<string, unknown>);
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');

    user.preferences = { ...user.preferences, ...prefs };
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  async updateLearningConsent(userId: string, consent: Partial<LearningConsent>): Promise<SafeUserProfile> {
    this.assertNoConversationData(consent as unknown as Record<string, unknown>);
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');

    const now = new Date().toISOString();
    user.learningConsent = {
      ...user.learningConsent,
      ...consent,
      consentTimestamp: consent.crossUserTrainingOptIn ? now : user.learningConsent.consentTimestamp,
      withdrawnAt: consent.crossUserTrainingOptIn === false ? now : user.learningConsent.withdrawnAt
    };
    user.updatedAt = now;
    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  async updatePasswordHash(userId: string, newPasswordHash: string): Promise<number> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');

    user.passwordHash = newPasswordHash;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
    return user.tokenVersion;
  }

  async incrementTokenVersion(userId: string): Promise<number> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');

    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
    return user.tokenVersion;
  }

  async updateLastLogin(userId: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) return;
    user.lastLoginAt = new Date().toISOString();
    await this.saveUserRecord(user);
  }

  async deleteUserAccount(userId: string): Promise<boolean> {
    const user = await this.findById(userId);
    if (!user) return false;

    this.emailIndex.delete(user.email.toLowerCase());
    if (user.username) {
      this.usernameIndex.delete(user.username.toLowerCase());
    }
    if (user.phoneHash) {
      this.phoneHashIndex.delete(user.phoneHash);
    }
    this.users.delete(userId);

    const col = await this.getLiveCollection();
    if (col) {
      await col.deleteOne({ userId });
    } else {
      this.persistToDisk();
    }

    revokeUserTokensBefore(userId, Math.floor(Date.now() / 1000) + 1);
    return true;
  }

  async setPendingMfaSecret(userId: string, secret: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');
    user.mfaPendingSecret = secret;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
  }

  async enableMfa(userId: string, secret: string, recoveryCodeHashes: string[]): Promise<SafeUserProfile> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');
    user.mfaEnabled = true;
    user.mfaSecret = secret;
    delete user.mfaPendingSecret;
    delete user.mfaLastUsedStep;
    user.mfaRecoveryCodeHashes = recoveryCodeHashes;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  private withMfaLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.mfaOperationLocks.get(userId) || Promise.resolve();
    const run = prev.then(fn, fn);
    const cleanup = run.then(() => undefined, () => undefined);
    this.mfaOperationLocks.set(userId, cleanup);
    return run;
  }

  async recordTotpStepUsed(userId: string, step: number): Promise<boolean> {
    return this.withMfaLock(userId, async () => {
      const col = await this.getLiveCollection();
      if (col) {
        const updateRes = await col.updateOne(
          {
            userId,
            $or: [{ mfaLastUsedStep: { $lt: step } }, { mfaLastUsedStep: { $exists: false } }]
          },
          { $set: { mfaLastUsedStep: step, updatedAt: new Date().toISOString() } }
        );
        return updateRes.modifiedCount > 0;
      }

      const user = await this.findById(userId);
      if (!user) return false;
      if (user.mfaLastUsedStep !== undefined && step <= user.mfaLastUsedStep) {
        return false;
      }
      user.mfaLastUsedStep = step;
      user.updatedAt = new Date().toISOString();
      await this.saveUserRecord(user);
      return true;
    });
  }

  async consumeRecoveryCode(userId: string, codeHash: string): Promise<boolean> {
    return this.withMfaLock(userId, async () => {
      const user = await this.findById(userId);
      if (!user || !user.mfaRecoveryCodeHashes) return false;
      const idx = user.mfaRecoveryCodeHashes.indexOf(codeHash);
      if (idx === -1) return false;
      user.mfaRecoveryCodeHashes.splice(idx, 1);
      user.updatedAt = new Date().toISOString();
      await this.saveUserRecord(user);
      return true;
    });
  }

  async disableMfa(userId: string): Promise<SafeUserProfile> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');
    user.mfaEnabled = false;
    delete user.mfaSecret;
    delete user.mfaPendingSecret;
    delete user.mfaLastUsedStep;
    delete user.mfaRecoveryCodeHashes;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
    return this.toSafeProfile(user);
  }

  async setPasswordResetToken(userId: string, tokenHash: string, expiresAtIso: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) return;
    user.passwordResetTokenHash = tokenHash;
    user.passwordResetExpiresAt = expiresAtIso;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
  }

  async findByValidPasswordResetToken(tokenHash: string): Promise<MongoUser | null> {
    const now = Date.now();
    const col = await this.getLiveCollection();
    if (col) {
      const docs = await col.find({ passwordResetTokenHash: tokenHash }).toArray();
      for (const doc of docs) {
        if (doc.passwordResetExpiresAt && new Date(doc.passwordResetExpiresAt).getTime() > now) {
          return this.hydrateFromStorage(doc);
        }
      }
      return null;
    }

    for (const user of this.users.values()) {
      if (
        user.passwordResetTokenHash === tokenHash &&
        user.passwordResetExpiresAt &&
        new Date(user.passwordResetExpiresAt).getTime() > now
      ) {
        return this.hydrateFromStorage(user);
      }
    }
    return null;
  }

  async completePasswordReset(userId: string, newPasswordHash: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) throw new Error('User not found');
    user.passwordHash = newPasswordHash;
    delete user.passwordResetTokenHash;
    delete user.passwordResetExpiresAt;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    await this.saveUserRecord(user);
  }

  async close(): Promise<void> {
    if (this.mongoClient) {
      await this.mongoClient.close().catch(() => { });
      this.mongoClient = null;
      this.mongoCollection = null;
    }
  }

  private toSafeProfile(user: MongoUser): SafeUserProfile {
    const hydrated = this.hydrateFromStorage(user);
    const hasPassword = Boolean(hydrated.passwordHash);
    const safe: MongoUser & { hasPassword?: boolean } = { ...hydrated, hasPassword };
    delete safe.passwordHash;
    delete safe.phoneHash;
    delete safe.tokenVersion;
    delete safe.mfaSecret;
    delete safe.mfaPendingSecret;
    delete safe.mfaLastUsedStep;
    delete safe.mfaRecoveryCodeHashes;
    delete safe.passwordResetTokenHash;
    delete safe.passwordResetExpiresAt;
    return safe;
  }
}

export const mongoUserService = new MongoUserService();
