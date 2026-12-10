# OppSync — Autonomous AI Career & Productivity OS

**Discover. Organize. Learn. Achieve. Showcase.**

OppSync is a production-oriented SaaS operating system that helps students, software engineers, and professionals discover verified career opportunities, orchestrate deadlines and daily tasks, master technical skills and DSA, curate verifiable career assets, and publish role-tailored recruiter portfolios—powered by Google Gemini AI (`@google/genai`) and Supabase.

---

## Project Documentation (Source of Truth)

| Document | Purpose |
| :--- | :--- |
| [PROJECT_SPEC.md](./PROJECT_SPEC.md) | Complete product requirements, guardrails, landing page spec, and all 12 workspace modules |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Next.js App Router + Supabase + Edge worker system design, folder structure, and data flows |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | Light-first enterprise color tokens, typography, layout shell, components, and accessibility |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Normalized PostgreSQL schema, ER diagram, indexes, RLS policies, and storage buckets |
| [AI_INTEGRATION.md](./AI_INTEGRATION.md) | Central `@google/genai` service, verified model tiers, grounding, URL context, and prompt defense |
| [SECURITY.md](./SECURITY.md) | Zero-trust RLS, SSRF/redirect defense, file upload security, portfolio privacy, and data export/deletion |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | 14-phase execution plan with verification & testing gates |
| [SETUP.md](./SETUP.md) | Beginner-friendly Supabase, OAuth, and local setup guide |
| [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) | Live Supabase project `zskhlwgtiojufuxypqqd` CLI, migration `202612050001`–`202612060004`, and Auth status guide |
| [PROGRESS.md](./PROGRESS.md) | Live phase-by-phase completion log |
| [CALENDAR_ARCHITECTURE.md](./CALENDAR_ARCHITECTURE.md) | Unified Smart Calendar schema, RRULE expansion, date-only fidelity & ICS sync |
| [NOTIFICATION_ENGINE.md](./NOTIFICATION_ENGINE.md) | Persistent `notification_jobs` queue, quiet hours, offsets & channel readiness |
| [PRODUCTIVITY_SYSTEM.md](./PRODUCTIVITY_SYSTEM.md) | Daily Task Tracker, DAG dependencies, Pomodoro timer & real analytics |
| [GEMINI_SETUP.md](./GEMINI_SETUP.md) | Server-side Gemini API key setup, active model tiers, and safety configuration |
| [SMART_IMPORT_ARCHITECTURE.md](./SMART_IMPORT_ARCHITECTURE.md) | 10-stage Smart Import workflow across URLs, text, images, and PDFs |
| [OPPORTUNITY_VERIFICATION.md](./OPPORTUNITY_VERIFICATION.md) | Verification statuses, field-level evidence, conflict preservation, and source snapshots |
| [AI_USAGE_AND_LIMITS.md](./AI_USAGE_AND_LIMITS.md) | Real AI usage telemetry, rate/concurrency limits, caching, and privacy controls |
| [INTERNSHIP_TRACKER.md](./INTERNSHIP_TRACKER.md) | Phase 6 Internship Tracker workspace, subsections, and canonical integrations |
| [DYNAMIC_SOURCE_MANAGER.md](./DYNAMIC_SOURCE_MANAGER.md) | Runtime dynamic career source configuration, versioning, health, and rollback |
| [SOURCE_ADAPTER_ARCHITECTURE.md](./SOURCE_ADAPTER_ARCHITECTURE.md) | Bounded Greenhouse, Lever, RSS, JSON-LD, university, and limited-ATS adapters |
| [AI_DISCOVERY_ENGINE.md](./AI_DISCOVERY_ENGINE.md) | Gemini Search Grounding discovery pipeline and weighted relevance scoring |
| [AI_SEARCH_AGENTS.md](./AI_SEARCH_AGENTS.md) | Natural-language recurring AI Search Agents and lifecycle controls |
| [DISCOVERY_WORKER.md](./DISCOVERY_WORKER.md) | Persistent PostgreSQL `discovery_jobs` queue and Phase 12.5 Docker worker readiness |
| [INTERNSHIP_VERIFICATION.md](./INTERNSHIP_VERIFICATION.md) | Strict publication gate, zero-fabrication dates, and review queue rules |
| [HACKATHON_TRACKER.md](./HACKATHON_TRACKER.md) | Phase 7 Hackathon Tracker workspace across 12 subsections and shared discovery engine |
| [FLAGSHIP_COMPETITION_MONITORING.md](./FLAGSHIP_COMPETITION_MONITORING.md) | Flagship competition watchlists and independent annual edition tracking (`2026–2028`) |
| [HACKATHON_SOURCE_ADAPTERS.md](./HACKATHON_SOURCE_ADAPTERS.md) | Adapters & honest limitations across Devpost, Devfolio, Unstop, Hack2skill, MLH & IIT/NIT sites |
| [HACKATHON_VERIFICATION.md](./HACKATHON_VERIFICATION.md) | Hackathon verification gate, team vs. individual eligibility, and deadline sync |
| [HACKATHON_PREPARATION_WORKSPACE.md](./HACKATHON_PREPARATION_WORKSPACE.md) | Problem Statement Analyzer, AI Ideation Assistant, and approval-gated prep plans |
| [HACKATHON_PARTICIPATION_TRACKER.md](./HACKATHON_PARTICIPATION_TRACKER.md) | 20-stage participation tracking, deterministic team skill gap, rounds, and submissions |
| [EVENT_TRACKER.md](./EVENT_TRACKER.md) | Phase 8 Event Tracker workspace across 13 subsections and location priorities |
| [EVENT_SOURCE_ADAPTERS.md](./EVENT_SOURCE_ADAPTERS.md) | Adapters & limitations across Meetup, Luma, Eventbrite, Townscript, GDG, AWS, Microsoft & `.ics` |
| [LOCATION_BASED_DISCOVERY.md](./LOCATION_BASED_DISCOVERY.md) | Configurable Priority 1–4 cities and non-fabricated Haversine distance calculation |
| [FLAGSHIP_EVENT_MONITORING.md](./FLAGSHIP_EVENT_MONITORING.md) | Recurring conference series monitoring reusing `flagship_competitions` (`series_domain='event'`) |
| [EVENT_VERIFICATION.md](./EVENT_VERIFICATION.md) | Event gates (`verified_open`, `approval_required`, `waitlist`, `review_queue`) & integrity rules |
| [EVENT_AGENDA_AND_PREPARATION.md](./EVENT_AGENDA_AND_PREPARATION.md) | Session agenda selection, AI agenda planner, calendar conflict check & prep assistants |
| [EVENT_ATTENDANCE_TRACKER.md](./EVENT_ATTENDANCE_TRACKER.md) | Attendance stages, private ticket refs, learning journals, resources & voucher tracking |
| [YOUTUBE_SOCIAL_DISCOVERY.md](./YOUTUBE_SOCIAL_DISCOVERY.md) | Phase 9 YouTube metadata pre-filtering, multimodal roundups, ethical social adapters & official cross-verification |
| [MULTI_API_ARCHITECTURE.md](./MULTI_API_ARCHITECTURE.md) | Phase 8.5 normalized multi-provider architecture (`Gemini`, `Groq`, `Tavily`, `Exa`, `Serper`, `Firecrawl`, `Scrapy Cloud`) |
| [API_PROVIDER_SETUP.md](./API_PROVIDER_SETUP.md) | Server-side provider configuration, billing guardrails & key rotation setup |
| [PROVIDER_ROUTING.md](./PROVIDER_ROUTING.md) | Capability-based routing matrix & automatic fallback sequence |
| [API_QUOTA_MANAGEMENT.md](./API_QUOTA_MANAGEMENT.md) | Universal quota thresholds (`70%`/`85%`/`95%`/`100%`), search allocations & caching |
| [SCRAPY_CLOUD_SETUP.md](./SCRAPY_CLOUD_SETUP.md) | Zyte Scrapy Cloud Project `888116` setup, key rotation & `shub` deployment workflow |
| [CRAWLER_ARCHITECTURE.md](./CRAWLER_ARCHITECTURE.md) | Dynamic Python Scrapy spiders, SSRF middleware & PostgreSQL sync pipeline |
| [PROVIDER_BENCHMARKS.md](./PROVIDER_BENCHMARKS.md) | Measured search benchmark & live single-call latency/result metrics |
| [API_SECURITY.md](./API_SECURITY.md) | Multi-API secret redaction, SSRF, prompt-injection defense & free-tier controls |

