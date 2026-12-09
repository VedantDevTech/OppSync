# OppSync — AI Usage, Budgets, Caching & Privacy (`AI_USAGE_AND_LIMITS.md`)

> Last Updated: Free-Tier Hybrid Gemini Architecture & Quota Optimization (`2026-12-06`)

## 1. Local Telemetry vs. Provider Quotas (`ai_usage_logs`)

Every call executed by `generateStructuredWithGemini` and `generateSearchGroundedTextWithGemini` records exact locally tracked metrics (`feature`, `search_module`, `model_id`, `input_tokens`, `output_tokens`, `total_tokens`, `latency_ms`, `used_grounding`, `used_url_context`, `used_multimodal`, `status`, `error_code`) visible inside `/settings` and `/ai-intelligence`, alongside last successful request/grounding timestamps and recent errors.

- **Explicit Disclosure:** Displayed RPM/TPM/RPD figures combine OppSync's local application counters with Google AI Studio's published project quotas for estimation; actual provider-side remaining quota is governed directly by Google AI Studio.

## 2. Per-Model Free-Tier Quotas, Search Allocation & Cost Controls

Implemented in `src/lib/ai/quota-manager.ts`, `src/lib/ai/model-config.ts`, and `src/lib/ai/cache.ts`:

| Control | Behavior |
| :--- | :--- |
| **Per-Model Rolling & Daily Limits** | Tracks rolling 60-second `RPM`/`TPM` windows in memory and daily `RPD` counts in `ai_usage_logs`: `gemini-3.5-flash-lite` & `gemini-3.1-flash-lite` (`15 RPM`, `250K TPM`, `500 RPD`), `gemini-4-hydrogen` & `gemini-3.8-flash` (`5 RPM`, `250K TPM`, `20 RPD`), `gemini-2.5-flash-lite` (`10 RPM`, `250K TPM`, `20 RPD` hard model cap). |
| **Zero-Quota Protection** | Rejects `gemini-4-neon`, `gemini-4-carbon`, and `gemini-4-argon` (`0` free-tier quota) in router selection and `PATCH /api/v1/ai/usage`; Map Grounding stays disabled. |
| **Shared Search Grounding Budget (`20/day`)** | Allocates daily search budget across modules (`Internship: 5`, `Hackathon: 3`, `Event: 3`, `Social: 3`, `Manual: 4`, `Reserved: 2`) and protects the final `2` calls for manual user actions. |
| **Source Scan Content-Hash Skip** | Computes SHA-256 `last_content_fingerprint` across normalized extracted source items/text (`discovery_sources` / `source_scan_runs.skipped_unchanged`); unchanged pages spend **zero** Gemini calls. |
| **24h Config Caching & Request Dedupe** | Caches AI source configurations for `24h` (`30m` for Smart Import URLs) and deduplicates identical concurrent in-flight AI operations (`runWithRequestDedupe`). |
| **Worker Quota Pausing** | Background `discovery_jobs` cleanly enter `status = 'paused'` (`paused_quota_limit`) upon quota exhaustion codes instead of burning retry budget. |

## 3. Privacy & User Controls

- Only minimal profile fields required for eligibility/skill comparison (`degree`, `graduation_year`, `country`, `primary_skills`) are processed; passwords, OAuth tokens, API keys, and unrelated private documents are never sent to Gemini.
- Users may disable AI (`ai_enabled = false`), customize `primary_model_id`, `secondary_model_id`, `reasoning_model_id`, `search_model_id`, and `search_daily_budget` inside `/settings`, run live connectivity diagnostics (`POST /api/v1/ai/diagnostics`), manage multi-provider budgets inside `/settings` -> Multi-API Control Center (`/api/v1/intelligence/providers`), and operate all non-AI OppSync modules independently of external AI providers.

## 4. Phase 8.5 Multi-Provider External Budgets & Cache Protection
- **Daily External Search Budget (`60/day` default):** Internships `25`, Hackathons `15`, Events `15`, Manual `5` across Tavily, Exa, and Serper, preserving provider-specific monthly (`Tavily`, `Exa`, `Firecrawl`) and lifetime (`Serper`) limits (`70%` warning, `85%` throttle, `95%` reserve for manual/high-priority, `100%` stop + cooldown).
- **Shared Cache Layer (`search_cache` `8h`, `extraction_cache` `24h`):** Cache hits return `0` credit cost and increment `hit_count`; `HTTP + Cheerio` executes prior to `Firecrawl` escalation.
- **No Unapproved Paid Usage:** `AI_BILLING_MODE=free` and `ALLOW_PAID_API_USAGE=false` govern application policy cleanly; missing/invalid provider credentials never charge or trigger retries.
