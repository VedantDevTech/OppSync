# OppSync — Live Supabase Configuration & Integration Guide

> **Project Reference:** `zskhlwgtiojufuxypqqd`  
> **Organization / Plan:** OppSync (`Free` Plan)  
> **Region:** Tokyo, Japan (`ap-northeast-1`)  
> **Database Status:** Live & Synchronized (`202612050001` through `202612060004`)  
> **Last Updated:** 2026-12-06

---

## 1. Environment Variables (`.env.local`)

Public client keys live in gitignored `.env.local` (never paste secrets or database passwords into Git or docs):

- `NEXT_PUBLIC_APP_URL=http://localhost:3000`
- `NEXT_PUBLIC_SUPABASE_URL=https://zskhlwgtiojufuxypqqd.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (publishable key for `@supabase/ssr` browser/server clients)
- Server-only `SUPABASE_SERVICE_ROLE_KEY` (or optional `SUPABASE_SECRET_KEY` `sb_secret_...`) encapsulated in [`src/lib/supabase/admin.ts`](./src/lib/supabase/admin.ts) strictly for background worker RPCs and maintenance (never exposed to browser bundles or ordinary user CRUD)
- Server-only `GEMINI_API_KEY` + optional worker/SMTP secrets (`NOTIFICATION_DISPATCH_SECRET`, `DISCOVERY_WORKER_SECRET`)

See [`.env.example`](./.env.example) for the complete placeholder template.

---

## 2. CLI Setup & Migration Workflow

The project uses the official `supabase` CLI (`v3.5.0`) linked to `zskhlwgtiojufuxypqqd` with [supabase/config.jsonc](./supabase/config.jsonc).

```powershell
# Check applied vs. local migrations
npx.cmd --no-install supabase migration list --remote

# Preview pending schema changes safely
npx.cmd --no-install supabase db push --remote --dry-run

# Apply pending migrations non-destructively
npx.cmd --no-install supabase db push --remote --yes
```

### Applied Migrations (`8 / 8` Synchronized)

1. `202612050001_phase2_foundation.sql` — Identity, preferences, career profiles, audit logs, `handle_new_user()`, `avatars` storage bucket
2. `202612050002_phase3_opportunities.sql` — Canonical opportunities, categories, bookmarks, notes, attachments, applications, `opportunity-attachments` storage bucket
3. `202612050003_phase4_productivity.sql` — Smart calendar events, recurrences, tasks, subtasks, dependencies, daily targets, focus sessions, reminders, `notification_jobs`, `claim_due_notification_jobs`
4. `202612050004_phase5_ai_smart_import.sql` — AI preferences, smart import jobs/items, verification reports/evidence, source snapshots, AI cache/usage/error logs, `claim_due_ai_import_jobs`
5. `202612060001_phase6_internships_discovery.sql` — Career sources, scan runs, discovery agents, discovery results, change history, referrals, `discovery_jobs`, `claim_due_discovery_jobs`
6. `202612060002_phase7_hackathons_flagships.sql` — Hackathon preferences, flagship competitions/editions, problem statements, teams, rounds, submissions, ideation
7. `202612060003_phase8_events_intelligence.sql` — Event preferences, sessions, participations, learning journals, resources, benefits
8. `202612060004_supabase_grants_and_security_hardening.sql` — Explicit `authenticated`/`service_role` schema/table/sequence grants, `anon` privilege revocation on private tables, and `service_role`-only execution locks on `claim_due_*` & `ensure_default_opportunity_categories` RPCs

---

## 3. Live Schema, Storage & Security Verification

Verified against the remote database `zskhlwgtiojufuxypqqd`:

- **Tables:** `85` tables in `public` schema, `100%` protected by Row Level Security (`auth.uid() = user_id` / `id`)
- **Indexes:** `172` indexes deployed across `public` schema
- **Storage Buckets:** Private `avatars/` and `opportunity-attachments/` buckets with `auth.uid()` folder-scoped storage policies
- **API Grants Lockdown:**
  - `GET /rest/v1/opportunities?select=id` with publishable `anon` key returns `401 Unauthorized`
  - `POST /rest/v1/rpc/claim_due_discovery_jobs` with publishable `anon` key returns `401 Unauthorized`

---

## 4. Auth Provider & URL Configuration Status

Verified against `GET /auth/v1/settings`:

- **Email Provider:** Enabled (`email: true`, `disable_signup: false`, `mailer_autoconfirm: false` — email confirmation required)
- **Google OAuth:** Enabled (`google: true` — live Google OAuth provider verified on `zskhlwgtiojufuxypqqd`)
- **URL Configuration Required in Supabase Dashboard -> Authentication -> URL Configuration:**
  - **Site URL:** `http://localhost:3000`
  - **Redirect URLs:** `http://localhost:3000/auth/callback`
