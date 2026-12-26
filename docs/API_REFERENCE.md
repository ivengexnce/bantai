# BANTAI — Comprehensive REST API Reference

**Base URL:** `http://localhost:4000/api`

Protected routes accept either:
1. HTTP-only session cookie (`bantai_session`) + double-submit CSRF header (`x-csrf-token` matching `bantai_csrf`) & valid `Origin`/`Referer`, **or**
2. `Authorization: Bearer <HS256_JWT>` header (used by mobile & API clients).

Rate limiting is enforced globally across `/api` (`generalRateLimiter`), with stricter limits on `/api/auth/*`, `/api/chat/stream` (+ concurrency guard), and `/api/assistant/*`.

---

## 0. System Health & Status

### `GET /` *(Unprefixed)*
Returns API status banner and health endpoint pointer (`/api/health`).

### `GET /api/health`
Probes active local inference backend (`ollama` or `local_engine`) and returns online metadata + available local models.

---

## 1. Authentication, Security & Profile Endpoints (`/api/auth`)

### Auth & Challenges
- `GET /api/auth/challenge` — Issues an adaptive Proof-of-Work challenge when needed (`captchaPowDifficulty`).
- `POST /api/auth/signup` — Creates user in `MongoUserService` (`SignupRequestSchema`). Returns `{ user: SafeUserProfile, token }` + sets session cookies.
- `POST /api/auth/login` — Authenticates email/username + password (`LoginRequestSchema`). Supports accounts linked with Google auth that have set a password (`POST /api/auth/change-password`). Returns `mfaRequired` + `mfaChallengeToken` if 2FA is active.
- `POST /api/auth/mfa/verify` — Verifies 6-digit TOTP or recovery code against `mfaChallengeToken` (`MfaVerifyChallengeSchema`).
- `POST /api/auth/forgot-password` — Sends single-use 15-minute reset token via SMTP (or dev `mail_outbox.jsonl`) with non-enumerating response.
- `POST /api/auth/reset-password` — Consumes reset token, updates password hash, and increments `tokenVersion`.
- `POST /api/auth/google` — Verifies real Google OAuth ID token (`GOOGLE_CLIENT_ID`; returns `501` in prod if unset; dev mock only when `ENABLE_DEV_MOCK_OAUTH=true`). Preserves/links password auth when set.
- `POST /api/auth/phone/send-otp` & `POST /api/auth/phone/verify-otp` — SMS Phone OTP registration/sign-in via Twilio, `SMS_WEBHOOK_URL`, or explicit dev local outbox.
- `POST /api/auth/workstation-session` — Loopback-only workstation session (`BANTAI_LOCAL_WORKSTATION=true`, rejects proxy headers).
- `POST /api/auth/demo-session` — Starts an isolated demo account session (`Aarav · Demo`).
- `POST /api/auth/demo-reset` *(Auth required)* — Resets seeded demo chats, memories, tasks, and plans.
- `GET /api/auth/session` — Checks active cookie/token session cleanly.
- `POST /api/auth/logout` — Revokes token `jti` (or all sessions via `tokenVersion`) and clears cookies.

### Profile, MFA & Preferences *(Auth required)*
- `GET /api/auth/me` — Returns `SafeUserProfile` (secrets omitted, `hasPassword` included).
- `PATCH /api/auth/profile` — Updates name/profile PII (AES-256-GCM encrypted in `MongoUserService`).
- `POST /api/auth/change-password` — Sets password (for Google-created accounts) or rotates existing password and bumps `tokenVersion`.
- `POST /api/auth/mfa/setup` — Generates RFC 6238 secret & `otpauth://` provisioning URI (rendered client-side as offline SVG QR).
- `POST /api/auth/mfa/confirm` — Verifies first 6-digit code, enables MFA, and returns hashed one-time recovery codes.
- `POST /api/auth/mfa/disable` — Verifies password/code and disables TOTP MFA.
- `PATCH /api/auth/preferences` — Updates `theme`, `language`, `defaultPersonalityMode`, `voiceSpeed`, `voiceGender`, `soundEffectsEnabled`, `proactiveBriefingEnabled`.
- `PATCH /api/auth/consent` — Updates `personalMemoryEnabled`, `crossUserTrainingOptIn`, `allowAnalytics`.
- `GET /api/auth/security-audit` *(Admin role required)* — Inspects security event stream.

---

## 2. Chat, Skills & Streaming Endpoints (`/api/chat`, *Auth required*)

