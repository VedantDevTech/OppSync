# OppSync — 14-Phase Implementation Roadmap

> **Execution Model:** Sequential phase-by-phase delivery. Every phase requires automated tests, browser visual inspection (where UI exists), and updating `PROGRESS.md` before moving on.  
> **Version:** 1.0 (Phase 1 Baseline)  
> **Last Updated:** 2026-12-05

---

## Phase Overview

| Phase | Title | Primary Outcome |
| :--- | :--- | :--- |
| **Phase 1** | Master Product Spec, Architecture, Design System & Planning | All 10 foundational docs & `.env.example` complete |
| **Phase 2** | Project Setup, Landing Page, Auth, Onboarding, DB Foundation & App Shell | Next.js + Tailwind + shadcn/ui + Supabase migrations + Auth + Landing + 12-module Shell |
| **Phase 3** | Dashboard, Important Opportunities & Opportunity Tracker | Canonical opportunities DB, pipeline statuses, views, real-data Dashboard |
| **Phase 4** | Calendar, Priority Reminders & Daily Task Tracker | Unified FullCalendar, task views + Pomodoro, reminder rules & cloud queue |
| **Phase 5** | Central Gemini Integration, Smart Import & Verification Engine | `@google/genai` service, SSRF checks, URL/file Smart Import, Verification Engine |
| **Phase 6** | Internship Tracker, Dynamic Source Manager & Autonomous Internship Discovery | Shared Dynamic Source Manager + Personalized Internship Discovery & Eligibility |
| **Phase 7** | Hackathon Tracker & Flagship Competition Discovery | Hackathon sources, Location Intelligence, Flagship competitions, participation logs |
| **Phase 8** | Event Tracker & Location-Based Discovery | Event sources, Flagship tech conferences, city/mode filters |
| **Phase 9** | YouTube & Public Social Media Discovery Integrations | YouTube Data API + Gemini video understanding + public social verification |
| **Phase 10** | Skill Tracker, AI Custom Builder, DSA Tracker & Learning Intelligence | Cert prep, custom trackers, dynamic fields, DSA logger, streaks/heatmaps/forecasts |
| **Phase 11** | Career Assets, Certificates, Projects & Professional Portfolio Builder | Assets CRUD, AI cert extraction, role-based public/unlisted `/u/[slug]` portfolios + QR |
| **Phase 12** | AI Intelligence Workspace | Coach, Mentor, Skill Gap, Resume Analyzer, Mistake Analyzer, Schedule Planner, Search Agents |
| **Phase 13** | Production Cloud Automation, Notifications & External Sync | `pg_cron`/Edge workers, Resend, Web Push (VAPID), Telegram Bot, Google Calendar sync |
| **Phase 14** | Security Audit, Performance Optimization, Full E2E & Deployment | RLS & SSRF audit, Lighthouse audit, Playwright full regression, Vercel + Supabase prod deploy |

---

## Detailed Phase Breakdown & Verification Gates

