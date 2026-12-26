import {
  FirestoreConversation,
  FirestoreMessage,
  MessageFeedback,
  MessageSignals,
  FirestoreTask,
  FirestoreReminder,
  FirestoreMemory,
  FirestoreCalendarEvent,
  FirestoreEmailDraft,
  FirestoreKnowledgeDoc,
  FirestoreUserSkill
} from '@bantai/shared';
import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, App, cert, ServiceAccount } from 'firebase-admin/app';
import { getFirestore, Firestore, QueryDocumentSnapshot } from 'firebase-admin/firestore';
import { config } from '../../config/env';
import { writeJsonAtomic } from '../../utils/atomic_fs';
import { scoreFromMessageSignals } from '../learning/signal_scoring';

function stripUndefined<T extends Record<string, any>>(obj: T): T {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as T;
}

type FirestoreLocalCollection =
  | 'conversations'
  | 'messages'
  | 'tasks'
  | 'reminders'
  | 'memories'
  | 'calendar'
  | 'emails'
  | 'knowledge'
  | 'skills';

/**
 * Firebase Firestore Service â€” Conversations, Messages, Tasks, Reminders,
 * Memories, Calendar Events, Email Drafts, and Knowledge Documents.
 *
 * Strict User-Level Data Isolation: Every query requires the authenticated userId.
 * Dual-Mode Operation: Automatically connects to Live Google Cloud Firestore
 * when serviceAccountKey.json (in security/ or root) or credentials are provided;
 * seamlessly falls back to local user-isolated disk store in development.
 */
export class FirebaseFirestoreService {
  private storageDir: string;
  private firestore: Firestore | null = null;
  private isLiveFirestore: boolean = false;

  private conversations: Map<string, FirestoreConversation> = new Map();
  private messages: Map<string, FirestoreMessage[]> = new Map();
  private tasks: Map<string, FirestoreTask> = new Map();
  private reminders: Map<string, FirestoreReminder> = new Map();
  private memories: Map<string, FirestoreMemory> = new Map();
  private calendarEvents: Map<string, FirestoreCalendarEvent> = new Map();
  private emailDrafts: Map<string, FirestoreEmailDraft> = new Map();
  private knowledgeDocs: Map<string, FirestoreKnowledgeDoc> = new Map();
  private userSkills: Map<string, FirestoreUserSkill> = new Map();

