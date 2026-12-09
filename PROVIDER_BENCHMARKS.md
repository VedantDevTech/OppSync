# OppSync — Multi-Provider Benchmarks (`PROVIDER_BENCHMARKS.md`)

> Implemented in `runControlledSearchBenchmark()` ([`control-center.service.ts`](./src/services/intelligence/control-center.service.ts)) & `/api/v1/intelligence/benchmark`.

## 1. Initial Controlled Live Benchmark (`2026-12-09`)
- **Query:** `"Stripe software engineering intern 2027 careers"`
- **Category:** `Software Engineering Internships`

| Provider | Live Status | Latency | Results Returned | Official Domain Hits | Credits Consumed | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Exa** | `success` (**Winner**) | `702ms` | `4` | `4` | `$0.007` (native cost) | Fastest + highest official precision in benchmark |
| **Serper** | `success` | `1,766ms` | `4` | `3` | `1` credit | Targeted Google results; reserve lifetime intro budget |
| **Tavily** | `error` (`401`) | `477ms` | `0` | `0` | `0` | `API_KEY_INVALID` — awaiting full `tvly-...` key in `.env.local` |

## 2. Diagnostic Probe Summary (Single-Call Measurements)
- **Gemini (`gemini-3.5-flash-lite`):** `3,359ms`, `189` tokens (`OK`)
- **Groq (`openai/gpt-oss-20b`):** `885ms`, `180` tokens (`OK`)
- **Firecrawl (`https://example.com`):** `1,281ms`, `1` credit (`OK`)
- **Zyte Scrapy Cloud (`project_888116`):** Guarded cleanly (`API_KEY_MISSING` until rotated key supplied)

*Zero fabricated latency numbers or percentage reductions are reported; additional comparisons can be run directly inside `/settings` -> Controlled Provider Search Benchmark.*
