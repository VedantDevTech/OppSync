-- ==============================================================================
-- OppSync Phase 3 Migration: Centralized Opportunity Management Architecture
-- Tables: opportunity_categories, opportunities, opportunity_sources,
--         opportunity_events, opportunity_evidence, opportunity_bookmarks,
--         tags, opportunity_tags, opportunity_custom_field_definitions,
--         opportunity_attachments, opportunity_notes,
--         opportunity_status_history, opportunity_activity,
--         applications, dashboard_preferences
-- Security: Row Level Security (RLS) enabled on 100% of tables
-- ==============================================================================

-- 1. opportunity_categories (per-user defaults + custom categories & subcategories)
create table if not exists public.opportunity_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  parent_category_id uuid references public.opportunity_categories(id) on delete set null,
  slug text not null,
  name text not null,
  icon text not null default 'Compass',
  color text not null default '#4F46E5',
  sort_order integer not null default 0,
  is_system boolean not null default false,
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, slug)
);

create index if not exists idx_opportunity_categories_user_sort
  on public.opportunity_categories(user_id, is_archived, sort_order);

drop trigger if exists trg_opportunity_categories_updated_at on public.opportunity_categories;
create trigger trg_opportunity_categories_updated_at
  before update on public.opportunity_categories
  for each row execute function public.set_updated_at();

-- 2. opportunities (canonical centralized opportunity records)
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  created_by_user_id uuid references public.user_profiles(id) on delete set null,
  is_global boolean not null default false,
  category_id uuid references public.opportunity_categories(id) on delete restrict,
  subcategory text,

  -- Basic information
  title text not null,
  organization text,
  organization_logo_url text,
  short_description text,
  detailed_description text,
  official_website_url text,
  application_url text,
  source_url text,
  discovery_source text,
  discovery_method text not null default 'manual'
    check (discovery_method in ('manual', 'quick_save', 'csv_import', 'json_import', 'smart_import', 'autonomous', 'source_scan', 'social')),
  enrichment_status text not null default 'complete'
    check (enrichment_status in ('pending_enrichment', 'complete')),

  -- Eligibility
  education_requirements text,
  degree_requirements text,
  academic_year_requirements text,
  graduation_year_min integer,
  graduation_year_max integer,
  academic_score_requirements text,
  required_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  experience_requirements text,
  location_restrictions text,
  work_authorization_requirements text,
  additional_eligibility text,
  eligibility_status text not null default 'unknown'
    check (eligibility_status in ('eligible', 'potentially_eligible', 'unclear', 'not_eligible', 'unknown')),

  -- Date & Time (date-only deadlines preserve NULL deadline_at & deadline_precision='date')
  announcement_date date,
  registration_open_date date,
  deadline_date date,
  deadline_at timestamptz,
  deadline_precision text not null default 'unknown'
    check (deadline_precision in ('date', 'datetime', 'unknown')),
  event_start_date date,
  event_end_date date,
  assessment_date date,
  interview_date date,
  result_date date,
  timezone text not null default 'UTC',

  -- Financial & Participation
  stipend_text text,
  salary_text text,
  prize_text text,
  registration_fee_text text,
  is_free boolean,
  currency text,
  duration_text text,
  participation_mode text not null default 'unknown'
    check (participation_mode in ('online', 'offline', 'hybrid', 'unknown')),
  team_size_text text,
  location_text text,
  travel_requirements text,

  -- Personal Organization
  priority text not null default 'normal'
    check (priority in ('critical', 'high', 'medium', 'normal', 'low')),
  application_status text not null default 'saved'
    check (application_status in (
      'discovered', 'saved', 'interested', 'preparing', 'applied',
      'assessment', 'interview', 'shortlisted', 'selected', 'rejected',
      'completed', 'expired', 'archived'
    )),
  is_archived boolean not null default false,
  archived_at timestamptz,
  deleted_at timestamptz,
  custom_fields jsonb not null default '{}'::jsonb,

  -- Verification & Registration (kept strictly separate from application_status)
  verification_status text not null default 'user_provided'
    check (verification_status in (
      'user_provided', 'unverified', 'partially_verified',
      'officially_verified', 'upcoming_announcement', 'suspicious'
    )),
  registration_status text not null default 'unknown'
    check (registration_status in ('unknown', 'upcoming', 'open', 'closed', 'cancelled')),
  verification_notes text,
  last_verified_at timestamptz,

  -- Future AI / Discovery extensibility (null until Phase 5+)
  ai_summary text,
  relevance_score numeric(5,2),
  matching_skills text[] not null default '{}',
  missing_skills text[] not null default '{}',
  extraction_confidence numeric(4,3),
  ai_recommendations jsonb,
  discovery_agent_id uuid,
  source_config_id uuid,
  last_source_scan_at timestamptz,
  source_change_history jsonb not null default '[]'::jsonb,

  -- Deduplication & External IDs
  normalized_application_url text,
  normalized_source_url text,
  dedupe_fingerprint text,
  external_listing_id text,
  edition text,

  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunities_user_active
  on public.opportunities(user_id, is_archived, deleted_at, created_at desc);
