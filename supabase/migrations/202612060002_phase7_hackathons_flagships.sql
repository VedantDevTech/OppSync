-- ==============================================================================
-- OppSync Phase 7 Migration: Autonomous AI Hackathon Tracker, Flagship
-- Competition Watchlists, Independent Editions, Problem Statement Intelligence,
-- Team Skill Gap Analysis, Rounds, Submissions & Preparation Workspace
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend shared Phase 6 `discovery_jobs` & `followed_organizations`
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
      'hackathon_daily_report'
    )
  );

alter table public.followed_organizations
  add column if not exists entity_kind text not null default 'company'
  check (entity_kind in ('company', 'organizer', 'university'));

-- ------------------------------------------------------------------------------
-- 2. User Hackathon Search, Location, Mode & Notification Preferences
-- ------------------------------------------------------------------------------
create table if not exists public.hackathon_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  current_city text,
  preferred_cities text[] not null default '{}',
  preferred_states text[] not null default '{}',
  preferred_countries text[] not null default '{}',
  max_travel_distance_km integer not null default 150
    check (max_travel_distance_km between 5 and 20000),
  willing_to_travel boolean not null default false,
  travel_budget text,
  accommodation_required boolean not null default false,
  allow_online boolean not null default true,
  allow_offline boolean not null default true,
  allow_hybrid boolean not null default true,
  free_only boolean not null default false,
  include_national_flagship_outside_radius boolean not null default true,
  preferred_themes text[] not null default '{}',
  preferred_domains text[] not null default '{}',
  min_team_size integer not null default 1 check (min_team_size between 1 and 20),
  max_team_size integer not null default 6 check (max_team_size between 1 and 20),
  notify_mode text not null default 'daily_digest'
    check (notify_mode in ('immediate', 'daily_digest', 'weekly_digest')),
  notify_flagship boolean not null default true,
  notify_nearby boolean not null default true,
  notify_corporate boolean not null default true,
  notify_university boolean not null default true,
  notify_eligible_only boolean not null default true,
  notify_deadline_extensions boolean not null default true,
  min_relevance_threshold integer not null default 35
    check (min_relevance_threshold between 0 and 100),
  updated_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 3. Flagship Competition Watchlists & Independent Annual Editions
-- ------------------------------------------------------------------------------
create table if not exists public.flagship_competitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  competition_name text not null,
  organizer_name text not null,
  competition_kind text not null default 'corporate'
    check (competition_kind in ('corporate', 'university', 'national', 'international', 'other')),
  official_website text,
  known_official_sources text[] not null default '{}',
  typical_announcement_period text,
  monitoring_instructions text,
  monitoring_enabled boolean not null default true,
  notifications_enabled boolean not null default true,
  scan_frequency text not null default 'daily'
    check (scan_frequency in ('6h', '12h', 'daily', '2d', 'weekly', 'manual')),
  preferred_scan_time text not null default '08:00',
  timezone text not null default 'UTC',
  last_checked_at timestamptz,
  next_scheduled_check_at timestamptz,
  source_evidence jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, competition_name)
);

create index if not exists idx_flagship_competitions_user
  on public.flagship_competitions(user_id, monitoring_enabled);

drop trigger if exists trg_flagship_competitions_updated_at on public.flagship_competitions;
create trigger trg_flagship_competitions_updated_at
  before update on public.flagship_competitions
  for each row execute function public.set_updated_at();

create table if not exists public.competition_editions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  flagship_competition_id uuid references public.flagship_competitions(id) on delete cascade,
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  competition_name text not null,
  organizer_name text not null,
  edition_year integer check (edition_year is null or edition_year between 2020 and 2040),
  edition_identifier text not null,
  official_announcement_url text,
  registration_url text,
  announcement_date date,
  registration_open_date date,
  registration_deadline date,
  event_start_date date,
  event_end_date date,
  edition_status text not null default 'unknown'
    check (edition_status in (
      'previous_edition',
      'awaiting_announcement',
      'officially_announced',
      'registration_upcoming',
      'registration_open',
      'registration_closed',
      'in_progress',
      'results_announced',
      'cancelled',
      'unknown'
    )),
  is_estimated_prediction boolean not null default false,
  eligibility_summary text,
  change_notes text,
  evidence_urls text[] not null default '{}',
  verified_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (flagship_competition_id, edition_identifier)
);

create index if not exists idx_competition_editions_user
  on public.competition_editions(user_id, flagship_competition_id, edition_year desc);

drop trigger if exists trg_competition_editions_updated_at on public.competition_editions;
create trigger trg_competition_editions_updated_at
  before update on public.competition_editions
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Problem Statements & AI Ideation
-- ------------------------------------------------------------------------------
create table if not exists public.hackathon_problem_statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  ps_code text,
  title text not null,
  domain text,
  official_description text not null,
  target_users text,
  expected_solution text,
  deliverables text[] not null default '{}',
  technical_constraints text[] not null default '{}',
  evaluation_criteria text[] not null default '{}',
  mandatory_technologies text[] not null default '{}',
  submission_instructions text,
  source_url text,
  ai_analysis jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_hackathon_ps_user
  on public.hackathon_problem_statements(user_id, created_at desc);

