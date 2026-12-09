# OppSync — Security & Privacy Architecture

> **Version:** 1.0 (Phase 1 Baseline)  
> **Last Updated:** 2026-12-05

---

## 1. Security Posture & Honest Commitments

OppSync implements defense-in-depth across authentication, database isolation, server-side API validation, SSRF mitigation, AI safety, and user-controlled data sharing. OppSync does **not** claim third-party certifications (such as SOC 2, ISO 27001, or HIPAA) that have not been formally audited and achieved.

---

## 2. Authentication & Session Security

- **Provider:** Supabase Auth with **Google OAuth** and **Email + Password**.
- **Email Hygiene:** Mandatory email verification for email sign-ups; secure token-based password reset flows.
- **Session Storage:** HTTP-only, `SameSite=Lax`, `Secure` cookies managed via `@supabase/ssr`. Tokens are never persisted in `localStorage`.
- **Route Protection:** Next.js middleware verifies authenticated sessions on all 12 workspace routes + `/settings`, `/help`, `/profile`, `/onboarding`, and `/api/v1/*`.
- **Cron & Worker Authentication:** `/api/cron/tick` and Edge Function triggers require constant-time verification against `CRON_SECRET` / Supabase service JWTs.

---

## 3. Authorization & Zero-Trust Data Isolation (RLS)

