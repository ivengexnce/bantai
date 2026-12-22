import dotenv from 'dotenv';
import crypto from 'crypto';
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

const KNOWN_WEAK_JWT_SECRETS = new Set([
  'bantai-super-secret-production-jwt-key-2026',
  'bantai-super-secret-production-jwt-key-change-in-prod-2026',
  'changeme',
  'secret',
  'default'
]);

function resolveJwtSecret(): string {
  const raw = (process.env.JWT_SECRET || '').trim();
  const isWeak = !raw || raw.length < 32 || KNOWN_WEAK_JWT_SECRETS.has(raw);

  if (nodeEnv === 'production' && isWeak) {
    throw new Error(
      '[SECURITY FATAL] Missing or weak JWT_SECRET in production. Set a strong secret (>= 32 chars, e.g. `openssl rand -hex 64`).'
    );
  }

  if (isWeak) {
    if (nodeEnv !== 'test') {
      console.warn('[SECURITY WARN] Using ephemeral CSPRNG JWT_SECRET for non-production session. Set strong JWT_SECRET in .env.');
    }
    return crypto.randomBytes(48).toString('hex');
  }

  return raw;
}

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  host: (process.env.HOST || (nodeEnv === 'production' ? '127.0.0.1' : '0.0.0.0')).trim(),
  nodeEnv,
  jwtSecret: resolveJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  jwtIssuer: process.env.JWT_ISSUER || 'bantai-api',
  jwtAudience: process.env.JWT_AUDIENCE || 'bantai-client',
  trustProxy: process.env.TRUST_PROXY || (nodeEnv === 'production' ? '1' : 'false'),
  dataDir: process.env.DATA_DIR || './data',

  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/bantai_users',
  piiEncryptionKey: (process.env.PII_ENCRYPTION_KEY || '').trim(),

  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || 'bantai-production',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET || 'bantai-production.appspot.com',

  inferenceProvider: (process.env.INFERENCE_PROVIDER || 'ollama') as 'ollama' | 'local_engine',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
  defaultModel: process.env.DEFAULT_MODEL || 'qwen2.5:7b',

  clientUrls: (process.env.CLIENT_URLS || 'http://localhost:3000,http://localhost:3001,http://localhost:8081,http://10.0.2.2:4000')
    .split(',')
    .map(u => u.trim())
    .filter(Boolean),

  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),

  enableDevMockOAuth: nodeEnv === 'development' && process.env.ENABLE_DEV_MOCK_OAUTH === 'true',

  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxUploadSizeBytes: 2 * 1024 * 1024,

  redisUrl: (process.env.REDIS_URL || '').trim(),

  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: parseInt(process.env.SMTP_PORT || '587', 10),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: (process.env.SMTP_PASS || '').trim(),
  smtpFrom: (process.env.SMTP_FROM || 'no-reply@bantai.local').trim(),

  twilioAccountSid: (process.env.TWILIO_ACCOUNT_SID || '').trim(),
  twilioAuthToken: (process.env.TWILIO_AUTH_TOKEN || '').trim(),
  twilioFromNumber: (process.env.TWILIO_FROM_NUMBER || '').trim(),
  smsWebhookUrl: (process.env.SMS_WEBHOOK_URL || '').trim(),
  smsWebhookSecret: (process.env.SMS_WEBHOOK_SECRET || '').trim(),
  allowLocalSmsOutbox: process.env.ALLOW_LOCAL_SMS_OUTBOX === 'true',

  localWorkstationMode: process.env.BANTAI_LOCAL_WORKSTATION === 'true',

  turnstileSecretKey: (process.env.TURNSTILE_SECRET_KEY || '').trim(),
  requireAuthCaptcha: process.env.REQUIRE_AUTH_CAPTCHA === 'true',
  captchaPowDifficulty: Math.min(5, Math.max(2, parseInt(process.env.CAPTCHA_POW_DIFFICULTY || '3', 10)))
};
