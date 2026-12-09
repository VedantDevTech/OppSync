-- ==============================================================================
-- OppSync Phase 9 Migration: YouTube & Public Social Media Discovery Integrations
-- Non-destructive extension of shared Phase 6-8 discovery infrastructure
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend shared Phase 6-8 discovery tables without duplicating engines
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
      'social_daily_report'
    )
  );

alter table public.followed_organizations
  drop constraint if exists followed_organizations_entity_kind_check;

alter table public.followed_organizations
  add constraint followed_organizations_entity_kind_check
  check (
    entity_kind in (
      'company',
      'organizer',
      'university',
      'community',
      'youtube_channel',
      'social_creator'
    )
  );

alter table public.discovery_results
  add column if not exists social_platform text,
  add column if not exists social_post_url text,
  add column if not exists source_video_id text,
  add column if not exists source_video_timestamp text;

create index if not exists idx_discovery_results_domain_gate
  on public.discovery_results(user_id, domain_type, publication_gate, discovered_at desc);

-- ------------------------------------------------------------------------------
-- 2. User Social & YouTube Monitoring Preferences
-- ------------------------------------------------------------------------------
create table if not exists public.social_monitoring_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  enable_youtube_discovery boolean not null default true,
  enable_public_social_signals boolean not null default true,
  youtube_metadata_prefilter boolean not null default true,
  auto_cross_verify_official boolean not null default true,
  prefer_multimodal_video boolean not null default true,
  target_domains text[] not null default '{internship,hackathon,event}',
  preferred_channels text[] not null default '{}',
  excluded_keywords text[] not null default '{vlog,podcast drama,reaction,clickbait}',
  min_video_duration_sec integer not null default 30
    check (min_video_duration_sec between 0 and 3600),
  max_video_duration_sec integer not null default 3600
    check (max_video_duration_sec between 60 and 21600),
  notify_mode text not null default 'daily_digest'
    check (notify_mode in ('instant', 'daily_digest', 'weekly', 'muted')),
  min_relevance_threshold integer not null default 35
    check (min_relevance_threshold between 0 and 100),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_social_monitoring_preferences_updated_at on public.social_monitoring_preferences;
create trigger trg_social_monitoring_preferences_updated_at
  before update on public.social_monitoring_preferences
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. Followed YouTube Channels & Pre-Filtered Video Ledger
-- ------------------------------------------------------------------------------
create table if not exists public.youtube_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  followed_org_id uuid references public.followed_organizations(id) on delete set null,
  discovery_source_id uuid references public.discovery_sources(id) on delete set null,
  channel_id text,
  channel_handle text,
  channel_name text not null,
  channel_url text not null,
  rss_feed_url text,
  category text not null default 'mixed'
    check (category in ('internships', 'hackathons', 'events', 'tech_news', 'career_creator', 'official_company', 'mixed')),
  target_domain_scope text[] not null default '{internship,hackathon,event}',
  scan_frequency text not null default 'daily'
    check (scan_frequency in ('hourly', 'every_6h', 'every_12h', 'daily', 'weekly', 'manual')),
  status text not null default 'active'
    check (status in ('active', 'paused', 'limited_access', 'error')),
  prefer_video_ai boolean not null default true,
  last_video_id text,
  last_scanned_at timestamptz,
  next_scheduled_scan_at timestamptz,
  videos_evaluated_count integer not null default 0,
  opportunities_extracted_count integer not null default 0,
  source_health_notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, channel_url)
);

drop trigger if exists trg_youtube_channels_updated_at on public.youtube_channels;
create trigger trg_youtube_channels_updated_at
  before update on public.youtube_channels
  for each row execute function public.set_updated_at();

create index if not exists idx_youtube_channels_user_status
  on public.youtube_channels(user_id, status, next_scheduled_scan_at);

create table if not exists public.youtube_videos_processed (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  channel_ref_id uuid references public.youtube_channels(id) on delete cascade,
  video_id text not null,
  video_url text not null,
  title text not null,
  channel_title text,
  published_at timestamptz,
  duration_seconds integer,
  description_excerpt text,
  prefilter_status text not null default 'relevant'
    check (prefilter_status in ('relevant', 'skipped_irrelevant', 'analyzed', 'quota_deferred', 'error')),
  prefilter_score integer not null default 0
    check (prefilter_score between 0 and 100),
  prefilter_reason text,
  analysis_mode text not null default 'none'
    check (analysis_mode in ('none', 'metadata_text', 'gemini_video_multimodal')),
  model_used text,
  extracted_count integer not null default 0,
  timestamps_extracted jsonb not null default '[]'::jsonb,
  official_urls_found text[] not null default '{}',
  error_detail text,
  analyzed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, video_id)
);

create index if not exists idx_youtube_videos_processed_user_status
  on public.youtube_videos_processed(user_id, prefilter_status, created_at desc);

-- ------------------------------------------------------------------------------
-- 4. Strict Per-User Row Level Security & Least-Privilege Grants
-- ------------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'social_monitoring_preferences',
    'youtube_channels',
    'youtube_videos_processed'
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
