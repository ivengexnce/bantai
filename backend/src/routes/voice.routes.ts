import { Router } from 'express';
import { getVoiceQuotaHandler, getVoicesHandler, synthesizeVoiceHandler } from '../controllers/voice.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { voiceRateLimiter } from '../middleware/rate-limit.middleware';

const router = Router();

// Per-user local voice budget + on-device Web Speech neural fallback status
router.get('/quota', requireAuth, getVoiceQuotaHandler);

// Retrieve available local OS & BANTAI free neural voice profiles
router.get('/voices', requireAuth, getVoicesHandler);

// Synthesize speech locally (zero API keys) — auth + rate limited to prevent CPU abuse
router.post('/tts', requireAuth, voiceRateLimiter, synthesizeVoiceHandler);

export default router;
