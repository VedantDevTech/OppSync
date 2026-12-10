# OppSync — API Provider Setup Guide (`API_PROVIDER_SETUP.md`)

> **Billing Mode Default:** `AI_BILLING_MODE=free` · `ALLOW_PAID_API_USAGE=false`  
> **Never commit `.env.local` or paste real keys into source files, logs, or docs.**

## 1. Required & Optional Environment Variables (`.env.local`)

Copy placeholders from [`.env.example`](./.env.example) into `.env.local` without overwriting existing Supabase or Gemini credentials:

| Variable | Provider | Notes |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | Groq Cloud | Server-only API key (`gsk_...`); models resolved dynamically from `/openai/v1/models` |
| `TAVILY_API_KEY` | Tavily Search | Server-only API key (`tvly-...`); ensure full key prefix is present (`401` observed without full valid key) |
| `EXA_API_KEY` | Exa AI | Server-only API key; semantic web search |
| `SERPER_API_KEY` | Serper | Server-only API key; targeted Google search (introductory credits tracked lifetime) |
| `FIRECRAWL_API_KEY` | Firecrawl | Server-only API key (`fc-...`); escalated only for JS-heavy public pages |
| `YOUTUBE_API_KEY` | YouTube Data API v3 | Server-only Google API key (`YOUTUBE_DAILY_QUOTA_UNITS=10000` default; RSS & oEmbed consume `0` units) |
| `SCRAPY_CLOUD_API_KEY` | Zyte Scrapy Cloud | **Leave empty until rotated** if any prior key was screenshot-exposed |
| `SCRAPY_CLOUD_PROJECT_ID` | Zyte Scrapy Cloud | Project ID (`888116`) |
| `ENABLE_GEMINI_SEARCH_GROUNDING` | Gemini | Keep `false` on free tier unless grounding quota is verified active |
| `ENABLE_DOPPLER` | Doppler | Intentionally `false` (deferred to **Phase 12.5**) |

## 2. Control Center Diagnostics
Navigate to **`/settings` -> Multi-API Control Center** to inspect configured vs missing providers, run 1-click **Test Connection** probes, toggle providers, and review 30-day measured usage.
