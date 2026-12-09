-- ==============================================================================
-- OppSync Phase 5 Migration: Central Gemini AI, Smart Import & Verification
-- Reuses Phase 2/3/4 canonical tables (`opportunities`, `opportunity_evidence`,
-- `calendar_events`, `reminders`, `tasks`) with zero duplication.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend opportunities (Phase 3) with verified AI & Source Change columns
-- ------------------------------------------------------------------------------
alter table public.opportunities
  add column if not exists ai_summary_detailed jsonb,
  add column if not exists eligibility_reasoning jsonb not null default '[]'::jsonb,
  add column if not exists skill_match_details jsonb,
  add column if not exists import_source_type text
    check (import_source_type is null or import_source_type in ('manual', 'quick_save', 'url', 'batch_url', 'text', 'image', 'pdf', 'csv', 'json', 'autonomous')),
  add column if not exists last_ai_analyzed_at timestamptz,
  add column if not exists requires_review boolean not null default false,
  add column if not exists source_fingerprint text;

create index if not exists idx_opportunities_verification_review
  on public.opportunities(user_id, verification_status, requires_review)
  where deleted_at is null;

-- ------------------------------------------------------------------------------
-- 2. AI User Preferences & Automation Settings
-- ------------------------------------------------------------------------------
create table if not exists public.ai_user_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  ai_enabled boolean not null default true,
  import_mode text not null default 'review_everything'
    check (import_mode in ('review_everything', 'smart_auto_save')),
  auto_organize boolean not null default true,
  auto_calendar boolean not null default false,
  auto_reminders boolean not null default false,
  auto_bookmark boolean not null default false,
  daily_request_limit integer not null default 50 check (daily_request_limit between 1 and 5000),
  batch_size_limit integer not null default 10 check (batch_size_limit between 1 and 25),
  preferred_model_tier text not null default 'balanced'
    check (preferred_model_tier in ('fast', 'balanced', 'reasoning')),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_ai_user_preferences_updated_at on public.ai_user_preferences;
create trigger trg_ai_user_preferences_updated_at
  before update on public.ai_user_preferences
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Persistent AI Import Jobs & Extracted Multi-Opportunity Items
-- ------------------------------------------------------------------------------
create table if not exists public.ai_import_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  input_type text not null
    check (input_type in ('url', 'batch_url', 'text', 'image', 'pdf', 'reanalyze')),
  source_url text,
  normalized_source_url text,
  source_domain text,
  raw_text_excerpt text,
  attachment_name text,
  attachment_mime text,
  content_fingerprint text,
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'awaiting_review', 'partially_completed', 'completed', 'failed', 'cancelled', 'archived')),
  current_stage text not null default 'validating_source'
    check (current_stage in (
      'validating_source',
      'analyzing_content',
      'extracting_details',
      'checking_official_info',
      'analyzing_eligibility',
      'detecting_duplicates',
      'preparing_schedule',
      'ready_for_review',
      'saved',
      'failed',
      'cancelled'
    )),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  lease_until timestamptz,
  model_used text,
  url_retrieval_status text
    check (url_retrieval_status is null or url_retrieval_status in ('retrieved', 'url_context_only', 'fallback_search', 'inaccessible', 'blocked_ssrf', 'not_applicable')),
  error_code text,
  error_message text,
  raw_payload jsonb not null default '{}'::jsonb,
  idempotency_key text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, idempotency_key)
);

create index if not exists idx_ai_import_jobs_user_status
  on public.ai_import_jobs(user_id, status, created_at desc);

drop trigger if exists trg_ai_import_jobs_updated_at on public.ai_import_jobs;
create trigger trg_ai_import_jobs_updated_at
  before update on public.ai_import_jobs
  for each row execute function public.set_updated_at();