create index if not exists idx_opportunities_user_status
  on public.opportunities(user_id, application_status);
create index if not exists idx_opportunities_user_priority
  on public.opportunities(user_id, priority);
create index if not exists idx_opportunities_user_category
  on public.opportunities(user_id, category_id);
create index if not exists idx_opportunities_user_deadline
  on public.opportunities(user_id, deadline_date) where deleted_at is null;
create index if not exists idx_opportunities_dedupe_fingerprint
  on public.opportunities(user_id, dedupe_fingerprint) where deleted_at is null;
create index if not exists idx_opportunities_norm_app_url
  on public.opportunities(user_id, normalized_application_url) where normalized_application_url is not null and deleted_at is null;

drop trigger if exists trg_opportunities_updated_at on public.opportunities;
create trigger trg_opportunities_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

-- 3. opportunity_sources
create table if not exists public.opportunity_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  source_type text not null default 'manual',
  source_url text,
  source_label text,
  external_listing_id text,
  discovered_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_sources_opp on public.opportunity_sources(opportunity_id);

-- 4. opportunity_events (multiple related dates per opportunity)
create table if not exists public.opportunity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  event_kind text not null default 'custom',
  title text not null,
  event_date date,
  event_at timestamptz,
  precision text not null default 'date' check (precision in ('date', 'datetime', 'unknown')),
  timezone text not null default 'UTC',
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_events_opp on public.opportunity_events(opportunity_id);

-- 5. opportunity_evidence
create table if not exists public.opportunity_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  evidence_type text not null default 'user_link',
  evidence_url text,
  snippet text,
  verified_by text not null default 'user',
  captured_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_evidence_opp on public.opportunity_evidence(opportunity_id);

-- 6. opportunity_bookmarks (canonical Important Opportunities references + pinning)
create table if not exists public.opportunity_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  is_pinned boolean not null default false,
  pin_order integer not null default 0,
  importance_reason text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, opportunity_id)
);

create index if not exists idx_opportunity_bookmarks_user_pin
  on public.opportunity_bookmarks(user_id, is_pinned desc, pin_order asc, created_at desc);

drop trigger if exists trg_opportunity_bookmarks_updated_at on public.opportunity_bookmarks;
create trigger trg_opportunity_bookmarks_updated_at
  before update on public.opportunity_bookmarks
  for each row execute function public.set_updated_at();

-- 7. tags & opportunity_tags
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  name text not null,
  color text not null default '#4F46E5',
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name)
);

create index if not exists idx_tags_user on public.tags(user_id, name);

create table if not exists public.opportunity_tags (
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (opportunity_id, tag_id)
);

create index if not exists idx_opportunity_tags_tag on public.opportunity_tags(tag_id);

