-- ==============================================================================
-- OppSync Phase 6 Migration: Autonomous AI Internship Tracker,
-- Dynamic Career Source Manager, AI Search Agents & Persistent Discovery Queue
-- Reusable across Phase 7 (Hackathons), Phase 8 (Events) & Phase 9 (Social)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend Phase 3 `applications` table for granular Internship tracking
-- ------------------------------------------------------------------------------
alter table public.applications
  add column if not exists company_name text,
  add column if not exists role_title text,
  add column if not exists official_application_url text,
  add column if not exists cover_letter_ref text,
  add column if not exists referral_info text,
  add column if not exists recruiter_contact text,
  add column if not exists offer_details text;

-- ------------------------------------------------------------------------------
-- 2. Dynamic Career Source Manager & Versioning (Reusable across Phases 6-9)
-- ------------------------------------------------------------------------------
create table if not exists public.discovery_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null default 'internship'
    check (domain_type in ('internship', 'hackathon', 'event', 'social')),
  organization_name text not null,
  original_url text not null,
  canonical_url text not null,
  official_domain text not null,
  source_type text not null default 'company_careers'
    check (source_type in ('company_careers', 'ats_board', 'university_portal', 'rss_feed', 'api', 'aggregator', 'custom')),
  retrieval_method text not null default 'public_html'
    check (retrieval_method in ('official_api', 'public_ats_api', 'rss_feed', 'jobposting_jsonld', 'public_html', 'url_context', 'google_search', 'manual_review')),
  adapter_name text not null default 'generic_html',
  relevant_listing_urls text[] not null default '{}',
  supported_categories text[] not null default array['Internship'],
  role_keywords text[] not null default '{}',
  excluded_keywords text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  experience_filters text[] not null default '{}',
  graduation_years integer[] not null default '{}',
  custom_instructions text,
  scan_frequency text not null default 'daily'
    check (scan_frequency in ('6h', '12h', 'daily', '2d', 'weekly', 'custom', 'manual')),
  custom_interval_hours integer check (custom_interval_hours is null or custom_interval_hours between 6 and 720),
  preferred_scan_time text not null default '08:00',
  timezone text not null default 'UTC',
  verification_policy text not null default 'official_required'
    check (verification_policy in ('official_required', 'allow_authorized_ats', 'permissive')),
  pagination_limit integer not null default 3 check (pagination_limit between 1 and 20),
  request_budget_daily integer not null default 10 check (request_budget_daily between 1 and 100),
  status text not null default 'active'
    check (status in ('active', 'healthy', 'limited_access', 'temporarily_unavailable', 'rate_limited', 'outdated', 'auth_required', 'requires_review', 'paused', 'failed')),
  last_successful_scan_at timestamptz,
  last_attempted_scan_at timestamptz,
  next_scheduled_scan_at timestamptz,
  total_discoveries integer not null default 0,
  new_discoveries integer not null default 0,
  last_error text,
  consecutive_failures integer not null default 0,
  active_version integer not null default 1,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, domain_type, canonical_url)
);

create index if not exists idx_discovery_sources_user_domain
  on public.discovery_sources(user_id, domain_type, status);

drop trigger if exists trg_discovery_sources_updated_at on public.discovery_sources;
create trigger trg_discovery_sources_updated_at
  before update on public.discovery_sources
  for each row execute function public.set_updated_at();

create table if not exists public.source_configuration_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  source_id uuid not null references public.discovery_sources(id) on delete cascade,
  version_number integer not null,
  config_snapshot jsonb not null,
  change_reason text,
  is_ai_repair boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (source_id, version_number)
);

create table if not exists public.source_scan_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  source_id uuid references public.discovery_sources(id) on delete cascade,
  domain_type text not null default 'internship',
  status text not null check (status in ('running', 'completed', 'limited', 'failed')),
  is_baseline boolean not null default false,
  is_test_scan boolean not null default false,
  candidates_found integer not null default 0,
  new_count integer not null default 0,
  updated_count integer not null default 0,
  verified_count integer not null default 0,
  review_count integer not null default 0,
  error_detail text,
  started_at timestamptz not null default timezone('utc', now()),
  completed_at timestamptz
);

create index if not exists idx_source_scan_runs_user
  on public.source_scan_runs(user_id, started_at desc);

