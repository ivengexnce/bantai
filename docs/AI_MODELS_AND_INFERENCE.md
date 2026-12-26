# BANTAI — Self-Hosted AI Models & Inference Specification

## 1. Architectural Mandate
BANTAI prohibits third-party cloud LLM inference APIs (no OpenAI, Anthropic, Gemini, Groq, or OpenRouter). All LLM inference runs locally on user-controlled hardware via Ollama or BANTAI's built-in deterministic offline dialogue and tool-routing engine.

---

## 2. Active Local Model Lineup

In `@bantai/web` (`frontend/web/src/lib/models.ts`), `@bantai/mobile` (`frontend/mobile/App.tsx`), `@bantai/shared` (`shared/src/constants/index.ts`), and `@bantai/backend` (`backend/src/services/ai/inference.service.ts`), BANTAI exposes two locally calibrated Ollama models built from Apache 2.0 `qwen2.5` open weights:

| Display Name | Model ID | Ollama Model Tag | Base Architecture | Parameters | RAM / VRAM Floor | Primary Strengths |
| :--- | :--- | :--- | :--- | :---: | :--- | :--- |
| **BANTAI Lite ⚡** | `lite` | `bantai-lite` (`Modelfile.lite`) | `qwen2.5:3b` | 3B | 4 GB RAM / CPU-ready (~1.9 GB weights) | Instant replies, quick summaries, mobile, and 4 GB RAM laptops without a dedicated GPU. |
| **BANTAI Pro 🧠** *(Default)* | `pro` | `bantai-pro` (`Modelfile`) | `qwen2.5:7b` | 7B | 8 GB RAM / 6 GB VRAM (~4.7 GB weights) | Balanced intelligence for coding, structured reasoning, document Q&A, and English/Hinglish dialogue. |

### Inference Routing Map (`InferenceService` & `@bantai/shared`)
`resolveTargetModel` and `resolveModel` map incoming client IDs and legacy aliases cleanly:
- `'lite'`, `'chhotu'`, `'qwen2.5:3b'`, `'bantai-lite'`, `'bantai-chhotu'` -> `bantai-lite` *(plus promoted adapter override if configured via governance)*
- `'pro'`, `'bhai'`, `'qwen2.5:7b'`, `'bantai-pro'`, `'bantai-bhai'` -> `bantai-pro` *(plus promoted adapter override if configured via governance)*

---

## 3. Local Setup via Ollama & Custom Modelfiles

BANTAI ships calibrated `models/ollama/Modelfile` (`bantai-pro`) and `models/ollama/Modelfile.lite` (`bantai-lite`) with `temperature 0.6`, `top_p 0.85`, `repeat_penalty 1.15`, Qwen stop tokens (`<|im_start|>`, `<|im_end|>`), and zero-profanity bilingual Hinglish/English system instructions.

```bash
# 1. Install Ollama (https://ollama.com) and start the daemon on port 11434

# 2. Pull upstream Apache 2.0 open-weight base models
ollama pull qwen2.5:3b
ollama pull qwen2.5:7b

# 3. Build branded BANTAI local Ollama models from models/ollama/
ollama create bantai-lite -f models/ollama/Modelfile.lite
ollama create bantai-pro -f models/ollama/Modelfile

# 4. Verify active models
ollama list
curl http://localhost:11434/api/tags
```

---

## 4. Inference Execution, Tool Routing & Fallback Order (`InferenceService`)

1. **`ollama` (Primary):** Streams NDJSON token chunks from `${OLLAMA_BASE_URL}/api/chat` with a 60s request timeout (`temperature: 0.7`, `top_p: 0.9`), injecting tool definitions from `ToolRegistryService` when `hasToolIntent()` detects computation, workspace retrieval, or connected-app requests (`github`, `notion`, `slack`, etc.).
2. **Deterministic Tool & Command Routing:** In both Ollama fallback pass and `local_engine`, `resolveConnectorIntent()` handles explicit natural-language and slash commands (`/github repos`, `/github issue owner/repo: title`, `/notion search ...`, `/slack channels`, `/slack post ...`, `/calc ...`, `/search ...`), executing safe reads directly and pausing mutating writes behind human approval (`planId` + `stepIndex`).
3. **`local_engine` (Deterministic Offline Fallback):** Automatically activates if Ollama is unreachable or `INFERENCE_PROVIDER=local_engine` is set, answering across all **4 personality modes** (`Balanced`, `Professional`, `Developer`, `Academic`) without external LLM APIs.

---

## 5. Local Hybrid RAG Retrieval

Implemented in `backend/src/services/rag/rag.service.ts`:
- **Ranking Architecture:** Hybrid retrieval combining lexical **BM25 (`k1=1.5, b=0.75`)** (`0.55` weight) with **384-dimensional (`LOCAL_EMBEDDING_MODEL` = `BAAI/bge-small-en-v1.5` config metadata / deterministic char-3gram + unigram L2-normalized vector)** (`0.45` weight) — zero third-party embedding API calls.
- **Chunking Strategy:** 550-character sentence-aware windows with 100-character overlap (`chunkText`).
- **Persistence:** Stored per `userId` in `./data/vector_chunks_store.json` with atomic write serialization and GDPR purge support.
