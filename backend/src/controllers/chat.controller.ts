import { Response } from 'express';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { firebaseFirestoreService } from '../services/database/firebase.service';
import { mongoUserService } from '../services/database/mongo.service';
import { inferenceService } from '../services/ai/inference.service';
import { personalMemoryService } from '../services/memory/memory.service';
import { ragService } from '../services/rag/rag.service';
import { sanitizeForLog, sendInternalError, sendResourceError } from '../utils/security';
import { learningService } from '../services/learning/learning.service';
import { detectNextTurnComplaint, QUALITY_EXPORT_THRESHOLD, scoreFromMessageSignals } from '../services/learning/signal_scoring';
import {
  CreateConversationSchema,
  SendMessageRequestSchema,
  MessageFeedbackSchema,
  MessageSignalSchema,
  FirestoreConversation,
  FirestoreMessage,
  MessageSignals,
  ChatStreamChunk,
  ToolCallExecution
} from '@bantai/shared';

export async function syncTurnToLearningBuffer(userId: string, messageId: string): Promise<void> {
  const fbCtx = await firebaseFirestoreService.getMessageFeedbackContext(userId, messageId);
  if (!fbCtx) return;

  const score = fbCtx.signals?.qualityScore ?? scoreFromMessageSignals(
    fbCtx.signals,
    fbCtx.feedback?.rating,
    Boolean(fbCtx.feedback?.correctionText && fbCtx.feedback.correctionText.trim().length >= 10)
  );

  // Skip persisting untouched neutral turns or negative-only non-DPO turns without explicit feedback
  const hasExisting = Boolean(fbCtx.feedback || fbCtx.firstRejectedAttempt || score >= QUALITY_EXPORT_THRESHOLD);
  if (!hasExisting && !fbCtx.signals?.replacedByMessageId) {
    return;
  }

  await learningService.syncBehavioralTurn({
    userId,
    messageId,
    userQuery: fbCtx.userQuery,
    assistantResponse: fbCtx.assistantResponse,
    personalityMode: fbCtx.personalityMode,
    usedPrivateContext: fbCtx.usedPrivateContext,
    signals: fbCtx.signals,
    thumbs: fbCtx.feedback?.rating,
    correction: fbCtx.feedback?.correctionText,
    rejectedAttempt: fbCtx.firstRejectedAttempt
  });
}

