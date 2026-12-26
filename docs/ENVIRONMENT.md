# BANTAI — Environment Configuration Guide

This guide documents all environment variables read by `backend/src/config/env.ts`, `frontend/web/next.config.mjs`, `.env.example`, and `docker/docker-compose.yml`.

---

## 1. Quick Setup

```bash
cp .env.example .env
```

---

## 2. Backend Environment Variables (`backend`)

| Variable | Type | Default (`env.ts`) | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Number | `4000` | HTTP port for Express REST and SSE server. |
| `HOST` | String | `0.0.0.0` *(dev)* / `127.0.0.1` *(prod)* | Bind address enforced by `backend/src/config/env.ts`. |
| `NODE_ENV` | String | `development` | Runtime mode (`development`, `production`, or `test`). |
| `TRUST_PROXY` | String | `false` *(dev)* / `1` *(prod)* | Express `trust proxy` hop count/boolean for deployments behind TLS reverse proxies. |
| `DATA_DIR` | String | `./data` | Base directory for local JSON/JSONL fallback stores and `mail_outbox.jsonl` / RAG index. |
| `JWT_SECRET` | String | *(Ephemeral CSPRNG in dev; fatal if <32 chars in prod)* | HMAC `HS256` secret key for signing/verifying user JWTs (`>= 32` chars in production). |
| `JWT_EXPIRES_IN` | String | `7d` | Token expiry duration passed to `jsonwebtoken`. |
| `JWT_ISSUER` / `JWT_AUDIENCE` | String | `bantai-api` / `bantai-client` | Strict `iss` and `aud` claims verified on all JWT sessions. |
| `MONGODB_URI` | URI | `mongodb://localhost:27017/bantai_users` | MongoDB connection string (User identity & consent partition ONLY). |
| `PII_ENCRYPTION_KEY` | String | Unset *(falls back via SHA-256 only outside prod)* | Secret key for AES-256-GCM encryption of user PII (`phone`, `address`) and external API connector secrets (`GitHub`, `Notion`, `Slack`). |
| `INFERENCE_PROVIDER` | String | `ollama` | Local AI engine: `ollama` or `local_engine`. |
| `OLLAMA_BASE_URL` | URL | `http://localhost:11434` | Local Ollama daemon URL. |
| `DEFAULT_MODEL` | String | `qwen2.5:7b` | Fallback base model name when unmapped. |
| `CLIENT_URLS` | CSV URLs | `http://localhost:3000,http://localhost:3001,http://localhost:8081,http://10.0.2.2:4000` | Allowed CORS & CSRF origins in addition to built-in localhost/emulator origins. |
| `REDIS_URL` | URI | `""` *(Optional)* | Optional `redis://` or `rediss://` URL for shared JWT revocations, agent plans, and rate-limit state across API instances. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Strings | Unset *(Dev outbox fallback)* | Optional SMTP credentials for password resets and approved `email_connector` dispatches; writes to `DATA_DIR/mail_outbox.jsonl` if unset. |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` | Strings | Unset *(Optional)* | Optional Twilio credentials for SMS Phone OTP delivery. |
| `SMS_WEBHOOK_URL` / `SMS_WEBHOOK_SECRET` / `ALLOW_LOCAL_SMS_OUTBOX` | String / Bool | `""` / `false` | Optional custom SMS gateway webhook or opt-in local SMS outbox (`DATA_DIR`) outside production. |
| `BANTAI_LOCAL_WORKSTATION` | Boolean | `false` | Opt-in loopback-only workstation session (`POST /api/auth/workstation-session`) rejected on forwarded or non-loopback sockets. |
| `UPLOAD_DIR` | String | `uploads` | Directory for local uploads (`maxUploadSizeBytes`: `2 MB`). |
| `GOOGLE_CLIENT_ID` | String | Unset *(Optional)* | OAuth client ID for `POST /api/auth/google`; returns `501` in prod if unset. |
| `ENABLE_DEV_MOCK_OAUTH` | Boolean | `false` | Explicit dev-only Google mock OAuth toggle (always disabled outside `NODE_ENV=development`). |
| `TURNSTILE_SECRET_KEY` / `REQUIRE_AUTH_CAPTCHA` / `CAPTCHA_POW_DIFFICULTY` | String / Bool / Num | `""` / `false` / `3` | Cloudflare Turnstile server key & adaptive Proof-of-Work challenge difficulty (`2..5`) on auth endpoints. |

---

## 3. Firebase Cloud Firestore Variables

Firebase Admin SDK checks, in order: `security/serviceAccountKey.json`, `serviceAccountKey.json`, `backend/serviceAccountKey.json`, `GOOGLE_APPLICATION_CREDENTIALS`, or the environment variables below. When none are present, BANTAI uses UID-isolated local JSON persistence in `DATA_DIR/firestore_store/`.

| Variable | Default / Project | Description |
| :--- | :--- | :--- |
| `FIREBASE_PROJECT_ID` | `bantai-production` | Google Cloud / Firebase project ID. |
| `FIREBASE_CLIENT_EMAIL` | `""` | Firebase Service Account client email. |
| `FIREBASE_PRIVATE_KEY` | `""` | PEM private key (escaped `\n` sequences automatically unescaped). |
| `FIREBASE_STORAGE_BUCKET` | `bantai-production.appspot.com` | Firebase Storage bucket name. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Unset *(Optional)* | Filesystem path to service account JSON key. |

---

## 4. Web Frontend Variables (`frontend/web/.env.local`)

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | URL | `http://localhost:4000/api` | Base URL for backend REST and SSE calls (`frontend/web/next.config.mjs`). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | String | `""` *(Optional)* | Public Google OAuth client ID enabling Google Identity Sign-In on `/login` and `/signup`. |
| `PORT` | Number | `3001` | Port used by Next.js `dev` and `start` scripts (`package.json`). |

---

## 5. Active Local Model Mapping (`InferenceService` & `shared/src/constants`)

| Display Name | Model ID | Target Ollama Tag | Base Open Weight | Legacy Aliases Resolved |
| :--- | :--- | :--- | :--- | :--- |
| **BANTAI Lite** ⚡ | `lite` | `bantai-lite` (`Modelfile.lite`) | `qwen2.5:3b` | `chhotu`, `bantai-chhotu` |
| **BANTAI Pro** 🧠 *(Default)* | `pro` | `bantai-pro` (`Modelfile`) | `qwen2.5:7b` | `bhai`, `bantai-bhai` |
