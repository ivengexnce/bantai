import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { config } from '../../config/env';

export interface SmsDispatchResult {
  delivered: boolean;
  transport: 'twilio' | 'webhook' | 'local_outbox';
  messageId: string;
  outboxFile?: string;
}

export class SmsConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmsConfigurationError';
  }
}

/**
 * Normalizes phone numbers to strict E.164 format.
 * Supports explicit international E.164 (`+<country><number>`) and 10-digit Indian mobile numbers.
 */
export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s()-]/g, '');
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return null;
}

export function maskPhone(e164: string): string {
  if (e164.length <= 6) return '***';
  const prefix = e164.slice(0, 3);
  const suffix = e164.slice(-4);
  return `${prefix}${'*'.repeat(Math.max(4, e164.length - 7))}${suffix}`;
}

/**
 * Phone OTP SMS Delivery Service.
 *
 * Supports Twilio REST API (`TWILIO_*`), a custom SMS webhook (`SMS_WEBHOOK_URL`),
 * or local non-production JSONL outbox (`DATA_DIR/sms_outbox.jsonl`).
 */
export class SmsService {
  private getOutboxPath(): string {
    const dir = path.resolve(process.env.DATA_DIR || config.dataDir);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    return path.join(dir, 'sms_outbox.jsonl');
  }

  private getTwilioConfig() {
    const sid = (process.env.TWILIO_ACCOUNT_SID || config.twilioAccountSid || '').trim();
    const token = (process.env.TWILIO_AUTH_TOKEN || config.twilioAuthToken || '').trim();
    const from = (process.env.TWILIO_FROM_NUMBER || config.twilioFromNumber || '').trim();
    return sid && token && from ? { sid, token, from } : null;
  }

  private getWebhookConfig() {
    const url = (process.env.SMS_WEBHOOK_URL || config.smsWebhookUrl || '').trim();
    const secret = (process.env.SMS_WEBHOOK_SECRET || config.smsWebhookSecret || '').trim();
    return url ? { url, secret } : null;
  }

  public isLocalOutboxAllowed(): boolean {
    const env = (process.env.NODE_ENV || config.nodeEnv || 'development').trim();
    return env !== 'production' || process.env.ALLOW_LOCAL_SMS_OUTBOX === 'true' || config.allowLocalSmsOutbox;
  }

  public isDeliveryAvailable(): boolean {
    return Boolean(this.getTwilioConfig() || this.getWebhookConfig() || this.isLocalOutboxAllowed());
  }

  public async sendOtpSms(toE164: string, otp: string): Promise<SmsDispatchResult> {
    const body = `BANTAI verification code: ${otp}. Valid for 5 minutes. Never share this code with anyone.`;
    const twilio = this.getTwilioConfig();

    if (twilio) {
      const authHeader = Buffer.from(`${twilio.sid}:${twilio.token}`).toString('base64');
      const form = new URLSearchParams({
        To: toE164,
        From: twilio.from,
        Body: body
      });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilio.sid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: form.toString(),
            signal: controller.signal
          }
        );
        if (!res.ok) {
          throw new Error(`Twilio SMS API returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as { sid?: string };
        return {
          delivered: true,
          transport: 'twilio',
          messageId: json.sid || crypto.randomUUID()
        };
      } finally {
        clearTimeout(timeout);
      }
    }

    const webhook = this.getWebhookConfig();
    if (webhook) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(webhook.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(webhook.secret ? { Authorization: `Bearer ${webhook.secret}` } : {})
          },
          body: JSON.stringify({
            to: toE164,
            message: body,
            otp,
            app: 'BANTAI',
            ttlSeconds: 300
          }),
          signal: controller.signal
        });
        if (!res.ok) {
          throw new Error(`SMS webhook returned HTTP ${res.status}`);
        }
        return {
          delivered: true,
          transport: 'webhook',
          messageId: crypto.randomUUID()
        };
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!this.isLocalOutboxAllowed()) {
      throw new SmsConfigurationError(
        'Phone OTP SMS provider is not configured. Set TWILIO_ACCOUNT_SID/TWILIO_AUTH_TOKEN/TWILIO_FROM_NUMBER, SMS_WEBHOOK_URL, or ALLOW_LOCAL_SMS_OUTBOX=true.'
      );
    }

    const messageId = crypto.randomUUID();
    const outboxFile = this.getOutboxPath();
    fs.appendFileSync(
      outboxFile,
      `${JSON.stringify({
        messageId,
        to: toE164,
        otp,
        message: body,
        createdAt: new Date().toISOString()
      })}\n`,
      { encoding: 'utf8', mode: 0o600 }
    );

    return {
      delivered: true,
      transport: 'local_outbox',
      messageId,
      outboxFile
    };
  }
}

export const smsService = new SmsService();
