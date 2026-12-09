# OppSync — Multi-API Intelligence Architecture (`MULTI_API_ARCHITECTURE.md`)

> **Phase:** 8.5 (Supplementary Multi-API Intelligence Infrastructure)  
> **Last Updated:** 2026-12-09

## 1. Design Philosophy

Phase 8.5 transforms OppSync from a predominantly Gemini-dependent architecture into a **capability-based, quota-aware, multi-provider intelligence platform** optimized for `$0` free-tier operation today and seamless future scaling:

- **Deterministic First:** Official ATS APIs (Greenhouse, Lever), RSS/Atom feeds, JSON-LD, SHA-256 content fingerprints, URL normalization, date parsing, and eligibility checks execute before calling paid/quota-limited AI or search APIs.
- **Separation of Concerns:** Search (`Tavily`, `Exa`, `Serper`), complex web extraction (`HTTP + Cheerio` -> `Firecrawl`), scheduled crawling (`Zyte Scrapy Cloud Project 888116`), routine text AI (`Groq`), and advanced/multimodal AI (`Gemini`) each have normalized adapters under `src/lib/intelligence/providers/`.
- **Graceful Degradation:** Every provider normalizes HTTP `401`, `402`, `403`, `404`, `429` (`Retry-After`), timeouts, and cooldowns cleanly so one provider failure never breaks core opp tracking, calendar, reminders, or tasks.

## 2. Normalized Adapter Layer (`src/lib/intelligence/`)

Every adapter returns `NormalizedProviderResponse<T>` (`provider`, `modelId`, `operation`, `queryOrSource`, `status`, `data`, `sourceUrls`, `evidence`, `retrievedAt`, `durationMs`, `usage`, `errorCode`, `retryable`, `retryAfterSeconds`, `cacheStatus`, `verificationStatus`):
- `providers/gemini/`: Bridges directly into centralized `src/lib/ai/gemini-client.ts` (zero duplicate Gemini logic).
- `providers/groq/`: Queries `GET /openai/v1/models` dynamically (`openai/gpt-oss-20b` etc.) + structured JSON extraction with schema repair retry.
- `providers/tavily/`: `POST /search` defaulting `search_depth: "basic"` to conserve monthly credits.
- `providers/exa/`: `POST /search` (`type: "auto"`) with normalized semantic results and native `costDollars` tracking.
- `providers/serper/`: `POST /search` (`google_serper`) reserved for targeted company/official announcement queries.
- `providers/firecrawl/`: `POST /v1/scrape` (`markdown`) escalated strictly after `HTTP + Cheerio` returns sparse JS-only content, gated by SSRF validation.
- `providers/scrapy-cloud/`: Wraps Zyte Scrapy Cloud `/api/spiders/list.json`, `/api/run.json`, and `storage.scrapinghub.com/items/` for Project `888116` with explicit key-rotation safety checks.