export class ChatController {
  async createConversation(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = CreateConversationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const userId = req.user!.userId;
      const now = new Date().toISOString();
      const conversationId = crypto.randomUUID();

      const conv: FirestoreConversation = {
        id: conversationId,
        userId,
        title: parsed.data.title || 'New Conversation',
        personalityMode: parsed.data.personalityMode,
        modelId: parsed.data.modelId,
        messageCount: 0,
        isArchived: false,
        isPinned: false,
        createdAt: now,
        updatedAt: now,
        lastMessageAt: now
      };

      const created = await firebaseFirestoreService.createConversation(conv);
      return res.status(201).json({ success: true, data: created });
    } catch (err) {
      return sendInternalError(res, 'ChatController.createConversation', err);
    }
  }

  async getConversations(req: AuthenticatedRequest, res: Response) {
    try {
      const list = await firebaseFirestoreService.getConversations(req.user!.userId);
      return res.json({ success: true, data: list });
    } catch (err) {
      return sendInternalError(res, 'ChatController.getConversations', err);
    }
  }

  async getConversationMessages(req: AuthenticatedRequest, res: Response) {
    try {
      const convId = req.params.id;
      const messages = await firebaseFirestoreService.getMessages(req.user!.userId, convId);
      return res.json({ success: true, data: messages });
    } catch (err) {
      return sendResourceError(res, 'ChatController.getConversationMessages', err);
    }
  }

  async deleteConversation(req: AuthenticatedRequest, res: Response) {
    try {
      const convId = req.params.id;
      const deleted = await firebaseFirestoreService.deleteConversation(req.user!.userId, convId);
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Conversation not found' });
      }
      return res.json({ success: true });
    } catch (err) {
      return sendInternalError(res, 'ChatController.deleteConversation', err);
    }
  }

  async recordFeedback(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = MessageFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const { messageId, rating, reason, correctionText } = parsed.data;
      const ok = await firebaseFirestoreService.recordFeedback(req.user!.userId, messageId, {
        rating,
        ...(reason ? { reason } : {}),
        ...(correctionText ? { correctionText } : {}),
        submittedAt: new Date().toISOString()
      });

      if (!ok) {
        return res.status(404).json({ success: false, error: 'Message not found' });
      }

      // Connect explicit opt-in feedback into PII-scrubbed LoRA training buffer (skipped if private RAG/memory context was used)
      const fbCtx = await firebaseFirestoreService.getMessageFeedbackContext(req.user!.userId, messageId);
      if (fbCtx) {
        await learningService.recordTrainingExample(
          req.user!.userId,
          fbCtx.userQuery,
          fbCtx.assistantResponse,
          rating,
          correctionText,
          fbCtx.personalityMode,
          Boolean(fbCtx.usedPrivateContext),
          {
            sourceMessageId: messageId,
            signals: fbCtx.signals,
            rejectedAttempt: fbCtx.firstRejectedAttempt
          }
        );
      }
      return res.json({ success: true });
    } catch (err) {
      return sendInternalError(res, 'ChatController.recordFeedback', err);
    }
  }

  async recordSignal(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = MessageSignalSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const { messageId, signal } = parsed.data;
      const now = new Date().toISOString();
      const patch: Partial<MessageSignals> =
        signal === 'copied'
          ? { copied: true, copiedAt: now }
          : { stopEarly: true };

      const updated = await firebaseFirestoreService.updateMessageSignals(req.user!.userId, messageId, patch);
      if (!updated) {
        return res.status(404).json({ success: false, error: 'Message not found' });
      }

      await syncTurnToLearningBuffer(req.user!.userId, messageId);
      return res.json({ success: true, data: { qualityScore: updated.signals?.qualityScore ?? 0.5 } });
    } catch (err) {
      return sendInternalError(res, 'ChatController.recordSignal', err);
    }
  }

  /**
   * Streaming Chat SSE Endpoint
   */
  async streamChat(req: AuthenticatedRequest, res: Response) {
    try {
      const parsed = SendMessageRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.issues[0].message });
      }

      const userId = req.user!.userId;
      const { conversationId, content, personalityMode, modelId, regenerateOfMessageId } = parsed.data;

      // Verify conversation ownership
      const conv = await firebaseFirestoreService.getConversationById(userId, conversationId);
      if (!conv) {
        return res.status(404).json({ success: false, error: 'Conversation not found' });
      }

      const rawMode = personalityMode || conv.personalityMode || 'balanced';
      const activeMode = (rawMode as string) === 'tapori' ? 'balanced' : rawMode;
      const activeModel = modelId || conv.modelId || 'qwen2.5:7b';
      const now = new Date().toISOString();

      // 1. Save User Message in Firestore
      const userMessageId = crypto.randomUUID();
      const userMessage: FirestoreMessage = {
        id: userMessageId,
        conversationId,
        userId,
        role: 'user',
        content,
        personalityMode: activeMode,
        createdAt: now
      };
      await firebaseFirestoreService.addMessage(userMessage);

      // Auto-extract personal memories in background if enabled
      personalMemoryService.extractAndStoreMemories(userId, content, conversationId)
        .catch(err => console.warn('[ChatController.memory]', sanitizeForLog(err)));

      // 2. Retrieve user identity, contextual memory and RAG additions (omit email/PII from system prompt)
      const userProfile = await mongoUserService.findById(userId);
      const userName = userProfile?.name || 'User';
      const userContext = `USER DISPLAY NAME: ${userName}`;

      const memoryContext = await personalMemoryService.getFormattedMemoryContext(userId, content);
      const ragResults = await ragService.searchRelevant(userId, content, 2);

      let contextAdditions = `${userContext}\n\n${memoryContext || ''}`.trim();

      if (ragResults.length > 0) {
        const ragContext = `RELEVANT KNOWLEDGE BASE PASSAGES:\n` +
          ragResults.map(r => `- ${r.chunk.text.slice(0, 500)}`).join('\n');
        contextAdditions = `${contextAdditions}\n\n${ragContext}`;
      }

      // Fetch history messages and apply sliding-window token budget (~2250 tokens max) for 3B/7B speed
      const fullHistory = await firebaseFirestoreService.getMessages(userId, conversationId);
      const history = trimHistoryToBudget(fullHistory, 9000);

      // Evaluate prior assistant turn for regenerate chain vs natural next-turn reaction
      let regenerateTargetId: string | undefined;
      let nextIterationCount = 1;
      if (regenerateOfMessageId) {
        const regenTarget = fullHistory.find(m => m.id === regenerateOfMessageId && m.role === 'assistant');
        if (regenTarget) {
          regenerateTargetId = regenTarget.id;
          nextIterationCount = Math.min(20, (regenTarget.signals?.iterationCount || 1) + 1);
        }
      } else {
        const prevAssistant = [...fullHistory].reverse().find(m => m.role === 'assistant');
        if (
          prevAssistant &&
          prevAssistant.id !== userMessageId &&
          !prevAssistant.signals?.stopEarly &&
          !prevAssistant.signals?.replacedByMessageId &&
          prevAssistant.signals?.userContinuedNextTurn === undefined &&
          prevAssistant.signals?.nextTurnComplained === undefined
        ) {
          const complained = detectNextTurnComplaint(content);
          firebaseFirestoreService
            .updateMessageSignals(userId, prevAssistant.id, {
              userContinuedNextTurn: !complained,
              nextTurnComplained: complained
            })
            .then(() => syncTurnToLearningBuffer(userId, prevAssistant.id))
            .catch(err => console.warn('[ChatController.nextTurnSignal]', sanitizeForLog(err)));
        }
      }

      // 3. Setup Server-Sent Events headers
      let clientDisconnected = false;
      req.on('close', () => {
        clientDisconnected = true;
      });

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders();

      const assistantMsgId = crypto.randomUUID();
      let assistantContent = '';
      const recordedToolCalls = new Map<string, ToolCallExecution>();

      // 4. Stream from self-hosted inference service (with safe opt-in/default tool support)
      assistantContent = await inferenceService.streamChat(
        {
          conversationId,
          userId,
          personalityMode: activeMode,
          modelId: activeModel,
          messages: history,
          contextAdditions,
          userName,
          enableTools: parsed.data.enableTools ?? true
        },
        (chunk: ChatStreamChunk) => {
          if (chunk.toolCall && (chunk.type === 'tool_call' || chunk.type === 'tool_result')) {
            recordedToolCalls.set(chunk.toolCall.id, chunk.toolCall);
          }
          if (!clientDisconnected && !res.writableEnded) {
            res.write(`data: ${JSON.stringify(chunk)}\n\n`);
          }
        }
      );

      // 5. Save final Assistant Message to Firestore
      const toolCallsArr = Array.from(recordedToolCalls.values());
      const nowAssistant = new Date().toISOString();
      const initialSignals: MessageSignals | undefined =
        clientDisconnected || nextIterationCount > 1
          ? {
              ...(nextIterationCount > 1 ? { iterationCount: nextIterationCount } : {}),
              ...(clientDisconnected ? { stopEarly: true } : {}),
              qualityScore: scoreFromMessageSignals({
                ...(nextIterationCount > 1 ? { iterationCount: nextIterationCount } : {}),
                ...(clientDisconnected ? { stopEarly: true } : {})
              }),
              updatedAt: nowAssistant
            }
          : undefined;

      const assistantMessage: FirestoreMessage = {
        id: assistantMsgId,
        conversationId,
        userId,
        role: 'assistant',
        content: assistantContent,
        personalityMode: activeMode,
        modelUsed: activeModel,
        usedPrivateContext: Boolean(memoryContext || ragResults.length > 0),
        ...(initialSignals ? { signals: initialSignals } : {}),
        ...(toolCallsArr.length > 0 ? { toolCalls: toolCallsArr } : {}),
        createdAt: nowAssistant
      };
      await firebaseFirestoreService.addMessage(assistantMessage);

      // Link regenerated attempt #N-1 -> #N for automatic negative marking & DPO pairing
      if (regenerateTargetId && assistantContent.trim().length > 0) {
        await firebaseFirestoreService.updateMessageSignals(userId, regenerateTargetId, {
          replacedByMessageId: assistantMsgId
        });
        await syncTurnToLearningBuffer(userId, regenerateTargetId);
      }

      // Update conversation title if first message
      if (conv.messageCount <= 2 && content.length > 0) {
        const newTitle = content.substring(0, 36) + (content.length > 36 ? '...' : '');
        await firebaseFirestoreService.updateConversation(userId, conversationId, { title: newTitle });
      }

      if (!res.writableEnded) res.end();
    } catch (err) {
      console.error('[ChatController] streamChat error:', sanitizeForLog(err));
      if (!res.headersSent) {
        return sendInternalError(res, 'ChatController.streamChat', err);
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'Stream terminated due to server error' })}\n\n`);
        res.end();
      }
    }
  }
}

export const chatController = new ChatController();

/**
 * Keeps the most recent messages within a strict character budget (~4 chars/token)
 * so local 3B/7B models maintain fast TTFT and never blow small context windows.
 */
function trimHistoryToBudget(messages: FirestoreMessage[], maxChars: number): FirestoreMessage[] {
  if (messages.length <= 2) return messages;
  const selected: FirestoreMessage[] = [];
  let usedChars = 0;

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const len = msg.content.length + 32;
    if (selected.length > 0 && usedChars + len > maxChars) {
      break;
    }
    selected.push(msg);
    usedChars += len;
  }

  return selected.reverse();
}