- **Server-Side Ownership Checks:** Every API handler resolves `user.id` from the verified Supabase session—never trusting `user_id` supplied in request bodies or query strings.
- **PostgreSQL Row Level Security (RLS) & API Grants (`202612060004`):**
  - Enabled on **100%** of OppSync's `85` user-owned tables (`USING (auth.uid() = user_id)` / `id`).
  - `anon` role table/sequence privileges in `public` are explicitly revoked (`401 Unauthorized` verified against live PostgREST).
  - `SECURITY DEFINER` queue-claiming and category-seeding RPCs (`claim_due_notification_jobs`, `claim_due_ai_import_jobs`, `claim_due_discovery_jobs`, `ensure_default_opportunity_categories`) revoke `PUBLIC`/`anon`/`authenticated` execution and restrict `EXECUTE` strictly to `service_role`.
  - Server-side `DELETE` route handlers (`/api/v1/opportunities/[id]`, `/calendar/[id]`, `/reminders/[id]`, `/tasks/[id]`, and `/internships|hackathons|events/sources/[id]`) verify owned row existence (`.select("id")`) and return `404` on non-owned/missing IDs.
  - Service-role access is encapsulated strictly in [`src/lib/supabase/admin.ts`](file:///c:/Users/admin/OppSync/src/lib/supabase/admin.ts) (supporting both legacy `service_role` JWTs and `sb_secret_...` keys) for autonomous background workers only and never used for ordinary user-initiated CRUD.
  - Live cross-user verification confirmed `0` data leaks across database tables, API endpoints, private storage buckets (`opportunity-attachments`), and worker RPC locks.
- **Portfolio Isolation:** All Career Assets are private by default. Public/unlisted portfolio routes (`/u/[slug]`) query strictly through a dedicated projection verifying `visibility = 'public'` or matching hashed `share_token_hash` AND `portfolio_visibility.is_visible = true`. Unselected skills, projects, notes, or private resumes are never returned.

---

## 4. SSRF, Redirect & External Content Protection

Because OppSync accepts user-provided URLs (Smart Import, Dynamic Source Manager, Portfolio verification links), every outbound server fetch or URL inspection passes through `src/lib/security/ssrf.ts`:

1. **Scheme Allowlist:** Only `https://` and `http://` are permitted (`file://`, `ftp://`, `javascript:`, `data:`, `gopher://` rejected).
2. **IP & Hostname Blocklist:** Resolve DNS prior to fetch and reject loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata endpoints (`169.254.0.0/16`, `fd00::/8`, `metadata.google.internal`), and localhost aliases.
3. **Redirect Validation:** Disable automatic blind redirects; inspect each `Location` header (max `3` hops) against the same SSRF validator.
4. **Resource Caps:** Strict `10s` connect/read timeout and max response byte limit (`2 MB` HTML/text) to prevent memory exhaustion.
5. **No Ethical/Policy Bypasses:** OppSync never attempts to bypass login walls, CAPTCHAs, Cloudflare challenges, or `robots`/platform auth restrictions.

---

## 5. File Upload & Storage Security

- **Allowlisted MIME Types & Magic-Byte Checks:**
  - Certificates / Posters / Screenshots / Opportunity Attachments: `image/png`, `image/jpeg`, `image/webp`, `application/pdf`, `text/plain` (max `10 MB`).
  - Resumes: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (max `5 MB`).
- **Private Buckets by Default:** Attachments (`opportunity-attachments`), avatars (`avatars`), certificates, and resumes live in private Supabase Storage buckets under `/{user_id}/...` with randomized filenames (never trusting raw user filenames in paths).
- **Signed URLs:** Short-lived signed URLs (`60s–300s`) generated server-side after verifying ownership.

---

## 6. Input Validation, XSS, Rate Limiting & Secrets

- **Validation:** Every API payload and query parameter is validated with strict Zod schemas.
- **XSS & CSV Formula Injection Prevention:** React auto-escaping + strict URL protocol sanitization (`https://`/`http://` only via `sanitizeExternalUrl`) on all rendered external links (`official_application_url`, `application_url`, `source_url`, `github_url`, `live_url`). CSV exports prefix formula-triggering characters (`=`, `+`, `-`, `@`, `\t`, `\r`) with a single quote (`escapeCsvCell`) to mitigate CWE-1236. Content-Security-Policy (CSP) and security headers configured in `next.config.ts`.
- **Rate Limiting:** Sliding-window rate limiting on auth, Smart Import, AI endpoints, and public portfolio view endpoints.
- **Secret Management:** All secrets (`SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`, `GOOGLE_CLIENT_SECRET`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`) live strictly in `.env.local` / Vercel / Supabase Vault and are excluded from Git via `.gitignore`.
- **Route & Header Hardening (Phase 2):** `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`. `src/lib/utils.ts` (`sanitizeRedirectPath`) prevents open-redirect attacks on `?next=` parameters during authentication callbacks.
- **Token Encryption:** Third-party OAuth tokens (e.g., Google Calendar refresh tokens) stored in `external_integrations` are encrypted at rest using AES-256-GCM with `INTEGRATION_ENCRYPTION_KEY`.
- **Phase 4 Productivity & Notification Queue Guards:**
  - All 24 Phase 4 tables (`calendar_*`, `tasks`, `task_*`, `daily_targets`, `focus_sessions`, `reminders`, `notification_jobs`, `notification_logs`, `in_app_notifications`, `push_subscriptions`) enforce per-user RLS (`auth.uid() = user_id`) and server-resolved `user.id`.
  - Official opportunity deadlines carry `is_source_controlled = true` on synced `calendar_events` so UI drag-and-drop or direct calendar API calls reject (`409`) unauthorized date alterations.
  - Circular task dependencies (`task_dependencies`) are rejected server-side via deterministic DFS cycle detection (`409`), and `notification_jobs` prevents duplicate sends via deterministic `idempotency_key` constraints and atomic `claim_due_notification_jobs` `FOR UPDATE SKIP LOCKED` lease locking.
- **Phase 5 AI Security, SSRF & Prompt-Injection Controls:**
  - `src/lib/security/ssrf.ts` enforces `http:`/`https:` scheme allowlists, blocks private/loopback/link-local/metadata IP ranges (IPv4 & IPv6), resolves DNS prior to fetch, validates every HTTP redirect hop (max 3), enforces a `10s` timeout and `2 MB` body cap.
  - `src/lib/ai/security.ts` wraps all untrusted webpages, pasted messages, and document payloads inside sanitized `<untrusted_source>` fences, paired with strict Zod `responseJsonSchema` parsing (`src/lib/ai/validation.ts`).
  - Per-user RLS covers all 10 Phase 5 AI tables (`ai_*`), concurrency/daily budgets enforce rate & cost safety, and `toSafeAiError` scrubs any raw credentials or provider stack details from responses.
- **Container & Docker Security Mandate:**
  - Never bake secrets (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET`) into Dockerfile `ENV`/`ARG` build layers or container images; inject secrets strictly via runtime environment files / secret managers.
  - Future production Docker images must execute under non-root system users on private bridge networks, expose only required web ingress ports, run container health checks without leaking sensitive config, and scrub secrets from structured container logs.

---

## 7. Data Ownership, Export, Deletion & Audit Logging

- **Full Data Export (`/api/v1/account/export`):** Generates a downloadable JSON archive of the user's profile, opportunities, notes, tasks, calendar events, skill trackers, DSA logs, and career assets metadata.
- **Account Deletion (`/api/v1/account/delete`):** Requires explicit confirmation; deletes Supabase Storage objects, revokes external OAuth tokens, and removes `auth.users` triggering cascading deletion across all user tables.
- **Audit Logs (`audit_logs`):** Records security-sensitive events (sign-in, password reset, portfolio visibility changes, unlisted link generation/revocation, account export/deletion, source repair approvals, external integration connect/disconnect).
- **Phase 6 Dynamic Source & Discovery Guards:** All user-submitted career URLs and referral links pass strict `validatePublicHttpUrlSyntax` / `safeFetchPublicWebPage` SSRF protections; raw portal HTML/feeds are wrapped via `wrapUntrustedSource` prior to Gemini inspection; unverified or incomplete discoveries remain isolated in `publication_gate = 'review_queue'`; `discovery_*` tables enforce per-user Supabase RLS (`auth.uid() = user_id`).
- **Phase 7 Hackathon & Team Privacy Guards:** All 11 new hackathon/flagship/team/submission tables enforce strict per-user RLS; opening external registration URLs never mutates registration state automatically; team member info stays private per user; all submission/website/official result links sanitize URLs via `sanitizeExternalUrl`.
- **Phase 8 Event, Ticket & Community Guards:** All 7 event/session/attendance/journal/resource/benefit tables enforce strict per-user RLS; ticket references, registration IDs, and travel details stay private; external links never auto-register or purchase tickets; Meetup/platform auth boundaries are respected cleanly without credentialed scraping.
