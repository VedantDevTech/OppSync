# OppSync — System Architecture

> **Version:** 1.0 (Phase 1 Baseline)  
> **Last Updated:** 2026-12-05

---

## 1. Architectural Overview

OppSync uses a **modular monolith on Next.js (App Router)** paired with **Supabase (PostgreSQL, Auth, Storage, Edge Functions, Cron)** and a **centralized server-side Gemini AI service (`@google/genai`)**. This balances rapid iteration, strict TypeScript end-to-end safety, zero-trust database isolation via PostgreSQL Row Level Security (RLS), and clean service boundaries that can scale horizontally without premature microservice overhead.

```mermaid
flowchart TB
    subgraph Client["Client Layer (Browser / PWA)"]
        UI["Next.js App Router Pages & React 19 UI"]
        TQ["TanStack Query Cache"]
        SW["PWA Service Worker (Web Push & Offline Queue)"]
    end

    subgraph NextServer["Next.js Server Layer (Vercel)"]
        MW["Auth & Security Middleware"]
        RSC["Server Components (SSR)"]
        API["Route Handlers (/api/v1/*)"]
        SVC["Domain Services (src/services/*)"]
        AI["Central Gemini Service (@google/genai)"]
        SEC["SSRF / Input / Zod Validators"]
    end

    subgraph DataCloud["Supabase Cloud Infrastructure"]
        AUTH["Supabase Auth (Google OAuth + Email)"]
        PG[("PostgreSQL + RLS + pg_cron")]
        QUEUE[("Persistent Job Queue (automation_jobs)")]
        STORE["Supabase Private & Portfolio Storage"]
        EDGE["Supabase Edge Functions (Workers)"]
    end

    subgraph External["External APIs & Providers"]
        GEMINI["Google Gemini API"]
        YT["YouTube Data API v3"]
        GCAL["Google Calendar API"]
        RESEND["Resend Email API"]
        TG["Telegram Bot API"]
        PUSH["Web Push (VAPID)"]
    end

    UI --> TQ
    UI --> RSC
    TQ --> API
    SW --> PUSH
    MW --> AUTH
    API --> SEC --> SVC
    SVC --> AI --> GEMINI
    SVC --> PG
    SVC --> STORE
    PG --> QUEUE
    PG --> EDGE
    EDGE --> AI
    EDGE --> YT
    EDGE --> GCAL
    EDGE --> RESEND
    EDGE --> TG
    EDGE --> PUSH
```

---

## 2. Technology Stack & Environment Notes

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router) + React + TypeScript (`strict: true`) | Unified SSR/RSC + Route Handlers, optimal Vercel deployment, strong SEO for landing & public portfolios |
| **Styling & UI** | Tailwind CSS + shadcn/ui + Lucide React + Framer Motion | Tokenized enterprise light design system, accessible Radix primitives, reduced-motion aware animations |
| **Data & Forms** | React Hook Form + Zod + TanStack Table + TanStack Query | End-to-end schema validation shared between client forms, API handlers, and Gemini JSON outputs |
| **Visualization** | Recharts + FullCalendar (`@fullcalendar/*`) | Interactive analytics and full Day/Week/Month/Year/Agenda/Timeline calendar views |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Storage, RLS, Migrations) | Zero-trust user isolation at SQL layer, built-in Google OAuth + email auth, signed file URLs |
| **AI Engine** | `@google/genai` (server-only) | Official SDK supporting `googleSearch` grounding, `urlContext`, `responseJsonSchema`, multimodal PDF/image, and YouTube understanding |
| **Automation** | Supabase `pg_cron` + Edge Functions / Vercel Cron + SQL Job Queue | Persistent background execution decoupled from browser lifecycle |
| **Notifications** | Resend, Web Push (VAPID), Telegram Bot API, Google Calendar API | Multi-channel cloud reminders with delivery logs and retries |
| **Testing** | Vitest + Testing Library + Playwright | Unit, API, RLS, AI validation, and real-browser visual/E2E verification |

> **Local Windows Tooling Note:** On the current Windows development environment (`node v24.22.3`, `git 2.56.1`), PowerShell execution policy blocks `npm.ps1`. Use `npm.cmd` (or `pnpm.cmd`) for CLI scripts in Phase 2+.