create table if not exists public.ai_import_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  job_id uuid not null references public.ai_import_jobs(id) on delete cascade,
  item_index integer not null default 0,
  title text not null,
  organization text,
  category_slug text,
  extracted_payload jsonb not null default '{}'::jsonb,
  verification_payload jsonb not null default '{}'::jsonb,
  eligibility_payload jsonb not null default '{}'::jsonb,
  skill_match_payload jsonb not null default '{}'::jsonb,
  schedule_suggestions jsonb not null default '{}'::jsonb,
  duplicate_candidates jsonb not null default '[]'::jsonb,
  priority_recommendation jsonb not null default '{}'::jsonb,
  review_status text not null default 'pending_review'
    check (review_status in ('pending_review', 'approved', 'saved', 'discarded', 'merged')),
  saved_opportunity_id uuid references public.opportunities(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_import_items_job
  on public.ai_import_items(job_id, item_index);
create index if not exists idx_ai_import_items_user_review
  on public.ai_import_items(user_id, review_status, created_at desc);

drop trigger if exists trg_ai_import_items_updated_at on public.ai_import_items;
create trigger trg_ai_import_items_updated_at
  before update on public.ai_import_items
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Structured Verification Reports, Field Evidence & Source Snapshots
-- ------------------------------------------------------------------------------
create table if not exists public.ai_verification_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  import_item_id uuid references public.ai_import_items(id) on delete cascade,
  verification_status text not null default 'unverified'
    check (verification_status in ('officially_verified', 'partially_verified', 'unverified', 'upcoming_announcement', 'suspicious')),
  registration_status text not null default 'unknown'
    check (registration_status in ('open', 'upcoming', 'closed', 'cancelled', 'unknown')),
  official_domain_verified boolean not null default false,
  conflicts jsonb not null default '[]'::jsonb,
  grounding_queries text[] not null default '{}',
  grounding_urls text[] not null default '{}',
  summary text,
  verified_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_verification_reports_opp
  on public.ai_verification_reports(opportunity_id, verified_at desc);

create table if not exists public.ai_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  report_id uuid not null references public.ai_verification_reports(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  field_name text not null,
  field_value text,
  source_url text,
  source_type text not null default 'unknown'
    check (source_type in ('official', 'partner', 'third_party', 'user_uploaded', 'unknown')),
  evidence_excerpt text,
  confidence numeric(4,3),
  verification_status text not null default 'unconfirmed'
    check (verification_status in ('verified', 'partially_verified', 'conflicting', 'unconfirmed')),
  retrieved_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_verification_evidence_report
  on public.ai_verification_evidence(report_id);

create table if not exists public.ai_source_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  source_url text not null,
  content_fingerprint text not null,
  deadline_date date,
  registration_status text,
  eligibility_summary text,
  extracted_snapshot jsonb not null default '{}'::jsonb,
  retrieved_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_source_snapshots_opp
  on public.ai_source_snapshots(opportunity_id, retrieved_at desc);

create table if not exists public.ai_source_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  previous_snapshot_id uuid references public.ai_source_snapshots(id) on delete set null,
  new_snapshot_id uuid references public.ai_source_snapshots(id) on delete set null,
  change_type text not null
    check (change_type in ('deadline_changed', 'registration_changed', 'eligibility_changed', 'location_changed', 'link_changed', 'cancelled', 'other')),
  field_name text not null,
  previous_value text,
  new_value text,
  applied_to_opportunity boolean not null default false,
  detected_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_source_changes_opp
  on public.ai_source_changes(opportunity_id, detected_at desc);

-- ------------------------------------------------------------------------------
-- 5. AI Usage Logs, Caching & Error Diagnostics
-- ------------------------------------------------------------------------------
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  feature text not null,
  model_id text not null,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  latency_ms integer not null default 0,
  used_grounding boolean not null default false,
  used_url_context boolean not null default false,
  used_multimodal boolean not null default false,
  status text not null check (status in ('success', 'failed', 'rate_limited', 'fallback')),
  error_code text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_ai_usage_logs_user_date
  on public.ai_usage_logs(user_id, created_at desc);

create table if not exists public.ai_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  cache_key text not null,
  feature text not null,
  model_id text not null,
  payload jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, cache_key)
);

create index if not exists idx_ai_cache_expiry on public.ai_cache(expires_at);

create table if not exists public.ai_error_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  job_id uuid references public.ai_import_jobs(id) on delete set null,
  feature text not null,
  error_code text not null,
  safe_message text not null,
  created_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 6. Strict Per-User Row Level Security (RLS)
-- ------------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'ai_user_preferences',
    'ai_import_jobs',
    'ai_import_items',
    'ai_verification_reports',
    'ai_verification_evidence',
    'ai_source_snapshots',
    'ai_source_changes',
    'ai_usage_logs',
    'ai_cache',
    'ai_error_logs'
  ]
  loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('drop policy if exists %I_select_own on public.%I', tbl, tbl);
    execute format('create policy %I_select_own on public.%I for select using (auth.uid() = user_id)', tbl, tbl);
    execute format('drop policy if exists %I_insert_own on public.%I', tbl, tbl);
    execute format('create policy %I_insert_own on public.%I for insert with check (auth.uid() = user_id)', tbl, tbl);
    execute format('drop policy if exists %I_update_own on public.%I', tbl, tbl);
    execute format('create policy %I_update_own on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', tbl, tbl);
    execute format('drop policy if exists %I_delete_own on public.%I', tbl, tbl);
    execute format('create policy %I_delete_own on public.%I for delete using (auth.uid() = user_id)', tbl, tbl);
  end loop;
end $$;

-- ------------------------------------------------------------------------------
-- 7. Atomic Queue Claim Function for Background AI Import Processing
-- ------------------------------------------------------------------------------
create or replace function public.claim_due_ai_import_jobs(
  p_limit integer default 10,
  p_lease_seconds integer default 120
)
returns setof public.ai_import_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with picked as (
    select id
    from public.ai_import_jobs
    where status = 'queued'
      and attempts < max_attempts
      and (lease_until is null or lease_until <= timezone('utc', now()))
    order by created_at asc
    limit p_limit
    for update skip locked
  )
  update public.ai_import_jobs j
  set status = 'processing',
      attempts = j.attempts + 1,
      started_at = coalesce(j.started_at, timezone('utc', now())),
      lease_until = timezone('utc', now()) + make_interval(secs => p_lease_seconds)
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;