drop trigger if exists trg_hackathon_ps_updated_at on public.hackathon_problem_statements;
create trigger trg_hackathon_ps_updated_at
  before update on public.hackathon_problem_statements
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. Hackathon Participation, History, Teams, Rounds, Submissions & Ideas
-- ------------------------------------------------------------------------------
create table if not exists public.hackathon_participations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  edition_id uuid references public.competition_editions(id) on delete set null,
  participation_status text not null default 'discovered'
    check (participation_status in (
      'discovered',
      'interested',
      'preparing',
      'team_formation',
      'registered',
      'ps_selected',
      'idea_pending',
      'idea_submitted',
      'prototype_in_progress',
      'prototype_submitted',
      'under_evaluation',
      'shortlisted',
      'round_qualified',
      'finalist',
      'winner',
      'runner_up',
      'completed',
      'not_selected',
      'withdrawn',
      'archived'
    )),
  custom_status_label text,
  participation_mode text not null default 'unknown'
    check (participation_mode in ('online', 'offline', 'hybrid', 'unknown')),
  selected_ps_id uuid references public.hackathon_problem_statements(id) on delete set null,
  selected_idea_title text,
  project_title text,
  project_description text,
  tech_stack text[] not null default '{}',
  feasibility_status text not null default 'insufficient_info'
    check (feasibility_status in (
      'feasible',
      'requires_preparation',
      'requires_team',
      'scheduling_conflict',
      'travel_required',
      'insufficient_info'
    )),
  feasibility_notes text,
  prep_plan jsonb,
  outcome_rank text,
  prize_received text,
  certificate_url text,
  official_result_url text,
  personal_contribution text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, opportunity_id)
);

create index if not exists idx_hackathon_participations_user
  on public.hackathon_participations(user_id, participation_status, updated_at desc);

drop trigger if exists trg_hackathon_participations_updated_at on public.hackathon_participations;
create trigger trg_hackathon_participations_updated_at
  before update on public.hackathon_participations
  for each row execute function public.set_updated_at();

create table if not exists public.hackathon_participation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid not null references public.hackathon_participations(id) on delete cascade,
  previous_status text,
  new_status text not null,
  note text,
  changed_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.hackathon_teams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid not null references public.hackathon_participations(id) on delete cascade,
  team_name text not null,
  leader_name text,
  required_min_size integer not null default 1 check (required_min_size between 1 and 20),
  required_max_size integer not null default 4 check (required_max_size between 1 and 20),
  formation_deadline date,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (participation_id)
);

drop trigger if exists trg_hackathon_teams_updated_at on public.hackathon_teams;
create trigger trg_hackathon_teams_updated_at
  before update on public.hackathon_teams
  for each row execute function public.set_updated_at();

create table if not exists public.hackathon_team_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  team_id uuid not null references public.hackathon_teams(id) on delete cascade,
  member_name text not null,
  role_name text not null default 'Developer',
  skills text[] not null default '{}',
  contact_note text,
  responsibility text,
  is_user boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.hackathon_rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid not null references public.hackathon_participations(id) on delete cascade,
  round_order integer not null default 1,
  title text not null,
  start_date date,
  deadline_date date,
  submission_requirements text,
  evaluation_criteria text,
  status text not null default 'upcoming'
    check (status in ('upcoming', 'in_progress', 'submitted', 'qualified', 'not_selected', 'completed')),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_hackathon_rounds_updated_at on public.hackathon_rounds;
create trigger trg_hackathon_rounds_updated_at
  before update on public.hackathon_rounds
  for each row execute function public.set_updated_at();

create table if not exists public.hackathon_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid not null references public.hackathon_participations(id) on delete cascade,
  round_id uuid references public.hackathon_rounds(id) on delete set null,
  version_number integer not null default 1,
  problem_statement_title text,
  idea_writeup text,
  solution_description text,
  github_url text,
  live_demo_url text,
  video_demo_url text,
  presentation_url text,
  diagram_url text,
  doc_url text,
  submission_ref text,
  submitted_at timestamptz,
  checklist jsonb not null default '[]'::jsonb,
  completion_percentage integer not null default 0 check (completion_percentage between 0 and 100),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_hackathon_submissions_updated_at on public.hackathon_submissions;
create trigger trg_hackathon_submissions_updated_at
  before update on public.hackathon_submissions
  for each row execute function public.set_updated_at();

create table if not exists public.hackathon_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  problem_statement_id uuid references public.hackathon_problem_statements(id) on delete set null,
  participation_id uuid references public.hackathon_participations(id) on delete set null,
  title text not null,
  summary text not null,
  features text[] not null default '{}',
  tech_stack text[] not null default '{}',
  gemini_integration_notes text,
  cloud_architecture text,
  mvp_scope text,
  roadmap text[] not null default '{}',
  demo_flow text,
  presentation_outline text[] not null default '{}',
  technical_risks text[] not null default '{}',
  is_ai_generated boolean not null default true,
  saved_for_career_assets boolean not null default false,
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
    'hackathon_preferences',
    'flagship_competitions',
    'competition_editions',
    'hackathon_problem_statements',
    'hackathon_participations',
    'hackathon_participation_history',
    'hackathon_teams',
    'hackathon_team_members',
    'hackathon_rounds',
    'hackathon_submissions',
    'hackathon_ideas'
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
