-- ==============================================================================
-- OppSync Phase 4 Migration: Smart Calendar, Priority Reminders & Daily Tasks
-- Reuses Phase 2/3 tables (user_profiles, opportunities, opportunity_events,
-- notification_preferences, dashboard_preferences) without duplication.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Extend notification_preferences (Phase 2) cleanly
-- ------------------------------------------------------------------------------
alter table public.notification_preferences
  add column if not exists telegram_enabled boolean not null default false,
  add column if not exists google_calendar_reminders_enabled boolean not null default false,
  add column if not exists date_only_reminder_time text not null default '09:00',
  add column if not exists critical_bypass_quiet_hours boolean not null default false,
  add column if not exists weekend_behavior text not null default 'normal' check (weekend_behavior in ('normal', 'quiet', 'critical_only')),
  add column if not exists notification_frequency text not null default 'realtime' check (notification_frequency in ('realtime', 'hourly_digest', 'daily_digest')),
  add column if not exists sound_enabled boolean not null default true,
  add column if not exists digest_enabled boolean not null default true,
  add column if not exists learning_reminders_enabled boolean not null default true,
  add column if not exists pending_task_reminder_times text[] not null default array['08:00', '14:00', '19:00', '21:30'];

-- ------------------------------------------------------------------------------
-- 2. Calendar Tables
-- ------------------------------------------------------------------------------
create table if not exists public.calendar_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  icon text not null default 'CalendarDays',
  color text not null default '#4F46E5',
  sort_order integer not null default 0,
  is_visible boolean not null default true,
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, slug)
);

drop trigger if exists trg_calendar_categories_updated_at on public.calendar_categories;
create trigger trg_calendar_categories_updated_at
  before update on public.calendar_categories
  for each row execute function public.set_updated_at();

create table if not exists public.calendar_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  default_view text not null default 'dayGridMonth'
    check (default_view in ('timeGridDay', 'timeGridWeek', 'dayGridMonth', 'multiMonthYear', 'listWeek', 'timeline')),
  timezone text not null default 'UTC',
  auto_sync_opportunities boolean not null default true,
  sidebar_collapsed boolean not null default false,
  week_starts_on integer not null default 1 check (week_starts_on between 0 and 6),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_calendar_preferences_updated_at on public.calendar_preferences;
create trigger trg_calendar_preferences_updated_at
  before update on public.calendar_preferences
  for each row execute function public.set_updated_at();

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  category_id uuid references public.calendar_categories(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  opportunity_event_id uuid references public.opportunity_events(id) on delete cascade,
  task_id uuid,
  title text not null,
  description text,
  event_kind text not null default 'personal'
    check (event_kind in (
      'personal', 'meeting', 'opportunity_deadline', 'registration_open',
      'assessment', 'interview', 'hackathon_event', 'competition', 'tech_event',
      'certification_exam', 'voucher_expiry', 'university_exam',
      'learning_session', 'dsa_practice', 'revision_session', 'project_milestone', 'task_block'
    )),
  date_precision text not null default 'datetime'
    check (date_precision in ('date', 'all_day', 'datetime')),
  start_date date,
  end_date date,
  start_at timestamptz,
  end_at timestamptz,
  timezone text not null default 'UTC',
  location text,
  meeting_link text,
  priority text not null default 'normal'
    check (priority in ('critical', 'high', 'medium', 'normal', 'low')),
  is_source_controlled boolean not null default false,
  source_key text,
  rrule text,
  recurrence_end_date date,
  custom_tags text[] not null default '{}',
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, source_key)
);

create index if not exists idx_calendar_events_user_range
  on public.calendar_events(user_id, start_date, end_date);
create index if not exists idx_calendar_events_user_ts
  on public.calendar_events(user_id, start_at, end_at);
create index if not exists idx_calendar_events_opp
  on public.calendar_events(opportunity_id) where opportunity_id is not null;

drop trigger if exists trg_calendar_events_updated_at on public.calendar_events;
create trigger trg_calendar_events_updated_at
  before update on public.calendar_events
  for each row execute function public.set_updated_at();

create table if not exists public.recurrence_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  exception_date date not null,
  exception_type text not null check (exception_type in ('skip', 'override')),
  override_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (event_id, exception_date)
);

create table if not exists public.event_participants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  name text not null,
  email text,
  status text not null default 'invited'
);

create table if not exists public.event_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  event_id uuid not null references public.calendar_events(id) on delete cascade,
  storage_bucket text not null default 'productivity-attachments',
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.calendar_integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  provider text not null default 'google_calendar',
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'error')),
  target_calendar_id text,
  target_calendar_name text,
  sync_enabled boolean not null default false,
  sync_direction text not null default 'one_way_push',
  last_sync_at timestamptz,
  last_error text,
  encrypted_tokens text,
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, provider)
);

