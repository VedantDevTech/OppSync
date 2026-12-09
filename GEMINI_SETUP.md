# OppSync — Google Gemini API Setup Guide (`GEMINI_SETUP.md`)

> Last Updated: 2026-12-06 (Free-Tier Hybrid Architecture & Quota Router Verified Live)

## 1. Obtaining a Gemini API Key

1. Open [Google AI Studio API Keys](https://aistudio.google.com/apikey).
2. Create an API key inside a Google Cloud project configured for Gemini API usage.
3. Read official pricing and rate limits at [Google AI for Developers Docs](https://ai.google.dev/gemini-api/docs).
   - **Important:** A personal Google AI Pro subscription does **not** grant commercial/API quotas on the developer Gemini API. OppSync stays strictly within your active free-tier AI Studio quotas and does **not** enable paid billing.

## 2. Server-Side Environment Configuration

Add the following variables strictly inside `.env.local` (never prefix with `NEXT_PUBLIC_`, and never commit `.env.local`):

```env
GEMINI_API_KEY=your_server_side_gemini_api_key
GEMINI_MODEL_PRIMARY=gemini-3.5-flash-lite
GEMINI_MODEL_SECONDARY=gemini-3.1-flash-lite
GEMINI_MODEL_FAST=gemini-3.5-flash-lite
GEMINI_MODEL_REASONING=gemini-4-hydrogen
GEMINI_MODEL_REASONING_FALLBACK=gemini-3.8-flash
GEMINI_SEARCH_MODEL=gemini-2.5-flash-lite

AI_ENABLED=true
AI_MAX_DAILY_USER_REQUESTS=100
AI_MAX_DAILY_USER_TOKENS=250000
AI_SEARCH_DAILY_BUDGET=20
AI_SEARCH_BUDGET_INTERNSHIP=5
AI_SEARCH_BUDGET_HACKATHON=3
AI_SEARCH_BUDGET_EVENT=3
AI_SEARCH_BUDGET_SOCIAL=3
AI_SEARCH_BUDGET_MANUAL=4
AI_SEARCH_BUDGET_RESERVED=2
AI_MAX_CONCURRENT_REQUESTS=3
AI_REQUEST_TIMEOUT_MS=25000
```

## 3. Model Selection & Live Verified Free-Tier Compatibility

OppSync resolves models dynamically through [`src/lib/ai/model-config.ts`](./src/lib/ai/model-config.ts), [`src/lib/ai/capabilities.ts`](./src/lib/ai/capabilities.ts), and [`src/lib/ai/quota-manager.ts`](./src/lib/ai/quota-manager.ts):

| Tier | Active Model ID | Live Probe (`2026-12-06`) | Free-Tier Limits | OppSync Role |
| :--- | :--- | :--- | :--- | :--- |
| Primary (`GEMINI_MODEL_PRIMARY`) | `gemini-3.5-flash-lite` | Verified live (`OK`) | `15 RPM`, `250K TPM`, `500 RPD` | Default extraction, analysis, verification parsing, Assistant |
| Secondary (`GEMINI_MODEL_SECONDARY`) | `gemini-3.1-flash-lite` | Verified live (`OK`) | `15 RPM`, `250K TPM`, `500 RPD` | Automatic failover on primary `15 RPM` / `503` / cooldown |
| Reasoning (`GEMINI_MODEL_REASONING`) | `gemini-4-hydrogen` | Verified live (`OK`) | `5 RPM`, `250K TPM`, `20 RPD` | Complex eligibility audits & deep reasoning |
| Reasoning Fallback | `gemini-3.8-flash` | `503 UNAVAILABLE` transient load | `5 RPM`, `250K TPM`, `20 RPD` | Reasoning backup prior to primary failover |
| Search Candidate (`GEMINI_SEARCH_MODEL`) | `gemini-2.5-flash-lite` | `404 NOT_FOUND` deprecated for key (`gemini-2.5-flash` returned `429`) | `10 RPM`, `250K TPM`, `20 RPD` | Stage 1 Search Grounding; degrades honestly to configured official sources |

Zero-quota models (`gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon`) are blocked across configuration, UI selectors, and `/api/v1/ai/usage`, and Map Grounding is disabled under the current free tier. Test live connectivity anytime in `/settings` using **Test Model Connection** and **Test Search Grounding** (`/api/v1/ai/diagnostics`).
