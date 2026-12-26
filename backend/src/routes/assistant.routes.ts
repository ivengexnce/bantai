import { Router } from 'express';
import { assistantController } from '../controllers/assistant.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { assistantRateLimiter } from '../middleware/rate-limit.middleware';

const router = Router();

router.use(requireAuth);
router.use(assistantRateLimiter);

router.get('/tasks', (req, res) => assistantController.getTasks(req, res));
router.post('/tasks', (req, res) => assistantController.createTask(req, res));
router.patch('/tasks/:id', (req, res) => assistantController.updateTask(req, res));
router.delete('/tasks/:id', (req, res) => assistantController.deleteTask(req, res));

router.get('/reminders', (req, res) => assistantController.getReminders(req, res));
router.post('/reminders', (req, res) => assistantController.createReminder(req, res));
router.delete('/reminders/:id', (req, res) => assistantController.deleteReminder(req, res));

router.get('/calendar', (req, res) => assistantController.getCalendarEvents(req, res));
router.post('/calendar', (req, res) => assistantController.createCalendarEvent(req, res));

router.get('/memory', (req, res) => assistantController.getMemories(req, res));
router.post('/memory', (req, res) => assistantController.createMemory(req, res));
router.patch('/memory/:id', (req, res) => assistantController.updateMemory(req, res));
router.delete('/memory/:id', (req, res) => assistantController.deleteMemory(req, res));
router.delete('/memory-clear-all', (req, res) => assistantController.clearAllMemories(req, res));

router.get('/knowledge/docs', (req, res) => assistantController.getKnowledgeDocs(req, res));
router.post('/knowledge/upload', (req, res) => assistantController.uploadKnowledgeDoc(req, res));
router.post('/knowledge/query', (req, res) => assistantController.queryKnowledge(req, res));

router.get('/agent/plans', (req, res) => assistantController.listAgentPlans(req, res));
router.get('/agent/audit', (req, res) => assistantController.getAgentAuditLogs(req, res));
router.post('/agent/plan', (req, res) => assistantController.createAgentPlan(req, res));
router.post('/agent/execute/:planId', (req, res) => assistantController.executeAgentPlan(req, res));
router.post('/agent/approve-step', (req, res) => assistantController.approveAgentStep(req, res));

router.get('/connectors', (req, res) => assistantController.listConnectors(req, res));
router.post('/connectors/:provider/connect', (req, res) => assistantController.connectConnector(req, res));
router.delete('/connectors/:provider', (req, res) => assistantController.disconnectConnector(req, res));
router.post('/connectors/:provider/run', (req, res) => assistantController.runConnectorAction(req, res));

export default router;
