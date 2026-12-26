# BANTAI — Complete Feature List & Capability Matrix

**Product:** **BANTAI** (*Apna Model. Apna Dimaag. Apna AI.*)  
**Architecture:** Local-First, Self-Hosted Agentic AI Platform (Zero Cloud LLM API Dependencies)  
**Platforms:** Express/TypeScript API (`@bantai/backend`), Next.js 14 Web Console (`@bantai/web`), Expo React Native Mobile App (`@bantai/mobile`), Shared Zod/TS Contracts (`@bantai/shared`), QLoRA Python Training Pipeline (`training/`)

---

## 1. Core AI Chat & Personality Engine

| Feature | Description | Status | Location / Endpoint |
| :--- | :--- | :--- | :--- |
| **SSE Token Streaming Chat** | Real-time Server-Sent Events streaming with client-disconnect abort handling, typewriter settle cursor, and auto titling | Implemented | `POST /api/chat/stream`, `ChatView.tsx` |
| **Local Model Lineup** | **BANTAI Lite ⚡** (`qwen2.5:3b` via `Modelfile.lite`) & **BANTAI Pro 🧠** (`qwen2.5:7b` via `Modelfile`, default) | Implemented | `models/ollama/`, `shared/src/constants` |
| **Multi-Backend Inference** | Self-hosted **Ollama** (`/api/chat`) with automatic deterministic offline dialogue & tool-routing fallback (`local_engine`) | Implemented | `backend/src/services/ai/inference.service.ts` |
| **4 Personality Modes** | **Balanced** (natural English & clean Hinglish/Hindi, zero slang), **Professional**, **Developer**, **Academic** | Implemented | `shared/src/prompts/personalities.ts` |
| **Prompt Injection Defense** | Strips `<|im_start|>`/`<|im_end|>` control tokens and fences RAG/memory data cleanly | Hardened | `shared/src/prompts/personalities.ts` |
| **Conversation History Management** | Create, list, filter, pin/unpin, archive/restore, and cascade-delete conversations | Implemented | `/api/chat/conversations`, `WorkspaceSidebar.tsx` |
| **Message Feedback & Signal Loop** | Thumbs-up/down rating, correction capture, implicit signals (copy, early stop, regeneration pairs, next-turn, approval) | Implemented | `POST /api/chat/feedback`, `/api/chat/signals`, `signal_scoring.ts` |
| **Rich Markdown & Library Extraction** | Safe React-rendered headings, lists, bold/inline code, syntax blocks, copy button, and full-canvas `Your library` code viewer | Implemented | `ChatView.tsx`, `LibraryView.tsx` |
| **File & PDF Context Attachment** | `.txt/.md/.csv/.json/.log` prompt attachments plus bounded `.pdf` (up to `1.4 MB`) extraction & Knowledge indexing | Implemented | `ChatView.tsx`, `WorkspaceView.tsx`, `pdf_extractor.ts` |

---

## 2. Authentication, Session Lifecycle & Access Control

