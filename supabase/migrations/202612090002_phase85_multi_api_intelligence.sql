-- ==============================================================================
-- OppSync Phase 8.5 Migration: Multi-API Intelligence, Search Infrastructure,
-- Universal Quota Counters, Caching, Benchmarks & Scrapy Cloud Job Tracking
-- Additive & idempotent; preserves all Phase 1-8 + Phase 9 objects cleanly.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend existing discovery_jobs check constraint for multi-API jobs
-- ------------------------------------------------------------------------------
alter table public.discovery_jobs
  drop constraint if exists discovery_jobs_job_type_check;

alter table public.discovery_jobs
  add constraint discovery_jobs_job_type_check
  check (
    job_type in (
      'source_analysis',
      'source_test_scan',
      'source_scan',
      'autonomous_discovery',
      'agent_run',
      'source_repair',
      'daily_report',
      'hackathon_source_analysis',
      'hackathon_source_test_scan',
      'hackathon_source_scan',
      'autonomous_hackathon_discovery',
      'flagship_monitor',
      'edition_verification',
      'hackathon_change_detection',
      'hackathon_agent_run',
      'hackathon_daily_report',
      'event_source_analysis',
      'event_source_test_scan',
      'event_source_scan',
      'autonomous_event_discovery',
      'event_series_monitor',
      'event_edition_verification',
      'community_event_monitor',
      'event_change_detection',
      'event_agent_run',
      'event_daily_report',
      'social_source_analysis',
      'social_source_test_scan',
      'social_source_scan',
      'youtube_channel_monitor',
      'youtube_video_analysis',
      'autonomous_social_discovery',
      'social_agent_run',
      'social_daily_report',
      'web_search',
      'semantic_discovery',
      'targeted_discovery',
      'website_extraction',
      'scrapy_crawl',
      'crawler_sync',
      'provider_diagnostics',
      'usage_reconciliation'
    )
  );