### Phase 1 — Master Specification & Architecture *(Completed)*
- Deliverables: `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `AI_INTEGRATION.md`, `SECURITY.md`, `PROGRESS.md`, `README.md`, `.env.example`.

### Phase 2 — Foundation, Landing Page, Auth, Onboarding & App Shell *(Completed)*
- Initialized Next.js `16.5.0` (App Router, TypeScript strict), Tailwind CSS `v4`, shadcn/ui primitives, Lucide, Framer Motion, Vitest, and Playwright.
- Applied Design System tokens in `src/styles/tokens.css` & `src/app/globals.css` + `Geist`/`Geist Mono` fonts.
- Implemented Supabase initial schema migration (`user_profiles`, `career_profiles`, `user_preferences`, `notification_preferences`, `audit_logs`) + RLS policies (`supabase/migrations/202612050001_phase2_foundation.sql`).
- Built complete 15-part interactive Landing Page (`/`) with strictly labeled sample-data showcases, FAQ, legal pages, and reduced-motion support.
- Implemented Supabase Auth (Google OAuth, Email/Password, verification, reset), middleware protection, skippable 9-step Onboarding (`/onboarding`), and the 12-module App Shell (`/dashboard`, `/important-opportunities`, `/calendar`, `/priority-reminders`, `/daily-tasks`, `/opportunities`, `/internships`, `/hackathons`, `/events`, `/skills`, `/career-assets`, `/ai-intelligence`) + 3 bottom utilities (`/settings`, `/help`, `/profile`) + Command Palette (`Ctrl/Cmd+K`).
- **Verification Gate:** `tsc --noEmit`, `eslint .`, Vitest (`12` tests), `next build`, and Playwright browser tests (`3` E2E specs + screenshots in `docs/screenshots/phase2/`) passed. Live authenticated session E2E remains gated on user Supabase credentials in `.env.local`.

### Phase 3 — Dashboard, Important Opportunities & Opportunity Tracker *(Completed)*
- Migration `202612050002_phase3_opportunities.sql` implementing `opportunity_categories` (18 system defaults + custom categories/subcategories), `opportunities`, `opportunity_sources`, `opportunity_events`, `opportunity_evidence`, `opportunity_bookmarks`, `tags`, `opportunity_tags`, `opportunity_custom_field_definitions`, `opportunity_attachments`, `opportunity_notes`, `opportunity_status_history`, `opportunity_activity`, `applications`, and `dashboard_preferences` with strict per-user RLS and private `opportunity-attachments` storage bucket.
- Implemented canonical services (`opportunity.service.ts`, `category-tag.service.ts`, `bookmark.service.ts`, `attachment.service.ts`, `application.service.ts`, `dashboard.service.ts`) and REST API endpoints under `/api/v1/*`.
- Implemented real-data customizable Dashboard (`/dashboard`), Important Opportunities (`/important-opportunities`), Opportunity Tracker (`/opportunities` with Table, Card, List, Kanban, Timeline views, search, multi-facet filtering, saved presets, bulk actions, CSV/JSON import & formula-safe export), and Opportunity Detail Page (`/opportunities/[id]`).
- **Verification Gate:** `tsc --noEmit`, `eslint .`, Vitest (`8` files, `28` tests), `next build`, and Playwright protected-route/regression tests passed. Live authenticated UI flows and RLS integration await user Supabase `.env.local` credentials.

### Phase 4 — Calendar, Priority Reminders & Daily Task Tracker (`Completed`)
- Created `supabase/migrations/202612050003_phase4_productivity.sql` (24 RLS-protected tables + extended `notification_preferences` + `claim_due_notification_jobs` RPC).
- Implemented `calendar.service.ts`, `reminder.service.ts`, `task.service.ts`, deadline-propagation hooks in `opportunity.service.ts`, and 20 REST endpoints under `/api/v1/calendar/*`, `/api/v1/reminders/*`, `/api/v1/notifications/*`, `/api/v1/tasks/*`.
- Built Smart Calendar (`/calendar`), Priority Reminders (`/priority-reminders`), Daily Task Tracker (`/daily-tasks`), live Dashboard productivity strip, Topbar Notification Center & Quick Create shortcuts, Command Palette productivity search, and Opportunity Detail productivity integration.
- **Verification Gate:** Unit/component tests for RRULE expansion, ICS precision roundtrip, conflict exclusion for date-only deadlines, quiet-hours logic, circular dependency DFS guard, UI renders, Next.js production build, and Playwright route/API authorization checks. Live DB & external channel delivery await user credentials.

### Phase 5 — Central Gemini Integration, Smart Import & Verification Engine (`Completed`)
- Created `supabase/migrations/202612050004_phase5_ai_smart_import.sql` (10 RLS-protected AI tables, extended `opportunities` AI/verification columns, and `claim_due_ai_import_jobs` RPC).
- Built central `@google/genai` server gateway (`src/lib/ai/gemini-client.ts`, `model-config.ts`, `capabilities.ts`, `rate-limiter.ts`, `usage-tracker.ts`, `cache.ts`, `security.ts`, `validation.ts`, `errors.ts`), SSRF/redirect blocker (`src/lib/security/ssrf.ts`), and modular AI services (`url-analysis`, `grounding`, `document-analysis`, `extraction`, `verification`, `personalization`, `scheduling`, `assistant`, `smart-import`).
- Activated `/ai-intelligence` (Smart Import Inbox), `/settings` AI telemetry & preferences panel, universal `SmartImportModal` & `SmartImportReviewPanel`, Dashboard Smart Import launcher & Verification/Eligibility Overview, Important Opportunities & Opportunity Tracker integrations, and Opportunity Detail Context-Aware Assistant.
- **Verification Gate:** Unit & security tests for SSRF blocklist (`file://`, private CIDRs, metadata, redirect/DNS safety), prompt-injection `<untrusted_source>` fencing, model capability registry, concurrency/error redaction, schema validation, multimodal MIME/size limits, deterministic eligibility/skill matching, date-only reminder scheduling, Next.js build, and Playwright auth checks. Live `@google/genai` API & Supabase persistence await user `.env.local` credentials.

### Phase 6 — Internship Tracker, Dynamic Source Manager & Autonomous Discovery (`Completed`)
- Created `supabase/migrations/202612060001_phase6_internships_discovery.sql` (extends `applications`, adds 13 RLS-protected tables across `discovery_*`, `followed_organizations`, `internship_search_preferences`, `application_referrals`, plus `claim_due_discovery_jobs` RPC).
- Implemented `adapters.service.ts`, `source-manager.service.ts`, `autonomous-discovery.service.ts`, `discovery-worker.service.ts`, and `internship.service.ts`, plus 9 REST API endpoints under `/api/v1/internships/*`.
- Built interactive `/internships` workspace (`InternshipTrackerClient.tsx`, `AddCareerSourceModal.tsx`, `CreateSearchAgentModal.tsx`, `InternshipResultDrawer.tsx`), Dashboard summary widget, and Command Palette shortcuts.
- **Verification Gate:** Unit/UI/security tests covering portal adapters, publication gate separation (`verified_open` vs `review_queue`), weighted explainable relevance scoring, SSRF bounds, schema validation, React UI tabs/modals, production `next build`, and Playwright protected-route verification. Live Gemini discovery and unattended background cron scans remain gated on `.env.local` credentials and scheduler activation.

### Phase 7 — Hackathon Tracker & Flagship Competition Discovery (`Completed`)
- Created `supabase/migrations/202612060002_phase7_hackathons_flagships.sql` extending `discovery_jobs` & `followed_organizations` and adding 11 RLS-protected tables (`hackathon_preferences`, `flagship_competitions`, `competition_editions`, `hackathon_problem_statements`, `hackathon_participations`, `hackathon_participation_history`, `hackathon_teams`, `hackathon_team_members`, `hackathon_rounds`, `hackathon_submissions`, `hackathon_ideas`).
- Reused shared `discovery_*` infrastructure with `domain_type = 'hackathon'`, extending `adapters.service.ts` (`devpost_public`, `devfolio_limited_portal`, `unstop_limited_portal`, `hack2skill_portal`, `hackerearth_challenges`, `mlh_events_portal`, `hackerrank_contests`, `extractJsonLdEvents`), `source-manager.service.ts`, and `discovery-worker.service.ts`.
- Implemented `hackathon-discovery.service.ts`, `hackathon-intelligence.service.ts`, `hackathon-workspace.service.ts`, 11 API route files under `/api/v1/hackathons/*`, `/hackathons` workspace UI across all 12 tabs, Dashboard Hackathon widget, and Command Palette shortcuts.
- **Verification Gate:** Unit/UI/security tests covering hackathon platform adapters, Schema.org Event JSON-LD extraction, transparent hackathon relevance scoring, deterministic team skill gap analysis, feasibility assessment, publication gate separation, React UI flows, Next.js build, and Playwright route protection. Live Gemini discovery, DB persistence & scheduled sweeps await `.env.local` credentials and scheduler configuration.

### Phase 8 — Event Tracker & Location-Based Discovery (`Completed`)
- Created `supabase/migrations/202612060003_phase8_events_intelligence.sql` extending shared `discovery_jobs`, `followed_organizations`, `flagship_competitions` (`series_domain='event'`), and `discovery_results.publication_gate`, plus creating 7 RLS-protected Phase 8 tables (`event_preferences`, `event_sessions`, `event_participations`, `event_participation_history`, `event_learning_journals`, `event_resources`, `event_benefits`).
- Extended shared `adapters.service.ts` (Meetup, Luma, Eventbrite, Townscript, GDG, AWS Events, Microsoft Reactor, `parseIcsFeedListings`, `isEventCandidateTitle`), `source-manager.service.ts` (`computeExplainableEventRelevance`), and `discovery-worker.service.ts` without creating a third discovery engine.
- Implemented `event-discovery.service.ts`, `event-intelligence.service.ts`, `event-workspace.service.ts`, 11 REST routes under `/api/v1/events/*`, `/events` UI across all 13 tabs, Dashboard Technology Event widget, and Command Palette shortcuts.
- **Verification Gate:** Unit/UI/security tests covering event adapters, `.ics` parsing, Haversine straight-line distance, Calendar overlap conflict checks, transparent event relevance scoring, location priority query generation, React UI tabs/modals, production `next build`, and Playwright auth guards. Live Gemini event discovery, DB execution & unattended scheduling await `.env.local` credentials and scheduler deployment.

### Phase 9 — YouTube & Public Social Media Discovery Integrations (`Completed`)
- Created `supabase/migrations/202612090001_phase9_social_youtube_discovery.sql` and `supabase/migrations/202612100001_phase9_social_youtube_multiapi.sql` extending shared Phase 6–8 discovery tables and Phase 8.5 provider/quota tables (`youtube` capability & 10,000-unit daily planning definition, `youtube_channels` cache columns, `youtube_videos_processed.analysis_method`, `discovery_results` fee/scam risk columns, and `discovery_jobs.deferred` status).
- Built `src/lib/intelligence/providers/youtube/index.ts`, upgraded `src/services/social/youtube.service.ts` (RSS-first zero-unit Atom polling -> 1-unit batched `videos.list` -> `playlistItems.list` fallback, bounded cached `search.list` with web fallback, captions + multimodal Gemini/Groq router), and upgraded `src/services/social/social-discovery.service.ts` (Phase 8.5 `Serper`/`Tavily`/`Exa` + `Groq`/`Gemini`, fee/scam filtering, cross-platform deduplication, official verification gate).
- Upgraded `SocialDiscoveryWorkspace.tsx` across 9 subsections (`Overview`, `Discover`, `YouTube`, `LinkedIn`, `Instagram`, `Followed Sources`, `Review Queue`, `Discovery History`, `Monitoring Settings`), added Dashboard Social/YouTube summary widget, integrated YouTube quota telemetry in `ApiControlCenter.tsx`, and added `/api/v1/social/youtube/search`.
- **Verification Gate:** Unit/UI/quota/security tests, ESLint, `tsc --noEmit`, `next build`, Playwright unauthenticated & authenticated E2E (`phase9.spec.ts`), and controlled live YouTube/Gemini/multi-API verification.

### Phase 10 — Skill Tracker, AI Custom Builder, DSA Tracker & Learning Intelligence
- Migration for `learning_goals`, `custom_trackers`, `tracker_field_definitions`, `tracker_records`, `learning_modules`, `learning_topics`, `learning_sessions`, `daily_targets`, `coding_problems`, `coding_attempts`, `coding_journals`, `mistake_records`, `assessments`, `revision_schedules`, `learning_resources`.
- Implement Certification Prep, Custom Learning Trackers, Internship Prep plans (with approval gate before calendar/task sync), AI Custom Tracker Builder, DSA Logger (unique vs. repeated attempts), and Learning Intelligence (heatmaps, streaks, spaced repetition, mistake journal, forecasts, workload balancing).
- **Verification Gate:** Dynamic field validation tests, unique DSA count tests, spaced repetition calculation tests, Playwright Skill Tracker & DSA flows.

### Phase 11 — Career Assets & Professional Portfolio Builder
- Migration for `skills`, `certificates`, `projects`, `career_assets`, `portfolio_configs`, `portfolio_visibility`.
- Implement Skills (self-reported vs. demonstrated), Hackathon & Skill Certificates (with Gemini PDF/image extraction + user review), Projects (milestones synced to tasks), and Custom Assets.
- Implement Portfolio Builder (role variants, `/u/[slug]`, private/unlisted/public, revocable token, QR code, downloadable report/resume, privacy-respecting view counter).
- **Verification Gate:** Strict portfolio privacy & RLS tests (confirming private/unselected assets never leak on `/u/[slug]`), Playwright portfolio preview & public route tests.

### Phase 12 — AI Intelligence Workspace (`/ai`) & Context Drawer
- Migration for `ai_conversations`, `ai_messages`, `ai_reports`, `discovery_agents`.
- Implement AI Coach, Skill Gap Analyzer, AI Mentor, Daily Intelligence Report generator, Mistake Analyzer, AI Search Agents, AI Learning Coach, Resume Analyzer, and AI Schedule Planner (with approval gate).
- Wire Context-Aware AI Drawer in the top bar across all modules.
- **Verification Gate:** AI budget/rate-limit tests, prompt-injection tests, Playwright AI Intelligence workspace flows.

- **Architecture Guardrail (Phases 6–12):** Keep all new discovery, social/YouTube, skill/career-asset, and AI services framework-agnostic, stateless, env-driven, and backed by Supabase PostgreSQL queues so they extract cleanly into dedicated Docker containers.

### Phase 12.5 — Docker Containerization & Multi-Worker Deployment (Post-Phase 12, Pre-Phase 13)
> **PHASE 12.5 REMINDER:** Revisit Doppler secrets management before Docker integration. Evaluate the free Developer plan or verified GitHub Student Developer Pack entitlement. Introduce Doppler only if it provides meaningful value for multiple services and deployment environments. Keep Doppler optional and preserve environment-variable-based operation without vendor lock-in.

- Enable `output: "standalone"` in `next.config.ts`, separate `/api/health` (liveness) & `/api/ready` (DB readiness), migrate process-local rate-limiter state (`inFlightByUser`) to PostgreSQL, and require explicit env-configured URLs (`NEXT_PUBLIC_APP_URL`).
- Create production multi-stage `Dockerfile`s + `docker-compose.yml` (dev & prod) isolating: Next.js Web container, AI Discovery Worker container (`internships`, `hackathons`, `events`, `social`), Background Job Worker container (`ai_import_jobs`, source checks), Notification Worker container (`notification_jobs`), and Scheduler service.
- Configure private Docker bridge networking, non-root container users, `HEALTHCHECK`, CPU/memory resource limits, restart policies, `SIGTERM` graceful worker shutdown, structured JSON logging, and portable cloud deployment guides (preserving full Vercel + Supabase dual compatibility without Redis/Kubernetes unless approved).
- **Verification Gate:** Docker Compose multi-container boot, health/readiness probe checks, worker graceful shutdown/recovery tests, zero secrets in image layers (`docker history`).

### Phase 13 — Production Cloud Automation, Notifications & External Integrations
- Migration for `automation_jobs`, `external_integrations`.
- Implement Supabase Edge Functions + `pg_cron` (plus Vercel Cron fallback) for source scans, discovery agents, reminder dispatch, daily reports, and source health checks.
- **Revisit & Complete Deferred Zyte Scrapy Cloud Integration:** Re-verify cloud container outbound DNS compatibility (`888116/1/4` previously failed with `socket.gaierror: [Errno -5] No address associated with hostname` on `stripe.com` before `90b9619` async Twisted DNS + `AF_INET` fallback + `RobotsFailSafeMiddleware` were pushed), re-enable `ENABLE_SCRAPY_CLOUD=true` once live cloud DNS & rotated credentials are verified, and test controlled `career_spider` / `hackathon_spider` / `event_spider` runs.
- Integrate Resend Email, Web Push (VAPID + Service Worker), Telegram Bot API webhook/verification, Google Calendar OAuth sync, and Account Export/Deletion APIs.
- **Verification Gate:** Queue idempotency & retry backoff tests, notification delivery log tests, Google Calendar token encryption tests, and live Zyte Scrapy Cloud crawl verification.

### Phase 14 — Hardening, Security Audit, Performance Optimization & Deployment
- Comprehensive security audit (RLS coverage across every table, SSRF, CSP headers, signed URLs, secret scan).
- Performance optimization (bundle analysis, dynamic imports, DB query plans/indexes, caching) + real Lighthouse audit.
- Full Playwright E2E + responsive visual suite across desktop, tablet, and mobile.
- Production deployment configuration for Vercel + Supabase + GitHub Actions CI/CD.
- **Verification Gate:** Zero failing tests, passing security suite, verified production build & deployment checklist.

---

## Post-Phase 9 Audit Notes & Phase 12 Direct-Gemini Refactoring Backlog
- **Completed Pre-Phase 10 Reliability Fixes (`2026-12-11`):**
  - Firecrawl `/v2/scrape`, Groq `json_validate_failed` fallback, shared `relevance-filter.ts`, `amazon_jobs_public` country/pagination/word-boundary adapter, positive listing-specific `HTTP 200` verification (soft-404/closed/generic rejection), Hackathon/Event `searchContext` & city-token deduplication, autonomous YouTube/LinkedIn/Instagram social discovery, and Smart Import `executeRoutedStructuredAi` fallback.
- **Documented Direct Gemini Dependencies for Phase 12:**
  - `src/services/ai/assistant.service.ts`
  - `src/services/ai/document-analysis.service.ts` (multimodal/document analysis)
  - `src/services/ai/grounding.service.ts` (explicit Google Search Grounding)
  - `src/services/hackathons/hackathon-intelligence.service.ts` & `src/services/events/event-intelligence.service.ts` (prep/timeline helpers)
  - `src/services/internships/internship.service.ts` & `src/services/discovery/source-manager.service.ts` (NL config & resume helpers)
  - `src/services/social/youtube.service.ts` (multimodal YouTube `fileData` analysis)
