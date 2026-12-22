# BANTAI

> **Apna Model. Apna Dimaag. Apna AI.**

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Tests: Passing](https://img.shields.io/badge/Tests-7%20Suites%20%2B%20Security%20%2B%20E2E-emerald.svg)](https://github.com/ivengexnce/bantai)
[![Platform: Web + Android](https://img.shields.io/badge/Platform-Web%20%2B%20Android-blueviolet.svg)](https://github.com/ivengexnce/bantai)
[![AI: 100% Sovereign](https://img.shields.io/badge/AI-100%25%20Local%20Silicon-amber.svg)](https://github.com/ivengexnce/bantai)

**BANTAI** is a local-first, hardware-aware, self-hosted agentic AI workbench for private reasoning, coding, and bilingual productivity. It combines SSE streaming chat across 4 clean modes (`Balanced`, `Professional`, `Developer`, `Academic`), autonomous agent planning with mandatory human-in-the-loop authorization gates, user-isolated personal memory, local hybrid RAG document search, Google OAuth + UID-linked MongoDB/Firestore data isolation, and genuine GPU QLoRA fine-tuning — executing AI inference on local silicon with zero cloud LLM API dependencies.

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
- [System Architecture](docs/ARCHITECTURE.md)
- [AI Models & Inference](docs/AI_MODELS_AND_INFERENCE.md)
- [REST API Reference](docs/API_REFERENCE.md)
- [Database Spec & Isolation](docs/DATABASE_SPEC.md)
- [Environment Configuration](docs/ENVIRONMENT.md)
- [QLoRA Fine-Tuning Pipeline](docs/FINE_TUNING_PIPELINE.md)
- [Hardware Requirements](docs/HARDWARE_REQUIREMENTS.md)
- [Android APK Build Guide](docs/ANDROID_APK_GUIDE.md)
- [Vercel & Docker Deployment](docs/VERCEL_DEPLOYMENT_GUIDE.md)
- **[UI Elements Requirements (`UI_Element_req.md`)](docs/UI_Element_req.md)**

---

## Model Family

BANTAI runs two locally calibrated Ollama models built from Apache 2.0 `qwen2.5` open weights via `models/ollama/Modelfile.lite` (`bantai-lite`) and `models/ollama/Modelfile` (`bantai-pro`), with legacy aliases preserved silently for backwards compatibility:

| Model | ID | Ollama Tag | Base Model | RAM / VRAM | Description & Workload |
| :--- | :--- | :--- | :---: | :--- | :--- |
| **BANTAI Lite** ⚡ | `lite` | `bantai-lite` | `qwen2.5:3b` (3B) | 4 GB RAM · CPU-ready | Fast & lightweight for everyday questions, quick replies, mobile, and 4 GB RAM laptops without a dedicated GPU. |
| **BANTAI Pro** 🧠 *(Default)* | `pro` | `bantai-pro` | `qwen2.5:7b` (7B) | 8 GB RAM · 6 GB VRAM | Balanced intelligence for accurate engineering, coding, structured reasoning, document Q&A, and English/Hinglish. |

> If local Ollama is offline, `InferenceService` automatically falls back to BANTAI's deterministic local offline engine so the console remains functional.

---

## Streamlined UI & Minimal Bundle (`frontend/web` & `frontend/mobile`)

### Web Console (`@bantai/web`)
Built with Next.js 14 App Router and Tailwind CSS in a unified **Bambai Broadsheet & Mechanical Kaali-Peeli** (`#0a0a09` Carbon / `#f4efe4` Newsprint + `#ffb800` Marigold + `#2b3cff` Cobalt) design system (see [DESIGN.md](DESIGN.md)) without heavy client animation libraries (`/` builds to **`33 kB` route / `139 kB` First Load JS**):

- **Left Navigation Rail (`GlassIrisNavRail`) & Top Bar (`GlassIrisTopBar`):** Compact navigation with live model selector (`BANTAI Lite` / `BANTAI Pro`), runtime health badge, and 4-mode personality switcher (`Balanced`, `Professional`, `Developer`, `Academic`).
- **3 Core Views** (`WorkspaceView` and `SettingsView` lazy-loaded with `next/dynamic`):
  1. **Chat (`ChatView`):** Centered streaming chat canvas preserving Kaali-Peeli Auto branding (`AutoEmblem`), boot loading stage (`AutoPanoramaStage`), inline SSE streaming cursor (`AutoTypingCursor`), suggested prompts, code copy actions, file attachments (`<= 512 KB`), feedback/corrections, and optional browser read-aloud (`ttsEnabled` off by default).
  2. **Workspace (`WorkspaceView`):** Combines **Notes & Docs** (Memories CRUD + hybrid BM25/Cosine RAG upload & search) and **Tasks & Actions** (autonomous agent planner with TOTP/human-in-the-loop tool authorization) in one uncluttered view.
  3. **Settings (`SettingsView`):** Displays immutable User UID, encrypted personal profile fields (`phone`, `sex`, `address`), model/Ollama controls, Mobile LAN pairing URL, opt-in learning toggle, TOTP MFA enrollment, password rotation, and GDPR account wipe.

### Android App (`@bantai/mobile`)
Lightweight Expo / React Native Android client featuring:
- Zero unused native navigation dependencies and minimal Android permissions (`INTERNET` only).
- Hermes JS engine + `withMinimalApk.js` (`enableProguardInReleaseBuilds=true`, `enableShrinkResourcesInReleaseBuilds=true`, `arm64-v8a` target ABI) + `.easignore` build filtering.
- Pure React Native `Animated` Kaali-Peeli `AutoRoadLoader` (zero extra dependencies) and 4 compact tabs (`Chat`, `Tasks`, `Memory`, `Settings`) with encrypted PII profile management and custom backend URL pairing.

---

## Google OAuth & UID-Linked Dual-Database Architecture

- **Identity & Encrypted PII (`MongoUserService`):** Connects lazily to live MongoDB via `MONGODB_URI` (falling back to local JSON storage in offline tests/dev). Assigns every account an immutable **`userId` (UID)**, verifies Google Sign-In tokens via `POST /api/auth/google` (`GOOGLE_CLIENT_ID`), encrypts sensitive fields (`phone`, `address`) at rest using AES-256-GCM (`PII_ENCRYPTION_KEY`), stores `sex`, preferences, and opt-in consent, and enforces a defensive guard blocking any conversation/transcript keys.
- **Conversation & Workspace Storage (`FirebaseFirestoreService`):** Connects to Cloud Firestore using `FIREBASE_*` credentials or `security/serviceAccountKey.json` (with user-isolated disk fallback in `backend/data/firestore_store/`). Every conversation, message, memory note, task, reminder, and RAG document is isolated and queried strictly by that user's immutable **UID (`userId`)**.

---

## MSG-Inspired Personal Memory Engine (`PersonalMemoryService`)

Implemented natively in TypeScript (`backend/src/services/memory/memory.service.ts`) on top of UID-isolated Firestore records without requiring an external graph database:

- **Progressive Hydration (Summary Tier + On-Demand Expansion):** `getFormattedMemoryContext()` injects compact `summary` lines into chat prompts within a strict budget (`maxChars = 1100`, top 6 ranked notes), while full memory expansion (`expandMemories()`) runs on demand when the agent invokes `database_retrieval` (`backend/src/services/agent/tool_registry.service.ts`).
- **Cue-Dependent Confidence Decay (`missedCues`):** `computeEffectiveConfidence()` evaluates `base * Math.pow(0.95, missedCues)`. Surfaced memories that remain unreferenced across queries accumulate `missedCues` and automatically archive (`status: 'archived'`) once effective confidence drops below `0.25`; relevant hits reset `missedCues` to `0`.
- **Slot-Aware Contradiction & Tombstoning:** `isContradictingOrSuperseding()` detects updates across entity slots (`database`, `framework`, `language`, `model`, `deploy`) and replacement cues (`instead of`, `switched to`, `ke bajay`, `ab se`) while isolating distinct subcomponents (e.g., `backend` vs `mobile`). Outdated entries are marked `status: 'deprecated'` with `supersededBy` rather than blindly overwritten.
- **Bilingual Hinglish Extraction & Cross-Script Scoring:** `extractAndStoreMemories()` captures English + Hinglish preferences, goals, projects, and instructions (`mujhe pasand`, `yaad rakhna`, `mera project`), ranked via `tokenizeCrossScript` lexical overlap, 384-dim cosine similarity, effective confidence, and recency boost.

---

## Quick Start

### Prerequisites
- Node.js v18+ or v20+ and npm v9+
- [Ollama](https://ollama.com) (recommended for live neural inference)
- MongoDB & Firebase Admin credentials for production persistence (local JSON fallbacks work automatically out of the box)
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
node tests/e2e_browser.mjs
```

- `tests/auth.test.ts`: Signup, login, invalid password rejection, protected JWT verification.
- `tests/data_separation.test.ts`: Blocks conversation data in `MongoUserService`; isolates Firestore records by `userId` (UID).
- `tests/chat_and_tools.test.ts`: Personality prompts, calculator, sandboxed JS execution gate, task manager, live/offline SSE chat streaming.
- `tests/consent_and_learning.test.ts`: PII redaction, opt-in consent checks, memory/learning gating, dataset export, and buffer purge on withdrawal.
- `tests/api_functional_integration.test.ts`: End-to-end CRUD, SSE, durable agent plan persistence across restarts, RFC 5545 `.ics` / RFC 5322 `.eml`, bounded `.pdf` ingestion, Hybrid BM25 + Cosine RAG ranking, and GDPR wipe.
- `tests/collective_and_ratelimit.test.ts`: Model resolution (`lite`/`pro`), MSG Hinglish extraction, subcomponent isolation, `missedCues` archival, active tool hydration, opt-in privacy guarantees, and rate limiting.
- `tests/four_pillars.test.ts`: Core architectural pillar checks across model routing, data isolation, agent tools, and governance.
- `security/security.test.ts`: CORS allowlist, RBAC, JWT revocation across state reload, TOTP MFA & recovery codes, CSRF double-submit cookies, Google OAuth token verification, forgot-password mail delivery, loopback workstation guard, NoSQL/prototype injection, and rate limiting.
- `tests/security_static_scan.mjs` & `tests/e2e_browser.mjs`: Static SAST/secret/Docker/Firestore rules scan and headless Chrome full-journey E2E verification across desktop (`1440x900`), tablet (`768x1024`), and mobile (`390x844`).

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
├── docs/                     # System specs, setup guides & UI_Element_req.md
├── docker/                   # docker-compose.yml, Dockerfile.backend, Dockerfile.web
└── security/                 # [GITIGNORED] Private Firebase configs, keys & security checks
```

---

## Author & License

**Meet Maru** — Full-Stack Developer, AI/ML Engineering Student  
GitHub: [github.com/ivengexnce](https://github.com/ivengexnce) · LinkedIn: [linkedin.com/in/meetmaru149](https://www.linkedin.com/in/meetmaru149) · Portfolio: [meetmaru.netlify.app](https://meetmaru.netlify.app)

Distributed under the **Apache 2.0 License**.