-- ------------------------------------------------------------------------------
-- 2. Provider Capabilities & Configurable Quota Definitions (Reference Tables)
-- ------------------------------------------------------------------------------
create table if not exists public.provider_capabilities (
  provider_name text primary key
    check (provider_name in ('gemini', 'groq', 'tavily', 'exa', 'serper', 'firecrawl', 'scrapy_cloud')),
  display_name text not null,
  supports_web_search boolean not null default false,
  supports_semantic_search boolean not null default false,
  supports_targeted_search boolean not null default false,
  supports_structured_ai boolean not null default false,
  supports_summarization boolean not null default false,
  supports_advanced_reasoning boolean not null default false,
  supports_multimodal boolean not null default false,
  supports_page_extraction boolean not null default false,
  supports_crawling boolean not null default false,
  primary_responsibilities text[] not null default '{}',
  default_routing_role text not null,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.provider_quota_definitions (
  provider_name text primary key
    check (provider_name in ('gemini', 'groq', 'tavily', 'exa', 'serper', 'firecrawl', 'scrapy_cloud')),
  billing_model text not null
    check (billing_model in ('model_rpm_rpd', 'monthly_credits', 'monthly_usd_credit', 'lifetime_intro_credits', 'compute_units')),
  rpm_limit integer,
  rpd_limit integer,
  tpm_limit integer,
  tpd_limit integer,
  monthly_credit_limit numeric(12, 2),
  lifetime_credit_limit numeric(12, 2),
  max_concurrent_jobs integer not null default 2,
  warn_threshold_pct integer not null default 70,
  throttle_threshold_pct integer not null default 85,
  reserve_threshold_pct integer not null default 95,
  stop_threshold_pct integer not null default 100,
  is_planning_assumption boolean not null default true,
  assumption_notes text,
  updated_at timestamptz not null default timezone('utc', now())
);

insert into public.provider_capabilities (
  provider_name, display_name, supports_web_search, supports_semantic_search,
  supports_targeted_search, supports_structured_ai, supports_summarization,
  supports_advanced_reasoning, supports_multimodal, supports_page_extraction,
  supports_crawling, primary_responsibilities, default_routing_role
) values
  ('gemini', 'Google Gemini', false, false, false, true, true, true, true, false, false,
   '{complex_eligibility,multimodal_poster,pdf_analysis,video_understanding,resume_skill_gap,complex_extraction}',
   'primary_advanced_ai'),
  ('groq', 'Groq Cloud AI', false, false, false, true, true, false, false, false, false,
   '{routine_summarization,structured_json_extraction,category_classification,skill_keywords,daily_report}',
   'primary_routine_ai'),
  ('tavily', 'Tavily Search', true, false, true, false, false, false, false, true, false,
   '{general_web_discovery,deadline_updates,official_page_discovery}',
   'primary_web_search'),
  ('exa', 'Exa Semantic Search', true, true, false, false, false, false, false, true, false,
   '{semantic_opportunity_discovery,skill_matched_discovery,research_internships,lesser_known_career_pages}',
   'semantic_search'),
  ('serper', 'Serper Google Search', true, false, true, false, false, false, false, false, false,
   '{targeted_company_search,exact_title_search,indexed_social_announcements}',
   'targeted_search'),
  ('firecrawl', 'Firecrawl Extraction', false, false, false, false, false, false, false, true, true,
   '{complex_page_extraction,markdown_conversion}',
   'advanced_extraction'),
  ('scrapy_cloud', 'Zyte Scrapy Cloud', false, false, false, false, false, false, false, true, true,
   '{scheduled_crawling,configured_source_scraping,sitemap_discovery}',
   'scheduled_crawler')
on conflict (provider_name) do update set
  display_name = excluded.display_name,
  supports_structured_ai = excluded.supports_structured_ai,
  supports_multimodal = excluded.supports_multimodal,
  supports_web_search = excluded.supports_web_search,
  supports_semantic_search = excluded.supports_semantic_search,
  supports_targeted_search = excluded.supports_targeted_search,
  supports_page_extraction = excluded.supports_page_extraction,
  supports_crawling = excluded.supports_crawling,
  primary_responsibilities = excluded.primary_responsibilities,
  default_routing_role = excluded.default_routing_role,
  updated_at = timezone('utc', now());

insert into public.provider_quota_definitions (
  provider_name, billing_model, rpm_limit, rpd_limit, tpm_limit, tpd_limit,
  monthly_credit_limit, lifetime_credit_limit, max_concurrent_jobs, assumption_notes
) values
  ('gemini', 'model_rpm_rpd', 15, 500, 250000, null, null, null, 3,
   'Model-specific free-tier quotas (gemini-3.5/3.1-flash-lite 15 RPM/500 RPD; reasoning 5 RPM/20 RPD). Grounding disabled by default.'),
  ('groq', 'model_rpm_rpd', 30, 1000, 8000, 200000, null, null, 3,
   'Planning assumption for routine text models; verify exact per-model limits in Groq console.'),
  ('tavily', 'monthly_credits', 60, null, null, null, 1000, null, 2,
   'Planning assumption (~1,000 monthly credits, basic=1 credit, advanced=2 credits); verify actual plan.'),
  ('exa', 'monthly_usd_credit', 30, null, null, null, 10, null, 2,
   'Planning assumption (~$10 monthly credits if entitled); tracked locally by credit estimate.'),
  ('serper', 'lifetime_intro_credits', 60, null, null, null, null, 2500, 2,
   'Planning assumption (~2,500 non-renewable introductory searches); preserved for high-value targeted search.'),
  ('firecrawl', 'monthly_credits', 20, null, null, null, 1000, null, 1,
   'Planning assumption (~1,000 credits); fallback only when ATS/RSS/HTTP+Cheerio fails.'),
  ('scrapy_cloud', 'compute_units', 10, null, null, null, null, null, 1,
   'Project 888116 free unit pending Student Pack verification & rotated API key.')
on conflict (provider_name) do update set
  assumption_notes = excluded.assumption_notes,
  updated_at = timezone('utc', now());

-- ------------------------------------------------------------------------------
-- 3. Per-User Provider Settings (Zero API keys stored in DB!)
-- ------------------------------------------------------------------------------
create table if not exists public.provider_configurations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider_name text not null
    check (provider_name in ('gemini', 'groq', 'tavily', 'exa', 'serper', 'firecrawl', 'scrapy_cloud')),
  is_enabled boolean not null default true,
  priority_order integer not null default 10,
  daily_limit_override integer,
  monthly_limit_override numeric(12, 2),
  routing_role text,
  preferred_model_id text,
  fallback_provider text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider_name)
);

drop trigger if exists trg_provider_configurations_updated_at on public.provider_configurations;
create trigger trg_provider_configurations_updated_at
  before update on public.provider_configurations
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Atomic Quota Counters, Usage Records, Health Checks, Errors & Routing Logs
-- ------------------------------------------------------------------------------
create table if not exists public.provider_quota_counters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider_name text not null,
  model_or_operation text not null default 'default',
  period_scope text not null check (period_scope in ('daily', 'monthly', 'lifetime')),
  period_key text not null,
  requests_count integer not null default 0,
  tokens_count integer not null default 0,
  credits_used numeric(12, 4) not null default 0,
  estimated_cost_usd numeric(12, 6) not null default 0,
  cooldown_until timestamptz,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider_name, model_or_operation, period_scope, period_key)
);

create index if not exists idx_provider_quota_counters_lookup
  on public.provider_quota_counters(user_id, provider_name, period_scope, period_key);