-- ------------------------------------------------------------------------------
-- 3. AI Search Agents (Natural Language Scheduled Discovery)
-- ------------------------------------------------------------------------------
create table if not exists public.discovery_agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null default 'internship'
    check (domain_type in ('internship', 'hackathon', 'event', 'social')),
  name text not null,
  natural_language_prompt text not null,
  categories text[] not null default array['Internship'],
  search_keywords text[] not null default '{}',
  target_roles text[] not null default '{}',
  target_companies text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  excluded_keywords text[] not null default '{}',
  eligibility_filters jsonb not null default '{}'::jsonb,
  frequency text not null default 'daily'
    check (frequency in ('6h', '12h', 'daily', 'weekly', 'manual')),
  preferred_time text not null default '08:00',
  timezone text not null default 'UTC',
  max_results integer not null default 12 check (max_results between 1 and 50),
  daily_ai_budget integer not null default 15 check (daily_ai_budget between 1 and 100),
  notify_on_new boolean not null default true,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused')),
  last_run_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_discovery_agents_updated_at on public.discovery_agents;
create trigger trg_discovery_agents_updated_at
  before update on public.discovery_agents
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Discovery Results, Verification Gates, Multi-Sources & Change History
-- ------------------------------------------------------------------------------
create table if not exists public.discovery_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null default 'internship'
    check (domain_type in ('internship', 'hackathon', 'event', 'social')),
  source_id uuid references public.discovery_sources(id) on delete set null,
  agent_id uuid references public.discovery_agents(id) on delete set null,
  saved_opportunity_id uuid references public.opportunities(id) on delete set null,
  external_listing_id text,
  requisition_id text,
  canonical_url text not null,
  application_url text,
  title text not null,
  company_name text not null,
  role_category text,
  employment_type text default 'internship',
  short_summary text,
  detailed_brief jsonb,
  location_text text,
  country text,
  city text,
  work_mode text not null default 'unknown'
    check (work_mode in ('online', 'offline', 'hybrid', 'unknown')),
  work_type text not null default 'unknown'
    check (work_type in ('full_time', 'part_time', 'unknown')),
  duration_text text,
  stipend_text text,
  stipend_min_numeric integer,
  currency text,
  is_paid boolean,
  posting_date date,
  opening_date date,
  deadline_date date,
  deadline_at timestamptz,
  deadline_precision text not null default 'unknown'
    check (deadline_precision in ('date', 'datetime', 'unknown')),
  verification_status text not null default 'unverified'
    check (verification_status in ('officially_verified', 'partially_verified', 'unverified', 'upcoming_announcement', 'suspicious')),
  registration_status text not null default 'unknown'
    check (registration_status in ('open', 'upcoming', 'closed', 'cancelled', 'unknown')),
  publication_gate text not null default 'review_queue'
    check (publication_gate in ('verified_open', 'upcoming', 'review_queue', 'closed', 'suspicious')),
  eligibility_status text not null default 'unclear'
    check (eligibility_status in ('eligible', 'potentially_eligible', 'unclear', 'not_eligible')),
  eligibility_reasons jsonb not null default '[]'::jsonb,
  skill_match jsonb not null default '{}'::jsonb,
  relevance_score integer check (relevance_score is null or relevance_score between 0 and 100),
  relevance_explanation text,
  extracted_details jsonb not null default '{}'::jsonb,
  verification_evidence jsonb not null default '[]'::jsonb,
  content_fingerprint text,
  change_classification text not null default 'newly_discovered'
    check (change_classification in ('newly_discovered', 'newly_posted', 'unchanged', 'updated', 'reopened', 'closed', 'removed', 'requires_review')),
  is_dismissed boolean not null default false,
  is_viewed boolean not null default false,
  last_verified_at timestamptz,
  discovered_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, domain_type, canonical_url)
);

create index if not exists idx_discovery_results_feed
  on public.discovery_results(user_id, domain_type, publication_gate, is_dismissed, discovered_at desc);

drop trigger if exists trg_discovery_results_updated_at on public.discovery_results;
create trigger trg_discovery_results_updated_at
  before update on public.discovery_results
  for each row execute function public.set_updated_at();

create table if not exists public.discovery_result_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  result_id uuid not null references public.discovery_results(id) on delete cascade,
  source_kind text not null,
  source_label text not null,
  source_url text not null,
  discovered_at timestamptz not null default timezone('utc', now()),
  unique (result_id, source_url)
);

create table if not exists public.discovery_change_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  result_id uuid not null references public.discovery_results(id) on delete cascade,
  change_type text not null,
  field_name text not null,
  previous_value text,
  new_value text,
  evidence_excerpt text,
  detected_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.discovery_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  result_id uuid not null references public.discovery_results(id) on delete cascade,
  feedback_type text not null
    check (feedback_type in ('interested', 'not_interested', 'relevant', 'not_relevant', 'wrong_location', 'not_eligible', 'missing_skills', 'already_applied', 'duplicate', 'incorrect_info', 'suspicious')),
  note text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.discovery_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null default 'internship',
  report_date date not null default current_date,
  sources_scanned integer not null default 0,
  sources_succeeded integer not null default 0,
  sources_failed integer not null default 0,
  new_count integer not null default 0,
  verified_open_count integer not null default 0,
  eligible_count integer not null default 0,
  deadline_changes_count integer not null default 0,
  report_payload jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 5. Target Company Watchlist, Internship Search Profile & Referrals
