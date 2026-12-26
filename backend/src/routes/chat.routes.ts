import { Router } from 'express';
import { chatController } from '../controllers/chat.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { chatRateLimiter, chatConcurrencyGuard } from '../middleware/rate-limit.middleware';

const router = Router();

router.use(requireAuth);

router.post('/conversations', (req, res) => chatController.createConversation(req, res));
router.get('/conversations', (req, res) => chatController.getConversations(req, res));
router.patch('/conversations/:id', (req, res) => chatController.updateConversation(req, res));
router.get('/conversations/:id/messages', (req, res) => chatController.getConversationMessages(req, res));
router.delete('/conversations/:id', (req, res) => chatController.deleteConversation(req, res));
router.post('/feedback', (req, res) => chatController.recordFeedback(req, res));
router.post('/signals', (req, res) => chatController.recordSignal(req, res));
router.get('/skills', (req, res) => chatController.getSkills(req, res));
router.post('/skills', (req, res) => chatController.upsertSkill(req, res));
router.delete('/skills/:id', (req, res) => chatController.deleteSkill(req, res));
router.post('/skills/import', chatRateLimiter, (req, res) => chatController.importSkillFromUrl(req, res));
router.post('/stream', chatRateLimiter, chatConcurrencyGuard, (req, res) => chatController.streamChat(req, res));

export default router;