create table if not exists public.provider_usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider_name text not null,
  model_id text,
  operation_type text not null,
  module_name text not null default 'general',
  query_or_source text,
  status text not null check (status in ('success', 'cached', 'fallback_success', 'failed')),
  cache_hit boolean not null default false,
  fallback_from text,
  latency_ms integer,
  input_tokens integer,
  output_tokens integer,
  total_tokens integer,
  credits_consumed numeric(10, 4) not null default 0,
  estimated_cost_usd numeric(12, 6) not null default 0,
  results_count integer not null default 0,
  verified_count integer not null default 0,
  error_code text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_provider_usage_records_user_time
  on public.provider_usage_records(user_id, created_at desc);
create index if not exists idx_provider_usage_records_provider
  on public.provider_usage_records(user_id, provider_name, status, created_at desc);

create table if not exists public.provider_health_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider_name text not null,
  connection_status text not null
    check (connection_status in ('connected', 'degraded', 'unconfigured', 'key_rotation_required', 'quota_exhausted', 'error')),
  latency_ms integer,
  verified_plan text,
  reported_remaining text,
  error_code text,
  message text,
  checked_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider_name)
);

create table if not exists public.provider_error_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider_name text not null,
  operation_type text not null,
  error_code text not null,
  http_status integer,
  safe_message text not null,
  retryable boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_provider_error_logs_user_time
  on public.provider_error_logs(user_id, created_at desc);

create table if not exists public.provider_routing_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  operation_type text not null,
  module_name text not null,
  selected_provider text not null,
  fallback_providers text[] not null default '{}',
  ai_necessary boolean not null default true,
  cache_hit boolean not null default false,
  decision_reason text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_provider_routing_logs_user_time
  on public.provider_routing_logs(user_id, created_at desc);

create table if not exists public.provider_benchmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  benchmark_category text not null,
  query_text text not null,
  provider_results jsonb not null default '[]'::jsonb,
  winner_provider text,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 5. Shared Search & Extraction Caches
-- ------------------------------------------------------------------------------
create table if not exists public.search_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  cache_key text not null,
  provider_name text not null,
  query_normalized text not null,
  module_name text not null,
  normalized_results jsonb not null default '[]'::jsonb,
  source_urls text[] not null default '{}',
  hit_count integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, cache_key)
);

create index if not exists idx_search_cache_expires
  on public.search_cache(user_id, expires_at);

create table if not exists public.extraction_cache (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  cache_key text not null,
  url_normalized text not null,
  content_fingerprint text not null,
  extraction_provider text not null,
  extracted_text text,
  structured_payload jsonb not null default '{}'::jsonb,
  hit_count integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, cache_key)
);

create index if not exists idx_extraction_cache_expires
  on public.extraction_cache(user_id, expires_at);

-- ------------------------------------------------------------------------------
-- 6. Zyte Scrapy Cloud Crawl Jobs, Crawl Results, Discovery Runs & Intelligence Queue
-- ------------------------------------------------------------------------------
create table if not exists public.crawl_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  source_id uuid references public.discovery_sources(id) on delete set null,
  scrapy_project_id text not null default '888116',
  external_job_id text,
  spider_name text not null,
  target_url text not null,
  status text not null default 'queued'
    check (status in ('queued', 'pending', 'running', 'finished', 'synced', 'cancelled', 'failed', 'blocked_key_rotation')),
  items_extracted integer not null default 0,
  items_synced integer not null default 0,
  error_detail text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_crawl_jobs_updated_at on public.crawl_jobs;
create trigger trg_crawl_jobs_updated_at
  before update on public.crawl_jobs
  for each row execute function public.set_updated_at();

create table if not exists public.crawl_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  crawl_job_id uuid not null references public.crawl_jobs(id) on delete cascade,
  source_id uuid references public.discovery_sources(id) on delete set null,
  canonical_url text not null,
  title text not null,
  organization text,
  category text,
  raw_payload jsonb not null default '{}'::jsonb,
  content_fingerprint text not null,
  sync_status text not null default 'pending'
    check (sync_status in ('pending', 'promoted', 'duplicate_skipped', 'invalid')),
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  retrieved_at timestamptz not null default timezone('utc', now()),
  unique (user_id, crawl_job_id, canonical_url)
);