-- ------------------------------------------------------------------------------
create table if not exists public.followed_organizations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  organization_name text not null,
  group_name text not null default 'Target Companies',
  official_website text,
  career_website text,
  preferred_roles text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  priority text not null default 'high'
    check (priority in ('critical', 'high', 'medium', 'normal', 'low')),
  monitoring_enabled boolean not null default true,
  notifications_enabled boolean not null default true,
  notes text,
  last_scan_at timestamptz,
  new_discoveries integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, organization_name)
);

drop trigger if exists trg_followed_organizations_updated_at on public.followed_organizations;
create trigger trg_followed_organizations_updated_at
  before update on public.followed_organizations
  for each row execute function public.set_updated_at();

create table if not exists public.internship_search_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  preferred_roles text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  preferred_cities text[] not null default '{}',
  preferred_countries text[] not null default '{}',
  allow_remote boolean not null default true,
  allow_hybrid boolean not null default true,
  allow_onsite boolean not null default true,
  willing_to_relocate boolean not null default false,
  work_authorization text,
  paid_only boolean not null default false,
  min_stipend_numeric integer,
  preferred_duration text,
  availability_start date,
  availability_end date,
  full_time_available boolean not null default true,
  part_time_available boolean not null default false,
  notify_mode text not null default 'daily_digest'
    check (notify_mode in ('immediate', 'daily_digest', 'weekly_digest')),
  notify_eligible_only boolean not null default true,
  min_relevance_threshold integer not null default 40,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.application_referrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  company_name text not null,
  role_title text,
  contact_name text not null,
  contact_role text,
  contact_profile_url text,
  date_contacted date,
  referral_status text not null default 'not_contacted'
    check (referral_status in ('not_contacted', 'contacted', 'awaiting_response', 'referral_requested', 'referral_received', 'declined')),
  follow_up_date date,
  draft_message text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_application_referrals_updated_at on public.application_referrals;
create trigger trg_application_referrals_updated_at
  before update on public.application_referrals
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 6. Persistent Discovery Worker Job Queue (Docker Worker Compatible)
-- ------------------------------------------------------------------------------
create table if not exists public.discovery_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null default 'internship',
  source_id uuid references public.discovery_sources(id) on delete set null,
  agent_id uuid references public.discovery_agents(id) on delete set null,
  job_type text not null
    check (job_type in ('source_analysis', 'source_test_scan', 'source_scan', 'autonomous_discovery', 'agent_run', 'source_repair', 'daily_report')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'partially_completed', 'failed', 'cancelled')),
  current_stage text not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  lease_until timestamptz,
  scheduled_for timestamptz not null default timezone('utc', now()),
  started_at timestamptz,
  completed_at timestamptz,
  results_count integer not null default 0,
  error_detail text,
  idempotency_key text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, idempotency_key)
);

create index if not exists idx_discovery_jobs_due
  on public.discovery_jobs(status, scheduled_for)
  where status in ('queued', 'processing');

-- ------------------------------------------------------------------------------
-- 7. Strict Per-User Row Level Security (RLS)
-- ------------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'discovery_sources',
    'source_configuration_versions',
    'source_scan_runs',
    'discovery_agents',
    'discovery_results',
    'discovery_result_sources',
    'discovery_change_history',
    'discovery_feedback',
    'discovery_reports',
    'followed_organizations',
    'internship_search_preferences',
    'application_referrals',
    'discovery_jobs'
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
-- 8. Atomic Worker Claim RPC (`FOR UPDATE SKIP LOCKED`)
-- ------------------------------------------------------------------------------
create or replace function public.claim_due_discovery_jobs(
  p_limit integer default 10,
  p_lease_seconds integer default 180
)
returns setof public.discovery_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with picked as (
    select id
    from public.discovery_jobs
    where status = 'queued'
      and attempts < max_attempts
      and scheduled_for <= timezone('utc', now())
      and (lease_until is null or lease_until <= timezone('utc', now()))
    order by scheduled_for asc
    limit p_limit
    for update skip locked
  )
  update public.discovery_jobs j
  set status = 'processing',
      attempts = j.attempts + 1,
      started_at = coalesce(j.started_at, timezone('utc', now())),
      lease_until = timezone('utc', now()) + make_interval(secs => p_lease_seconds)
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;
