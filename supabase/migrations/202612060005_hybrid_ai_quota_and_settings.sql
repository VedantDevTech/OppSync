-- ==============================================================================
-- OppSync — Hybrid Free-Tier Gemini Routing, Quota Tracking & Hash-Skip Sources
-- Additive, non-destructive migration
-- ==============================================================================

-- 1. User-selectable hybrid model preferences & shared search budget
alter table public.ai_user_preferences
  add column if not exists primary_model_id text,
  add column if not exists secondary_model_id text,
  add column if not exists reasoning_model_id text,
  add column if not exists search_model_id text,
  add column if not exists search_daily_budget integer not null default 20
    check (search_daily_budget between 1 and 1500);

-- 2. Track search domain allocation and speed per-model RPD queries
alter table public.ai_usage_logs
  add column if not exists search_module text;

create index if not exists idx_ai_usage_logs_user_model_date
  on public.ai_usage_logs(user_id, model_id, created_at desc);

-- 3. Content fingerprint hash on dynamic sources + skipped_unchanged flag on scan runs
alter table public.discovery_sources
  add column if not exists last_content_fingerprint text;

alter table public.source_scan_runs
  add column if not exists skipped_unchanged boolean not null default false;

-- 4. Allow pausing discovery jobs cleanly when daily quota is exhausted
alter table public.discovery_jobs
  drop constraint if exists discovery_jobs_status_check;

alter table public.discovery_jobs
  add constraint discovery_jobs_status_check
  check (status in ('queued', 'processing', 'completed', 'partially_completed', 'paused', 'failed', 'cancelled'));