create table if not exists public.discovery_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  domain_type text not null check (domain_type in ('internship', 'hackathon', 'event', 'social', 'mixed')),
  provider_sequence text[] not null default '{}',
  queries_executed text[] not null default '{}',
  candidates_found integer not null default 0,
  verified_open_added integer not null default 0,
  review_queue_added integer not null default 0,
  cache_hits integer not null default 0,
  duration_ms integer,
  status text not null check (status in ('completed', 'partial', 'failed')),
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.intelligence_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  job_type text not null
    check (job_type in (
      'web_search', 'semantic_discovery', 'targeted_discovery', 'source_scan',
      'website_extraction', 'scrapy_crawl', 'crawler_sync', 'structured_ai_extraction',
      'opportunity_verification', 'eligibility_analysis', 'source_repair',
      'provider_diagnostics', 'usage_reconciliation'
    )),
  priority integer not null default 50 check (priority between 1 and 100),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'paused', 'failed', 'dead_letter', 'cancelled')),
  provider_name text,
  source_id uuid references public.discovery_sources(id) on delete set null,
  input_payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  scheduled_for timestamptz not null default timezone('utc', now()),
  started_at timestamptz,
  completed_at timestamptz,
  lease_expires_at timestamptz,
  next_retry_at timestamptz,
  error_classification text,
  error_detail text,
  idempotency_key text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, idempotency_key)
);

create index if not exists idx_intelligence_jobs_due
  on public.intelligence_jobs(status, scheduled_for, priority desc);

-- ------------------------------------------------------------------------------
-- 7. Atomic Functions: Quota Increment + Queue Claiming
-- ------------------------------------------------------------------------------
create or replace function public.increment_provider_quota_counter(
  p_user_id uuid,
  p_provider_name text,
  p_model_or_operation text,
  p_period_scope text,
  p_period_key text,
  p_requests_delta integer default 1,
  p_tokens_delta integer default 0,
  p_credits_delta numeric default 0
)
returns public.provider_quota_counters
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.provider_quota_counters;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then
    raise exception 'Unauthorized quota counter update';
  end if;

  insert into public.provider_quota_counters (
    user_id, provider_name, model_or_operation, period_scope, period_key,
    requests_count, tokens_count, credits_used
  )
  values (
    p_user_id, p_provider_name, p_model_or_operation, p_period_scope, p_period_key,
    p_requests_delta, p_tokens_delta, p_credits_delta
  )
  on conflict (user_id, provider_name, model_or_operation, period_scope, period_key)
  do update set
    requests_count = public.provider_quota_counters.requests_count + excluded.requests_count,
    tokens_count = public.provider_quota_counters.tokens_count + excluded.tokens_count,
    credits_used = public.provider_quota_counters.credits_used + excluded.credits_used,
    updated_at = timezone('utc', now())
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.claim_due_intelligence_jobs(
  p_limit integer default 5,
  p_lease_seconds integer default 180
)
returns setof public.intelligence_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with picked as (
    select id
    from public.intelligence_jobs
    where status in ('queued', 'processing')
      and scheduled_for <= timezone('utc', now())
      and (lease_expires_at is null or lease_expires_at <= timezone('utc', now()))
      and attempts < max_attempts
    order by priority desc, scheduled_for asc
    limit greatest(1, least(p_limit, 25))
    for update skip locked
  )
  update public.intelligence_jobs j
  set
    status = 'processing',
    attempts = j.attempts + 1,
    started_at = coalesce(j.started_at, timezone('utc', now())),
    lease_expires_at = timezone('utc', now()) + make_interval(secs => greatest(30, p_lease_seconds))
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;

-- ------------------------------------------------------------------------------
-- 8. Row Level Security & Least-Privilege Grants
-- ------------------------------------------------------------------------------
alter table public.provider_capabilities enable row level security;
drop policy if exists provider_capabilities_read_auth on public.provider_capabilities;
create policy provider_capabilities_read_auth on public.provider_capabilities
  for select to authenticated using (true);
revoke all on table public.provider_capabilities from anon;
grant select on table public.provider_capabilities to authenticated;
grant all on table public.provider_capabilities to service_role;

alter table public.provider_quota_definitions enable row level security;
drop policy if exists provider_quota_defs_read_auth on public.provider_quota_definitions;
create policy provider_quota_defs_read_auth on public.provider_quota_definitions
  for select to authenticated using (true);
revoke all on table public.provider_quota_definitions from anon;
grant select on table public.provider_quota_definitions to authenticated;
grant all on table public.provider_quota_definitions to service_role;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'provider_configurations',
    'provider_quota_counters',
    'provider_usage_records',
    'provider_health_checks',
    'provider_error_logs',
    'provider_routing_logs',
    'provider_benchmarks',
    'search_cache',
    'extraction_cache',
    'crawl_jobs',
    'crawl_results',
    'discovery_runs',
    'intelligence_jobs'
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
    execute format('revoke all on table public.%I from anon', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', tbl);
    execute format('grant all on table public.%I to service_role', tbl);
  end loop;
end $$;

revoke all on function public.increment_provider_quota_counter(uuid, text, text, text, text, integer, integer, numeric) from public, anon;
grant execute on function public.increment_provider_quota_counter(uuid, text, text, text, text, integer, integer, numeric) to authenticated, service_role;

revoke all on function public.claim_due_intelligence_jobs(integer, integer) from public, anon, authenticated;
grant execute on function public.claim_due_intelligence_jobs(integer, integer) to service_role;
