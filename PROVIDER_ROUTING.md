# OppSync — Capability-Based Provider Routing Engine (`PROVIDER_ROUTING.md`)

> Implemented in [`src/lib/intelligence/routing/router.service.ts`](./src/lib/intelligence/routing/router.service.ts)

## 1. Implemented Routing Matrix

| Operation | Preferred Path / Provider | Automatic Fallback | Guardrail |
| :--- | :--- | :--- | :--- |
| **Known Career / Hackathon / Event Page** | Official ATS API (`Greenhouse`, `Lever`), RSS/Atom, JSON-LD -> `HTTP + Cheerio` | `Firecrawl` (only if `<120` chars & sparse JS shell) / `Scrapy Cloud` | Never bypasses auth or CAPTCHAs |
| **General Web Discovery** | `Tavily` (basic depth) | `Exa` -> `Serper` | Cache checked first (`8h` TTL) |
| **Semantic Opportunity Discovery** | `Exa` (`type: "auto"`) | `Tavily` | Cache checked first (`8h` TTL) |
| **Targeted Company / Indexed Social** | `Serper` (`google_serper`) | `Tavily` -> `Exa` | Preserves 2,500-credit lifetime cap |
| **Routine Summarization & Structured JSON** | `Groq` (dynamic active model) | `Gemini` (`gemini-3.5-flash-lite` -> `gemini-3.1-flash-lite`) | Zod validation + 1 retry |
| **Complex Eligibility / Multimodal / PDF / Poster** | `Gemini` (`reasoning` / `balanced`) | Next capable Gemini tier only | **Never downgraded to text-only Groq** |

## 2. Routing Decision Steps
Every call checks (1) `search_cache` / `extraction_cache` -> (2) provider enabled flag & valid credentials -> (3) cooldown window -> (4) `70%` / `85%` / `95%` / `100%` quota threshold -> (5) execution + telemetry (`provider_usage_records` + `provider_routing_logs`) -> (6) automatic fallback across eligible alternatives.