create table if not exists public.external_calendar_mappings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  integration_id uuid not null references public.calendar_integrations(id) on delete cascade,
  calendar_event_id uuid not null references public.calendar_events(id) on delete cascade,
  external_event_id text not null,
  last_synced_at timestamptz not null default timezone('utc', now()),
  unique (integration_id, calendar_event_id)
);

-- ------------------------------------------------------------------------------
-- 3. Task Management & Focus Analytics Tables
-- ------------------------------------------------------------------------------
create table if not exists public.task_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  icon text not null default 'CheckSquare',
  color text not null default '#4F46E5',
  sort_order integer not null default 0,
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, slug)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  category_id uuid references public.task_categories(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  project_id uuid,
  learning_goal_id uuid,
  title text not null,
  description text,
  priority text not null default 'normal'
    check (priority in ('critical', 'high', 'medium', 'normal', 'low')),
  status text not null default 'pending'
    check (status in ('pending', 'in_progress', 'on_hold', 'completed', 'cancelled')),
  is_my_day boolean not null default false,
  my_day_order integer not null default 0,
  is_urgent boolean not null default false,
  is_important boolean not null default true,
  start_date date,
  due_date date,
  scheduled_start_at timestamptz,
  scheduled_end_at timestamptz,
  timezone text not null default 'UTC',
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes >= 0),
  actual_minutes integer not null default 0,
  tags text[] not null default '{}',
  notes text,
  rrule text,
  recurrence_end_date date,
  auto_complete_from_subtasks boolean not null default false,
  is_archived boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tasks_user_status_due
  on public.tasks(user_id, is_archived, status, due_date);
create index if not exists idx_tasks_user_my_day
  on public.tasks(user_id, is_my_day, my_day_order) where is_archived = false;
create index if not exists idx_tasks_opp
  on public.tasks(opportunity_id) where opportunity_id is not null;

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create table if not exists public.task_subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  is_completed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_task_subtasks_task on public.task_subtasks(task_id, sort_order);

create table if not exists public.task_checklists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null,
  is_completed boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_task_checklists_task on public.task_checklists(task_id, sort_order);

create table if not exists public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  unique (task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id)
);

create table if not exists public.task_completion_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  occurrence_date date not null,
  completed_at timestamptz not null default timezone('utc', now()),
  unique (task_id, occurrence_date)
);

create table if not exists public.task_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  action_type text not null,
  summary text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.task_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  description text,
  default_priority text not null default 'normal',
  estimated_minutes integer,
  checklist_items text[] not null default '{}',
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, slug)
);

create table if not exists public.daily_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  target_date date not null default current_date,
  title text not null,
  target_type text not null default 'numeric'
    check (target_type in ('numeric', 'checkbox', 'time', 'practice', 'custom')),
  target_value integer not null default 1 check (target_value > 0),
  completed_value integer not null default 0 check (completed_value >= 0),
  unit_label text not null default 'items',
  linked_task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_daily_targets_updated_at on public.daily_targets;
create trigger trg_daily_targets_updated_at
  before update on public.daily_targets
  for each row execute function public.set_updated_at();

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  category_name text,
  session_kind text not null default 'focus'
    check (session_kind in ('focus', 'short_break', 'long_break', 'custom')),
  planned_minutes integer not null default 25,
  accumulated_seconds integer not null default 0,
  started_at timestamptz not null default timezone('utc', now()),
  last_resumed_at timestamptz,
  ended_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'paused', 'completed', 'stopped')),
  notes text
);

create index if not exists idx_focus_sessions_user_started
  on public.focus_sessions(user_id, started_at desc);

-- ------------------------------------------------------------------------------
-- 4. Priority Reminders & Cloud Notification Queue Tables
-- ------------------------------------------------------------------------------
create table if not exists public.reminder_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  category text not null,
  offsets_minutes integer[] not null default '{}',
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, slug)
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  entity_type text not null default 'personal'
    check (entity_type in ('opportunity', 'calendar_event', 'task', 'personal', 'custom')),
  entity_id uuid,
  title text not null,
  description text,
  category text not null default 'Personal',
  priority text not null default 'normal'
    check (priority in ('critical', 'high', 'medium', 'normal', 'low')),
  target_date date,
  target_at timestamptz,
  target_precision text not null default 'datetime'
    check (target_precision in ('date', 'datetime')),
  timezone text not null default 'UTC',
  offsets_minutes integer[] not null default array[1440, 120],
  channels text[] not null default array['in_app'],
  rrule text,
  status text not null default 'active'
    check (status in ('active', 'snoozed', 'acknowledged', 'cancelled', 'disabled')),
  snoozed_until timestamptz,
  quiet_hours_override boolean not null default false,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_reminders_user_status
  on public.reminders(user_id, status, target_at);