| Feature | Description | Status | Location / Endpoint |
| :--- | :--- | :--- | :--- |
| **Email/Password Registration & Login** | Zod validation, duplicate email/username checks, `bcryptjs` cost-12 hashing (`<=72` byte guard), uniform `401` responses | Hardened | `POST /api/auth/signup`, `POST /api/auth/login` |
| **Google OAuth + Password Linking** | Verifies Google ID tokens (`GOOGLE_CLIENT_ID`), returns `501` if unconfigured in prod, and lets Google users set/use password login (`change-password`) | Hardened | `POST /api/auth/google`, `POST /api/auth/change-password` |
| **SMS Phone OTP Auth** | Phone OTP login/signup via Twilio, webhook gateway, or explicit dev outbox | Hardened | `/api/auth/phone/send-otp`, `/verify-otp` |
| **HS256 JWT + Cookie/CSRF + PoW Captcha** | Explicit `HS256` `iss`/`aud`/`jti`, `HttpOnly` `SameSite=Lax` cookie + Double-Submit `X-CSRF-Token` + `Origin`/`Referer`, Bearer mobile auth, Turnstile / PoW challenge | Hardened | `jwt.ts`, `cookies.ts`, `auth.middleware.ts`, `GET /api/auth/challenge` |
| **Session Revocation & Demo Mode** | Single-token logout (`jti`), global logout, `tokenVersion` invalidation on password change/reset, 1-click isolated Demo Profile & Reset | Hardened | `/api/auth/logout`, `/demo-session`, `/demo-reset` |
| **Multi-Factor Authentication (TOTP)** | RFC 6238 secret enrollment, offline client SVG QR (`qrcode-generator`), step anti-replay (`mfaLastUsedStep`), single-use recovery codes | Hardened | `/api/auth/mfa/*`, `AuthScreen.tsx`, `SettingsView.tsx` |
| **Password Recovery Flow** | Single-use 15-minute expiring SHA-256 reset tokens with non-enumerating responses | Hardened | `/api/auth/forgot-password`, `/reset-password` |
| **RBAC & GDPR Data Erasure** | Deny-by-default `requireAuth`, `requireRole('admin')` on dataset export & model promotion, cross-DB wipe | Hardened | `learning.routes.ts`, `POST /api/learning/wipe-data` |

---

## 3. Agentic Engine, Live Connectors & Personal Assistant

| Feature | Description | Status | Location / Endpoint |
| :--- | :--- | :--- | :--- |
| **Multi-Step Agent Planner** | Decomposes goals into sequential tool steps (`planning -> waiting_approval / executing -> completed`) & persists action audit logs | Implemented | `/api/assistant/agent/plan`, `execute/:planId`, `audit` |
| **Human-in-the-Loop Approval Gate** | Pauses high-risk operations (`sandbox_code_executor`, `email_connector` send, external app writes) inside both **Agent Actions** and **inline Chat cards** (with optional 2FA TOTP verification) | Hardened | `POST /api/assistant/agent/approve-step`, `ChatView.tsx` |
| **Encrypted External App Connectors** | AES-256-GCM per-UID storage & live verification for **GitHub** (repos/issues/comments), **Notion** (search/create pages), and **Slack** (webhooks/channels/messages) with SSRF allowlists | Hardened | `connector_vault.service.ts`, `/api/assistant/connectors*`, `AppsView` |
| **Chat-Native Connector Routing** | Natural-language and `/github`, `/notion`, `/slack` chat commands execute reads directly and trigger persisted inline **Approve & Run / Skip** cards for writes | Implemented | `inference.service.ts`, `chat.controller.ts`, `ChatView.tsx` |
| **13 Registered Agent Tools** | `calculator`, `document_reader`, `file_search`, `database_retrieval`, `rag_retrieval`, `sandbox_code_executor`, `task_manager`, `reminder_scheduler`, `calendar_connector`, `email_connector`, `github_connector`, `notion_connector`, `slack_connector` | Hardened | `tool_registry.service.ts`, `shared/src/constants` |
| **Safe Calculator & Isolated Sandbox** | Recursive-descent math evaluator (zero `vm`) + isolated `node --permission` child-process sandbox | Hardened | `backend/src/services/agent/safe_eval.ts` |
| **Tasks, Reminders & Calendar** | Priority/status/subtask CRUD, timezone reminders, RFC 5545 `.ics` / RFC 5322 `.eml` & SMTP outbox support | Implemented | `/api/assistant/tasks`, `/reminders`, `/calendar` |

---

## 4. Personal Memory, Knowledge Base & Skill Dojo

| Feature | Description | Status | Location / Endpoint |
| :--- | :--- | :--- | :--- |
| **MSG-Inspired Personal Memory** | Auto-extraction (`personalMemoryEnabled`), `missedCues` decay & archival, contradiction tombstoning, progressive summary + tool expansion | Implemented | `memory.service.ts`, `/api/assistant/memory`, `WorkspaceView.tsx` |
| **Hybrid BM25 + 384-d RAG Engine** | Hybrid BM25 + deterministic 384-d cosine vector ranking across `.pdf` (`unpdf`), `.txt`, `.md`, `.csv`, `.json`, `.log` uploads | Hardened | `rag.service.ts`, `/api/assistant/knowledge/*` |
| **Editable Skill Dojo & URL Importer** | Built-in overridable rules, custom skills per UID, and SSRF-safe GitHub / Gist / HTTPS Markdown & JSON skill importer | Hardened | `/api/chat/skills*`, `skill-importer.service.ts`, `BantaiExtrasViews.tsx` |

