# OppSync — Development Progress Tracker

> **Current Phase:** Phase 8 Complete — Live Supabase & `@google/genai` Verified (`zskhlwgtiojufuxypqqd`, Migrations `202612050001`–`202612060004`, Cross-User RLS & Smart Import Verified; Google Search Grounding Quota & Phase 12.5/13 Workers/Scheduler Pending)  
> **Last Updated:** 2026-12-06

---

## Phase 1 — Master Product Spec, Architecture, Design System & Planning
- **Status:** `Completed`

## Phase 2 — Project Setup, Landing Page, Auth, Onboarding, DB Foundation & App Shell
- **Status:** `Completed`

## Phase 3 — Dashboard, Important Opportunities & Opportunity Tracker
- **Status:** `Completed`

## Phase 4 — Smart Calendar, Priority Reminders & Daily Task Tracker
- **Status:** `Completed`

## Phase 5 — Central Gemini AI Integration, Smart Import & Opportunity Verification
- **Status:** `Completed (Code, Security/SSRF/Zod/UI Unit Tests, Next.js Build & Protected Route Playwright Checks Verified; Live @google/genai API & Authenticated DB Flows Pending User Credentials)`
- **Completed Deliverables:**
  - [x] Installed official `@google/genai` SDK and configured server-side env defaults in [`.env.example`](./.env.example) (`GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.8-flash`, `GEMINI_FAST_MODEL=gemini-3.5-flash-lite`, `GEMINI_REASONING_MODEL=gemini-4-neon`, `GEMINI_SEARCH_MODEL=gemini-3.8-flash`, `AI_ENABLED`, `AI_DAILY_REQUEST_LIMIT`, `AI_MAX_CONCURRENT_REQUESTS`, `AI_REQUEST_TIMEOUT_MS`)
  - [x] Created Supabase migration [`supabase/migrations/202612050004_phase5_ai_smart_import.sql`](./supabase/migrations/202612050004_phase5_ai_smart_import.sql) extending `opportunities` and creating 10 RLS-protected AI tables (`ai_user_preferences`, `ai_import_jobs`, `ai_import_items`, `ai_verification_reports`, `ai_verification_evidence`, `ai_source_snapshots`, `ai_source_changes`, `ai_usage_logs`, `ai_cache`, `ai_error_logs`) plus `claim_due_ai_import_jobs` RPC
  - [x] Implemented central Gemini gateway (`src/lib/ai/gemini-client.ts`, `model-config.ts`, `capabilities.ts`, `validation.ts`, `rate-limiter.ts`, `usage-tracker.ts`, `cache.ts`, `security.ts`, `errors.ts`) and SSRF/redirect blocker (`src/lib/security/ssrf.ts`)
  - [x] Implemented reusable prompt templates (`src/prompts/opportunity-prompts.ts`) and domain AI services under `src/services/ai/`: `url-analysis.service.ts`, `grounding.service.ts`, `document-analysis.service.ts`, `extraction.service.ts`, `verification.service.ts`, `personalization.service.ts`, `scheduling.service.ts`, `assistant.service.ts`, and 10-stage `smart-import.service.ts`
  - [x] Built 6 REST API route files under `/api/v1/ai/*` (`smart-import`, `smart-import/[jobId]`, `smart-import/[jobId]/approve`, `opportunities/[id]/reanalyze`, `opportunities/[id]/assistant`, `usage`) and extended `/api/v1/opportunities` filter queries
  - [x] Built **AI Intelligence & Smart Import Inbox** (`/ai-intelligence`), `SmartImportModal`, `SmartImportReviewPanel`, **Settings** AI Usage & Automation panel (`AiSettingsPanel`), Dashboard Quick Launcher & Verification/Eligibility Overview, Important Opportunities & Opportunity Tracker integrations, Topbar/CommandPalette shortcuts, and Opportunity Detail **Gemini Opportunity Assistant** + **Recheck Source** actions
  - [x] Created [`GEMINI_SETUP.md`](./GEMINI_SETUP.md), [`SMART_IMPORT_ARCHITECTURE.md`](./SMART_IMPORT_ARCHITECTURE.md), [`OPPORTUNITY_VERIFICATION.md`](./OPPORTUNITY_VERIFICATION.md), [`AI_USAGE_AND_LIMITS.md`](./AI_USAGE_AND_LIMITS.md), and updated all Phase 1–4 docs
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`17` test files, `56` tests — including SSRF blocking, prompt-injection fencing, capability matrix, Zod schema extraction, verification classification, multimodal upload limits, deterministic eligibility/skill matching, date-only reminder scheduling, and Phase 5 UI rendering)
  - `npm.cmd run build`: Passed (`62` static/dynamic/API routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`9` Playwright tests across Phase 2 landing/mobile/auth regression and Phase 3/4/5 protected route & API authorization checks)
- **Blocked Until User Configures `.env.local`, External Keys & Runs Migrations:**
  - Live `generateContent` responses against `@google/genai` (including real Google Search Grounding citations, URL Context retrieval, and Poster/PDF live extraction) require setting `GEMINI_API_KEY` in `.env.local`.
  - Live authenticated browser walkthroughs & screenshots of `/ai-intelligence`, Smart Import Review, Opportunity Assistant, and Supabase persistence require `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` plus applying migrations `202612050001`–`202612050004`.

---