---

## Technology Stack

- **Frontend:** Next.js (App Router), TypeScript (`strict`), React, Tailwind CSS, shadcn/ui, Lucide Icons, Framer Motion, Recharts, FullCalendar, React Hook Form, Zod, TanStack Table, TanStack Query
- **Backend & Cloud:** Next.js Route Handlers, Supabase (PostgreSQL, Auth, Storage, RLS, `pg_cron`, Edge Functions), Vercel
- **AI Engine:** Google Gemini API via official `@google/genai` SDK (Google Search Grounding, URL Context, Structured JSON Outputs, Multimodal PDF/Image & YouTube understanding)
- **Integrations:** Resend (Email), Web Push (VAPID), Telegram Bot API, Google Calendar API, YouTube Data API v3
- **Testing:** Vitest, Testing Library, Playwright

---

## Local Development Prerequisites

- **Node.js:** `v24+` (verified `v24.22.3` in workspace)
- **Package Manager:** `npm` (on Windows PowerShell where `npm.ps1` is restricted by ExecutionPolicy, invoke `npm.cmd`)
- **Git:** `v2.56+`
- **Accounts / Services (configured progressively across phases):**
  - Supabase project (free tier)
  - Google Cloud project (Google OAuth, Google Calendar API, YouTube Data API v3)
  - Google AI Studio (`GEMINI_API_KEY`)
  - Resend (email notifications)
  - Telegram BotFather (optional Telegram notifications)
  - VAPID keypair (Web Push)

