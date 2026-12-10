-- ==============================================================================
-- OppSync Phase 9 Migration: Multi-API Social & YouTube Intelligence Integration
-- Additive & idempotent; preserves all Phase 1-8.5 data, policies, and grants.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Register YouTube Data API v3 in Provider Capabilities & Quota Definitions
-- ------------------------------------------------------------------------------
alter table public.provider_capabilities
  drop constraint if exists provider_capabilities_provider_name_check;

alter table public.provider_capabilities
  add constraint provider_capabilities_provider_name_check
  check (
    provider_name in (
      'gemini',
      'groq',
      'tavily',
      'exa',
      'serper',
      'firecrawl',
      'scrapy_cloud',
      'youtube'
    )
  );

alter table public.provider_quota_definitions
  drop constraint if exists provider_quota_definitions_provider_name_check;

alter table public.provider_quota_definitions
  add constraint provider_quota_definitions_provider_name_check
  check (
    provider_name in (
      'gemini',
      'groq',
      'tavily',
      'exa',
      'serper',
      'firecrawl',
      'scrapy_cloud',
      'youtube'
    )
  );

alter table public.provider_quota_definitions
  drop constraint if exists provider_quota_definitions_billing_model_check;

alter table public.provider_quota_definitions
  add constraint provider_quota_definitions_billing_model_check
  check (
    billing_model in (
      'model_rpm_rpd',
      'monthly_credits',
      'monthly_usd_credit',
      'lifetime_intro_credits',
      'compute_units',
      'daily_quota_units'
    )
  );

alter table public.provider_configurations
  drop constraint if exists provider_configurations_provider_name_check;

alter table public.provider_configurations
  add constraint provider_configurations_provider_name_check
  check (
    provider_name in (
      'gemini',
      'groq',
      'tavily',
      'exa',
      'serper',
      'firecrawl',
      'scrapy_cloud',
      'youtube'
    )
  );

insert into public.provider_capabilities (
  provider_name, display_name, supports_web_search, supports_semantic_search,
  supports_targeted_search, supports_structured_ai, supports_summarization,
  supports_advanced_reasoning, supports_multimodal, supports_page_extraction,
  supports_crawling, primary_responsibilities, default_routing_role
) values (
  'youtube',
  'YouTube Data API v3',
  true,
  false,
  true,
  false,
  false,
  false,
  false,
  true,
  false,
  '{youtube_channel_resolution,rss_first_polling,video_metadata_batch,youtube_discovery_search}',
  'youtube_discovery'
)
on conflict (provider_name) do update set
  display_name = excluded.display_name,
  supports_web_search = excluded.supports_web_search,
  supports_targeted_search = excluded.supports_targeted_search,
  supports_page_extraction = excluded.supports_page_extraction,
  primary_responsibilities = excluded.primary_responsibilities,
  default_routing_role = excluded.default_routing_role,
  updated_at = timezone('utc', now());

insert into public.provider_quota_definitions (
  provider_name, billing_model, rpm_limit, rpd_limit, tpm_limit, tpd_limit,
  monthly_credit_limit, lifetime_credit_limit, max_concurrent_jobs, assumption_notes
) values (
  'youtube',
  'daily_quota_units',
  60,
  10000,
  null,
  null,
  null,
  null,
  2,
  'YouTube Data API v3 default project quota (10,000 units/day planning budget; channels/playlistItems/videos = 1 unit, search.list = 100 units, Atom RSS/oEmbed = 0 units).'
)
on conflict (provider_name) do update set
  billing_model = excluded.billing_model,
  rpd_limit = excluded.rpd_limit,
  assumption_notes = excluded.assumption_notes,
  updated_at = timezone('utc', now());

-- ------------------------------------------------------------------------------
-- 2. Enrich YouTube Channels & Processed Videos Cache Columns
-- ------------------------------------------------------------------------------
alter table public.youtube_channels
  add column if not exists thumbnail_url text,
  add column if not exists uploads_playlist_id text,
  add column if not exists priority_level integer not null default 5,
  add column if not exists custom_keywords text[] not null default '{}',
  add column if not exists last_error text,
  add column if not exists last_successful_scan_at timestamptz,
  add column if not exists last_processed_video_id text;

alter table public.youtube_channels
  drop constraint if exists youtube_channels_priority_level_check;

alter table public.youtube_channels
  add constraint youtube_channels_priority_level_check
  check (priority_level between 1 and 10);

alter table public.youtube_videos_processed
  add column if not exists thumbnail_url text,
  add column if not exists analysis_method text not null default 'none';

alter table public.youtube_videos_processed
  drop constraint if exists youtube_videos_processed_analysis_method_check;

alter table public.youtube_videos_processed
  add constraint youtube_videos_processed_analysis_method_check
  check (
    analysis_method in (
      'none',
      'gemini_video_multimodal',
      'metadata_and_captions',
      'metadata_text',
      'manual_transcript'
    )
  );

-- ------------------------------------------------------------------------------
-- 3. Extend Shared Discovery Results & Jobs for Scam/Fee Risk & Lifecycle Honesty
-- ------------------------------------------------------------------------------
alter table public.discovery_results
  add column if not exists fee_classification text not null default 'unknown',
  add column if not exists risk_flags text[] not null default '{}',
  add column if not exists evidence_freshness_at timestamptz;

alter table public.discovery_results
  drop constraint if exists discovery_results_fee_classification_check;

alter table public.discovery_results
  add constraint discovery_results_fee_classification_check
  check (fee_classification in ('free', 'optional_paid', 'mandatory_paid', 'unknown'));

alter table public.discovery_results
  drop constraint if exists discovery_results_verification_status_check;

alter table public.discovery_results
  add constraint discovery_results_verification_status_check
  check (
    verification_status in (
      'officially_verified',
      'partially_verified',
      'unverified',
      'upcoming_announcement',
      'conflicting_information',
      'expired',
      'suspicious'
    )
  );

alter table public.discovery_jobs
  drop constraint if exists discovery_jobs_status_check;

alter table public.discovery_jobs
  add constraint discovery_jobs_status_check
  check (
    status in (
      'queued',
      'processing',
      'completed',
      'partially_completed',
      'failed',
      'cancelled',
      'deferred'
    )
  );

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
      'youtube_intelligent_search',
      'autonomous_social_discovery',
      'social_verification',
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

create index if not exists idx_discovery_results_fee_status
  on public.discovery_results(user_id, domain_type, fee_classification, publication_gate);
