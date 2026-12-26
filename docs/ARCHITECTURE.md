# BANTAI — Production System Architecture
> **Apna Model. Apna Dimaag. Apna AI.**

## 1. Architectural Philosophy
BANTAI is a local-first, hardware-aware, self-hosted agentic AI workbench for private reasoning, coding, and bilingual productivity. It eliminates dependence on third-party hosted LLM inference APIs (no OpenAI, Anthropic, Gemini, Groq, or OpenRouter). Core conversational intelligence, hybrid retrieval, autonomous tool execution, encrypted external connectors, and QLoRA fine-tuning operate under strict user-owned boundaries.

```text
+------------------------------------------------------------------------------------+
|                                BANTAI CLIENTS                                      |
|                                                                                    |
|  [ Web Console: Next.js 14 App Router ]       [ Mobile Client: React Native APK ]  |
|  - Port 3001 (Obsidian Dark & Newsprint UI)   - Expo ~51 / Android (ai.bantai.app) |
|  - Nav Rail + Collapsible WorkspaceSidebar    - Auth + MFA, Chat (Pro/Lite), Tasks,|
|  - 5 Core Views: Chat, Your Bantai, Explore     Memory, Settings bottom-tab nav    |
|    (+ Skill Dojo & Live Plugins), Notes &                                          |
|    Actions (Memories/RAG/Agent), Settings                                          |
|  - Full-canvas LibraryView & Cmd Palette      - Expo SecureStore + Backend REST    |
+------------------------------------------------------------------------------------+
                                          |
                                          v
+------------------------------------------------------------------------------------+
|                        BACKEND API LAYER (Express, Port 4000)                      |
|                                                                                    |
|  - Helmet Security Headers + Strict CORS Allowlist + Rate Limits + PoW Captcha     |
|  - HS256 JWT + HttpOnly Cookie + Double-Submit CSRF + NoSQL Injection Shield       |
|  - SSE Chat Streaming (/api/chat/stream) + Encrypted Connectors + TOTP MFA         |
+------------------------------------------------------------------------------------+
       |                            |                                   |
       v                            v                                   v
+--------------------+     +--------------------+     +------------------------------+
| DUAL-DB AIR-GAP    |     | AGENTIC ENGINE     |     | SELF-HOSTED AI ENGINE        |
|                    |     |                    |     |                              |
| [MongoUserService] |     | [AgentPlanner]     |     | [InferenceService]           |
| - User Identity,   |     | - Goal Decomposer  |     | 1. Ollama (bantai-pro 7B,    |
|   MFA, & Consent   |     | - Human-in-Loop    |     |    bantai-lite 3B)           |
| - AES-256-GCM PII  |     |   Approval Gate    |     | 2. Deterministic Offline     |
| - Defensive Guard  |     |                    |     |    Local Dialogue + Tool     |
|   blocks messages  |     | [ToolRegistry: 13] |     |    Routing Engine            |
|                    |     | - Calculator       |     |                              |
| [FirebaseService]  |     | - Doc Reader / RAG |     | [RagService & Memory]        |
| - Live Firestore   |     | - File Search      |     | - Hybrid BM25 + 384-d cosine |
|   OR local JSON    |     | - Sandbox VM*      |     | - Bounded PDF (unpdf) RAG    |
|   isolated store   |     | - Tasks/Reminders/ |     | - MSG decay/contradiction    |
| - Conversations,   |     |   Calendar (.ics)/ |     |   personal memory engine     |
|   Messages, Skills,|     |   Email (.eml/SMTP)|     |                              |
|   Tasks, Memories, |     | - Encrypted Vault: |     | [QLoRA Fine-Tuning]          |
|   RAG Documents    |     |   GitHub / Notion  |     | - PyTorch + PEFT 4-bit NF4   |
|                    |     |   / Slack APIs*    |     |   on RTX A2000 (4GB VRAM)    |
+--------------------+     +--------------------+     +------------------------------+
```

---

## 2. Strict Data Separation Policy
Data is partitioned across structural boundaries enforced at both schema and service layers:
- **User Identity Partition (`MongoUserService`)**: Stores `userId` (UUID v4), `email`, `name`, `username`, AES-256-GCM encrypted PII (`phone`, `address`), `phoneHash`, bcryptjs password hash, `mfaSecret`/recovery hashes, `preferences`, and `learningConsent`. Includes a runtime defensive assertion (`assertNoConversationData`) that throws a security violation error if conversation keys (`messages`, `conversation`, `transcript`, `chatHistory`, `aiResponse`) are passed.
- **Application & Telemetry Partition (`FirebaseFirestoreService`)**: Stores conversations, messages, skills, tasks, reminders, personal memories, calendar events, email drafts, and knowledge document records scoped by `userId`. Connects to live Cloud Firestore via Firebase Admin SDK when credentials are placed in `security/`, or falls back transparently to user-isolated local JSON storage (`backend/data/firestore_store/`). Private client security rules reside in gitignored `security/`.
- **Encrypted External Connector Vault (`ConnectorVaultService` + `StateStore`)**: Stores user-supplied GitHub PATs, Notion Integration Tokens, and Slack Webhook URLs / Bot Tokens encrypted at rest via `encryptPii` (AES-256-GCM) under `connector_vault:<userId>`, with strict HTTPS host allowlists and masked read-only hints.

---

## 3. Core Systems & Modules
1. **Conversational AI (`inference.service.ts`, `chat.controller.ts`)**: Multi-turn SSE streaming supporting 4 modes (`Balanced`, `Professional`, `Developer`, `Academic`) defined in `@bantai/shared`, connected-app context injection, personal memory & top-K RAG chunk injection, interactive Chat-native tool routing + inline human approval cards (`Approve & Run` / `Skip`), and deterministic offline fallback.
2. **Personal Assistant, Connectors & Agentic Engine (`planner.service.ts`, `tool_registry.service.ts`, `connector_vault.service.ts`)**: Multi-step goal decomposition across **13 registered tools** (`calculator`, `document_reader`, `file_search`, `database_retrieval`, `rag_retrieval`, `sandbox_code_executor`, `task_manager`, `reminder_scheduler`, `calendar_connector`, `email_connector`, `github_connector`, `notion_connector`, `slack_connector`), enforcing human authorization gates (`ToolRiskLevel` = `high`, optional TOTP verification) on sensitive operations and logging to `ActionAuditService`.
3. **Personal Memory & RAG (`memory.service.ts`, `rag.service.ts`)**: Progressive summary/expansion personal memory (`PersonalMemoryService`) with `missedCues` confidence decay and slot-aware contradiction tombstoning, paired with bounded PDF (`unpdf`) + text ingestion and Hybrid BM25 + 384-dimensional cosine similarity search (`./data/vector_chunks_store.json`).
4. **Voice Input & Synthesis (`voiceEngine.ts`)**: Client-side Web Speech STT (`en-IN` for Balanced, `en-US` otherwise) and chunked Web Speech TTS neural synthesis in browser with zero third-party keys.
5. **Continuous Learning & QLoRA (`learning.service.ts`, `signal_scoring.ts`, `train_lora_real.py`)**: Strict opt-in consent (`crossUserTrainingOptIn: false` by default), automated PII scrubbing, implicit feedback/regeneration/approval signal scoring, 80/10/10 split export, and real 4-bit NF4 LoRA fine-tuning producing `.safetensors` adapters (`models/adapters/bantai_v1/`).