  constructor(baseDir: string = config.dataDir) {
    this.storageDir = path.join(baseDir, 'firestore_store');
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true, mode: 0o700 });
    }
    this.initFirebaseAdmin();
    this.loadFromDisk();
  }

  private initFirebaseAdmin() {
    try {
      const rootKeyPath = path.resolve(process.cwd(), 'serviceAccountKey.json');
      const securityCwdKeyPath = path.resolve(process.cwd(), 'security/serviceAccountKey.json');
      const securityParentKeyPath = path.resolve(process.cwd(), '../security/serviceAccountKey.json');
      const backendKeyPath = path.resolve(__dirname, '../../../serviceAccountKey.json');
      const securityKeyPath = path.resolve(__dirname, '../../../../security/serviceAccountKey.json');
      const customKeyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || '';

      let credential: ReturnType<typeof cert> | null = null;

      if (fs.existsSync(securityCwdKeyPath)) {
        credential = cert(securityCwdKeyPath as unknown as ServiceAccount);
      } else if (fs.existsSync(securityParentKeyPath)) {
        credential = cert(securityParentKeyPath as unknown as ServiceAccount);
      } else if (fs.existsSync(securityKeyPath)) {
        credential = cert(securityKeyPath as unknown as ServiceAccount);
      } else if (fs.existsSync(rootKeyPath)) {
        credential = cert(rootKeyPath as unknown as ServiceAccount);
      } else if (fs.existsSync(backendKeyPath)) {
        credential = cert(backendKeyPath as unknown as ServiceAccount);
      } else if (customKeyPath && fs.existsSync(customKeyPath)) {
        credential = cert(customKeyPath as unknown as ServiceAccount);
      } else if (config.firebaseClientEmail && config.firebasePrivateKey) {
        credential = cert({
          projectId: config.firebaseProjectId || 'bantai-production',
          clientEmail: config.firebaseClientEmail,
          privateKey: config.firebasePrivateKey
        });
      }

      if (credential) {
        let app: App;
        if (!getApps().length) {
          app = initializeApp({
            credential,
            projectId: config.firebaseProjectId || 'bantai-production',
            storageBucket: config.firebaseStorageBucket
          });
        } else {
          app = getApps()[0];
        }
        this.firestore = getFirestore(app);
        try {
          this.firestore.settings({ ignoreUndefinedProperties: true });
        } catch {
        }
        this.isLiveFirestore = true;
        console.log(`[FirebaseService] CONNECTED to Live Cloud Firestore (Project: ${config.firebaseProjectId || 'bantai-production'})`);
      } else {
        console.log('[FirebaseService] Using local user-isolated disk store (Place serviceAccountKey.json in security/ for live Firestore)');
      }
    } catch (err) {
      console.warn('[FirebaseService] Live Firestore init notice (falling back to local store):', (err as Error).message);
      this.isLiveFirestore = false;
      this.firestore = null;
    }
  }

  private loadFromDisk() {
    try {
      const files = [
        { name: 'conversations.json', target: this.conversations },
        { name: 'tasks.json', target: this.tasks },
        { name: 'reminders.json', target: this.reminders },
        { name: 'memories.json', target: this.memories },
        { name: 'calendar.json', target: this.calendarEvents },
        { name: 'emails.json', target: this.emailDrafts },
        { name: 'knowledge.json', target: this.knowledgeDocs },
        { name: 'skills.json', target: this.userSkills }
      ];

      for (const item of files) {
        const filePath = path.join(this.storageDir, item.name);
        if (fs.existsSync(filePath)) {
          const list = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          for (const rec of list) {
            if ((rec.personalityMode as string) === 'tapori') {
              rec.personalityMode = 'balanced';
            }
            item.target.set(rec.id, rec);
          }
        }
      }

      const msgPath = path.join(this.storageDir, 'messages.json');
      if (fs.existsSync(msgPath)) {
        const allMsgs: FirestoreMessage[] = JSON.parse(fs.readFileSync(msgPath, 'utf8'));
        for (const msg of allMsgs) {
          if ((msg.personalityMode as string) === 'tapori') {
            msg.personalityMode = 'balanced';
          }
          const list = this.messages.get(msg.conversationId) || [];
          list.push(msg);
          this.messages.set(msg.conversationId, list);
        }
      }
    } catch (err) {
      console.warn('[FirebaseService] Initialized fresh local Firestore store');
    }
  }

  private persist(...dirtyCollections: FirestoreLocalCollection[]) {
    const dirty = dirtyCollections.length > 0
      ? new Set<FirestoreLocalCollection>(dirtyCollections)
      : new Set<FirestoreLocalCollection>([
          'conversations',
          'messages',
          'tasks',
          'reminders',
          'memories',
          'calendar',
          'emails',
          'knowledge',
          'skills'
        ]);

    try {
      if (dirty.has('conversations')) {
        writeJsonAtomic(path.join(this.storageDir, 'conversations.json'), Array.from(this.conversations.values()));
      }
      if (dirty.has('messages')) {
        const allMsgs: FirestoreMessage[] = [];
        for (const arr of this.messages.values()) {
          allMsgs.push(...arr);
        }
        writeJsonAtomic(path.join(this.storageDir, 'messages.json'), allMsgs);
      }
      if (dirty.has('tasks')) {
        writeJsonAtomic(path.join(this.storageDir, 'tasks.json'), Array.from(this.tasks.values()));
      }
      if (dirty.has('reminders')) {
        writeJsonAtomic(path.join(this.storageDir, 'reminders.json'), Array.from(this.reminders.values()));
      }
      if (dirty.has('memories')) {
        writeJsonAtomic(path.join(this.storageDir, 'memories.json'), Array.from(this.memories.values()));
      }
      if (dirty.has('calendar')) {
        writeJsonAtomic(path.join(this.storageDir, 'calendar.json'), Array.from(this.calendarEvents.values()));
      }
      if (dirty.has('emails')) {
        writeJsonAtomic(path.join(this.storageDir, 'emails.json'), Array.from(this.emailDrafts.values()));
      }
      if (dirty.has('knowledge')) {
        writeJsonAtomic(path.join(this.storageDir, 'knowledge.json'), Array.from(this.knowledgeDocs.values()));
      }
      if (dirty.has('skills')) {
        writeJsonAtomic(path.join(this.storageDir, 'skills.json'), Array.from(this.userSkills.values()));
      }
    } catch (err) {
      console.error('[FirebaseService] Persist error:', err);
    }
  }

  private stripImmutableFields<T extends Record<string, unknown>>(updates: Partial<T>): Partial<T> {
    const clean = { ...updates };
    delete clean.id;
    delete clean.userId;
    delete clean.createdAt;
    return clean;
  }

  private async getOwnedRecord<T extends { userId: string }>(
    collection: string,
    id: string,
    userId: string,
    localMap: Map<string, T>
  ): Promise<T | null> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const doc = await this.firestore.collection(collection).doc(id).get();
        if (doc.exists) {
          const data = doc.data() as T;
          return data.userId === userId ? data : null;
        }
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    const local = localMap.get(id);
    if (!local || local.userId !== userId) return null;
    return local;
  }

  // --- CONVERSATIONS ---
  async createConversation(conv: FirestoreConversation): Promise<FirestoreConversation> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('conversations').doc(conv.id).set(conv);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.conversations.set(conv.id, conv);
    this.messages.set(conv.id, []);
    this.persist('conversations', 'messages');
    return conv;
  }

  async getConversations(userId: string, includeArchived: boolean = false): Promise<FirestoreConversation[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        let query = this.firestore.collection('conversations').where('userId', '==', userId);
        if (!includeArchived) {
          query = query.where('isArchived', '==', false);
        }
        const snap = await query.get();
        const list = snap.docs.map((d) => d.data() as FirestoreConversation);
        return list.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.conversations.values())
      .filter(c => c.userId === userId && (includeArchived || !c.isArchived))
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }

  async getConversationById(userId: string, conversationId: string): Promise<FirestoreConversation | null> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const doc = await this.firestore.collection('conversations').doc(conversationId).get();
        if (doc.exists) {
          const data = doc.data() as FirestoreConversation;
          if (data.userId === userId) return data;
        }
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.userId !== userId) return null;
    return conv;
  }

  async updateConversation(userId: string, conversationId: string, updates: Partial<FirestoreConversation>): Promise<FirestoreConversation> {
    const conv = await this.getConversationById(userId, conversationId);
    if (!conv) throw new Error('Conversation not found or unauthorized');

    const safeUpdates = this.stripImmutableFields(updates);
    const updated = { ...conv, ...safeUpdates, updatedAt: new Date().toISOString() };
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('conversations').doc(conversationId).update(updated);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.conversations.set(conversationId, updated);
    this.persist('conversations');
    return updated;
  }

  async deleteConversation(userId: string, conversationId: string): Promise<boolean> {
    const conv = await this.getConversationById(userId, conversationId);
    if (!conv) return false;

    if (this.isLiveFirestore && this.firestore) {
      try {
        const msgSnap = await this.firestore.collection('messages')
          .where('conversationId', '==', conversationId)
          .where('userId', '==', userId)
          .get();
        const batch = this.firestore.batch();
        msgSnap.docs.forEach((doc: QueryDocumentSnapshot) => batch.delete(doc.ref));
        batch.delete(this.firestore.collection('conversations').doc(conversationId));
        await batch.commit();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.conversations.delete(conversationId);
    this.messages.delete(conversationId);
    this.persist('conversations', 'messages');
    return true;
  }

  // --- MESSAGES ---
  async addMessage(msg: FirestoreMessage): Promise<FirestoreMessage> {
    const conv = await this.getConversationById(msg.userId, msg.conversationId);
    if (!conv) throw new Error('Conversation not found or unauthorized');

    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('messages').doc(msg.id).set(msg);
        await this.firestore.collection('conversations').doc(conv.id).update({
          messageCount: (conv.messageCount || 0) + 1,
          lastMessageAt: msg.createdAt,
          updatedAt: msg.createdAt
        });
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    const list = this.messages.get(msg.conversationId) || [];
    list.push(msg);
    this.messages.set(msg.conversationId, list);

    conv.messageCount = list.length;
    conv.lastMessageAt = msg.createdAt;
    conv.updatedAt = msg.createdAt;
    this.conversations.set(conv.id, conv);

    this.persist('messages', 'conversations');
    return msg;
  }

  async getMessages(userId: string, conversationId: string): Promise<FirestoreMessage[]> {
    const conv = await this.getConversationById(userId, conversationId);
    if (!conv) throw new Error('Conversation not found or unauthorized');

    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('messages')
          .where('conversationId', '==', conversationId)
          .where('userId', '==', userId)
          .get();
        const list = snap.docs.map((d) => d.data() as FirestoreMessage);
        return list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    return (this.messages.get(conversationId) || [])
      .filter(m => m.userId === userId)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }

  async recordFeedback(userId: string, messageId: string, feedback: FirestoreMessage['feedback']): Promise<boolean> {
    const cleanFeedback = feedback ? stripUndefined(feedback) : undefined;
    const hasCorrection = Boolean(cleanFeedback?.correctionText && cleanFeedback.correctionText.trim().length >= 10);

    const applyUpdate = (msg: FirestoreMessage): MessageSignals => {
      const mergedSignals = stripUndefined({
        ...(msg.signals || {}),
        updatedAt: new Date().toISOString()
      });
      mergedSignals.qualityScore = scoreFromMessageSignals(mergedSignals, cleanFeedback?.rating, hasCorrection);
      return mergedSignals;
    };

    if (this.isLiveFirestore && this.firestore) {
      try {
        const msgRef = this.firestore.collection('messages').doc(messageId);
        const snap = await msgRef.get();
        if (!snap.exists || (snap.data() as FirestoreMessage).userId !== userId) {
          return false;
        }
        const existing = snap.data() as FirestoreMessage;
        const nextSignals = applyUpdate(existing);
        await msgRef.update({ feedback: cleanFeedback, signals: nextSignals });
        this.patchCachedMessage(existing.conversationId, messageId, { feedback: cleanFeedback, signals: nextSignals });
        return true;
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    for (const [, msgList] of this.messages.entries()) {
      const msg = msgList.find(m => m.id === messageId && m.userId === userId);
      if (msg) {
        msg.feedback = cleanFeedback;
        msg.signals = applyUpdate(msg);
        this.persist('messages');
        return true;
      }
    }
    return false;
  }

  private patchCachedMessage(conversationId: string, messageId: string, patch: Partial<FirestoreMessage>): void {
    const list = this.messages.get(conversationId);
    if (!list) return;
    const msg = list.find(m => m.id === messageId);
    if (msg) {
      Object.assign(msg, patch);
      this.persist('messages');
    }
  }

  async updateMessageSignals(
    userId: string,
    messageId: string,
    patch: Partial<MessageSignals>
  ): Promise<FirestoreMessage | null> {
    const buildSignals = (msg: FirestoreMessage): MessageSignals => {
      const hasCorrection = Boolean(msg.feedback?.correctionText && msg.feedback.correctionText.trim().length >= 10);
      const merged: MessageSignals = stripUndefined({
        ...(msg.signals || {}),
        ...patch,
        updatedAt: new Date().toISOString()
      });
      merged.qualityScore = scoreFromMessageSignals(merged, msg.feedback?.rating, hasCorrection);
      return merged;
    };

    if (this.isLiveFirestore && this.firestore) {
      try {
        const msgRef = this.firestore.collection('messages').doc(messageId);
        const snap = await msgRef.get();
        if (snap.exists) {
          const existing = snap.data() as FirestoreMessage;
          if (existing.userId !== userId) return null;
          const nextSignals = buildSignals(existing);
          await msgRef.update({ signals: nextSignals });
          const updatedMsg: FirestoreMessage = { ...existing, signals: nextSignals };
          this.patchCachedMessage(existing.conversationId, messageId, { signals: nextSignals });
          return updatedMsg;
        }
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    for (const [, msgList] of this.messages.entries()) {
      const msg = msgList.find(m => m.id === messageId && m.userId === userId);
      if (msg) {
        msg.signals = buildSignals(msg);
        this.persist('messages');
        return msg;
      }
    }
    return null;
  }

  async findAssistantMessageByPlanStep(
    userId: string,
    conversationId: string,
    planId: string,
    stepIndex: number
  ): Promise<FirestoreMessage | null> {
    try {
      const hist = await this.getMessages(userId, conversationId);
      const match = [...hist].reverse().find(
        m => m.role === 'assistant' && m.toolCalls?.some(tc => tc.planId === planId && tc.stepIndex === stepIndex)
      );
      return match || null;
    } catch {
      return null;
    }
  }

  async updateMessageToolCallStatus(
    userId: string,
    messageId: string,
    planId: string,
    stepIndex: number,
    patch: {
      status: NonNullable<FirestoreMessage['toolCalls']>[number]['status'];
      result?: unknown;
      error?: string;
      completedAt?: string;
    }
  ): Promise<void> {
    const applyPatch = (msg: FirestoreMessage) => {
      if (!Array.isArray(msg.toolCalls)) return null;
      return msg.toolCalls.map(tc =>
        tc.planId === planId && tc.stepIndex === stepIndex
          ? stripUndefined({
              ...tc,
              status: patch.status,
              ...(patch.result !== undefined ? { result: patch.result } : {}),
              ...(patch.error !== undefined ? { error: patch.error } : {}),
              ...(patch.completedAt ? { completedAt: patch.completedAt } : {})
            })
          : tc
      );
    };

    if (this.isLiveFirestore && this.firestore) {
      try {
        const msgRef = this.firestore.collection('messages').doc(messageId);
        const snap = await msgRef.get();
        if (snap.exists) {
          const existing = snap.data() as FirestoreMessage;
          if (existing.userId !== userId) return;
          const nextCalls = applyPatch(existing);
          if (nextCalls) {
            await msgRef.update({ toolCalls: nextCalls });
            this.patchCachedMessage(existing.conversationId, messageId, { toolCalls: nextCalls });
          }
          return;
        }
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    for (const [, msgList] of this.messages.entries()) {
      const msg = msgList.find(m => m.id === messageId && m.userId === userId);
      if (msg) {
        const nextCalls = applyPatch(msg);
        if (nextCalls) {
          msg.toolCalls = nextCalls;
          this.persist('messages');
        }
        return;
      }
    }
  }

  async getMessageFeedbackContext(
    userId: string,
    messageId: string
  ): Promise<{
    conversationId: string;
    userQuery: string;
    assistantResponse: string;
    personalityMode: FirestoreMessage['personalityMode'];
    usedPrivateContext?: boolean;
    feedback?: MessageFeedback;
    signals?: MessageSignals;
    firstRejectedAttempt?: string;
  } | null> {
    const buildContext = (msgList: FirestoreMessage[], idx: number) => {
      const targetMsg = msgList[idx];
      const prevUser = [...msgList.slice(0, idx)].reverse().find(m => m.role === 'user');
      if (!prevUser || !targetMsg.content) return null;

      // Walk back any regeneration chain (`replacedByMessageId`) to capture Attempt #1 for DPO
      let rootAttempt: FirestoreMessage | undefined;
      let cursorId = targetMsg.id;
      for (let hop = 0; hop < 10; hop++) {
        const predecessor = msgList.find(m => m.role === 'assistant' && m.signals?.replacedByMessageId === cursorId);
        if (!predecessor) break;
        rootAttempt = predecessor;
        cursorId = predecessor.id;
      }

      const conv = this.conversations.get(targetMsg.conversationId);
      return {
        conversationId: targetMsg.conversationId,
        userQuery: prevUser.content,
        assistantResponse: targetMsg.content,
        personalityMode: targetMsg.personalityMode || conv?.personalityMode || 'balanced',
        usedPrivateContext: targetMsg.usedPrivateContext,
        feedback: targetMsg.feedback,
        signals: targetMsg.signals,
        ...(rootAttempt?.content ? { firstRejectedAttempt: rootAttempt.content } : {})
      };
    };

    for (const [, msgList] of this.messages.entries()) {
      const idx = msgList.findIndex(m => m.id === messageId && m.userId === userId);
      if (idx !== -1) {
        const ctx = buildContext(msgList, idx);
        if (ctx) return ctx;
      }
    }
    if (this.isLiveFirestore && this.firestore) {
      try {
        const targetSnap = await this.firestore.collection('messages').doc(messageId).get();
        if (!targetSnap.exists) return null;
        const target = targetSnap.data() as FirestoreMessage;
        if (target.userId !== userId) return null;
        const hist = await this.getMessages(userId, target.conversationId);
        const idx = hist.findIndex((m: FirestoreMessage) => m.id === messageId);
        if (idx > 0) {
          return buildContext(hist, idx);
        }
      } catch {
        // ignore live lookup error
      }
    }
    return null;
  }

  // --- TASKS ---
  async createTask(task: FirestoreTask): Promise<FirestoreTask> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('tasks').doc(task.id).set(stripUndefined(task));
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.tasks.set(task.id, task);
    this.persist('tasks');
    return task;
  }

  async getTasks(userId: string): Promise<FirestoreTask[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('tasks')
          .where('userId', '==', userId)
          .get();
        const list = snap.docs.map((d) => d.data() as FirestoreTask);
        return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.tasks.values())
      .filter(t => t.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async updateTask(userId: string, taskId: string, updates: Partial<FirestoreTask>): Promise<FirestoreTask> {
    const task = await this.getOwnedRecord('tasks', taskId, userId, this.tasks);
    if (!task) throw new Error('Task not found or unauthorized');

    const safeUpdates = this.stripImmutableFields(updates);
    const updated = { ...task, ...safeUpdates, updatedAt: new Date().toISOString() };
    if (safeUpdates.status === 'completed' && task.status !== 'completed') {
      updated.completedAt = new Date().toISOString();
    }

    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('tasks').doc(taskId).update(updated);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    this.tasks.set(taskId, updated);
    this.persist('tasks');
    return updated;
  }

  async deleteTask(userId: string, taskId: string): Promise<boolean> {
    const task = await this.getOwnedRecord('tasks', taskId, userId, this.tasks);
    if (!task) return false;

    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('tasks').doc(taskId).delete();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    this.tasks.delete(taskId);
    this.persist('tasks');
    return true;
  }

  // --- REMINDERS ---
  async createReminder(reminder: FirestoreReminder): Promise<FirestoreReminder> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('reminders').doc(reminder.id).set(reminder);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.reminders.set(reminder.id, reminder);
    this.persist('reminders');
    return reminder;
  }

  async getReminders(userId: string): Promise<FirestoreReminder[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('reminders')
          .where('userId', '==', userId)
          .get();
        const list = snap.docs.map((d) => d.data() as FirestoreReminder);
        return list.sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.reminders.values())
      .filter(r => r.userId === userId)
      .sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  }

  async updateReminder(userId: string, reminderId: string, updates: Partial<FirestoreReminder>): Promise<FirestoreReminder> {
    const rem = await this.getOwnedRecord('reminders', reminderId, userId, this.reminders);
    if (!rem) throw new Error('Reminder not found or unauthorized');

    const safeUpdates = this.stripImmutableFields(updates);
    const updated = { ...rem, ...safeUpdates };
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('reminders').doc(reminderId).update(updated);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.reminders.set(reminderId, updated);
    this.persist('reminders');
    return updated;
  }

  async deleteReminder(userId: string, reminderId: string): Promise<boolean> {
    const rem = await this.getOwnedRecord('reminders', reminderId, userId, this.reminders);
    if (!rem) return false;

    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('reminders').doc(reminderId).delete();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    this.reminders.delete(reminderId);
    this.persist('reminders');
    return true;
  }

  // --- MEMORIES ---
  async createMemory(mem: FirestoreMemory): Promise<FirestoreMemory> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('memories').doc(mem.id).set(mem);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.memories.set(mem.id, mem);
    this.persist('memories');
    return mem;
  }

  async getMemories(userId: string): Promise<FirestoreMemory[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('memories')
          .where('userId', '==', userId)
          .get();
        const list = snap.docs.map((d) => d.data() as FirestoreMemory);
        return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.memories.values())
      .filter(m => m.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async updateMemory(userId: string, memoryId: string, updates: Partial<FirestoreMemory>): Promise<FirestoreMemory> {
    const mem = await this.getOwnedRecord('memories', memoryId, userId, this.memories);
    if (!mem) throw new Error('Memory not found or unauthorized');

    const safeUpdates = this.stripImmutableFields(updates);
    const updated = { ...mem, ...safeUpdates, updatedAt: new Date().toISOString() };
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('memories').doc(memoryId).update(updated);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.memories.set(memoryId, updated);
    this.persist('memories');
    return updated;
  }

  async deleteMemory(userId: string, memoryId: string): Promise<boolean> {
    const mem = await this.getOwnedRecord('memories', memoryId, userId, this.memories);
    if (!mem) return false;

    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('memories').doc(memoryId).delete();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }

    this.memories.delete(memoryId);
    this.persist('memories');
    return true;
  }

  async clearAllMemories(userId: string): Promise<number> {
    let count = 0;
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('memories').where('userId', '==', userId).get();
        const batch = this.firestore.batch();
        snap.docs.forEach((doc: QueryDocumentSnapshot) => batch.delete(doc.ref));
        await batch.commit();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    for (const [id, m] of this.memories.entries()) {
      if (m.userId === userId) {
        this.memories.delete(id);
        count++;
      }
    }
    this.persist('memories');
    return count;
  }

  // --- CALENDAR EVENTS ---
  async getCalendarEvents(userId: string): Promise<FirestoreCalendarEvent[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('calendar').where('userId', '==', userId).get();
        return snap.docs.map((d) => d.data() as FirestoreCalendarEvent);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.calendarEvents.values()).filter(e => e.userId === userId);
  }

  async createCalendarEvent(event: FirestoreCalendarEvent): Promise<FirestoreCalendarEvent> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('calendar').doc(event.id).set(event);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.calendarEvents.set(event.id, event);
    this.persist('calendar');
    return event;
  }

  // --- EMAIL DRAFTS ---
  async getEmailDrafts(userId: string): Promise<FirestoreEmailDraft[]> {
    return Array.from(this.emailDrafts.values()).filter(d => d.userId === userId);
  }

  async createEmailDraft(draft: FirestoreEmailDraft): Promise<FirestoreEmailDraft> {
    this.emailDrafts.set(draft.id, draft);
    this.persist('emails');
    return draft;
  }

  async updateEmailDraft(userId: string, draftId: string, updates: Partial<FirestoreEmailDraft>): Promise<FirestoreEmailDraft> {
    const draft = this.emailDrafts.get(draftId);
    if (!draft || draft.userId !== userId) throw new Error('Draft not found or unauthorized');

    const safeUpdates = this.stripImmutableFields(updates);
    const updated = { ...draft, ...safeUpdates, updatedAt: new Date().toISOString() };
    this.emailDrafts.set(draftId, updated);
    this.persist('emails');
    return updated;
  }

  // --- KNOWLEDGE DOCUMENTS ---
  async getKnowledgeDocs(userId: string): Promise<FirestoreKnowledgeDoc[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('knowledge').where('userId', '==', userId).get();
        return snap.docs.map((d) => d.data() as FirestoreKnowledgeDoc);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.knowledgeDocs.values()).filter(d => d.userId === userId);
  }

  async addKnowledgeDoc(doc: FirestoreKnowledgeDoc): Promise<FirestoreKnowledgeDoc> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('knowledge').doc(doc.id).set(doc);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.knowledgeDocs.set(doc.id, doc);
    this.persist('knowledge');
    return doc;
  }

  // --- USER SKILLS ---
  async getUserSkills(userId: string): Promise<FirestoreUserSkill[]> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const snap = await this.firestore.collection('skills').where('userId', '==', userId).get();
        return snap.docs
          .map(d => d.data() as FirestoreUserSkill)
          .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    return Array.from(this.userSkills.values())
      .filter(s => s.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  async getUserSkillById(userId: string, skillId: string): Promise<FirestoreUserSkill | null> {
    return await this.getOwnedRecord('skills', skillId, userId, this.userSkills);
  }

  async upsertUserSkill(skill: FirestoreUserSkill): Promise<FirestoreUserSkill> {
    const clean = stripUndefined(skill);
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('skills').doc(clean.id).set(clean);
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.userSkills.set(clean.id, clean);
    this.persist('skills');
    return clean;
  }

  async deleteUserSkill(userId: string, skillId: string): Promise<boolean> {
    const existing = await this.getUserSkillById(userId, skillId);
    if (!existing) return false;
    if (this.isLiveFirestore && this.firestore) {
      try {
        await this.firestore.collection('skills').doc(skillId).delete();
      } catch (e) {
        console.error('[FirebaseService] Live Firestore error:', e);
      }
    }
    this.userSkills.delete(skillId);
    this.persist('skills');
    return true;
  }

  // Wipe all user data (for account deletion or GDPR compliance)
  async wipeAllUserData(userId: string): Promise<void> {
    if (this.isLiveFirestore && this.firestore) {
      try {
        const collections = ['conversations', 'messages', 'tasks', 'reminders', 'memories', 'calendar', 'knowledge', 'skills'];
        for (const col of collections) {
          const snap = await this.firestore.collection(col).where('userId', '==', userId).get();
          const batch = this.firestore.batch();
          snap.docs.forEach((doc: QueryDocumentSnapshot) => batch.delete(doc.ref));
          await batch.commit();
        }
      } catch (e) {
        console.error('[FirebaseService] Live Firestore wipe error:', e);
      }
    }

    for (const conv of Array.from(this.conversations.values())) {
      if (conv.userId === userId) {
        this.conversations.delete(conv.id);
        this.messages.delete(conv.id);
      }
    }
    for (const [id, t] of this.tasks.entries()) {
      if (t.userId === userId) this.tasks.delete(id);
    }
    for (const [id, r] of this.reminders.entries()) {
      if (r.userId === userId) this.reminders.delete(id);
    }
    for (const [id, m] of this.memories.entries()) {
      if (m.userId === userId) this.memories.delete(id);
    }
    for (const [id, c] of this.calendarEvents.entries()) {
      if (c.userId === userId) this.calendarEvents.delete(id);
    }
    for (const [id, e] of this.emailDrafts.entries()) {
      if (e.userId === userId) this.emailDrafts.delete(id);
    }
    for (const [id, k] of this.knowledgeDocs.entries()) {
      if (k.userId === userId) this.knowledgeDocs.delete(id);
    }
    for (const [id, s] of this.userSkills.entries()) {
      if (s.userId === userId) this.userSkills.delete(id);
    }
    this.persist();
  }
}

export const firebaseFirestoreService = new FirebaseFirestoreService();