---

## 5. Voice, Learning Pipeline & Infrastructure

| Feature | Description | Status | Location / Endpoint |
| :--- | :--- | :--- | :--- |
| **On-Device Web Speech STT/TTS** | Browser SpeechRecognition (`en-IN` / `en-US`) & chunked Web Speech TTS with zero external API keys | Implemented | `frontend/web/src/lib/voiceEngine.ts` |
| **Opt-In QLoRA Training & Governance** | `crossUserTrainingOptIn: false` default, PII scrubbing, 80/10/10 JSONL split export, PyTorch 4-bit NF4 LoRA (`train_lora_real.py`), `evaluate_model.py`, `/promote` & `/rollback` | Implemented | `learning.service.ts`, `governance.service.ts`, `training/scripts/` |
| **Security & Static/E2E Audits** | Helmet CSP, Next.js CSP (no source maps), NoSQL sanitization, `tests/security_static_scan.mjs`, 11 Jest suites (`49` tests), and CDP browser E2E (`tests/e2e_browser.mjs`) | Hardened | `tests/`, `security/`, `.github/workflows/ci.yml` |

---

## 6. Web & Mobile Client Consoles

| Feature | Description | Status | Location / Component |
| :--- | :--- | :--- | :--- |
| **Landing & Auth Portal** | Broadsheet showcase with interactive `Bittu` preview, Cookie Settings drawer, Auth (`Email`, `Google`, `Phone OTP`, `TOTP`, `Demo`) | Implemented | `LandingPage.tsx`, `AuthScreen.tsx`, `CookieConsentAnalytics.tsx` |
| **Nav Rail, Sidebars & Search** | Per-icon contextual `WorkspaceSidebar`, sliding `GlassIrisNavRail`, `Ctrl+Shift+K` `CommandPaletteModal`, Projects modal | Implemented | `GlassIrisNavRail.tsx`, `WorkspaceSidebar.tsx`, `CommandPaletteModal.tsx` |
| **Personas (`Your Bantai`)** | 6 assistant personas (`Dost`, `Mentor`, `Study buddy`, etc.) + persistent bio instructions | Implemented | `BantaiExtrasViews.tsx` (`PersonasView`) |
| **Explore (`Discover` & `Plugins`)** | 11 studio-rendered Discover cards, 21 brand-logo Plugins, Live Encrypted API Connectors (`GitHub`, `Notion`, `Slack`), & Skill Dojo | Implemented | `BantaiExtrasViews.tsx` (`AppsView`) |
| **Your Library (`LibraryView`)** | Full-canvas Docs/Slides/Sheets/Design/Whiteboard creator + extracted Chat code snippet vault | Implemented | `LibraryView.tsx` |
| **Notes & Actions (`WorkspaceView`)** | Unified Memories CRUD (with Toast Undo), RAG PDF Upload/Search, and Agent Actions Execution Gate | Implemented | `WorkspaceView.tsx` |
| **Settings & Appearance (`SettingsView`)** | Searchable 15+ section console (`Dark Obsidian` / `Light Newsprint`, Accent switcher, Text size, Reduce motion, Hide mascot, Compact mode, SVG QR 2FA, Model setup, Archive/Restore, GDPR wipe) | Implemented | `SettingsView.tsx` |
| **Android Mobile Client (`@bantai/mobile`)** | React Native Expo auth + MFA, live `/api/chat/*` SSE streaming, `/assistant/tasks` & `/memory` tabs, minimal `INTERNET` APK | Implemented | `frontend/mobile/App.tsx`, `src/services/api.ts` |