-- 8. opportunity_custom_field_definitions
create table if not exists public.opportunity_custom_field_definitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  category_id uuid references public.opportunity_categories(id) on delete set null,
  field_key text not null,
  label text not null,
  field_type text not null
    check (field_type in ('text', 'number', 'date', 'checkbox', 'single_select', 'multi_select', 'url', 'notes')),
  options text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, field_key)
);

-- 9. opportunity_attachments (private Supabase Storage metadata)
create table if not exists public.opportunity_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  storage_bucket text not null default 'opportunity-attachments',
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  attachment_kind text not null default 'supporting_file',
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_attachments_opp on public.opportunity_attachments(opportunity_id);

-- 10. opportunity_notes (private personal notes)
create table if not exists public.opportunity_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  title text,
  content text not null,
  note_category text not null default 'general',
  is_private boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_notes_opp on public.opportunity_notes(opportunity_id, updated_at desc);

drop trigger if exists trg_opportunity_notes_updated_at on public.opportunity_notes;
create trigger trg_opportunity_notes_updated_at
  before update on public.opportunity_notes
  for each row execute function public.set_updated_at();

-- 11. opportunity_status_history
create table if not exists public.opportunity_status_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  from_status text,
  to_status text not null,
  note text,
  changed_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_status_history_opp
  on public.opportunity_status_history(opportunity_id, changed_at desc);

-- 12. opportunity_activity
create table if not exists public.opportunity_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  action_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_opportunity_activity_user_created
  on public.opportunity_activity(user_id, created_at desc);
create index if not exists idx_opportunity_activity_opp
  on public.opportunity_activity(opportunity_id, created_at desc);

-- 13. applications
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  application_date date,
  status text not null default 'preparing',
  reference_number text,
  resume_version text,
  application_notes text,
  assessment_info text,
  interview_info text,
  result_text text,
  follow_up_date date,
  timeline jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, opportunity_id)
);

create index if not exists idx_applications_user on public.applications(user_id, application_date desc);

drop trigger if exists trg_applications_updated_at on public.applications;
create trigger trg_applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- 14. dashboard_preferences
create table if not exists public.dashboard_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  layout_density text not null default 'comfortable' check (layout_density in ('compact', 'comfortable')),
  widget_order text[] not null default array[
    'overview_metrics',
    'upcoming_deadlines',
    'important_opportunities',
    'category_overview',
    'application_pipeline',
    'recent_activity',
    'recent_opportunities',
    'upcoming_modules'
  ],
  hidden_widgets text[] not null default '{}',
  opportunity_table_prefs jsonb not null default '{"pageSize": 20, "hiddenColumns": []}'::jsonb,
  important_view_pref text not null default 'card' check (important_view_pref in ('card', 'table', 'list')),
  saved_filter_presets jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_dashboard_preferences_updated_at on public.dashboard_preferences;
create trigger trg_dashboard_preferences_updated_at
  before update on public.dashboard_preferences
  for each row execute function public.set_updated_at();

-- ==============================================================================
-- Row Level Security Policies (Strict Per-User Isolation)
-- ==============================================================================

alter table public.opportunity_categories enable row level security;
alter table public.opportunities enable row level security;
alter table public.opportunity_sources enable row level security;
alter table public.opportunity_events enable row level security;
alter table public.opportunity_evidence enable row level security;
alter table public.opportunity_bookmarks enable row level security;
alter table public.tags enable row level security;
alter table public.opportunity_tags enable row level security;
alter table public.opportunity_custom_field_definitions enable row level security;
alter table public.opportunity_attachments enable row level security;
alter table public.opportunity_notes enable row level security;
alter table public.opportunity_status_history enable row level security;
alter table public.opportunity_activity enable row level security;
alter table public.applications enable row level security;
alter table public.dashboard_preferences enable row level security;

