# OppSync — Local Setup & Supabase Configuration Guide

This beginner-friendly guide walks you through running OppSync locally and connecting your Supabase PostgreSQL + Authentication backend.

---

## 1. Prerequisites

- **Node.js 20+** (verified on `v24.22.3`)
- **npm** (on Windows PowerShell where `npm.ps1` is restricted by execution policy, use `npm.cmd`)
- A free **Supabase** account (`https://supabase.com`)
- Optional for Google Sign-In: a **Google Cloud Console** project

---

## 2. Install Dependencies

From the project root (`c:\Users\admin\OppSync`):

```bash
npm.cmd install
```

---

## 3. Configure Environment Variables

1. Copy the template file:
   ```bash
   cp .env.example .env.local
   ```
2. Open `.env.local` and fill in:
   - `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   - `NEXT_PUBLIC_SUPABASE_URL` (from **Supabase Dashboard -> Project Settings -> API -> Project URL**)
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (from **Supabase Dashboard -> Project Settings -> API -> Publishable / `anon` public key**)
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only secret from **Project Settings -> API -> `service_role`**; never expose to the browser)

> **Note:** Never commit `.env.local` or paste real keys into GitHub or documentation.

---

## 4. Apply Database Migrations to Supabase

1. Open your Supabase project dashboard -> **SQL Editor** -> **New Query**.
2. Open [`supabase/migrations/202612050001_phase2_foundation.sql`](./supabase/migrations/202612050001_phase2_foundation.sql), copy its full SQL, and run it.
3. Open [`supabase/migrations/202612050002_phase3_opportunities.sql`](./supabase/migrations/202612050002_phase3_opportunities.sql), copy its full SQL, and run it as a second query.
4. Open [`supabase/migrations/202612050003_phase4_productivity.sql`](./supabase/migrations/202612050003_phase4_productivity.sql), copy its full SQL, and run it as a third query (creates Smart Calendar, Priority Reminders, Notification Queue, Daily Tasks, Targets, and Focus Session tables + `claim_due_notification_jobs` RPC).
5. Open [`supabase/migrations/202612050004_phase5_ai_smart_import.sql`](./supabase/migrations/202612050004_phase5_ai_smart_import.sql), copy its full SQL, and run it as a fourth query (creates Phase 5 Smart Import jobs/items, Verification reports/evidence, Source snapshots/changes, Usage logs, Cache, and `ai_user_preferences`).
6. *(Optional for Gemini Smart Import)* Set `GEMINI_API_KEY` in `.env.local` following [`GEMINI_SETUP.md`](./GEMINI_SETUP.md).
7. This creates:
   - Foundational user profile, career profile, and preference tables
   - Centralized canonical opportunity tables (`opportunities`, `opportunity_categories`, `opportunity_bookmarks`, `tags`, `opportunity_notes`, `opportunity_attachments`, `applications`, `dashboard_preferences`, and history/activity logs)
   - Row Level Security (`RLS`) policies ensuring strict per-user isolation
   - `handle_new_user()` and `ensure_default_opportunity_categories()` seeding default categories and preferences automatically
   - Private `avatars` and `opportunity-attachments` storage buckets with per-user folder policies

*(Alternatively, if using Supabase CLI: run `supabase link` followed by `supabase db push`.)*

---

## 5. Configure Authentication Providers

### Email & Password
1. In **Supabase Dashboard -> Authentication -> Providers -> Email**, verify **Enable Email provider** is ON.
2. Under **Authentication -> URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** add `http://localhost:3000/auth/callback`

### Google OAuth (Optional)
1. In Google Cloud Console -> **APIs & Services -> Credentials**, create an **OAuth 2.0 Web Client ID**.
2. Add the authorized redirect URI provided by Supabase (`https://<your-project-ref>.supabase.co/auth/v1/callback`).
3. Paste the Google **Client ID** and **Client Secret** into **Supabase Dashboard -> Authentication -> Providers -> Google**.

---

## 6. Run Development Server & Verification Checks

```bash
# Start local development server
npm.cmd run dev

# Run TypeScript type checking
npm.cmd run typecheck

# Run ESLint
npm.cmd run lint

- **Phase 5 Central Gemini AI & Smart Import Migration:** [`supabase/migrations/202612050004_phase5_ai_smart_import.sql`](./supabase/migrations/202612050004_phase5_ai_smart_import.sql)
- **Phase 6 Internships & Discovery Migration:** [`supabase/migrations/202612060001_phase6_internships_discovery.sql`](./supabase/migrations/202612060001_phase6_internships_discovery.sql)
- **Phase 7 Hackathons & Flagship Migration:** [`supabase/migrations/202612060002_phase7_hackathons_flagships.sql`](./supabase/migrations/202612060002_phase7_hackathons_flagships.sql)
- **Phase 8 Events & Agenda Migration:** [`supabase/migrations/202612060003_phase8_events_intelligence.sql`](./supabase/migrations/202612060003_phase8_events_intelligence.sql)
- **Live Grants & Security Hardening Migration:** [`supabase/migrations/202612060004_supabase_grants_and_security_hardening.sql`](./supabase/migrations/202612060004_supabase_grants_and_security_hardening.sql)
- **Hybrid Free-Tier Quota Migration:** [`supabase/migrations/202612060005_hybrid_ai_quota_and_settings.sql`](./supabase/migrations/202612060005_hybrid_ai_quota_and_settings.sql)
- **Phase 9 YouTube & Social Discovery Migration:** [`supabase/migrations/202612090001_phase9_social_youtube_discovery.sql`](./supabase/migrations/202612090001_phase9_social_youtube_discovery.sql)

See [`SUPABASE_SETUP.md`](./SUPABASE_SETUP.md) for the live connected Supabase CLI workflow (`npx.cmd --no-install supabase migration list --remote` and `npx.cmd --no-install supabase db push --remote`). Note: Automatic background source scanning requires configuring a recurring cloud scheduler/worker trigger against `claim_due_discovery_jobs`. Without an active scheduler, career source scans, Test Scan, and AI Discovery execute live on demand.

# Build for production
npm.cmd run build
```

# Run unit tests
npm.cmd test

Open `http://localhost:3000` in your browser.
