import crypto from 'crypto';
import { FirestoreConversation, FirestoreMemory, FirestoreMessage } from '@bantai/shared';
import { firebaseFirestoreService } from '../database/firebase.service';

export const DEMO_USER_ID = 'demo_profile_bantai';
export const DEMO_USER_EMAIL = 'demo@bantai.local';

function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export async function seedDemoWorkspace(userId: string = DEMO_USER_ID, forceReset: boolean = false): Promise<void> {
  if (forceReset) {
    await firebaseFirestoreService.wipeAllUserData(userId);
  } else {
    const existing = await firebaseFirestoreService.getConversations(userId, true);
    if (existing.length > 0) {
      return;
    }
  }

  const t1 = isoHoursAgo(26);
  const t2 = isoHoursAgo(6);
  const t3 = isoHoursAgo(1);
  const tArch = isoHoursAgo(72);

  const conversations: FirestoreConversation[] = [
    {
      id: `demo-conv-csrf-${crypto.randomBytes(3).toString('hex')}`,
      userId,
      title: 'Express CSRF & UID Ownership Fix',
      personalityMode: 'developer',
      modelId: 'pro',
      messageCount: 0,
      isArchived: false,
      isPinned: true,
      tags: ['demo', 'security'],
      createdAt: t2,
      updatedAt: t3,
      lastMessageAt: t3
    },
    {
      id: `demo-conv-dpdp-${crypto.randomBytes(3).toString('hex')}`,
      userId,
      title: 'DPDP Act 2023 Hinglish Revision',
      personalityMode: 'academic',
      modelId: 'pro',
      messageCount: 0,
      isArchived: false,
      isPinned: false,
      tags: ['demo', 'study'],
      createdAt: t1,
      updatedAt: t2,
      lastMessageAt: t2
    },
    {
      id: `demo-conv-arch-${crypto.randomBytes(3).toString('hex')}`,
      userId,
      title: 'Sprint 1 Notes (Archived)',
      personalityMode: 'balanced',
      modelId: 'lite',
      messageCount: 0,
      isArchived: true,
      isPinned: false,
      tags: ['demo'],
      createdAt: tArch,
      updatedAt: tArch,
      lastMessageAt: tArch
    }
  ];

  for (const conv of conversations) {
    await firebaseFirestoreService.createConversation(conv);
  }

  const seedMessages: FirestoreMessage[] = [
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[0].id,
      userId,
      role: 'user',
      content: 'Mera Express route CSRF check aur MongoDB UID ownership ek saath kaise guard karoon?',
      personalityMode: 'developer',
      tokensPrompt: 34,
      totalTokens: 34,
      createdAt: t2
    },
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[0].id,
      userId,
      role: 'assistant',
      content: [
        'Simple aur rock-solid pattern hai bantai: har mutation pe CSRF header vs `bantai_csrf` cookie compare karo, aur database query hamesha `{ _id: id, userId: req.user.userId }` filter ke saath chalao:',
        '',
        '```ts',
        'export function guardOwnedResource(req: AuthenticatedRequest, resourceId: string) {',
        '  const csrfCookie = req.cookies?.bantai_csrf;',
        '  const csrfHeader = req.get("X-CSRF-Token");',
        '  if (!csrfCookie || csrfCookie !== csrfHeader) throw new Error("CSRF mismatch");',
        '  return db.collection("notes").findOne({ id: resourceId, userId: req.user!.userId });',
        '}',
        '```',
        '',
        '- Never trust `userId` sent inside `req.body` — sirf verified session token se lo.',
        '- Fail closed with `403` whenever CSRF or ownership doesn’t match.'
      ].join('\n'),
      personalityMode: 'developer',
      modelUsed: 'pro',
      tokensPrompt: 34,
      tokensCompletion: 162,
      totalTokens: 196,
      createdAt: t3
    },
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[1].id,
      userId,
      role: 'user',
      content: 'DPDP Act 2023 ko 3 crisp exam points mein samjhao.',
      personalityMode: 'academic',
      tokensPrompt: 21,
      totalTokens: 21,
      createdAt: t1
    },
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[1].id,
      userId,
      role: 'assistant',
      content: [
        '### DPDP Act 2023 — Exam Revision Summary',
        '- **Clear Consent (Section 6):** Har Data Principal ko free, specific aur informed consent dena hota hai — pre-ticked boxes invalid hain.',
        '- **Right to Erasure & Correction (Section 12):** User kabhi bhi apna data update ya permanently delete karwa sakta hai.',
        '- **Purpose Limitation & Local Security:** Sirf declared purpose ke liye data store karo, aur breach pe Data Protection Board ko notify karna mandatory hai.'
      ].join('\n'),
      personalityMode: 'academic',
      modelUsed: 'pro',
      tokensPrompt: 21,
      tokensCompletion: 118,
      totalTokens: 139,
      createdAt: t2
    },
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[2].id,
      userId,
      role: 'user',
      content: 'Checklist for Sprint 1 deliverables.',
      personalityMode: 'balanced',
      tokensPrompt: 14,
      totalTokens: 14,
      createdAt: tArch
    },
    {
      id: `demo-msg-${crypto.randomBytes(4).toString('hex')}`,
      conversationId: conversations[2].id,
      userId,
      role: 'assistant',
      content: 'Sprint 1 checklist saved: Auth hardening, Ollama 7B local weights check, aur Firestore security rules audit.',
      personalityMode: 'balanced',
      modelUsed: 'lite',
      tokensPrompt: 14,
      tokensCompletion: 36,
      totalTokens: 50,
      createdAt: tArch
    }
  ];

  for (const msg of seedMessages) {
    await firebaseFirestoreService.addMessage(msg);
  }

  const demoMemories: FirestoreMemory[] = [
    {
      id: `demo-mem-${crypto.randomBytes(4).toString('hex')}`,
      userId,
      key: 'response_style_hinglish',
      content: 'Prefer concise Hinglish explanations paired with runnable TypeScript snippets.',
      category: 'preference',
      confidence: 0.96,
      status: 'active',
      createdAt: t1,
      updatedAt: t1
    },
    {
      id: `demo-mem-${crypto.randomBytes(4).toString('hex')}`,
      userId,
      key: 'active_capstone_project',
      content: 'Working on BANTAI Capstone — local Ollama inference + MongoDB AES-256-GCM UID isolation.',
      category: 'project',
      confidence: 0.95,
      status: 'active',
      createdAt: t2,
      updatedAt: t2
    },
    {
      id: `demo-mem-${crypto.randomBytes(4).toString('hex')}`,
      userId,
      key: 'viva_revision_goal',
      content: 'Revise DBMS BCNF, OS CPU scheduling, and DPDP Act 2023 before Friday viva.',
      category: 'goal',
      confidence: 0.9,
      status: 'active',
      createdAt: t3,
      updatedAt: t3
    }
  ];

  for (const mem of demoMemories) {
    await firebaseFirestoreService.createMemory(mem);
  }
}
