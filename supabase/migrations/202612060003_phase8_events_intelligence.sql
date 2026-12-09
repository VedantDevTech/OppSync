-- ==============================================================================
-- OppSync Phase 8 Migration: Autonomous AI Event Tracker, Location Priority
-- Intelligence, Community & Organizer Watchlists, Agenda & Session Planner,
-- Attendance / Approval / Ticket Tracking, Learning Journals & Benefits
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend shared Phase 6 & 7 tables without duplicating engines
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
      'event_daily_report'
    )
  );

alter table public.followed_organizations
  drop constraint if exists followed_organizations_entity_kind_check;

alter table public.followed_organizations
  add constraint followed_organizations_entity_kind_check
  check (entity_kind in ('company', 'organizer', 'university', 'community'));

alter table public.flagship_competitions
  add column if not exists series_domain text not null default 'hackathon'
    check (series_domain in ('hackathon', 'event')),
  add column if not exists known_locations text[] not null default '{}';

alter table public.discovery_results
  drop constraint if exists discovery_results_publication_gate_check;

alter table public.discovery_results
  add constraint discovery_results_publication_gate_check
  check (
    publication_gate in (
      'verified_open',
      'upcoming',
      'approval_required',
      'waitlist',
      'review_queue',
      'closed',
      'completed',
      'cancelled',
      'suspicious'
    )
  );

-- ------------------------------------------------------------------------------
-- 2. User Event Discovery, Location Priority & Format Preferences
-- ------------------------------------------------------------------------------
create table if not exists public.event_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  current_city text,
  preferred_cities text[] not null default '{}',
  regional_cities text[] not null default '{}',
  national_cities text[] not null default '{}',
  preferred_states text[] not null default '{}',
  preferred_countries text[] not null default '{}',
  max_travel_distance_km integer not null default 120
    check (max_travel_distance_km between 5 and 20000),
  willing_to_travel boolean not null default false,
  travel_budget text,
  accommodation_required boolean not null default false,
  allow_online boolean not null default true,
  allow_offline boolean not null default true,
  allow_hybrid boolean not null default true,
  free_only boolean not null default false,
  max_registration_fee numeric(10, 2),
  include_national_flagship_outside_radius boolean not null default true,
  preferred_topics text[] not null default '{}',
  preferred_formats text[] not null default '{}',
  experience_level text not null default 'any'
    check (experience_level in ('any', 'beginner', 'intermediate', 'advanced')),
  weekend_only boolean not null default false,
  preferred_event_days text[] not null default '{}',
  preferred_event_times text,
  notify_mode text not null default 'daily_digest'
    check (notify_mode in ('immediate', 'daily_digest', 'weekly_digest')),
  notify_nearby boolean not null default true,
  notify_corporate boolean not null default true,
  notify_flagship boolean not null default true,
  notify_free_workshops boolean not null default true,
  notify_communities boolean not null default true,
  notify_schedule_changes boolean not null default true,
  min_relevance_threshold integer not null default 35
    check (min_relevance_threshold between 0 and 100),
  updated_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 3. Event Agendas & Personalized Sessions
-- ------------------------------------------------------------------------------
create table if not exists public.event_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  title text not null,
  speaker_name text,
  speaker_role text,
  description text,
  topics text[] not null default '{}',
  track text,
  room_or_venue text,
  experience_level text,
  prerequisites text,
  start_at timestamptz,
  end_at timestamptz,
  is_selected boolean not null default false,
  ai_recommended boolean not null default false,
  ai_reason text,
  has_conflict boolean not null default false,
  calendar_event_id uuid references public.calendar_events(id) on delete set null,
  source_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_event_sessions_opp
  on public.event_sessions(user_id, opportunity_id, start_at);

drop trigger if exists trg_event_sessions_updated_at on public.event_sessions;
create trigger trg_event_sessions_updated_at
  before update on public.event_sessions
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 4. Event Attendance, Registration, Approval & Private Tickets
-- ------------------------------------------------------------------------------
create table if not exists public.event_participations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  discovery_result_id uuid references public.discovery_results(id) on delete set null,
  attendance_status text not null default 'interested'
    check (attendance_status in (
      'discovered',
      'interested',
      'saved',
      'planning_to_register',
      'registered',
      'approval_pending',
      'approved',
      'waitlisted',
      'registration_rejected',
      'preparing',
      'attending',
      'attended',
      'partially_attended',
      'missed',
      'cancelled',
      'archived'
    )),
  approval_status text not null default 'not_required'
    check (approval_status in (
      'not_required',
      'submitted',
      'approval_pending',
      'approved',
      'waitlisted',
      'rejected',
      'invitation_received'
    )),
  registration_date date,
  registration_ref text,
  ticket_label text,
  payment_status text not null default 'not_applicable'
    check (payment_status in ('not_applicable', 'free', 'pending', 'paid', 'refunded')),
  amount_paid text,
  check_in_instructions text,
  venue_address text,
  map_url text,
  travel_time_notes text,
  transport_cost_note text,
  departure_at text,
  accommodation_note text,
  required_equipment text,
  prep_plan jsonb,
  networking_prep jsonb,
  post_event_followup jsonb,
  certificate_title text,
  certificate_issuer text,
  certificate_issue_date date,
  certificate_id_code text,
  certificate_url text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, opportunity_id)
);

create index if not exists idx_event_participations_user
  on public.event_participations(user_id, attendance_status, updated_at desc);

drop trigger if exists trg_event_participations_updated_at on public.event_participations;
create trigger trg_event_participations_updated_at
  before update on public.event_participations
  for each row execute function public.set_updated_at();

create table if not exists public.event_participation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid not null references public.event_participations(id) on delete cascade,
  previous_status text,
  new_status text not null,
  note text,
  changed_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 5. Event Learning Journals, Resources & Verified Benefits (Vouchers/Credits)
-- ------------------------------------------------------------------------------
create table if not exists public.event_learning_journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  participation_id uuid references public.event_participations(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  sessions_attended text[] not null default '{}',
  topics_learned text[] not null default '{}',
  important_concepts text,
  technical_notes text not null,
  project_ideas text,
  action_items text,
  reflections text,
  ai_summary text,
  links text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_event_journals_updated_at on public.event_learning_journals;
create trigger trg_event_journals_updated_at
  before update on public.event_learning_journals
  for each row execute function public.set_updated_at();

create table if not exists public.event_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  title text not null,
  resource_type text not null default 'documentation'
    check (resource_type in ('slides', 'repo', 'documentation', 'tutorial', 'recording', 'sample_project', 'article', 'other')),
  url text,
  topic text,
  notes text,
  is_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.event_benefits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  benefit_type text not null default 'other'
    check (benefit_type in ('voucher', 'discount', 'cloud_credit', 'training_credit', 'certificate', 'swag', 'networking', 'other')),
  title text not null,
  eligibility_note text,
  claim_process text,
  claim_deadline date,
  expiry_date date,
  official_source_url text,
  is_saved_opportunity boolean not null default false,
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
    'event_preferences',
    'event_sessions',
    'event_participations',
    'event_participation_history',
    'event_learning_journals',
    'event_resources',
    'event_benefits'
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
