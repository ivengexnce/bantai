import { Request, Response } from 'express';
import { SynthesizeVoiceSchema } from '@bantai/shared';
import { localVoiceService } from '../services/ai/local_voice.service';
import { sanitizeForLog, sendInternalError } from '../utils/security';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { config } from '../config/env';
import { stateStore } from '../services/state/state_store.service';

export async function getVoiceQuotaHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const userId = req.user?.userId || 'anonymous';
    const todayKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `voice_quota:${userId}:${todayKey}`;
    const limitCharsPerDay = config.voiceMaxCharsPerUserDay;
    const usedCharsToday = Number((await stateStore.get<number>(quotaKey)) ?? 0);
    const remainingCharsToday = Math.max(0, limitCharsPerDay - usedCharsToday);

    res.json({
      success: true,
      data: {
        usedCharsToday,
        limitCharsPerDay,
        remainingCharsToday,
        localTtsConfigured: config.localTtsEngine !== 'browser' && limitCharsPerDay > 0,
        engine: localVoiceService.getEngineLabel(),
        zeroKeyLocal: true,
        freeLocalFallback: 'web-speech-en-in / hi-IN'
      }
    });
  } catch (err) {
    return sendInternalError(res, 'VoiceController.getVoiceQuota', err);
  }
}

export async function getVoicesHandler(_req: Request, res: Response) {
  try {
    const result = await localVoiceService.getVoices();
    res.json({
      success: true,
      data: result
    });
  } catch (err) {
    return sendInternalError(res, 'VoiceController.getVoices', err);
  }
}

export async function synthesizeVoiceHandler(req: AuthenticatedRequest, res: Response) {
  try {
    const parsed = SynthesizeVoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0].message
      });
    }

    const { text, voiceId, rate, gender } = parsed.data;
    const userId = req.user?.userId || 'anonymous';
    const todayKey = new Date().toISOString().slice(0, 10);
    const quotaKey = `voice_quota:${userId}:${todayKey}`;
    const limit = config.voiceMaxCharsPerUserDay;
    const usedBefore = Number((await stateStore.get<number>(quotaKey)) ?? 0);

    if (limit <= 0 || usedBefore + text.length > limit) {
      return res.status(429).json({
        success: false,
        error: `Daily server local TTS character limit (${limit} chars/day) reached. Switch to unlimited client Web Speech synthesis.`
      });
    }

    const synthesized = await localVoiceService.synthesize(text, voiceId, rate, gender);
    const usedAfter = await stateStore.incrByWithTtl(quotaKey, text.length, 24 * 3600);
    const charsRemaining = Math.max(0, limit - usedAfter);

    res.set({
      'Content-Type': synthesized.contentType,
      'Content-Length': String(synthesized.audio.byteLength),
      'Cache-Control': 'no-store',
      'X-Voice-Engine': synthesized.engine,
      'X-Voice-Selected': synthesized.voiceUsed,
      'X-Voice-Chars-Remaining': String(charsRemaining)
    });

    res.send(Buffer.from(synthesized.audio));
  } catch (err) {
    console.error('[VoiceController] Local synthesis error:', sanitizeForLog(err));
    const message = err instanceof Error ? err.message : 'Local speech synthesizer unavailable.';
    res.status(503).json({
      success: false,
      fallback: 'browser',
      error: message
    });
  }
}