- `POST /api/chat/conversations` — Body: `{ "title"?: "string", "personalityMode"?: "balanced|professional|developer|academic", "modelId"?: "pro|lite" }`
- `GET /api/chat/conversations` — Lists conversations sorted by `lastMessageAt` descending (supports `?includeArchived=true`).
- `PATCH /api/chat/conversations/:id` — Rename, pin/unpin (`isPinned`), or archive/restore (`isArchived`).
- `GET /api/chat/conversations/:id/messages` — Ordered messages for conversation after UID ownership verification.
- `DELETE /api/chat/conversations/:id` — Deletes conversation and its messages.
- `POST /api/chat/feedback` — Body: `{ "messageId": "string", "rating": "up|down", "reason"?: "string", "correctionText"?: "string" }`
- `POST /api/chat/signals` — Records interaction signals (`copied`, `stopEarly`, etc.).
- `GET /api/chat/skills` — Lists per-UID custom skills and overrides in Skill Dojo.
- `POST /api/chat/skills` — Creates or edits a Skill Dojo rule (`UpsertUserSkillSchema`).
- `DELETE /api/chat/skills/:id` — Deletes a user skill or restores built-in override.
- `POST /api/chat/skills/import` — SSRF-guarded fetch & parse of GitHub, Gist, or HTTPS Markdown/JSON skill URLs (`ImportSkillUrlSchema`).
- `POST /api/chat/stream` — Server-Sent Events (`text/event-stream`). Injects user identity, connected external app status, personal memory, active skills, and top-2 RAG passages; routes tool/connector intents; emits `thought`, `tool_call`, `tool_result`, `token`, `done`, or `error` chunks.
  - Body (`SendMessageRequestSchema`): `{ "conversationId": "string", "content": "string", "personalityMode"?: "...", "modelId"?: "...", "attachmentIds"?: ["string"], "regenerateOfMessageId"?: "string", "extraInstructions"?: "string", "enableTools"?: true }`

---

## 3. Assistant, Connectors, Memory, RAG & Agent Endpoints (`/api/assistant`, *Auth required*)

### Tasks, Reminders & Calendar
- `GET/POST/PATCH/DELETE /api/assistant/tasks` (`/:id`)
- `GET/POST/DELETE /api/assistant/reminders` (`/:id`)
- `GET/POST /api/assistant/calendar`

### Personal Memory
- `GET /api/assistant/memory`
- `POST /api/assistant/memory` — `{ "key": "string", "category": "preference|fact|project|goal|instruction", "content": "string", "confidence"?: 0..1 }`
- `PATCH /api/assistant/memory/:id`
- `DELETE /api/assistant/memory/:id` & `DELETE /api/assistant/memory-clear-all`

### Knowledge Base & RAG
- `GET /api/assistant/knowledge/docs`
- `POST /api/assistant/knowledge/upload` — `{ "filename": "string", "rawText"?: "string", "rawPdfBase64"?: "string", "mimeType"?: "text/plain|text/markdown|text/csv|application/json|application/pdf" }` (max `500KB` text / `1.4MB` PDF)
- `POST /api/assistant/knowledge/query` — `{ "query": "string", "topK"?: 3 }` (Hybrid BM25 + 384-d cosine ranking)

### Agentic Execution & Audit
- `GET /api/assistant/agent/plans` — Lists durable execution plans surviving restarts.
- `GET /api/assistant/agent/audit` — Returns per-UID `ActionAuditEntry` trail.
- `POST /api/assistant/agent/plan` — `{ "goal": "string", "conversationId"?: "string" }`
- `POST /api/assistant/agent/execute/:planId` — Executes low-risk steps and pauses at high-risk/approval steps.
- `POST /api/assistant/agent/approve-step` — `{ "planId": "string", "stepIndex": 0, "approved": true, "modifiedParameters"?: {...}, "totpCode"?: "123456" }` — Executes or skips step, sends/writes `.ics`/`.eml`/external connector call, and syncs the updated status/result back onto matching in-chat `toolCalls`.

### Encrypted External App Connectors (`GitHub`, `Notion`, `Slack`)
- `GET /api/assistant/connectors` — Lists connection status, `accountLabel`, and `maskedSecret` for `github`, `notion`, and `slack` (never returns decrypted secrets).
- `POST /api/assistant/connectors/:provider/connect` — `{ "secret": "token_or_slack_webhook" }` — Verifies credential live against upstream API (with SSRF allowlists) and stores AES-256-GCM encrypted secret per UID.
- `DELETE /api/assistant/connectors/:provider` — Deletes stored encrypted credential.
- `POST /api/assistant/connectors/:provider/run` — `{ "action": "string", "params"?: {...}, "approved"?: boolean }` — Runs read (`list_repos`, `list_issues`, `search`, `list_channels`) or explicit approval-gated (`approved: true`) write actions (`create_issue`, `comment_issue`, `create_page`, `post_message`) and records to `ActionAuditService`.

---

## 4. Learning, Governance & Data Erasure Endpoints (`/api/learning`, *Auth required*)

- `GET /api/learning/status` — Consent flags (`crossUserTrainingOptIn`, `personalMemoryEnabled`, `policyVersion`), live inference backend status, and curated example counts.
- `GET /api/learning/governance` — Model registry / adapter metrics and runtime telemetry.
- `GET /api/learning/runtime-guide` — Local Ollama / QLoRA setup guide metadata.
- `GET /api/learning/models` — Active inference backend telemetry + `SUPPORTED_MODELS` (`pro` / `lite`).
- `POST /api/learning/export-dataset` *(Admin role required)* — Exports `qualityScore >= 0.7` examples into 80/10/10 `train/val/test` JSONL splits + `manifest.json`.
- `POST /api/learning/promote` & `POST /api/learning/rollback` *(Admin role required)* — Promotes or rolls back active fine-tuned Ollama model overrides.
- `POST /api/learning/wipe-data` — Irreversibly erases user records across `MongoUserService`, `FirebaseFirestoreService`, and `RagService` and revokes active tokens.