create policy "Users manage own categories" on public.opportunity_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own opportunities" on public.opportunities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own opportunity sources" on public.opportunity_sources
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own opportunity events" on public.opportunity_events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own opportunity evidence" on public.opportunity_evidence
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own bookmarks" on public.opportunity_bookmarks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own tags" on public.tags
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own opportunity tags" on public.opportunity_tags
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own custom field definitions" on public.opportunity_custom_field_definitions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own attachments" on public.opportunity_attachments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own notes" on public.opportunity_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own status history" on public.opportunity_status_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own activity" on public.opportunity_activity
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own applications" on public.applications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Users manage own dashboard preferences" on public.dashboard_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ==============================================================================
-- Default Categories Seeder Function (Idempotent per User)
-- ==============================================================================

create or replace function public.ensure_default_opportunity_categories(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.opportunity_categories (user_id, slug, name, icon, color, sort_order, is_system)
  values
    (target_user_id, 'internships', 'Internships', 'Briefcase', '#4F46E5', 1, true),
    (target_user_id, 'jobs', 'Jobs', 'Building2', '#2563EB', 2, true),
    (target_user_id, 'hackathons', 'Hackathons', 'Trophy', '#7C3AED', 3, true),
    (target_user_id, 'competitions', 'Competitions', 'Award', '#D97706', 4, true),
    (target_user_id, 'technology-events', 'Technology Events', 'Sparkles', '#0EA5E9', 5, true),
    (target_user_id, 'certifications', 'Certifications', 'BadgeCheck', '#16A34A', 6, true),
    (target_user_id, 'certification-vouchers', 'Certification Vouchers', 'Ticket', '#059669', 7, true),
    (target_user_id, 'courses', 'Courses', 'BookOpen', '#0284C7', 8, true),
    (target_user_id, 'scholarships', 'Scholarships', 'GraduationCap', '#CA8A04', 9, true),
    (target_user_id, 'fellowships', 'Fellowships', 'Compass', '#4338CA', 10, true),
    (target_user_id, 'research-opportunities', 'Research Opportunities', 'Microscope', '#6366F1', 11, true),
    (target_user_id, 'campus-ambassador-programs', 'Campus Ambassador Programs', 'Megaphone', '#EC4899', 12, true),
    (target_user_id, 'student-leadership-programs', 'Student Leadership Programs', 'Users', '#8B5CF6', 13, true),
    (target_user_id, 'workshops', 'Workshops', 'Wrench', '#0D9488', 14, true),
    (target_user_id, 'webinars', 'Webinars', 'Video', '#3B82F6', 15, true),
    (target_user_id, 'online-assessments', 'Online Assessments', 'FileCheck', '#DC2626', 16, true),
    (target_user_id, 'interviews', 'Interviews', 'MessageSquare', '#1D4ED8', 17, true),
    (target_user_id, 'other-opportunities', 'Other Opportunities', 'Layers', '#64748B', 18, true)
  on conflict (user_id, slug) do nothing;

  insert into public.dashboard_preferences (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;

-- Extend handle_new_user() so new users automatically receive default categories & dashboard preferences
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  extracted_name text;
  extracted_avatar text;
begin
  extracted_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(coalesce(new.email, ''), '@', 1)
  );
  extracted_avatar := coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );

  insert into public.user_profiles (id, email, full_name, avatar_url)
  values (new.id, coalesce(new.email, ''), extracted_name, extracted_avatar)
  on conflict (id) do nothing;

  insert into public.career_profiles (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  perform public.ensure_default_opportunity_categories(new.id);

  return new;
end;
$$;

-- ==============================================================================
-- Private Storage Bucket: opportunity-attachments
-- ==============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'opportunity-attachments',
  'opportunity-attachments',
  false,
  10485760,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain'
  ]
)
on conflict (id) do nothing;

drop policy if exists "Users view own opportunity attachments" on storage.objects;
create policy "Users view own opportunity attachments"
  on storage.objects for select
  using (bucket_id = 'opportunity-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users upload own opportunity attachments" on storage.objects;
create policy "Users upload own opportunity attachments"
  on storage.objects for insert
  with check (bucket_id = 'opportunity-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete own opportunity attachments" on storage.objects;
create policy "Users delete own opportunity attachments"
  on storage.objects for delete
  using (bucket_id = 'opportunity-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