create index if not exists idx_reminders_entity
  on public.reminders(entity_type, entity_id) where entity_id is not null;

drop trigger if exists trg_reminders_updated_at on public.reminders;
create trigger trg_reminders_updated_at
  before update on public.reminders
  for each row execute function public.set_updated_at();

create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  related_entity_type text,
  related_entity_id uuid,
  channel text not null check (channel in ('in_app', 'email', 'web_push', 'telegram', 'google_calendar')),
  scheduled_for timestamptz not null,
  status text not null default 'queued'
    check (status in ('queued', 'claimed', 'delivered', 'failed', 'cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  lease_until timestamptz,
  last_attempt_at timestamptz,
  next_retry_at timestamptz,
  error_detail text,
  provider_message_id text,
  idempotency_key text not null unique,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notification_jobs_due
  on public.notification_jobs(status, scheduled_for)
  where status in ('queued', 'claimed');

create table if not exists public.notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  job_id uuid references public.notification_jobs(id) on delete set null,
  reminder_id uuid references public.reminders(id) on delete set null,
  channel text not null,
  status text not null,
  provider_message_id text,
  error_detail text,
  logged_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.in_app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete set null,
  job_id uuid references public.notification_jobs(id) on delete set null,
  title text not null,
  body text,
  priority text not null default 'normal',
  category text not null default 'Reminder',
  entity_type text,
  entity_id uuid,
  is_read boolean not null default false,
  is_dismissed boolean not null default false,
  snoozed_until timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_in_app_notifications_user_unread
  on public.in_app_notifications(user_id, is_read, is_dismissed, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default timezone('utc', now())
);

-- ------------------------------------------------------------------------------
-- 5. Row Level Security Policies (100% Per-User Isolation)
-- ------------------------------------------------------------------------------
alter table public.calendar_categories enable row level security;
alter table public.calendar_preferences enable row level security;
alter table public.calendar_events enable row level security;
alter table public.recurrence_exceptions enable row level security;
alter table public.event_participants enable row level security;
alter table public.event_attachments enable row level security;
alter table public.calendar_integrations enable row level security;
alter table public.external_calendar_mappings enable row level security;
alter table public.task_categories enable row level security;
alter table public.tasks enable row level security;
alter table public.task_subtasks enable row level security;
alter table public.task_checklists enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.task_completion_history enable row level security;
alter table public.task_activity enable row level security;
alter table public.task_templates enable row level security;
alter table public.daily_targets enable row level security;
alter table public.focus_sessions enable row level security;
alter table public.reminder_templates enable row level security;
alter table public.reminders enable row level security;
alter table public.notification_jobs enable row level security;
alter table public.notification_logs enable row level security;
alter table public.in_app_notifications enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "Users manage own calendar categories" on public.calendar_categories for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own calendar prefs" on public.calendar_preferences for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own calendar events" on public.calendar_events for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own recurrence exceptions" on public.recurrence_exceptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own event participants" on public.event_participants for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own event attachments" on public.event_attachments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own calendar integrations" on public.calendar_integrations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own external calendar mappings" on public.external_calendar_mappings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task categories" on public.task_categories for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own tasks" on public.tasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task subtasks" on public.task_subtasks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task checklists" on public.task_checklists for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task dependencies" on public.task_dependencies for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task completion history" on public.task_completion_history for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task activity" on public.task_activity for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own task templates" on public.task_templates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own daily targets" on public.daily_targets for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own focus sessions" on public.focus_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own reminder templates" on public.reminder_templates for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own reminders" on public.reminders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own notification jobs" on public.notification_jobs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own notification logs" on public.notification_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own in-app notifications" on public.in_app_notifications for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users manage own push subscriptions" on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 6. Atomic Notification Job Claiming (SKIP LOCKED + Lease Recovery)
-- ------------------------------------------------------------------------------
create or replace function public.claim_due_notification_jobs(
  p_limit integer default 25,
  p_lease_seconds integer default 60
)
returns setof public.notification_jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with due as (
    select id
    from public.notification_jobs
    where (
      (status = 'queued' and scheduled_for <= timezone('utc', now()))
      or (status = 'claimed' and lease_until < timezone('utc', now()))
    )
      and attempts < max_attempts
    order by scheduled_for asc
    limit p_limit
    for update skip locked
  )
  update public.notification_jobs nj
  set
    status = 'claimed',
    attempts = nj.attempts + 1,
    last_attempt_at = timezone('utc', now()),
    lease_until = timezone('utc', now()) + make_interval(secs => p_lease_seconds)
  from due
  where nj.id = due.id
  returning nj.*;
end;
$$;