---

## 3. Proposed Project Folder Structure

```text
OppSync/
├── .github/
│   └── workflows/
│       ├── ci.yml                     # Typecheck, lint, unit tests, build
│       └── e2e.yml                    # Playwright visual & E2E suite
├── public/
│   ├── manifest.webmanifest           # PWA install manifest
│   ├── sw.js                          # Service worker for Web Push & offline cache
│   └── icons/                         # OppSync brand & PWA icons
├── supabase/
│   ├── config.toml
│   ├── migrations/                    # Sequential SQL migrations + RLS policies
│   ├── seed.sql                       # Opportunity categories & system defaults (no fake user data)
│   └── functions/                     # Supabase Edge Functions for background workers
│       ├── job-dispatcher/            # Polls/processes automation_jobs
│       ├── discovery-worker/          # Runs source scans & AI search agents
│       ├── reminder-worker/           # Dispatches due notification_jobs
│       └── digest-worker/             # Generates Daily Intelligence Reports
├── src/
│   ├── app/
│   │   ├── (marketing)/               # Public SaaS landing & legal pages
│   │   │   ├── page.tsx               # / (Landing page)
│   │   │   ├── privacy/page.tsx       # /privacy
│   │   │   ├── terms/page.tsx         # /terms
│   │   │   └── contact/page.tsx       # /contact
│   │   ├── (auth)/                    # Auth routes
│   │   │   ├── sign-in/page.tsx
│   │   │   ├── sign-up/page.tsx
│   │   │   ├── forgot-password/page.tsx
│   │   │   ├── reset-password/page.tsx
│   │   │   ├── onboarding/page.tsx
│   │   │   └── auth/callback/route.ts
│   │   ├── (onboarding)/
│   │   │   └── onboarding/page.tsx
│   │   ├── (workspace)/               # Authenticated workspace shell (12 sidebar modules + 3 utilities)
│   │   │   ├── layout.tsx             # Sidebar, Topbar, Command Palette
│   │   │   ├── dashboard/page.tsx     # Module 1: Dashboard
│   │   │   ├── important-opportunities/page.tsx  # Module 2: Important Opportunities
│   │   │   ├── calendar/page.tsx      # Module 3: Calendar
│   │   │   ├── priority-reminders/page.tsx       # Module 4: Priority Reminders
│   │   │   ├── daily-tasks/page.tsx   # Module 5: Daily Task Tracker
│   │   │   ├── opportunities/
│   │   │   │   ├── page.tsx         # Module 6: Opportunity Tracker (Table/Card/List/Kanban/Timeline)
│   │   │   │   └── [id]/page.tsx    # Canonical Opportunity Detail Page
│   │   │   ├── internships/page.tsx   # Module 7: Internship Tracker
│   │   │   ├── hackathons/page.tsx    # Module 8: Hackathon Tracker
│   │   │   ├── events/page.tsx        # Module 9: Event Tracker
│   │   │   ├── skills/page.tsx        # Module 10: Skill Tracker
│   │   │   ├── career-assets/page.tsx # Module 11: Career Assets & Portfolio
│   │   │   ├── ai-intelligence/page.tsx # Module 12: AI Intelligence
│   │   │   ├── settings/page.tsx      # Utility: Settings
│   │   │   ├── help/page.tsx          # Utility: Help & Documentation
│   │   │   └── profile/page.tsx       # Utility: My Profile
│   │   ├── u/[slug]/page.tsx          # Public / Unlisted Recruiter Portfolio view
│   │   ├── api/
│   │   │   ├── health/route.ts
│   │   │   ├── cron/tick/route.ts     # Secured internal/Vercel cron trigger
│   │   │   └── v1/                    # Versioned authenticated API routes
│   │   │       ├── account/           # Export & deletion
│   │   │       ├── ai/                # Smart Import, Coach, Resume, Planner, Agents
│   │   │       ├── assets/            # Skills, Certs, Projects, Custom Assets, Portfolios
│   │   │       ├── calendar/          # Events, ICS, Google Calendar OAuth/Sync
│   │   │       ├── dashboard/         # Aggregated metrics & widget layout
│   │   │       ├── discovery/         # Autonomous & social discovery triggers
│   │   │       ├── notifications/     # Push subscriptions, Telegram verify, test send
│   │   │       ├── opportunities/     # Canonical CRUD, bookmarks, applications, dedupe
│   │   │       ├── reminders/         # Reminder rules & snooze
│   │   │       ├── skills/            # Trackers, modules, topics, DSA, mistakes
│   │   │       ├── sources/           # Shared Dynamic Source Manager
│   │   │       └── tasks/             # Tasks, subtasks, focus sessions
│   │   ├── layout.tsx                 # Root fonts, metadata, providers
│   │   └── globals.css                # Design tokens & Tailwind theme
│   ├── components/
│   │   ├── ui/                        # shadcn/ui primitives & OppSync base components
│   │   ├── layout/                    # AppSidebar, TopNav, CommandPalette, Breadcrumbs
│   │   ├── marketing/                 # Landing sections & labeled sample-data demos
│   │   ├── opportunities/             # Cards, tables, Kanban, SmartImportModal, VerificationBadge
│   │   ├── sources/                   # Shared SourceManagerPanel, SourceHealthDrawer
│   │   ├── calendar/                  # UnifiedCalendar, EventModal, ConflictBanner
│   │   ├── tasks/                     # TaskViews, PomodoroTimer, SubtaskChecklist
│   │   ├── skills/                    # AIBuilderModal, DynamicFieldRenderer, DSALogger, Heatmap
│   │   ├── assets/                    # CertExtractorModal, ProjectEditor, PortfolioRenderer
│   │   └── ai/                        # ContextAIDrawer, ReportViewer, AgentConfigModal
│   ├── lib/
│   │   ├── supabase/                  # client.ts, server.ts, admin.ts, middleware.ts
│   │   ├── gemini/                    # client.ts, models.ts, schemas.ts, prompts.ts, guardrails.ts
│   │   ├── security/                  # ssrf.ts, rate-limit.ts, sanitize.ts, audit.ts
│   │   ├── validators/                # Zod schemas shared across forms & APIs
│   │   ├── utils/                     # Dates/timezones, formatting, deduplication keys
│   │   └── constants/                 # Navigation config, sample landing data, enums
│   └── services/                      # Pure server-side business logic (no UI imports)
│       ├── opportunity.service.ts
│       ├── verification.service.ts
│       ├── source-manager.service.ts
│       ├── discovery.service.ts
│       ├── social-youtube.service.ts
│       ├── calendar.service.ts
│       ├── reminder.service.ts
│       ├── notification.service.ts
│       ├── task.service.ts
│       ├── skill-tracker.service.ts
│       ├── dsa.service.ts
│       ├── asset.service.ts
│       ├── portfolio.service.ts
│       ├── ai-coach.service.ts
│       └── account.service.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── security/                      # RLS, SSRF, prompt-injection, portfolio privacy tests
│   └── e2e/                           # Playwright specs
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 4. Module Boundaries & Separation of Concerns

1. **UI Layer (`src/app`, `src/components`)**: Never imports `@google/genai`, Supabase service-role clients, or external API secrets. Communicates via Server Components (reads) and `/api/v1/*` Route Handlers (mutations & AI actions).
2. **API Route Handlers (`src/app/api/v1/*`)**: Authenticate user via `supabase.auth.getUser()`, enforce rate limits, validate request payloads with Zod, invoke `src/services/*`, and return typed JSON envelopes (`{ data, error, meta }`).
3. **Domain Services (`src/services/*`)**: Own business rules, transactions, canonical record deduplication, verification gates, and audit logging.
4. **Central AI Layer (`src/lib/gemini/*`)**: Single gateway to `@google/genai`. Enforces model capability checks, token/call budgets, timeouts, retries, caching, prompt-injection framing, and Zod output parsing.
5. **Security Utilities (`src/lib/security/*`)**: Enforces SSRF URL validation prior to any fetch or `urlContext` analysis, sanitizes untrusted text, and manages signed storage URLs.

---

## 5. Canonical Data Flows

### 5.1 Opportunity Discovery -> Verification -> User Workspace
1. **Trigger:** Scheduled `discovery-worker` or user manual scan / Smart Import URL.
2. **SSRF & Policy Check:** URL validated against scheme allowlist & private CIDR blocklist.
3. **Extraction (Untrusted Stage):** Gemini (`googleSearch` / `urlContext` / multimodal) or official API/RSS extracts candidate opportunity JSON via Zod schema.
4. **Verification Gate (`verification.service.ts`):**
   - Verifies official domain/organization match, active registration link, edition year, dates, and conflict/suspicious link heuristics.
   - Assigns `verification_status` (`officially_verified`, `partially_verified`, `unverified`, `upcoming_announcement`, `closed`, `suspicious`) + `verification_evidence`.
   - Computes canonical fingerprint (`normalized_title + normalized_org + edition/deadline`) to prevent duplicates.
5. **Persistence:** Upserts canonical `opportunities` record + `user_opportunity_states` (bookmarks, priority, status) without duplicating records across *Important Opportunities*, *Opportunity Tracker*, *Internship Tracker*, *Hackathon Tracker*, or *Event Tracker*.
6. **Projection:** Approved deadlines project onto `calendar_events` and schedule `reminders` -> `notification_jobs`.

### 5.2 Shared Dynamic Source Manager Flow
- One `source-manager.service.ts` serves `internships`, `hackathons`, and `events` scoped by `source_configs.domain_type`.
- Adding a source executes: URL/SSRF validation -> Gemini structural analysis -> Zod-validated JSON `scraping_strategy` -> dry-run test scan -> verification check -> save `source_configs` + `source_config_versions` -> register recurring schedule.
- Health degradation triggers Gemini repair recommendation -> stored as candidate config -> verified via test scan before replacing active config; previous versions remain rollback-ready.

### 5.3 Cloud Automation & Persistent Queue
- **Job Table (`automation_jobs`)** stores `job_type`, `idempotency_key`, `payload`, `status` (`queued`, `running`, `completed`, `failed`, `dead_letter`), `attempts`, `max_attempts`, `next_run_at`, and `locked_at`.
- **Execution:** `pg_cron` triggers `job-dispatcher` Edge Function every minute (plus `/api/cron/tick` fallback). Workers claim due jobs atomically via SQL `FOR UPDATE SKIP LOCKED`, execute with per-user usage budgets, and record exponential backoff (`2^attempt * 60s`) on transient failures.
- **Deadline Change Sync:** Updating an opportunity's deadline triggers transactional recalculation of pending `notification_jobs` (canceling obsolete reminders and inserting updated offsets without duplicates) and idempotent `calendar_events` updates keyed by `(user_id, source_key)`.
- **Phase 4 Runtime Status:** FullCalendar v6 UI, RRULE expansion (`rrule`), `.ics` import/export, conflict detection, Reminder & Notification Job Queue (`claim_due_notification_jobs` RPC), and Daily Tasks / Targets / Timestamp Focus Timer are implemented; live DB/Cron triggers await user `.env.local` & migration application.
- **Phase 5–8+ Hybrid AI Infrastructure Status:** Centralized `@google/genai` server gateway (`src/lib/ai/gemini-client.ts`) and hybrid quota-aware router (`src/lib/ai/quota-manager.ts`), SSRF/redirect defense (`src/lib/security/ssrf.ts`), prompt-injection XML boundary fencing (`src/lib/ai/security.ts`), active free-tier model registry (`gemini-3.5-flash-lite` primary 500 RPD, `gemini-3.1-flash-lite` secondary 500 RPD, `gemini-4-hydrogen` / `gemini-3.8-flash` reasoning 20 RPD, `gemini-2.5-flash-lite` search candidate 20 RPD; zero-quota `gemini-4-neon`/`carbon`/`argon` blocked), two-stage Discovery/Analysis separation (`src/services/discovery/hybrid-discovery.service.ts`), SHA-256 unchanged source scan skipping (`last_content_fingerprint`), multi-stage Smart Import (`smart-import.service.ts`), field-level verification (`verification.service.ts`), deterministic eligibility/skill matching (`personalization.service.ts`), and Settings Diagnostics (`/api/v1/ai/diagnostics`, `/settings`) are active across `/ai-intelligence`, `/dashboard`, `/important-opportunities`, `/opportunities`, `/opportunities/[id]`, `/internships`, `/hackathons`, `/events`, and `/settings`.

---

## 7. Docker Compatibility Architecture & Phase 1–5 Readiness Audit

### 7.1 Mandatory Design Constraints (All Future Development)
- **Logical Process Separation:** Keep Next.js HTTP/RSC handling separate from autonomous discovery workers (`internships`, `hackathons`, `events`, `social/YouTube`), background AI jobs (`ai_import_jobs`), and notification scheduling (`notification_jobs`). Domain services under `src/services/*` must remain framework-agnostic (accepting a `SupabaseClient` + structured options rather than reading browser/Next HTTP cookies directly) so standalone worker containers can execute them seamlessly.
- **Stateless Compute & Zero Local Disk State:** Store all structured state and job queues in **Supabase PostgreSQL** and all binary assets in **Supabase Storage**.
- **Environment-Driven Networking:** All service addresses, ports, public base URLs, and timeouts must be injected via environment variables. Support both **Vercel** and **containerized multi-service Docker** topologies without code forks or premature Redis/Kubernetes dependencies.
- **Resilient Queue Execution:** Persistent database queues must support `FOR UPDATE SKIP LOCKED` atomic claiming, lease expiry recovery, bounded retries, deterministic `idempotency_key`, and clean `SIGTERM`/`SIGINT` shutdown hooks.

### 7.2 Phase 1–5 Compatibility Audit & Deferred Changes (Phase 12.5)
> **Non-Refactoring Rule:** Docker compatibility is strictly a forward-looking architectural guideline through Phase 12. Existing Phase 1–5 code will **not** be refactored, rebuilt, or restructured solely for containerization ahead of schedule; all nonessential container adjustments remain deferred until **Phase 12.5**.

Inspection of existing Phase 1–5 source files found strong alignment (zero `node:fs` storage calls; existing atomic PostgreSQL queues in `202612050003` & `202612050004`; zero leaked secrets) alongside 5 specific adjustments deferred to **Phase 12.5**:
1. **`next.config.ts` Standalone Build & Linux Turbopack Flag:** Add `output: "standalone"` for slim multi-stage production containers and gate `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` so Linux Docker builds remain unaffected by Windows Node 24 workarounds.
2. **In-Memory Rate Limiter (`src/lib/ai/rate-limiter.ts`):** `inFlightByUser` and `windowTimestampsByUser` currently use process-local `Map`s. Multi-container deployments must move concurrency/rate checks to PostgreSQL atomic queries or `ai_import_jobs` active-lease counts.
3. **Health & Readiness Endpoints (`src/app/api/health/route.ts`):** Currently returns static `{ status: "ok", phase: 2, supabaseConfigured }`. Upgrade into lightweight liveness (`/api/health`) and live Supabase + worker connectivity readiness (`/api/ready`) endpoints.
4. **App URL Fallback (`src/lib/env.ts`):** `getAppUrl()` currently defaults to `"http://localhost:3000"`. Containerized production builds must require explicit `NEXT_PUBLIC_APP_URL` / container host-port configuration (`HOSTNAME=0.0.0.0`, `PORT=3000`).
5. **Dedicated Worker Entrypoints:** `smart-import.service.ts` and `dispatchDueInAppNotificationsForUser` currently run within HTTP request handlers. Future worker containers will poll `claim_due_ai_import_jobs` and `claim_due_notification_jobs` independently with graceful shutdown.

---

## 6. Routing & Access Control Matrix

| Route Group | Auth Requirement | Rendering | Notes |
| :--- | :--- | :--- | :--- |
| `/`, `/privacy`, `/terms`, `/contact` | Public | SSG / SSR | Zero private user queries; sample data explicitly labeled |
| `/u/[slug]` | Public (if `public`) or Token (if `unlisted`) | Dynamic SSR | Strict server-side projection of only explicitly published assets |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` | Public (redirect to `/dashboard` if signed in) | SSR/CSR | Supabase Auth flows |
| `/onboarding` | Authenticated | CSR + SSR | Skippable; writes `user_profiles` & `user_preferences` |
| `/dashboard`, `/important-opportunities`, `/calendar`, `/priority-reminders`, `/daily-tasks`, `/opportunities`, `/internships`, `/hackathons`, `/events`, `/skills`, `/career-assets`, `/ai-intelligence`, `/settings`, `/help`, `/profile` | Authenticated | SSR shell + Client interactive workspace | Protected by Next.js middleware + Supabase RLS |
| `/api/v1/*` | Authenticated (except `/api/health`, `/api/cron/tick` with HMAC/Bearer secret) | Route Handlers | Zod validated, rate-limited |

---

## Phase 6 Discovery & Worker Modularization
- **Stateless Discovery Services:** `src/services/discovery/adapters.service.ts`, `source-manager.service.ts`, `autonomous-discovery.service.ts`, and `discovery-worker.service.ts` encapsulate portal probing, baseline/incremental scans, Gemini Search Grounding, and `FOR UPDATE SKIP LOCKED` job claiming without local filesystem persistence.
- **Canonical Synchronization:** `src/services/internships/internship.service.ts` promotes verified discoveries idempotently into `public.opportunities` and links directly into Calendar, Tasks, Reminders, Dashboard widgets, and `CommandPalette`.
- **Phase 7 Shared Extension:** `src/services/hackathons/*` (`hackathon-discovery.service.ts`, `hackathon-intelligence.service.ts`, `hackathon-workspace.service.ts`) reuses Phase 6 `discovery_*` tables (`domain_type = 'hackathon'`), `adapters.service.ts` (extended with `extractJsonLdEvents` + Devpost/Devfolio/Unstop/Hack2skill/MLH/HackerRank detection), `source-manager.service.ts` (`computeExplainableHackathonRelevance` & deadline change propagation), and `discovery-worker.service.ts`.
- **Phase 8 Shared Extension:** `src/services/events/*` (`event-discovery.service.ts`, `event-intelligence.service.ts`, `event-workspace.service.ts`) reuses Phases 6–7 `discovery_*` (`domain_type = 'event'`), `followed_organizations` (communities), and `flagship_competitions` (`series_domain = 'event'`), adding Meetup/Luma/Eventbrite/Townscript/GDG/AWS/Microsoft/`.ics` adapters, Haversine straight-line distance when coordinates exist, Calendar conflict integration, Agenda planning, and Attendance/Journal/Benefit tracking.
- **Phase 9 Shared Extension:** `src/services/social/*` (`youtube.service.ts`, `social-discovery.service.ts`) reuses shared `discovery_sources`, `discovery_results` (`domain_type = 'social'`), and `discovery_jobs`, adding YouTube Data API v3 / public Atom XML + oEmbed metadata pre-filtering, video-capable hybrid Gemini routing (`videoInput`), ethical LinkedIn/Instagram/Telegram adapters, mandatory official cross-verification, and the reusable `SocialDiscoveryWorkspace.tsx` component inside `/internships`, `/hackathons`, `/events`, and `/ai-intelligence`.
- **Phase 8.5 Multi-API Intelligence Extension:** `src/lib/intelligence/*` (`providers/{gemini,groq,tavily,exa,serper,firecrawl,scrapy-cloud}`, `routing/router.service.ts`, `quotas/universal-quota.ts`, `caching/multi-cache.ts`, `configuration/env-config.ts`, `security/normalize-error.ts`), `src/services/extraction/cheerio-extractor.ts`, `src/services/intelligence/control-center.service.ts`, `/api/v1/intelligence/*`, `ApiControlCenter.tsx`, and the isolated `crawler/` Python Scrapy project (`888116`) power capability-based search/extraction/AI routing across P0 Internship, Hackathon, and Event trackers while preserving Gemini for multimodal & reasoning workloads.

---

## 8. Live Supabase Connection Status (`zskhlwgtiojufuxypqqd`)
- **Connected Project:** OppSync (`zskhlwgtiojufuxypqqd`, Region: Tokyo `ap-northeast-1`, Free Plan) configured via `.env.local` and linked through `supabase` CLI (`v3.5.0`) + [supabase/config.jsonc](./supabase/config.jsonc).
- **Schema Synchronization:** Migrations `202612050001` through `202612090002` (`103` live `public` tables, private `avatars` & `opportunity-attachments` buckets, and `service_role`-only worker RPC grants) are live. See [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md).
