# BANTAI — Database Architecture & Data Separation Specification

## 1. Overview
BANTAI enforces a strict dual-database air-gap architecture partitioning User Identity (`MongoUserService`) from Conversations, Skills, Assistant Telemetry, and RAG Vectors (`FirebaseFirestoreService` + `RagService`), plus an AES-256-GCM encrypted external connector vault (`ConnectorVaultService` on `StateStore`).

---

## 2. MongoDB User Partition (`MongoUserService`) — Identity ONLY
Implemented in `backend/src/services/database/mongo.service.ts`.
**CRITICAL INVARIANT:** Storing conversation messages, prompts, or AI transcripts in the MongoDB user store is forbidden and blocked by `assertNoConversationData()` (checks keys `messages`, `conversation`, `transcript`, `chatHistory`, `aiResponse` and throws a security violation).

- **Dual Storage Backend:** Connects to MongoDB via `MONGODB_URI` when available, or falls back transparently to atomic JSON storage at `${DATA_DIR}/mongo_users_store.json`.
- **Encryption at Rest (`encryptPii` / `decryptPii`):** Sensitive PII (`phone`, `address`) and external connector secrets are encrypted using **AES-256-GCM** (`PII_ENCRYPTION_KEY`), while lookup indexes use deterministic HMAC/hashes (`phoneHash`).
- **Safe Profile Projection (`toSafeUserProfile`):** Strips `passwordHash`, `phoneHash`, `tokenVersion`, `mfaSecret`, `mfaPendingSecret`, `mfaLastUsedStep`, `mfaRecoveryCodeHashes`, `passwordResetTokenHash`, and `passwordResetExpiresAt`, exposing boolean `hasPassword` alongside public fields.

### Key Fields on `MongoUser`
```json
{
  "userId": "uuid-v4-string",
  "email": "user@example.com",
  "name": "Bantai User",
  "username": "bantaiuser",
  "phone": "<aes-256-gcm-encrypted>",
  "phoneVerified": false,
  "passwordHash": "$2a$12$...",
  "role": "user",
  "status": "active",
  "oauthProvider": "local",
  "isDemo": false,
  "tokenVersion": 1,
  "mfaEnabled": false,
  "preferences": {
    "theme": "dark",
    "language": "hinglish",
    "defaultPersonalityMode": "balanced",
    "voiceSpeed": 1.0,
    "voiceGender": "male",
    "soundEffectsEnabled": true,
    "proactiveBriefingEnabled": true
  },
  "learningConsent": {
    "personalMemoryEnabled": true,
    "crossUserTrainingOptIn": false,
    "consentTimestamp": null,
    "policyVersion": "1.0.0-2026",
    "allowAnalytics": false,
    "withdrawnAt": null
  },
  "subscriptionPlan": "free",
  "createdAt": "2026-11-22T12:00:00.000Z",
  "updatedAt": "2026-11-22T12:00:00.000Z",
  "lastLoginAt": "2026-11-22T12:00:00.000Z"
}
```

---

## 3. Firebase Cloud Firestore Partition (`FirebaseFirestoreService`)

Implemented in `backend/src/services/database/firebase.service.ts` with private CEL security rules in `security/firestore.rules`.

- **Dual-Mode Storage:**
  1. **Live Cloud Firestore:** Activates automatically when `security/serviceAccountKey.json`, `serviceAccountKey.json`, `GOOGLE_APPLICATION_CREDENTIALS`, or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` are detected via `firebase-admin`.
  2. **Local User-Isolated Store:** Persists collections to `${DATA_DIR}/firestore_store/*.json` when cloud credentials are not configured (`conversations.json`, `messages.json`, `tasks.json`, `reminders.json`, `memories.json`, `calendar.json`, `emails.json`, `knowledge.json`, `skills.json`).

### Collections & Ownership Rules
Every document carries an immutable `userId` field verified in `security/firestore.rules` (`request.auth != null && request.auth.uid == userId`), with strict field whitelists (`hasOnly`), bounded string/array limits, and default-deny wildcard root matching.

1. **`conversations`** (`/conversations/{conversationId}`) — `id`, `userId`, `title`, `personalityMode`, `modelId`, `messageCount`, `isArchived`, `isPinned`, optional `tags`, `summary`, timestamps.
2. **`messages`** (`/messages/{messageId}`) — `id`, `conversationId`, `userId`, `role`, `content`, `personalityMode`, `createdAt`, optional `modelUsed`, `toolCalls` (`ToolCallExecution[]` updated via `updateMessageToolCallStatus` when inline approvals finish), `attachments`, `feedback`, `signals` (implicit quality score / regeneration chain / next-turn signal), `usedPrivateContext`, token counts.
3. **`tasks`** (`/tasks/{taskId}`) — `id`, `userId`, `title`, `priority`, `status`, timestamps, optional `description`, `dueDate`, `subtasks`, `tags`, `recurring`, `completedAt`.
4. **`reminders`** (`/reminders/{reminderId}`) — `id`, `userId`, `title`, `scheduledTime`, `timezone`, `status`, `channel`, `createdAt`, optional `recurring`, `isTriggered`.
5. **`memories`** (`/memories/{memoryId}`) — `id`, `userId`, `key`, `category`, `content`, `confidence`, `missedCues`, `status` (`active|archived|deprecated`), `supersededBy`, `summary`, `embedding` (384-d), `createdAt`, `updatedAt`, optional `sourceConversationId`.
6. **`calendar`** (`/calendar/{eventId}`) — `id`, `userId`, `title`, `startTime`, `endTime`, `location`, `description`, timestamps.
7. **`knowledge`** (`/knowledge/{docId}`) — `id`, `userId`, `filename`, `originalName`, `mimeType`, `sizeBytes`, `storageUrl`, `chunkCount`, `embeddingModel`, `summary`, `extractedKeywords`, `createdAt`.
8. **`skills`** (`/skills/{skillId}`) — `id`, `userId`, `name`, `desc`, `instruction`, `enabled`, optional `sourceUrl`, optional `builtinKey`, `createdAt`, `updatedAt` (persisted per UID for custom skills, built-in overrides, and GitHub/HTTPS imports).
9. **Local Email Drafts** (`emails.json` for `email_connector`).

---

## 4. State Store Namespaces (`StateStoreService`), Vectors & Training Files (`${DATA_DIR}`)
- **`connector_vault:<userId>`:** Per-UID encrypted GitHub, Notion, and Slack tokens/webhooks (`encryptedSecret` via AES-256-GCM, `maskedSecret`, `accountLabel`, `connectedAt`) managed by `ConnectorVaultService`.
- **`agent_audit:<userId>`:** Durable tool execution, human approval/rejection, and MFA step-up audit log managed by `ActionAuditService`.
- **`${DATA_DIR}/vector_chunks_store.json`:** Per-user 384-d RAG embeddings managed by `RagService`.
- **`${DATA_DIR}/learning_datasets/approved_examples_buffer.jsonl`:** PII-scrubbed feedback/signal pairs collected strictly when `crossUserTrainingOptIn === true`.
- **`${DATA_DIR}/learning_datasets/<version>/`:** Exported 80/10/10 `train.jsonl`, `val.jsonl`, `test.jsonl`, and `manifest.json`.
