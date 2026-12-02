import { Response } from 'express';
import os from 'os';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { learningService } from '../services/learning/learning.service';
import { modelGovernanceService } from '../services/learning/governance.service';
import { mongoUserService } from '../services/database/mongo.service';
import { firebaseFirestoreService } from '../services/database/firebase.service';
import { inferenceService } from '../services/ai/inference.service';
import { ragService } from '../services/rag/rag.service';
import { agentPlannerService } from '../services/agent/planner.service';
import { actionAuditService } from '../services/agent/audit.service';
import { revokeToken, revokeUserTokensBefore } from '../utils/jwt';
import { clearAuthCookies } from '../utils/cookies';
import { sendInternalError } from '../utils/security';
import { config } from '../config/env';
import {
  PromoteAdapterSchema,
  RollbackAdapterSchema,
  SUPPORTED_MODELS
} from '@bantai/shared';

export class LearningController {
  async getStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const user = await mongoUserService.findById(req.user!.userId);
      const backendStatus = await inferenceService.checkLocalBackendStatus();

      return res.json({
        success: true,
        data: {
          crossUserTrainingOptIn: user?.learningConsent?.crossUserTrainingOptIn ?? false,
          personalMemoryEnabled: user?.learningConsent?.personalMemoryEnabled ?? true,
          consentTimestamp: user?.learningConsent?.consentTimestamp ?? null,
          policyVersion: user?.learningConsent?.policyVersion ?? '1.0.0-2026',
          inferenceBackend: backendStatus
        }
      });
    } catch (err) {
      return sendInternalError(res, 'LearningController.getStatus', err);
    }
  }

  async getGovernance(req: AuthenticatedRequest, res: Response) {
    try {
      const summary = modelGovernanceService.getGovernanceSummary(req.user!.userId);
      return res.json({ success: true, data: summary });
    } catch (err) {
      return sendInternalError(res, 'LearningController.getGovernance', err);
    }
  }

  async getRuntimeGuide(_req: AuthenticatedRequest, res: Response) {
    try {
      const backendStatus = await inferenceService.checkLocalBackendStatus();
      const nets = os.networkInterfaces();
      const lanAddresses: string[] = [];
      for (const ifaceList of Object.values(nets)) {
        for (const iface of ifaceList || []) {
          if (iface.family === 'IPv4' && !iface.internal) {
            lanAddresses.push(`http://${iface.address}:${config.port}/api`);
          }
        }
      }

      return res.json({
        success: true,
        data: {
          backend: backendStatus,
          localWorkstationMode: config.localWorkstationMode,
          setupCommands: {
            pullBhai: 'ollama pull qwen2.5:7b && ollama create bantai-bhai -f models/ollama/Modelfile',
            pullChhotu: 'ollama pull qwen2.5:3b && ollama create bantai-chhotu -f models/ollama/Modelfile.chhotu',
            pullEmbeddings: 'ollama pull nomic-embed-text'
          },
          mobilePairingUrls: lanAddresses
        }
      });
    } catch (err) {
      return sendInternalError(res, 'LearningController.getRuntimeGuide', err);
    }
  }

  async exportDataset(req: AuthenticatedRequest, res: Response) {
    try {
      const user = await mongoUserService.findById(req.user!.userId);
      if (user?.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'Admin access required to export training datasets.' });
      }

      const versionTag = typeof req.body?.versionTag === 'string' ? req.body.versionTag : undefined;
      const manifest = await learningService.exportDatasetSplits(versionTag);
      return res.json({
        success: true,
        data: {
          ...manifest,
          recordCount: manifest.totalExamples,
          message: `Exported ${manifest.totalExamples} curated/opt-in records (${manifest.dpoCount} DPO pairs, ${manifest.goldenReplayCount} golden replay) to split ${manifest.version}.`
        }
      });
    } catch (err) {
      return sendInternalError(res, 'LearningController.exportDataset', err);
    }
  }

  async promoteModel(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = PromoteAdapterSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }
      const result = await modelGovernanceService.promoteVersion(parsed.data.version, Boolean(parsed.data.force));
      return res.json({ success: true, data: result });
    } catch (err) {
      const msg = (err as Error).message || 'Promotion failed';
      return res.status(400).json({ success: false, error: msg });
    }
  }

  async rollbackModel(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = RollbackAdapterSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }
      const registry = await modelGovernanceService.rollbackVersion(parsed.data.targetVersion);
      return res.json({ success: true, data: { registry } });
    } catch (err) {
      const msg = (err as Error).message || 'Rollback failed';
      return res.status(400).json({ success: false, error: msg });
    }
  }

  async getModels(_req: AuthenticatedRequest, res: Response) {
    try {
      const backendStatus = await inferenceService.checkLocalBackendStatus();
      return res.json({
        success: true,
        data: {
          backend: backendStatus,
          supportedModels: SUPPORTED_MODELS
        }
      });
    } catch (err) {
      return sendInternalError(res, 'LearningController.getModels', err);
    }
  }

  async wipeUserData(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user!.userId;
      // Erase chat, memory, tasks, vector index, agent plans, audit entries, and training buffer first
      learningService.purgeUserExamples(userId);
      ragService.purgeUserVectors(userId);
      await agentPlannerService.purgeUserPlans(userId);
      await actionAuditService.purgeUserAuditLogs(userId);
      await firebaseFirestoreService.wipeAllUserData(userId);

      // Delete primary MongoDB account record & immediately invalidate all issued JWTs
      await mongoUserService.deleteUserAccount(userId);
      revokeUserTokensBefore(userId, Math.floor(Date.now() / 1000) + 1);
      revokeToken(req.user!.jti, req.user!.exp);
      clearAuthCookies(res, req);

      return res.json({
        success: true,
        message: 'All user data across MongoDB, Firebase, vector storage, and training buffers has been permanently erased.'
      });
    } catch (err) {
      return sendInternalError(res, 'LearningController.wipeUserData', err);
    }
  }
}

export const learningController = new LearningController();
