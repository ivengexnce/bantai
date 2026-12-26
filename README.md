# BANTAI

> **Apna Model. Apna Dimaag. Apna AI.**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Platform: Web + Android](https://img.shields.io/badge/Platform-Web%20%2B%20Android-blueviolet.svg)](https://github.com/ivengexnce/bantai)
[![AI: 100% Local-First](https://img.shields.io/badge/AI-100%25%20Local%20Silicon-amber.svg)](https://github.com/ivengexnce/bantai)

**BANTAI** is a local-first, hardware-aware, self-hosted agentic AI workbench for private reasoning, coding, and bilingual productivity (Hinglish, Hindi, and English). It combines SSE streaming chat across 4 personality modes (`Balanced`, `Professional`, `Developer`, `Academic`), autonomous agent planning with human-in-the-loop authorization gates, UID-isolated personal memory, hybrid BM25 + vector RAG document search, multi-provider authentication with TOTP MFA, and genuine GPU QLoRA fine-tuning — executing inference on local silicon with zero cloud LLM API dependencies.

Zero OpenAI. Zero Anthropic. Zero Gemini. Seedha apna model.

---

## Live Ports & Entrypoints

- **Web Console (`@bantai/web`):** [http://localhost:3001](http://localhost:3001)
- **Backend API & SSE Daemon (`@bantai/backend`):** `http://localhost:4000` ([Health Check](http://localhost:4000/api/health))
- **Local Inference Daemon (Ollama):** `http://localhost:11434`
- **Mobile APK Target (`@bantai/mobile`):** Android package `ai.bantai.app`

---

## Documentation Index

- [Design System & UX Architecture (`DESIGN.md`)](DESIGN.md)
- [Feature Inventory](docs/features_list.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [AI Models & Inference](docs/AI_MODELS_AND_INFERENCE.md)
- [REST API Reference](docs/API_REFERENCE.md)
- [Database Spec & Isolation](docs/DATABASE_SPEC.md)
- [Environment Configuration](docs/ENVIRONMENT.md)
- [QLoRA Fine-Tuning Pipeline](docs/FINE_TUNING_PIPELINE.md)
- [Hardware Requirements](docs/HARDWARE_REQUIREMENTS.md)
- [Android APK Build Guide](docs/ANDROID_APK_GUIDE.md)
- [Vercel & Docker Deployment](docs/VERCEL_DEPLOYMENT_GUIDE.md)
- [UI Elements Requirements (`UI_Element_req.md`)](docs/UI_Element_req.md)

---

## Model Family

BANTAI runs two locally calibrated Ollama models built from Apache 2.0 `qwen2.5` open weights via `models/ollama/Modelfile.lite` (`bantai-lite`) and `models/ollama/Modelfile` (`bantai-pro`), with legacy aliases preserved silently for backwards compatibility:

| Model | ID | Ollama Tag | Base Model | RAM / VRAM | Description & Workload |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **BANTAI Lite** ⚡ | `lite` | `bantai-lite` | `qwen2.5:3b` (3B) | 4 GB RAM · CPU-ready | Fast & lightweight for everyday questions, quick replies, mobile, and 4 GB RAM laptops without a dedicated GPU. |
| **BANTAI Pro** 🧠 *(Default)* | `pro` | `bantai-pro` | `qwen2.5:7b` (7B) | 8 GB RAM · 6 GB VRAM | Balanced intelligence for software engineering, structured reasoning, document Q&A, and English/Hinglish. |

> If local Ollama is offline, `InferenceService` automatically falls back to BANTAI's deterministic local offline engine so the console remains usable.

---

## Architecture & Surfaces (`frontend/web` & `frontend/mobile`)

### Web Console (`@bantai/web`)
Built with Next.js 14 App Router and Tailwind CSS (`frontend/web`):

- **Public Marketing, Auth & Compliance Routes:**
  - Landing showcase (`/`) featuring interactive 3D visuals (Three.js), live local dispatch / chat preview, scroll storytelling, SEO metadata (`robots.ts`, `sitemap.ts`, `manifest.ts`, `opengraph-image.png`, custom `not-found.tsx`), cookie consent analytics, and dedicated legal/security routes (`/login`, `/signup`, `/auth`, `/thank-you`, `/privacy`, `/terms`, `/data-deletion`, `/ownership`, `/security`).
- **Desktop Workspace Shell (Rich Black Dark + Light Newsprint Themes):**
  - Left navigation rail (`GlassIrisNavRail`) with per-icon microinteractions and sliding active indicator across 5 views, shared collapsible `WorkspaceSidebar` (`+ New chat`, `Projects` context manager, `Your library` code block extractor, `Code` mode, `Explore`, `Add-ons`, `Your Bantai`, conversation search/pin/group/sort, and user menu), plus Global Command Palette (`Ctrl/⌘ + Shift + K`).
- **5 Authenticated Workspace Views** (`WorkspaceView` and `SettingsView` lazy-loaded with `next/dynamic`):
  1. **Chat (`ChatView`):** Interactive `BittuMascot` (pointer-tracking pupils, blink/wave/sleep/thinking animations), subtle `AmbientParticles`, Claude-style pill composer & welcome card, `/explain` · `/debug` · `/plan` commands, SSE streaming with `AutoTypingCursor`, copyable Markdown code blocks, follow-up action chips, file attachments (`<= 512 KB`), feedback/corrections, voice dictation, and optional browser read-aloud (`ttsEnabled`).
  2. **Your Bantai (`PersonasView`):** 6 selectable assistant styles (`Dost`, `Mentor`, `Study buddy`, `Exam coach`, `Code senior`, `To the point`) with live sample previews and custom user context bio.
  3. **Explore (`AppsView`):** Editorial **Discover** showcase (featured workflow spotlight carousel, **Meet the models** for `BANTAI Pro` & `BANTAI Lite`, and 6 one-tap workflow cards) plus **Plugins & Skills** directory (`Popular plugins`, `Popular workflows`, `Trending`, `New`, 20 category filters, `All | Connectors | Skills`, starter prompt launcher, live AES-256-GCM encrypted external API connectors for **`GitHub`**, **`Notion`**, and **`Slack`**, and **Skill Dojo** for built-in, custom, and GitHub/HTTPS URL-imported skills).
  4. **Notes & Actions (`WorkspaceView`):** Combines **Notes & Docs** (Memories CRUD + hybrid BM25/Cosine RAG upload & search) and **Tasks & Actions** (autonomous agent planner across 13 tools—including GitHub, Notion, Slack, email, calendar, tasks, and reminders—with human-in-the-loop tool authorization inside both **Chat** and **Agent Actions**).
  5. **Settings (`SettingsView`):** Searchable sidebar (`General`, `Notifications`, `Account`, `Appearance` theme/accent/mascot controls, `Usage` 53-week grid & token summary, `Billing`, `Wallet`, `Model Providers`, `Developer API`, `Project settings`, `Skills`, `Security & Access` with offline SVG TOTP MFA + password management + GDPR account wipe, `Keyboard shortcuts`, `Apps & downloads`, `Archived`, `Privacy & Legal`).

### Android App (`@bantai/mobile`)
Lightweight Expo / React Native Android client featuring:
- Minimal Android permissions (`INTERNET` only) with Hermes JS engine and `withMinimalApk.js` release minification (`arm64-v8a`).
- Pure React Native `Animated` `AutoRoadLoader` and 4 mobile tabs (`Chat`, `Tasks`, `Memory`, `Settings`) with encrypted PII profile management and custom backend URL pairing.

---

## Multi-Provider Auth & UID-Linked Dual-Database Isolation

- **Authentication & Account Security (`backend/src/routes/auth.routes.ts`):**
  - Supports Email + Password (`POST /api/auth/signup`, `/login`) with Proof-of-Work challenge protection (`GET /api/auth/challenge`), Google OAuth (`POST /api/auth/google`) with password linking (`POST /api/auth/change-password`), SMS Phone OTP (`POST /api/auth/phone/send-otp`, `/verify-otp`), Password Reset (`forgot-password`, `reset-password`), TOTP Authenticator MFA + recovery codes (`/mfa/setup`, `/confirm`, `/disable`, `/verify`), loopback Workstation session (`/workstation-session`), and seeded **Demo Profile** sessions (`/demo-session`, `/demo-reset`).
  - Double-submit CSRF cookie protection (`bantai_csrf`), HTTP-only session cookies, rate limiting, and `tokenVersion` session revocation.
- **Identity & Encrypted PII (`MongoUserService`):** Connects lazily to MongoDB via `MONGODB_URI` (falling back cleanly to local disk storage in dev/tests). Assigns every account an immutable **`userId` (UID)**, encrypts sensitive fields (`phone`, `address`) at rest using AES-256-GCM (`PII_ENCRYPTION_KEY`), and blocks conversation transcript storage in user profile records.
- **Conversation & Workspace Storage (`FirebaseFirestoreService`):** Connects to Cloud Firestore using `FIREBASE_*` credentials or `security/serviceAccountKey.json` (with user-isolated disk fallback in `backend/data/firestore_store/`). Conversations, messages, memory notes, tasks, reminders, and RAG chunks are queried strictly by the authenticated **UID (`userId`)**.

---

## MSG-Inspired Personal Memory Engine (`PersonalMemoryService`)

Implemented in TypeScript (`backend/src/services/memory/memory.service.ts`) on top of UID-isolated Firestore records:

- **Progressive Hydration (Summary Tier + On-Demand Expansion):** `getFormattedMemoryContext()` injects compact `summary` lines into chat prompts within a strict budget (`maxChars = 1100`, top 6 ranked notes), while full memory expansion (`expandMemories()`) runs on demand when the agent invokes `database_retrieval` (`backend/src/services/agent/tool_registry.service.ts`).
- **Cue-Dependent Confidence Decay (`missedCues`):** `computeEffectiveConfidence()` evaluates `base * Math.pow(0.95, missedCues)`. Unreferenced memories accumulate `missedCues` and automatically archive (`status: 'archived'`) once effective confidence drops below `0.25`; relevant hits reset `missedCues` to `0`.
- **Slot-Aware Contradiction & Tombstoning:** `isContradictingOrSuperseding()` detects updates across entity slots (`database`, `framework`, `language`, `model`, `deploy`) and replacement cues (`instead of`, `switched to`, `ke bajay`, `ab se`) while isolating distinct subcomponents (`backend` vs `mobile`). Outdated entries are marked `status: 'deprecated'` with `supersededBy`.
- **Bilingual Hinglish Extraction & Cross-Script Scoring:** `extractAndStoreMemories()` captures English + Hinglish preferences, goals, projects, and instructions, ranked via `tokenizeCrossScript` lexical overlap, 384-dim cosine similarity, effective confidence, and recency boost.

---

## Quick Start

### Prerequisites
- Node.js v18+ or v20+ and npm v9+
- [Ollama](https://ollama.com) (recommended for live neural inference)
- MongoDB & Firebase Admin credentials for production persistence (local fallbacks work automatically in dev/tests)
- Python 3.10+ & CUDA GPU (only required to re-run offline QLoRA training)

### 1. Install Dependencies & Build Shared Types
```bash
git clone https://github.com/ivengexnce/bantai.git
cd bantai
npm install
npm run build --workspace=@bantai/shared
```

### 2. Configure Environment
```bash
cp .env.example .env
```
Set `MONGODB_URI`, `PII_ENCRYPTION_KEY`, `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `JWT_SECRET`, and `FIREBASE_*` as needed for your deployment.

### 3. Pull & Build Local Ollama Models (Optional)
```bash
# Minimal fast setup (~1.9 GB, runs on 4 GB RAM CPU):
ollama pull qwen2.5:3b
ollama create bantai-lite -f models/ollama/Modelfile.lite

# Full setup (adds BANTAI Pro 7B, ~4.7 GB extra):
ollama pull qwen2.5:7b
ollama create bantai-pro -f models/ollama/Modelfile
```
> **Windows Storage Tip:** Set `OLLAMA_MODELS` (e.g., `D:\ollama_models`) before pulling models to avoid filling your `C:` drive.

### 4. Run Backend & Web Console
```bash
# Terminal 1: Express API Server (port 4000)
npm run dev:backend

# Terminal 2: Next.js 14 Web Console (port 3001)
npm run dev:web
```

---

## Genuine QLoRA Fine-Tuning (`training/` -> `models/`)

BANTAI includes a PyTorch + Hugging Face PEFT + `bitsandbytes` 4-bit NF4 QLoRA trainer (`training/scripts/train_lora_real.py`) calibrated for 4 GB VRAM NVIDIA GPUs (tested on RTX A2000 Laptop GPU at 4.0 GB VRAM, `bf16`, `all_linear`, `train=146` / `val=26` across 172 curated examples over 3 epochs with best-checkpoint selection: `train_loss=1.9973`, `eval_loss=2.5543`):

```bash
python training/scripts/train_lora_real.py \
  --base_model Qwen/Qwen2.5-3B-Instruct \
  --dataset_path ./training/datasets/bantai_dataset.jsonl \
  --output_dir ./models/adapters/bantai_v1 \
  --epochs 3 --batch_size 1 --gradient_accumulation_steps 4 \
  --max_seq_length 256 --eval_split 0.15 --all_linear
```

Trained outputs in `models/adapters/bantai_v1/` include `adapter_model.safetensors`, `adapter_config.json`, `tokenizer.json`, and `training_manifest.json` (`bantai-v2.1-sovereign`). Latest measured held-out GPU evaluation in `training/eval_report.json`: **6/6 (100.0%) PASSED, 100.0% slang-free** (up from 3/6 / 50.0% untuned base `Qwen/Qwen2.5-3B-Instruct`). Re-run evaluation and inspect registry state with:

```bash
python training/scripts/evaluate_model.py --model models/adapters/bantai_v1
python training/scripts/model_registry.py
```

---

## Testing & Verification (`tests/` & `security/`)

```bash
npm run build
npm --workspace=@bantai/mobile run typecheck
npm test
npm run test:security
npm run security:scan
npm run security:network
node tests/e2e_browser.mjs
```

- `tests/auth.test.ts`: Signup, login, invalid password rejection, protected JWT verification.
- `tests/auth_threat_vectors.test.ts`: Rate limits, PoW captcha challenges, SMS OTP guards, session revocation.
- `tests/google_password_linking.test.ts`: Google OAuth login combined with password creation and email+password sign-in.
- `tests/data_separation.test.ts`: Blocks conversation data in `MongoUserService`; isolates Firestore records by `userId` (UID).
- `tests/chat_and_tools.test.ts`: Personality prompts, calculator, sandboxed JS execution gate, task manager, live/offline SSE chat streaming.
- `tests/consent_and_learning.test.ts`: PII redaction, opt-in consent checks, memory/learning gating, dataset export, and buffer purge on withdrawal.
- `tests/api_functional_integration.test.ts`: End-to-end CRUD, SSE, durable agent plan persistence across restarts, RFC 5545 `.ics` / RFC 5322 `.eml`, bounded `.pdf` ingestion, Hybrid BM25 + Cosine RAG ranking, and GDPR wipe.
- `tests/collective_and_ratelimit.test.ts`: Model resolution (`lite`/`pro`), MSG Hinglish extraction, subcomponent isolation, `missedCues` archival, active tool hydration, opt-in privacy guarantees, and rate limiting.
- `tests/four_pillars.test.ts`: Core architectural pillar checks across model routing, data isolation, agent tools, and governance.
- `tests/skill_importer.test.ts`: Skill CRUD and SSRF-safe GitHub/HTTPS Markdown & JSON skill import validation.
- `tests/connector_vault.test.ts`: AES-256-GCM connector vault encryption at rest, Slack webhook SSRF guards, GitHub/Notion validation, `ToolRegistryService` approval gating, and Chat-native connector intent routing (`inferenceService.streamChat`).
- `security/security.test.ts`: CORS allowlist, RBAC, JWT revocation across state reload, TOTP MFA & recovery codes, CSRF double-submit cookies, Google OAuth token verification, forgot-password mail delivery, loopback workstation guard, NoSQL/prototype injection, and rate limiting.
- `tests/security_static_scan.mjs`, `tests/security_network_audit.mjs` & `tests/e2e_browser.mjs`: Static SAST/secret/Docker/Firestore rules scan, network exposure checks, and headless Chrome full-journey E2E verification.

---

## Monorepo Structure

```text
bantai/
├── frontend/
│   ├── web/                  # Next.js 14 Web Console (port 3001)
│   └── mobile/               # React Native / Expo Android Client (ai.bantai.app)
├── backend/                  # Express TypeScript API Daemon (port 4000)
│   └── src/                  # config, controllers, middleware, routes, services, utils
├── shared/                   # Shared TS types, Zod schemas, constants, prompts
├── models/
│   ├── ollama/               # Modelfile (BANTAI Pro 7B), Modelfile.lite (BANTAI Lite 3B)
│   └── adapters/bantai_v1/   # Genuine LoRA adapter weights & tokenizer
├── training/                 # datasets/, scripts/ (train_lora_real.py, eval, registry)
├── tests/                    # Jest + Supertest suites, static security scan & browser E2E
├── docs/                     # System specs, setup guides & feature inventory
├── docker/                   # docker-compose.yml, Dockerfile.backend, Dockerfile.web
└── security/                 # [GITIGNORED] Private Firebase configs, keys & security checks
```

---

## Author & License

**Meet Maru** — Full-Stack Developer, AI/ML Engineering Student  
Email: `workwithmeetmaru@gmail.com` · GitHub: [github.com/ivengexnce](https://github.com/ivengexnce) · LinkedIn: [linkedin.com/in/meetmaru149](https://www.linkedin.com/in/meetmaru149) · Portfolio: [meetmaru.netlify.app](https://meetmaru.netlify.app)

Distributed under the **Apache 2.0 License**.