---

## Environment Setup

Copy `.env.example` to `.env.local` once Phase 2 scaffolding begins:

```bash
cp .env.example .env.local
```

Never commit `.env.local` or any real API keys / service-role secrets.

---

## Current Status

- **Phase 1 (Specification, Architecture & Planning):** Completed — see [PROGRESS.md](./PROGRESS.md).
- **Phase 2 (Foundation, Landing Page, Auth, Onboarding & App Shell):** Completed — see [PROGRESS.md](./PROGRESS.md) and [SETUP.md](./SETUP.md).
- **Phase 3 (Dashboard, Important Opportunities & Opportunity Tracker):** Implemented — canonical opportunity DB (`202612050002_phase3_opportunities.sql`), real-data customizable Dashboard, Important Opportunities, Opportunity Tracker (Table/Card/List/Kanban/Timeline), Detail View, CSV/JSON Import & Formula-Safe Export, and Duplicate Detection.
- **Phases 1–8 Live Backend & Gemini Verification:** Connected to live Supabase (`zskhlwgtiojufuxypqqd`, migrations `202612050001`–`202612100001`), `@google/genai`, and Supabase Auth.
- **Phase 8.5 & Phase 9 (Multi-API Intelligence, Social Media & YouTube Discovery):** Active across all 7 live providers (`Gemini`, `Groq`, `Tavily`, `Exa`, `Serper`, `Firecrawl`, `YouTube Data API v3`), with RSS-first YouTube polling, quota protection, official cross-verification, scam/fee risk filtering, and 9-subsection Social Discovery UI (`Zyte Scrapy Cloud` deferred to Phase 13 with `ENABLE_SCRAPY_CLOUD=false`; `Doppler` deferred to Phase 12.5 with `ENABLE_DOPPLER=false`). See [PROGRESS.md](./PROGRESS.md) and [YOUTUBE_SOCIAL_DISCOVERY.md](./YOUTUBE_SOCIAL_DISCOVERY.md).