## Pre-Phase 6 Milestone — Docker Compatibility Architecture & Audit
- **Status:** `Completed (Architecture & Phase 1–5 Codebase Audit Documented; Full Containerization Scheduled Post-Phase 12 / Pre-Phase 13)`
- **Completed Deliverables:**
  - [x] Audited existing Phase 1–5 source code for local disk coupling (`0` `node:fs` state writes), env configuration, process-local state, health checks, and worker separation
  - [x] Documented mandatory container-ready constraints and future containerization changes (`output: "standalone"`, `/api/ready`, DB-backed concurrency tracking, worker entrypoints, `Dockerfile` & `docker-compose.yml` post-Phase 12) in `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `IMPLEMENTATION_PLAN.md`, `SECURITY.md`, and `PROGRESS.md`

---

## Phase 6 — Autonomous AI Internship Tracker & Dynamic Career Source Manager
- **Status:** `Completed (Code, Security/SSRF/Adapter/Publication-Gate/Scoring/UI Unit Tests, Next.js Build & Protected Route Playwright Checks Verified; Live Gemini Search Discovery, Authenticated DB Persistence & Unattended Cloud Scheduler Pending User Credentials & Deployment)`
- **Completed Deliverables:**
  - [x] Created Supabase migration [`supabase/migrations/202612060001_phase6_internships_discovery.sql`](./supabase/migrations/202612060001_phase6_internships_discovery.sql) extending `applications`, adding 13 RLS-protected tables (`discovery_sources`, `source_configuration_versions`, `source_scan_runs`, `discovery_agents`, `discovery_results`, `discovery_result_sources`, `discovery_change_history`, `discovery_feedback`, `discovery_reports`, `followed_organizations`, `internship_search_preferences`, `application_referrals`, `discovery_jobs`), and adding atomic `public.claim_due_discovery_jobs(p_limit, p_lease_seconds)` RPC (`FOR UPDATE SKIP LOCKED`)
  - [x] Implemented stateless, Docker-compatible discovery engine under `src/services/discovery/`: `adapters.service.ts` (`greenhouse_public_api`, `lever_public_api`, `rss_atom_feed`, `jobposting_jsonld`, `university_portal`, `workday_portal`, `ats_limited_portal`, `generic_html_jsonld`), `source-manager.service.ts` (dynamic runtime source creation, Gemini filter extraction, baseline/incremental scans, change tracking, repair & version rollback, strict `determinePublicationGate`, weighted `computeExplainableInternshipRelevance`), `autonomous-discovery.service.ts` (`buildProfileSearchQueries`, `parseNaturalLanguageSearchAgent`, `runAutonomousInternshipDiscovery`), and `discovery-worker.service.ts` (`enqueueDiscoveryJob`, `processClaimedDiscoveryJobs`)
  - [x] Implemented `src/services/internships/internship.service.ts` (workspace data bundle, on-demand Daily Internship Report, canonical promotion into `opportunities`, Calendar/Reminder/Task triggers, Gemini preparation plans, and referral outreach drafts) and 9 REST API route handlers under `src/app/api/v1/internships/*`
  - [x] Built `/internships` (`InternshipTrackerClient.tsx`, `AddCareerSourceModal.tsx`, `CreateSearchAgentModal.tsx`, `InternshipResultDrawer.tsx`) across all 8 subsections while preserving the 12-item sidebar and enterprise light theme; integrated Internship Discovery & Career Sources into `/dashboard` (`DashboardClient.tsx`, `dashboard.service.ts`) and `CommandPalette.tsx`
  - [x] Created [`INTERNSHIP_TRACKER.md`](./INTERNSHIP_TRACKER.md), [`DYNAMIC_SOURCE_MANAGER.md`](./DYNAMIC_SOURCE_MANAGER.md), [`SOURCE_ADAPTER_ARCHITECTURE.md`](./SOURCE_ADAPTER_ARCHITECTURE.md), [`AI_DISCOVERY_ENGINE.md`](./AI_DISCOVERY_ENGINE.md), [`AI_SEARCH_AGENTS.md`](./AI_SEARCH_AGENTS.md), [`DISCOVERY_WORKER.md`](./DISCOVERY_WORKER.md), [`INTERNSHIP_VERIFICATION.md`](./INTERNSHIP_VERIFICATION.md), and updated all Phase 1–5 project docs
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`20` test files, `71` tests — covering adapter detection, JSON-LD/RSS parsing, `determinePublicationGate` verified-vs-review separation, `computeExplainableInternshipRelevance`, SSRF validation, Zod validation, profile query builder, `InternshipTrackerClient` sections, and `AddCareerSourceModal`)
  - `npm.cmd run build`: Passed (`68` static/dynamic/API routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`11` Playwright tests covering Phase 2 landing/mobile/auth regression plus Phase 3, 4, 5, and 6 `/internships` + `/api/v1/internships/*` authorization checks)
- **Blocked Until User Configures `.env.local`, Applies Migrations & Runs Cloud Scheduler:**
  - Live `@google/genai` Search Grounding internship discovery, career source Test Scans against external live sites with database persistence, and referral draft generation require `GEMINI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` plus applying migration `202612060001_phase6_internships_discovery.sql`.
  - Unattended scheduled source monitoring and agent sweeps require invoking a cloud scheduler/worker loop against `claim_due_discovery_jobs`.

---

## Phase 7 — Autonomous AI Hackathon Tracker & Flagship Competition Discovery
- **Status:** `Completed (Code, SSRF/Adapter/Event-JSONLD/Relevance/Skill-Gap/Feasibility/UI Unit Tests, Next.js Build & Protected Route Playwright Checks Verified; Live Gemini Discovery, Authenticated DB Flows, Phase 6 & Phase 7 Live Migrations & Unattended Cloud Scheduler Pending User Credentials & Deployment)`
- **Completed Deliverables:**
  - [x] Created Supabase migration [`supabase/migrations/202612060002_phase7_hackathons_flagships.sql`](./supabase/migrations/202612060002_phase7_hackathons_flagships.sql) extending `discovery_jobs` and `followed_organizations`, and adding 11 RLS-protected tables (`hackathon_preferences`, `flagship_competitions`, `competition_editions`, `hackathon_problem_statements`, `hackathon_participations`, `hackathon_participation_history`, `hackathon_teams`, `hackathon_team_members`, `hackathon_rounds`, `hackathon_submissions`, `hackathon_ideas`)
  - [x] Reused & extended Phase 6 shared infrastructure cleanly (`discovery_*` tables with `domain_type = 'hackathon'`): extended [`adapters.service.ts`](./src/services/discovery/adapters.service.ts) (`devpost_public`, `devfolio_limited_portal`, `unstop_limited_portal`, `hack2skill_portal`, `hackerearth_challenges`, `mlh_events_portal`, `hackerrank_contests`, `extractJsonLdEvents`, `isHackathonCandidateTitle`), [`source-manager.service.ts`](./src/services/discovery/source-manager.service.ts) (`computeExplainableHackathonRelevance`, canonical deadline-extension sync), and [`discovery-worker.service.ts`](./src/services/discovery/discovery-worker.service.ts)
  - [x] Implemented [`hackathon-discovery.service.ts`](./src/services/hackathons/hackathon-discovery.service.ts) (`buildHackathonSearchQueries`, `parseHackathonSearchAgent`, `runAutonomousHackathonDiscovery`, `checkFlagshipCompetitionUpdates`), [`hackathon-intelligence.service.ts`](./src/services/hackathons/hackathon-intelligence.service.ts) (`extractProblemStatementsFromInput`, `analyzeProblemStatementWithGemini`, `generateHackathonIdeationWithGemini`, `generateHackathonPrepPlanWithGemini`, deterministic `analyzeTeamSkillGap`, `assessParticipationFeasibility`, `generateHackathonDailyReport`), and [`hackathon-workspace.service.ts`](./src/services/hackathons/hackathon-workspace.service.ts) (`getOrCreateHackathonPreferences`, `getHackathonWorkspaceBundle`, `promoteHackathonResultToCanonicalOpportunity`, `applyHackathonParticipationAction`)
  - [x] Added 11 REST API route files under `/api/v1/hackathons/*`, activated `/hackathons` ([`HackathonTrackerClient.tsx`](./src/components/hackathons/HackathonTrackerClient.tsx), [`AddHackathonSourceModal.tsx`](./src/components/hackathons/AddHackathonSourceModal.tsx), [`AddFlagshipModal.tsx`](./src/components/hackathons/AddFlagshipModal.tsx), [`CreateHackathonAgentModal.tsx`](./src/components/hackathons/CreateHackathonAgentModal.tsx), [`HackathonResultDrawer.tsx`](./src/components/hackathons/HackathonResultDrawer.tsx)) across all 12 tabs, and integrated Hackathon intelligence & shortcuts into Dashboard and `CommandPalette`
  - [x] Created [`HACKATHON_TRACKER.md`](./HACKATHON_TRACKER.md), [`FLAGSHIP_COMPETITION_MONITORING.md`](./FLAGSHIP_COMPETITION_MONITORING.md), [`HACKATHON_SOURCE_ADAPTERS.md`](./HACKATHON_SOURCE_ADAPTERS.md), [`HACKATHON_VERIFICATION.md`](./HACKATHON_VERIFICATION.md), [`HACKATHON_PREPARATION_WORKSPACE.md`](./HACKATHON_PREPARATION_WORKSPACE.md), [`HACKATHON_PARTICIPATION_TRACKER.md`](./HACKATHON_PARTICIPATION_TRACKER.md), and updated Phase 1–6 docs
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`23` test files, `84` tests — including Phase 7 adapter detection, Event JSON-LD extraction, transparent relevance weights, deterministic team skill-gap & feasibility logic, configured location query builder, UI rendering, and all Phase 2–6 suites)
  - `npm.cmd run build`: Passed (`74` static/dynamic/API routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`13` Playwright tests covering Phase 2 landing/mobile/auth regression plus Phase 3, 4, 5, 6, and 7 `/hackathons` + `/api/v1/hackathons/*` authorization guards)
- **Blocked Until User Configures `.env.local`, Applies Migrations & Runs Cloud Scheduler:**
  - Phase 6 live Supabase/Gemini execution and Phase 7 live Search Grounding hackathon discovery, live Test Scans, Flagship edition live polling, Problem Statement Gemini analysis, and authenticated browser UI screenshots remain blocked until `.env.local` keys (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GEMINI_API_KEY`) are provided and migrations (`202612050001`–`202612060003`) are applied.
  - Unattended recurring hackathon & flagship checks require activating a cloud scheduler/worker loop against `public.claim_due_discovery_jobs`.

---

## Phase 8 — Autonomous AI Event Tracker, Technology Event Intelligence & Location-Based Discovery
- **Status:** `Completed (Code, Adapter/ICS/Haversine-Distance/Conflict-Detection/Relevance/Location-Query/UI Unit Tests, Next.js Build & Protected Route Playwright Checks Verified; Live Gemini Search Discovery, Authenticated DB Persistence, Migrations 202612050001–202612060003 & Unattended Cloud Scheduler Pending User Credentials & Deployment)`
- **Completed Deliverables:**
  - [x] Created Supabase migration [`supabase/migrations/202612060003_phase8_events_intelligence.sql`](./supabase/migrations/202612060003_phase8_events_intelligence.sql) extending shared `discovery_jobs`, `followed_organizations.entity_kind` (`'community'`), `flagship_competitions` (`series_domain = 'event'`), and `discovery_results.publication_gate` (`approval_required`, `waitlist`, `completed`, `cancelled`), plus creating 7 RLS-protected tables (`event_preferences`, `event_sessions`, `event_participations`, `event_participation_history`, `event_learning_journals`, `event_resources`, `event_benefits`)
  - [x] Reused & extended Phase 6/7 infrastructure cleanly (`domain_type = 'event'`): extended [`adapters.service.ts`](./src/services/discovery/adapters.service.ts) (`meetup_limited_portal`, `luma_public`, `eventbrite_portal`, `townscript_portal`, `gdg_community_portal`, `aws_community_events`, `microsoft_events_portal`, `ics_calendar_feed`, `parseIcsFeedListings`, `isEventCandidateTitle`), [`source-manager.service.ts`](./src/services/discovery/source-manager.service.ts) (`computeExplainableEventRelevance`), and [`discovery-worker.service.ts`](./src/services/discovery/discovery-worker.service.ts)
  - [x] Implemented [`event-discovery.service.ts`](./src/services/events/event-discovery.service.ts) (`buildEventSearchQueries`, `parseEventSearchAgent`, `runAutonomousEventDiscovery`, `checkFlagshipEventSeriesUpdates`), [`event-intelligence.service.ts`](./src/services/events/event-intelligence.service.ts) (`computeStraightLineDistanceKm`, `assessEventCalendarConflictStatus`, `recommendPersonalizedAgendaWithGemini`, `generateEventPrepPlanWithGemini`, `generateNetworkingPrepWithGemini`, `summarizeEventLearningJournalWithGemini`, `generatePostEventFollowupWithGemini`, `generateEventDailyReport`), and [`event-workspace.service.ts`](./src/services/events/event-workspace.service.ts)
  - [x] Added 11 REST routes under `/api/v1/events/*`, built `/events` ([`EventTrackerClient.tsx`](./src/components/events/EventTrackerClient.tsx), [`AddEventSourceModal.tsx`](./src/components/events/AddEventSourceModal.tsx), [`AddFlagshipEventModal.tsx`](./src/components/events/AddFlagshipEventModal.tsx), [`CreateEventAgentModal.tsx`](./src/components/events/CreateEventAgentModal.tsx), [`EventResultDrawer.tsx`](./src/components/events/EventResultDrawer.tsx)) across all 13 tabs while keeping 12 primary sidebar items, and integrated Event intelligence & shortcuts into Dashboard and `CommandPalette`
  - [x] Created [`EVENT_TRACKER.md`](./EVENT_TRACKER.md), [`EVENT_SOURCE_ADAPTERS.md`](./EVENT_SOURCE_ADAPTERS.md), [`LOCATION_BASED_DISCOVERY.md`](./LOCATION_BASED_DISCOVERY.md), [`FLAGSHIP_EVENT_MONITORING.md`](./FLAGSHIP_EVENT_MONITORING.md), [`EVENT_VERIFICATION.md`](./EVENT_VERIFICATION.md), [`EVENT_AGENDA_AND_PREPARATION.md`](./EVENT_AGENDA_AND_PREPARATION.md), [`EVENT_ATTENDANCE_TRACKER.md`](./EVENT_ATTENDANCE_TRACKER.md), and updated Phase 1–7 docs
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`26` test files, `97` tests — including Phase 8 event platform detection, `.ics` parsing, Haversine straight-line distance, Calendar overlap detection, transparent relevance scoring, configurable location query builder, React UI rendering, and Phases 2–7 suites)
  - `npm.cmd run build`: Passed (`80` static/dynamic/API routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`15` Playwright tests in `17.5s` covering Phase 2 landing/mobile/auth regression plus Phase 3–8 protected route & API authorization checks)
- **Blocked Until User Configures `.env.local`, Applies Migrations & Runs Cloud Scheduler:**
  - *(Unblocked on 2026-12-06)* Live Supabase project (`zskhlwgtiojufuxypqqd`, Tokyo `ap-northeast-1`), `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, migrations `202612050001`–`202612060004`, Google OAuth login, cross-user RLS & storage isolation, multi-module authenticated CRUD, and live `@google/genai` Smart Import extraction/scheduling verified.
  - **Still Pending:** Live `googleSearch` grounding (`429 RESOURCE_EXHAUSTED` quota on current API key tier), Google Calendar OAuth integration (`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`), external SMTP/VAPID transport credentials, and Phase 12.5 Docker / Phase 13 unattended cloud scheduler deployment.

---

## Live Supabase & Gemini Integration Milestone (Pre-Phase 9 Verification)
- **Status:** `Verified & Ready for Phase 9 (Cloud Scheduler, Search Grounding Quota & External Notification Transports Remaining)`
- **Completed Deliverables:**
  - [x] Configured gitignored [`.env.local`](./.env.local) with live Supabase URL, publishable key, `SUPABASE_SERVICE_ROLE_KEY` (`service_role` JWT), `GEMINI_API_KEY`, and active Gemini model tiers (`gemini-2.5-flash`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`); updated [`.env.example`](./.env.example) placeholder defaults
  - [x] Added [`src/lib/supabase/admin.ts`](./src/lib/supabase/admin.ts) encapsulating server-only privileged client access (`SUPABASE_SERVICE_ROLE_KEY` and newer `sb_secret_...` support) strictly for admin/worker operations
  - [x] Audited existing Google-authenticated account read-only (`1` user, `providers: ["google"]`, `onboarding_completed: true`, `onboarding_step: 9`, career interests `6`, skills `3`, preferred opportunities `3`, learning goals `6`, `dashboard_preferences`, `18` default categories, Google CDN avatar) without altering personal records
  - [x] Hardened all `DELETE` API route handlers (`/api/v1/opportunities/[id]`, `/calendar/[id]`, `/reminders/[id]`, `/tasks/[id]`, and `/internships|hackathons|events/sources/[id]`) to verify row ownership via `.select("id")` and return `404` on non-owned IDs; verified `0` cross-user leaks across database tables, API endpoints, private storage bucket `opportunity-attachments`, and `claim_due_*` worker RPC locks
  - [x] Verified live `@google/genai` (`ai.models.list()` + `gemini-2.5-flash` plain & `urlContext` + `gemini-3.5-flash-lite`), added `simplifyJsonSchemaForGemini()` + exponential backoff + balanced fallback in [`src/lib/ai/gemini-client.ts`](./src/lib/ai/gemini-client.ts) (resolving `400 INVALID_ARGUMENT` high-cardinality schema error), added deadline-override reminder creation in [`src/services/ai/smart-import.service.ts`](./src/services/ai/smart-import.service.ts), and verified live Smart Import + `save_and_schedule` (`calendarEvents: 1, reminders: 1, tasks: 1`) + duplicate detection
  - [x] Verified accessibility of 12 official Internship/Hackathon/Event portals (`HTTP 200`, JSON-LD on Google Careers/Meetup/Luma/AWS; honest SPA limits on Microsoft/Amazon/Unstop/Hack2skill/Devfolio/Imagine Cup/GDG/Microsoft Events) and removed outdated Phase 4/5 UI placeholder notices
  - [x] Cleaned up all temporary test users & records (`CLEANUP_COMPLETE_REMAINING_AUTH_USERS: 1`) and updated [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md), [`GEMINI_SETUP.md`](./GEMINI_SETUP.md), [`AI_INTEGRATION.md`](./AI_INTEGRATION.md), [`SECURITY.md`](./SECURITY.md), and [`README.md`](./README.md)
- **Post-Edit Verification Results:**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`27` test files, `102` tests)
  - `npm.cmd run build`: Passed (`80` routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`15` Playwright tests in `29.7s` against live server on `http://localhost:3000`)
  - Live Two-User Cross-User RLS & Storage Isolation Verification: Passed (`0` leaks, `1` Google user preserved after cleanup)
- **Remaining Blockers / Optional Configuration:**
  - Google Search Grounding (`googleSearch` tool) and `gemini-4-neon` returned HTTP `429 RESOURCE_EXHAUSTED` quota on the current API key tier (`AI_QUOTA_EXCEEDED`, handled gracefully with fallback extraction)
  - Optional external credentials remain unset until needed: `NOTIFICATION_DISPATCH_SECRET`, `DISCOVERY_WORKER_SECRET`, `SMTP_*`, `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (Google Calendar OAuth)
  - Docker containerization (`Phase 12.5`) and unattended cloud workers/scheduler (`Phase 13`) remain intentionally deferred as scheduled

---

## Free-Tier Hybrid Gemini Architecture & Quota Optimization Milestone (Post-Phase 8 Hardening)
- **Status:** `Implemented & Verified Live (Ready for Phase 9 Authorization)`
- **Completed Deliverables:**
  - [x] Applied Supabase migration [`supabase/migrations/202612060005_hybrid_ai_quota_and_settings.sql`](./supabase/migrations/202612060005_hybrid_ai_quota_and_settings.sql) extending `ai_user_preferences` (`primary_model_id`, `secondary_model_id`, `reasoning_model_id`, `search_model_id`, `search_daily_budget`), `ai_usage_logs` (`search_module`, `idx_ai_usage_logs_user_model_date`), `discovery_sources` (`last_content_fingerprint`), `source_scan_runs` (`skipped_unchanged`), and `discovery_jobs` (`status = 'paused'`)
  - [x] Implemented hybrid quota-aware model router in [`src/lib/ai/model-config.ts`](./src/lib/ai/model-config.ts), [`src/lib/ai/capabilities.ts`](./src/lib/ai/capabilities.ts), [`src/lib/ai/quota-manager.ts`](./src/lib/ai/quota-manager.ts), [`src/lib/ai/errors.ts`](./src/lib/ai/errors.ts), and [`src/lib/ai/gemini-client.ts`](./src/lib/ai/gemini-client.ts):
    - Primary: `gemini-3.5-flash-lite` (`15 RPM`, `250K TPM`, `500 RPD`) — verified live (`OK`)
    - Secondary: `gemini-3.1-flash-lite` (`15 RPM`, `250K TPM`, `500 RPD`) — verified live (`OK`)
    - Reasoning: `gemini-4-hydrogen` (`5 RPM`, `250K TPM`, `20 RPD` — verified live `OK`) with fallback `gemini-3.8-flash` (`503 UNAVAILABLE` during live load test) -> primary
    - Search Candidate: `gemini-2.5-flash-lite` (`10 RPM`, `250K TPM`, `20 RPD` hard model cap alongside `20/day` shared search allocation) — live probe returned `404 NOT_FOUND` (deprecated for new users on this key) and `gemini-2.5-flash` returned `429 RESOURCE_EXHAUSTED` (`SEARCH_GROUNDING_UNAVAILABLE`)
    - Blocked zero-quota models (`gemini-4-neon`, `gemini-4-carbon`, `gemini-4-argon`); Map Grounding disabled on free tier
  - [x] Separated Stage 1 (Search Grounding OR active official source retrieval + URL dedupe + SSRF-safe HTML/JSON-LD/ATS fetch) from Stage 2 (`gemini-3.5-flash-lite` structured JSON extraction/analysis) across [`src/services/discovery/hybrid-discovery.service.ts`](./src/services/discovery/hybrid-discovery.service.ts), [`src/services/ai/grounding.service.ts`](./src/services/ai/grounding.service.ts), [`autonomous-discovery.service.ts`](./src/services/discovery/autonomous-discovery.service.ts), [`hackathon-discovery.service.ts`](./src/services/hackathons/hackathon-discovery.service.ts), and [`event-discovery.service.ts`](./src/services/events/event-discovery.service.ts)
  - [x] Added SHA-256 content-hash source skip (`last_content_fingerprint` / `skipped_unchanged`), 24h source config caching, in-flight request deduplication (`runWithRequestDedupe`), reserved manual search capacity (`2` of `20/day`), and clean `paused` quota worker states ([`source-manager.service.ts`](./src/services/discovery/source-manager.service.ts), [`discovery-worker.service.ts`](./src/services/discovery/discovery-worker.service.ts))
  - [x] Upgraded Settings AI Panel ([`AiSettingsPanel.tsx`](./src/components/settings/AiSettingsPanel.tsx)), [`/api/v1/ai/usage`](./src/app/api/v1/ai/usage/route.ts), and [`/api/v1/ai/diagnostics`](./src/app/api/v1/ai/diagnostics/route.ts) with live Test Model Connection, Test Search Grounding, per-model quota telemetry, shared search budget allocation, local-vs-provider quota disclosure, zero-quota block (`400`), and recent errors
  - [x] Updated [`PROJECT_SPEC.md`](./PROJECT_SPEC.md), [`ARCHITECTURE.md`](./ARCHITECTURE.md), [`AI_INTEGRATION.md`](./AI_INTEGRATION.md), [`GEMINI_SETUP.md`](./GEMINI_SETUP.md), and [`AI_USAGE_AND_LIMITS.md`](./AI_USAGE_AND_LIMITS.md)
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`28` test files, `108` unit & UI tests including `quota-router.test.ts` and `ai-config-capabilities.test.ts`)
  - `npm.cmd run build`: Passed (`81` routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`15` Playwright E2E tests in `48.7s`)
  - Minimal Live Verification (`verify_hybrid_ai_live.mjs` with temp test user cleaned up cleanly -> `CLEANUP_REMAINING_USERS: 1`):
    - Confirmed `GET /api/v1/ai/usage` hybrid config & `20/day` search budget (`5/3/3/3/4/2`), `PATCH` zero-quota `gemini-4-neon` rejection (`400`)
    - `POST /api/v1/ai/diagnostics` (`test_model`): `200 OK` on `gemini-3.5-flash-lite` (`189` tokens, `2,550ms`)
    - `POST /api/v1/ai/diagnostics` (`test_grounding`): honest `SEARCH_GROUNDING_UNAVAILABLE` (`gemini-2.5-flash-lite` `404` / `gemini-2.5-flash` `429`)
    - Live Smart Import (`https://summerofcode.withgoogle.com/`): `201` on `gemini-3.5-flash-lite` (`1,927` tokens), approved/scheduled, duplicate check matched (`org_title_match`)
    - Greenhouse Stripe scan 1 (`skippedUnchanged: false`) -> scan 2 (`skippedUnchanged: true`, `0` Gemini spend); `POST /api/v1/internships/discover`: `200` `official_sources_fallback` with honest `limitationNote`

---

## Phase 9 — Autonomous Social Media & YouTube Opportunity Discovery
- **Main Phases Completed (per 14-Phase Roadmap):** `9/14 (64.29%)` · **Next Main Phase:** `Phase 10`
- **Status:** `Completed & Live-Verified Across Multi-API Social, YouTube Data API v3, RSS-First Polling & Gemini Multimodal Video (Unattended Cloud Scheduler Deferred to Phase 13; Doppler Deferred to Phase 12.5)`
- **Completed Deliverables:**
  - [x] Applied Supabase migrations [`202612090001_phase9_social_youtube_discovery.sql`](./supabase/migrations/202612090001_phase9_social_youtube_discovery.sql) and [`202612100001_phase9_social_youtube_multiapi.sql`](./supabase/migrations/202612100001_phase9_social_youtube_multiapi.sql) registering `'youtube'` (`daily_quota_units`, `10,000` units/day planning budget) across `provider_capabilities`, `provider_quota_definitions`, and `provider_configurations`; adding channel cache columns (`thumbnail_url`, `uploads_playlist_id`, `priority_level`, `custom_keywords`, `last_error`, `last_successful_scan_at`, `last_processed_video_id`), `youtube_videos_processed.analysis_method`, `discovery_results` fee/risk columns (`fee_classification`, `risk_flags`, `evidence_freshness_at`), and `discovery_jobs.deferred` status
  - [x] Built normalized [`src/lib/intelligence/providers/youtube/index.ts`](./src/lib/intelligence/providers/youtube/index.ts) (`channels.list=1`, `playlistItems.list=1`, `videos.list=1`, `search.list=100`, `atom_rss=0`, `oembed=0`) integrated cleanly into [`env-config.ts`](./src/lib/intelligence/configuration/env-config.ts), [`universal-quota.ts`](./src/lib/intelligence/quotas/universal-quota.ts), [`control-center.service.ts`](./src/services/intelligence/control-center.service.ts), and [`ApiControlCenter.tsx`](./src/components/settings/ApiControlCenter.tsx)
  - [x] Upgraded [`youtube.service.ts`](./src/services/social/youtube.service.ts) to **strict RSS-first polling** (`Atom` `0` units -> compare `youtube_videos_processed` -> skip unchanged at `0` units -> batched `videos.list` `1` unit only for unseen uploads -> `playlistItems.list` fallback), added URL/timestamp normalization (`watch?v=`, `youtu.be/`, `shorts/`, `live/`, genuine `?t=Xs`), bounded cached `/api/v1/social/youtube/search` (`search_cache` + `Serper`/`Tavily` fallback >=`85%` quota), public captions extraction fallback, and multimodal Gemini `gemini-2.5-flash` video extraction with automatic captions/metadata failover (`executeRoutedStructuredAi`)
  - [x] Upgraded [`social-discovery.service.ts`](./src/services/social/social-discovery.service.ts) to route LinkedIn & Instagram public indexed discovery through Phase 8.5 `executeRoutedSearch` (`Serper`/`Tavily`/`Exa`) + `executeRoutedPageExtraction` (`http_cheerio -> Firecrawl`) + `executeRoutedStructuredAi` (`Groq`/`Gemini`), enforcing fee & scam risk classification (`free`, `optional_paid`, `mandatory_paid`, `risk_flags`), cross-platform deduplication (`discovery_result_sources`), official cross-verification gate, and honest `discovery_jobs` + `discovery_reports` lifecycle tracking
  - [x] Upgraded [`SocialDiscoveryWorkspace.tsx`](./src/components/social/SocialDiscoveryWorkspace.tsx) across 9 subsections (`Overview`, `Discover`, `YouTube`, `LinkedIn`, `Instagram`, `Followed Sources`, `Review Queue`, `Discovery History`, `Monitoring Settings`) and added the real DB-backed Social & YouTube summary card to [`DashboardClient.tsx`](./src/components/dashboard/DashboardClient.tsx) & [`dashboard.service.ts`](./src/services/dashboard.service.ts) while preserving all 12 primary sidebar items
  - [x] Updated [`YOUTUBE_SOCIAL_DISCOVERY.md`](./YOUTUBE_SOCIAL_DISCOVERY.md), [`API_PROVIDER_SETUP.md`](./API_PROVIDER_SETUP.md), [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md), [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md), [`README.md`](./README.md), [`.env.example`](./.env.example), and created [`PHASE9_VERIFICATION_REPORT.md`](./PHASE9_VERIFICATION_REPORT.md)
- **Verification Results (Post-Final Code Edit):**
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd test`: Passed (`30` test files, `124` unit & UI tests including expanded `social-youtube.test.tsx` covering URL/timestamp normalization, fee/scam classification, quarantined `requires_review` promotion preservation, YouTube quota unit weights, `403 quotaExceeded`, and secret redaction)
  - `npm.cmd run build`: Passed (`91` static/dynamic routes compiled cleanly; `STATIC_BUNDLE_API_SECRET_HITS: 0` in `.next/static`)
  - `npm.cmd run test:e2e`: Passed (`18/18` Playwright E2E tests in `35.6s`, including unauthenticated `401` guards + full authenticated Phase 9 flow in [`phase9.spec.ts`](./tests/e2e/phase9.spec.ts)) *(Note: an earlier cold dev run hit a transient Radix `<Checkbox>` SSR hydration mismatch in `phase2.spec.ts`; warm rerun passed `18/18`)*
  - `crawler/.venv/Scripts/python.exe -m unittest discover -s crawler/tests -v`: Stalled (`>25s`) under Windows sandboxed execution at Twisted/Scrapy `CrawlerProcess` initialization and was cancelled cleanly (`9/9` passed at unmodified Phase 8.5 baseline `ef87efc`, Zyte deferred until Phase 13)
  - **Controlled Live & Focused Verification (`verify_phase9_full_live.cjs` + `verify_phase9_focused_live.cjs` — temp test users deleted cleanly -> `CLEANUP_REMAINING_USERS: 1`):**
    - `@GoogleDevelopers` resolution & initial RSS-first scan (`HTTP 201`, `UC_x5XG1OV2P6uZZ5FSM9Ttw`, `uploadsPlaylistId: UU_x5XG1OV2P6uZZ5FSM9Ttw`, `6` videos fetched) -> second unchanged poll (`HTTP 200`, `0` YouTube API units consumed) -> duplicate video import (`HTTP 201`, `analysisMode: 'cached_video_analysis'`, `0` AI tokens consumed)
    - Live Gemini multimodal YouTube video test (`dQw4w9WgXcQ`): `gemini-4-hydrogen` returned `429` quota exceeded (`333ms`); direct SDK `gemini-2.5-flash` succeeded live (`HTTP 200`, `12,255ms`, `19,422` tokens); in production paths multimodal analysis is gated by `scoreYouTubeMetadataRelevance`, `youtube_videos_processed` deduplication, `durationSeconds <= 600`, `aiAttempted <= 1` per interactive scan, `dedupeKey`, and daily request + `AI_MAX_DAILY_USER_TOKENS` (`250,000`) enforcement
    - Separate bounded public indexed searches via Serper: LinkedIn (`HTTP 200`, `3` public `linkedin.com/posts` results) and Instagram (`HTTP 200`, `3` public `instagram.com/p` results)
    - Quarantine promotion preservation: saving an `unverified`/`review_queue` item to tracker (`HTTP 200`) preserved `verification_status='unverified'`, `registration_status='unknown'`, `eligibility_status='unclear'`, and `requires_review=true`
    - `POST /api/v1/intelligence/diagnostics` (`youtube` `channels.list`): `HTTP 200`, `creditsUsed: 1`, `259ms`; `GET /api/v1/intelligence/providers` clearly marks `isUsageEstimated: true` (`Estimated units today` vs Google Cloud Console)
    - Cross-user RLS (`User B` access to `User A` channel/result): `404` enforced on both
  - **Secret Scanning:** Client bundle (`.next/static` -> `0` API secret leaks), workspace scan (`445` files -> `0` live secrets; `6` dummy redaction-test literals in unit tests), and Git history (`8` commits / `713` blobs -> `0` live credentials) clean
- **Pending Optional Credentials & Later Phases:**
  - `ENABLE_SCRAPY_CLOUD=false` (Zyte Scrapy Cloud deferred until Phase 13), `ENABLE_DOPPLER=false` (deferred until Phase 12.5), unattended cloud scheduler & external notification dispatch deferred to Phase 13, and Phase 10–12 modules cleanly scoped ahead.

---

## Phase 8.5 — Multi-API Intelligence, Search Infrastructure & Capability-Based Intelligent Routing (Supplementary Milestone)
- **Main Phases Completed (per 14-Phase Roadmap):** `8/14 (57.14%)` · **Next Main Phase:** `Phase 9` *(Note: pre-Phase 9 social scaffolding from `202612090001` also exists cleanly on disk and is verified ready)*
- **Phase 8.5 Status:** `Completed (Zyte Scrapy Cloud Explicitly Deferred to Phase 13 — Cloud Automation)` *(Multi-API routing, Supabase migration `202612090002`, official API/RSS/Cheerio discovery, API Control Center UI, and final live verification for all 6 active providers — Gemini, Groq, Tavily, Exa, Serper, and Firecrawl — completed cleanly; `ENABLE_SCRAPY_CLOUD=false` keeps Zyte Scrapy Cloud deferred until Phase 13 due to unresolved cloud container DNS `[Errno -5]` compatibility)*
- **Completed Deliverables:**
  - [x] Applied Supabase migration [`supabase/migrations/202612090002_phase85_multi_api_intelligence.sql`](./supabase/migrations/202612090002_phase85_multi_api_intelligence.sql) adding 15 tables (`provider_capabilities`, `provider_quota_definitions`, `provider_configurations`, `provider_quota_counters`, `provider_usage_records`, `provider_health_checks`, `provider_error_logs`, `provider_routing_logs`, `provider_benchmarks`, `search_cache`, `extraction_cache`, `crawl_jobs`, `crawl_results`, `discovery_runs`, `intelligence_jobs`), extending `discovery_jobs`, and adding `increment_provider_quota_counter` + `claim_due_intelligence_jobs` RPCs with strict per-user RLS
  - [x] Built centralized `src/lib/intelligence/*` layer: Zod-validated env config (`env-config.ts`, defaulting `ENABLE_SCRAPY_CLOUD=false` for Phase 13 deferral), HTTP error normalizer & secret redactor (`normalize-error.ts`), normalized adapters (`gemini`, `groq`, `tavily`, `exa`, `serper`, `firecrawl`, and preserved-but-deferred `scrapy_cloud`), `universal-quota.ts` (`70/85/95/100%` thresholds, cooldown clearing on recovery, & `60/day` external search budget `25/15/15/5`), `multi-cache.ts` (`search_cache` + `extraction_cache`), deterministic `cheerio-extractor.ts`, and `router.service.ts` integrated into `hybrid-discovery.service.ts` for P0 Internship/Hackathon/Event trackers (continuing uninterrupted via official career APIs, RSS, Cheerio, Tavily, Exa, Serper, Firecrawl, Gemini, and Groq)
  - [x] Created & preserved Python Scrapy project [`crawler/`](./crawler) (`main: d4ba4e3` and `scrapy-cloud-deploy: 90b9619` on private repo `VedantDevTech/OppSync`) with Scrapy/Twisted stack alignment, async Twisted DNS SSRF & rebinding guard, `RobotsFailSafeMiddleware`, `TELNETCONSOLE_ENABLED=False`, and `9/9` local `crawler/.venv` runtime tests passing — **status: Deferred until Phase 13 (Not Verified Live)** because Zyte cloud job `888116/1/4` hit `socket.gaierror: [Errno -5] No address associated with hostname` on `stripe.com` before the `90b9619` DNS/SSRF hardening push (`redeploy & live container DNS resolution remain unverified in cloud`)
  - [x] Added `/api/v1/intelligence/{providers,providers/[provider],diagnostics,benchmark,crawler}` REST APIs (enforcing `PROVIDER_DISABLED` when `ENABLE_SCRAPY_CLOUD=false` and `evaluateCrawlJobOutcome` failed-run guards) and activated [`ApiControlCenter.tsx`](./src/components/settings/ApiControlCenter.tsx) inside `/settings` showing the honest `Deferred to Phase 13` Zyte status
  - [x] Hardened [`.gitignore`](./.gitignore), completed workspace secret scan (`0` live credentials exposed across `441` files), and pushed `main` (`d4ba4e3`) & `scrapy-cloud-deploy` (`90b9619`) cleanly to `https://github.com/VedantDevTech/OppSync`
  - [x] Created/updated docs (`MULTI_API_ARCHITECTURE.md`, `API_PROVIDER_SETUP.md`, `PROVIDER_ROUTING.md`, `API_QUOTA_MANAGEMENT.md`, `SCRAPY_CLOUD_SETUP.md`, `CRAWLER_ARCHITECTURE.md`, `PROVIDER_BENCHMARKS.md`, `API_SECURITY.md`, `AI_USAGE_AND_LIMITS.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `PROGRESS.md`, `README.md`, `.env.example`)
- **Verification Results:**
  - `npm.cmd run typecheck`: Passed (`0` errors)
  - `npm.cmd run lint`: Passed (`0` errors, `0` warnings)
  - `npm.cmd test`: Passed (`30` files, `121` unit/UI tests including `multi-api-phase85.test.tsx`)
  - `crawler/.venv/Scripts/python.exe -m unittest discover -s crawler/tests -v`: Passed (`9/9` local crawler security, DNS fallback, SSRF rebinding & robots fail-safe tests; offline stdlib `python`: `6` passed, `3` skipped)
  - `npm.cmd run build`: Passed (`90` routes compiled cleanly)
  - `npm.cmd run test:e2e`: Passed (`17` Playwright E2E tests in `26.8s` including `phase85.spec.ts` and `phase9.spec.ts`)
  - **Final Live 6-Provider & Routing Closure (`verify_phase85_closure.cjs` — temp user cleaned -> `CLEANUP_REMAINING_USERS: 1`, `leaksInBundle: false`):**
    - `Gemini`: `success` (`7521ms`)
    - `Groq` (`openai/gpt-oss-20b`): `success` (`1063ms`)
    - `Tavily`: `success` (`695ms`)
    - `Exa`: `success` (`2129ms`)
    - `Serper`: `success` (`1362ms`)
    - `Firecrawl`: `success` (`1077ms`)
    - `Zyte Scrapy Cloud` (`project_888116`): **Deferred to Phase 13 (`ENABLE_SCRAPY_CLOUD=false`, Not Verified Live)** — diagnostics return `PROVIDER_DISABLED`, `PATCH` returns `409`, `crawler` scheduling returns `400`; live job `888116/1/4` failed earlier with `[Errno -5] No address associated with hostname` prior to `90b9619`.
    - Verified automatic fallbacks & deterministic cost guards in live telemetry: `web_search` (`tavily -> exa`), `structured_ai` (`groq -> gemini`), and `content_extraction` (`http_cheerio` zero-credit extraction before Firecrawl).
- **Pending User Actions & Remaining Blockers Before / After Phase 9:**
  - Keep `ENABLE_SCRAPY_CLOUD=false` until **Phase 13 — Cloud Automation**, then rotate/store `SCRAPY_CLOUD_API_KEY`, redeploy `scrapy-cloud-deploy`, and verify Zyte container DNS compatibility on Project `888116`.
  - Setting optional `YOUTUBE_API_KEY` for Phase 9 enables YouTube Data API v3 endpoints alongside the already-active public Atom/oEmbed fallback.

> **PHASE 12.5 REMINDER:** Revisit Doppler secrets management before Docker integration. Evaluate the free Developer plan or verified GitHub Student Developer Pack entitlement. Introduce Doppler only if it provides meaningful value for multiple services and deployment environments. Keep Doppler optional and preserve environment-variable-based operation without vendor lock-in.

---

## Upcoming Phases
- **Phase 10–12:** Skills/DSA, Career Assets/Portfolio, AI Intelligence Coaches (`Pending`)
- **Phase 12.5:** Docker Containerization & Multi-Worker Deployment (`Scheduled Post-Phase 12, Pre-Phase 13`)
- **Phase 13–14:** Cloud Automation, Security Hardening & Final Deploy (`Pending`)

---

## Post-Phase 9 Functional Audit & Core Reliability Correction (`2026-12-11`)
- **Audit Scope:** Full module-wise review across Phases 1–9 (`Dashboard`, `Important Opportunities`, `Opportunity Tracker`, `Calendar`, `Priority Reminders`, `Daily Tasks`, `Internship Tracker`, `Hackathon Tracker`, `Event Tracker`, `Smart Import`, `Dynamic Source Manager`, `AI Search Agents`, `Social Media Radar`, `YouTube Discovery`, `API Control Center`, `Auth/Onboarding/Settings`).
- **Resolved P0 / P1 Root Causes:**
  - [x] **Firecrawl `/v1/scrape` (`410 ENDPOINT_REMOVED`) -> `/v2/scrape`** ([`firecrawl/index.ts`](./src/lib/intelligence/providers/firecrawl/index.ts))
  - [x] **Groq `400 json_validate_failed` & Gemini `503` double-retry (`69s` hang):** Prioritized `llama-3.3-70b-versatile` / `llama-3.1-8b-instant` with non-strict JSON fallback ([`groq/index.ts`](./src/lib/intelligence/providers/groq/index.ts)) and removed duplicate second Gemini call ([`hybrid-discovery.service.ts`](./src/services/discovery/hybrid-discovery.service.ts))
  - [x] **Shared Preference, Quality & Location Filtering (`relevance-filter.ts`):** Enforced user-saved `preferred_locations`, `preferred_countries`, `preferred_roles`, and excluded generic landing pages, expired listings, and non-technical operations/WHS roles across Internship, Hackathon, Event, and Career Source scans
  - [x] **Amazon Jobs Public Adapter (`amazon_jobs_public`):** Added `normalized_country_code[]` mapping + bounded pagination + word-boundary internship matching ([`adapters.service.ts`](./src/services/discovery/adapters.service.ts)), excluding full-time graduate roles (`University Talent Acquisition` without `intern`); live test verified genuine India `Intern` listings (`10498382 Financial Analyst Intern`, plus `Software Engineering Intern` postings) with `0` duplicates on repeat scan
  - [x] **Official Verification Evidence Guard:** Recognized `OFFICIAL_CAREER_HOSTS` (`amazon.jobs`, `careers.google.com`, `careers.microsoft.com`, etc.) regardless of subsidiary legal entity (`ADCI - Karnataka`) and required positive listing-specific title + application/qualification evidence (rejecting soft-404s, closed/expired notices, and generic landing pages) instead of relying on `HTTP 200` alone ([`verification.service.ts`](./src/services/ai/verification.service.ts))
  - [x] **Phase 9 Social Media Radar:** Enabled autonomous `YouTube Data API v3` (`search.list` with 30-day `publishedAfter`), preference-aware `LinkedIn` & `Instagram` indexed discovery, external official application link lookup, and per-platform transparency reporting persisted in `discovery_results` (`domain_type: "social"`) ([`social-discovery.service.ts`](./src/services/social/social-discovery.service.ts), [`youtube.service.ts`](./src/services/social/youtube.service.ts)) — live test saved `9` candidates with `4` officially verified LinkedIn discoveries (`Thales`, `Adobe`, `Microsoft`, `Texas Instruments WiSE`)
  - [x] **Smart Import Resilience, Query Dedupe & Productivity CRUD Smoke:** Added `executeRoutedStructuredAi` (`Groq -> Gemini`) fallback for all Smart Import paths including `useUrlContext` ([`extraction.service.ts`](./src/services/ai/extraction.service.ts)), deduplicated city tokens in Hackathon/Event queries, and verified live CRUD (`create`/`update`/`delete`) for Opportunities, Tasks, Reminders, and Calendar plus `/api/v1/ai/smart-import` (`201`, `awaiting_review`, `ready_for_review`)
- **Known Remaining Limitations (Scoped for Phase 12 / 13):**
  - Unattended background cron/cloud scheduling and Zyte Scrapy Cloud remain deferred to **Phase 13** (`ENABLE_SCRAPY_CLOUD=false`).
  - Instagram & LinkedIn discovery rely on publicly indexed search snippets (`Serper`/`Tavily`/`Exa`); private/authenticated posts are intentionally inaccessible.
  - Remaining direct Gemini dependencies (`assistant.service.ts`, `document-analysis.service.ts`, `grounding.service.ts`, `hackathon-intelligence.service.ts`, `event-intelligence.service.ts`, `internship.service.ts`, `source-manager.service.ts`, and `youtube.service.ts` multimodal video) are documented for **Phase 12** alignment; routine extraction paths now fall back via Groq.
