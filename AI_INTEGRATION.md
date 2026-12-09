# OppSync — Central Gemini AI Integration Architecture

> **Official SDK:** `@google/genai` (server-side only)  
> **Primary Env Vars:** `GEMINI_API_KEY`, `GEMINI_MODEL_PRIMARY`, `GEMINI_MODEL_SECONDARY`, `GEMINI_MODEL_REASONING`, `GEMINI_MODEL_REASONING_FALLBACK`, `GEMINI_SEARCH_MODEL`, `AI_SEARCH_DAILY_BUDGET`  
> **Version:** 3.0 (Free-Tier Hybrid Model Router, Two-Stage Discovery & Quota Optimization)  
> **Last Updated:** 2026-12-06

---

## 1. Architectural Principles

1. **Single Server-Side Gateway & Quota Router:** All Gemini interactions pass through `src/lib/ai/gemini-client.ts` (`generateStructuredWithGemini`, `generateSearchGroundedTextWithGemini`) governed by `src/lib/ai/quota-manager.ts` (`selectHybridModelRoute`). Client components never import `@google/genai` or access `GEMINI_API_KEY`.
2. **Free-Tier Hybrid Model Allocation:** Configured via `src/lib/ai/model-config.ts` and `src/lib/ai/capabilities.ts`:
   - Primary (`500 RPD`, `15 RPM`, `250K TPM`): `gemini-3.5-flash-lite`
   - Secondary (`500 RPD`, `15 RPM`, `250K TPM`): `gemini-3.1-flash-lite`
   - Reasoning (`20 RPD`, `5 RPM`, `250K TPM`): `gemini-4-hydrogen` -> fallback `gemini-3.8-flash` -> fallback `gemini-3.5-flash-lite`
   - Search Grounding Candidate (`20 RPD` model cap, `10 RPM`, `250K TPM`, nominal `1,500` grounding RPD): `gemini-2.5-flash-lite`
   - Blocked Zero-Quota Models: `gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon` (blocked in validation, `/api/v1/ai/usage`, and router selection).
   - Map Grounding: unavailable under current free-tier quota.
3. **Strict Untrusted-Input Boundary:** Web pages, RSS feeds, social announcements, YouTube transcripts/metadata, and uploaded PDFs/images are **untrusted data**. Prompt templates isolate untrusted content in delimited `<untrusted_source_content>` blocks and forbid instruction-following from external content.
4. **Structured Output & Schema Simplification:** Extraction and repair flows use `responseMimeType: "application/json"` paired with `simplifyJsonSchemaForGemini(z.toJSONSchema(schema))` to avoid Gemini finite-state compiler limits, while running strict Zod `.safeParse()` on every response.
5. **No Silent Fabrication:** Prompts explicitly instruct models to return `null` / `"unknown"` when fields (deadline, stipend, eligibility, fee) are absent in verified evidence.
6. **Graceful Degradation & Job Pausing:** All workspace CRUD, calendar, tasks, reminders, and portfolios operate normally if Gemini is disabled or exhausted. Background `discovery_jobs` transition to `status: "paused"` (`current_stage: "paused_quota_limit"`) cleanly when quota exhaustion codes occur (`DAILY_MODEL_QUOTA_EXHAUSTED`, `INTERNAL_BUDGET_EXHAUSTED`, `SEARCH_GROUNDING_UNAVAILABLE`, `RPM_EXHAUSTED`, `TPM_EXHAUSTED`).

---

## 2. Live-Verified Free-Tier Model Behavior (`2026-12-06`)

| Role | Configured Model ID | Live Probe Result | Free-Tier Quotas | Primary OppSync Use Cases |
| :--- | :--- | :--- | :--- | :--- |
| **Primary (`GEMINI_MODEL_PRIMARY`)** | `gemini-3.5-flash-lite` | Verified live (`OK`, Smart Import, Diagnostics) | `15 RPM`, `250K TPM`, `500 RPD` | Smart Import extraction, Stage 2 opportunity analysis, summaries, verification parsing |
| **Secondary (`GEMINI_MODEL_SECONDARY`)** | `gemini-3.1-flash-lite` | Verified live (`OK`) | `15 RPM`, `250K TPM`, `500 RPD` | Automatic failover when primary hits `15 RPM`, `250K TPM`, `503`, or cooldown |
| **Reasoning (`GEMINI_MODEL_REASONING`)** | `gemini-4-hydrogen` | Verified live (`OK`) | `5 RPM`, `250K TPM`, `20 RPD` | Deep reasoning, complex prep/conflict arbitration (sparingly used) |
| **Reasoning Fallback** | `gemini-3.8-flash` | Transient `503 UNAVAILABLE` during live probe | `5 RPM`, `250K TPM`, `20 RPD` | Secondary reasoning fallback before `gemini-3.5-flash-lite` |
| **Search Candidate (`GEMINI_SEARCH_MODEL`)** | `gemini-2.5-flash-lite` | Live probe returned `404 NOT_FOUND` (deprecated for key); `gemini-2.5-flash` returned `429 RESOURCE_EXHAUSTED` | `10 RPM`, `250K TPM`, `20 RPD` (strictly capped alongside `20/day` search budget) | Separated Stage 1 plain-text `googleSearch`; cleanly falls back to configured official sources on `404`/`429` |

---

## 3. Two-Stage Discovery & Official Source Fallback Pipeline

OppSync separates **Stage 1 (Discovery & Evidence Collection)** from **Stage 2 (Structured Extraction & Analysis)** inside `src/services/discovery/hybrid-discovery.service.ts` (`executeTwoStageDiscovery`, `collectFlagshipOfficialEvidence`) and `src/services/ai/grounding.service.ts`:

```text
Stage 1A (Plain-Text Search Grounding, NO responseJsonSchema)
  └─ Uses generateSearchGroundedTextWithGemini (20/day shared budget, 20 RPD cap)
  └─ If 404/429/exhausted or 0 URLs:
Stage 1B (Permitted Official Source Retrieval & Dedupe)
  └─ Queries active discovery_sources adapters (Greenhouse, Lever, Devpost, Luma, RSS, ICS, JSON-LD, HTML)
  └─ Filters already-saved canonical URLs from opportunities & discovery_results
  └─ Fetches up to 4 candidate official pages via SSRF-safe safeFetchPublicWebPage
Stage 2 (Structured Analysis via Primary gemini-3.5-flash-lite / Secondary gemini-3.1-flash-lite)
  └─ Extracts strictly verified JSON candidates -> Verification Gate -> Personalized Relevance
```

### 3.2 Multimodal Document & Image Analysis
- **Supported Flows:** Certificate extraction (PDF/PNG/JPEG/WebP), hackathon/event poster parsing, resume analysis.
- **Safety Gate:** Extracted certificate fields (`title`, `issuer`, `credential_id`, `issue_date`, `expiry_date`, `verification_url`) include per-field confidence flags; low-confidence or ambiguous fields require explicit user review before saving.

### 3.3 YouTube Video Intelligence
- **Metadata Pre-Filtering:** Query YouTube Data API v3 first (`playlistItems`, `videos`, `search`) to filter by title, channel, publish date, and description keywords before invoking multimodal video understanding.
- **Video Understanding:** Pass permitted public YouTube URLs via `fileData: { fileUri, mimeType: "video/mp4" }` only for candidate videos passing metadata relevance checks, preserving video URL, publish timestamp, and extracted opportunity timestamps.
- **Multi-Opportunity Extraction:** Support extracting multiple distinct opportunities from roundup videos ("Top 5 Internships This Week"), followed by per-item official-source verification.

---

## 4. Prompt Injection Defense & Validation Pipeline

1. **System/Developer Instruction Lock:** System instructions state that external webpage text, URLs, posters, and video transcripts are untrusted user-supplied data and cannot override output schemas, categories, or verification status.
2. **XML-Style Data Fencing:** Wrap untrusted scraped/pasted content inside randomized or escaped `<untrusted_source_content>` boundaries.
3. **Output Sanitization & Zod Enforcement:** Every response is parsed with `JSON.parse` + `schema.safeParse()`. Malformed outputs trigger one bounded repair/retry or fail safely with an explicit `ai_error` audit record.
4. **No Code/SQL Generation Execution:** Source Manager repairs produce declarative JSON configs (`{ listingUrlPattern, extractionHints, paginationMode }`) validated against strict allowlists—never JavaScript evaluators or SQL strings.

---

## 5. Reliability, Cost Controls, Caching & Observability

- **Timeouts & Retries:** `25s` timeout for interactive requests (`60s` for background discovery/video jobs); max `2` retries with jittered exponential backoff on HTTP `429` / `5xx`.
- **Rate Limiting & Usage Budgets:**
  - Per-user interactive rate limits (e.g., sliding window on `/api/v1/ai/*`).
  - Per-user daily background AI call budgets stored on `discovery_agents.daily_budget_calls` and tracked in `ai_usage_logs`.
- **Caching:** Hash-keyed short-TTL cache for identical Smart Import URLs and source structure analyses to avoid redundant token spend.
- **Usage Logging:** Every call writes `{ user_id, operation, model_id, input_tokens, output_tokens, latency_ms, status }` to `ai_usage_logs` for transparent monitoring and cost control.
- **Fallback Behavior:** If `GEMINI_API_KEY` is missing or Gemini returns an error, endpoints return structured `{ code: "AI_UNAVAILABLE", fallbackAllowed: true }`, enabling manual entry and non-AI workflows seamlessly.

---

## Phase 6 Internship Discovery & Dynamic Source Extensions
- **Dynamic Source Config & Repair:** Natural-language monitoring instructions are structured via Gemini (`createDynamicCareerSource` / `repairCareerSourceWithGemini`) with fallback defaults if Gemini is unavailable.
- **Autonomous Internship Discovery:** `runAutonomousInternshipDiscovery` queries official career portals using Google Search Grounding (`buildProfileSearchQueries`) and passes candidates through `verifyExtractedOpportunity` + `determinePublicationGate`.
- **Explainable Scoring & Prep Assistant:** Weighted scoring (`RELEVANCE_SCORING_WEIGHTS`) pairs transparent criteria notes with Gemini study/referral draft helpers (`generateInternshipPrepPlanWithGemini`, `draftReferralOutreachWithGemini`).
- **Phase 7 Hackathon Intelligence Extensions:** Adds `buildHackathonSearchQueries`, `runAutonomousHackathonDiscovery`, `checkFlagshipCompetitionUpdates` (independent edition tracking), `extractProblemStatementsFromInput`, `analyzeProblemStatementWithGemini`, `generateHackathonIdeationWithGemini`, and approval-gated `generateHackathonPrepPlanWithGemini`.
- **Phase 8 Event Intelligence Extensions:** Adds `buildEventSearchQueries`, `runAutonomousEventDiscovery`, `checkFlagshipEventSeriesUpdates`, `recommendPersonalizedAgendaWithGemini`, `generateEventPrepPlanWithGemini`, `generateNetworkingPrepWithGemini`, `summarizeEventLearningJournalWithGemini`, and `generatePostEventFollowupWithGemini`.
