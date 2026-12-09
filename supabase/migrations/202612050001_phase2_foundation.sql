-- ==============================================================================
-- OppSync Phase 2 Foundation Migration
-- Tables: user_profiles, career_profiles, user_preferences,
--         notification_preferences, audit_logs
-- Security: Row Level Security (RLS) enabled on all tables
-- ==============================================================================

create extension if not exists "pgcrypto";

-- Shared updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 1. user_profiles (1:1 with auth.users)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  country text,
  city text,
  timezone text not null default 'UTC',
  onboarding_completed boolean not null default false,
  onboarding_step integer not null default 1 check (onboarding_step between 1 and 9),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_user_profiles_email on public.user_profiles(email);

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

-- 2. career_profiles (education, interests, existing skills, opportunity & learning goals)
create table if not exists public.career_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  education_level text,
  degree text,
  institution text,
  academic_year text,
  graduation_year integer check (graduation_year is null or (graduation_year between 1980 and 2040)),
  academic_score text,
  professional_status text,
  career_interests text[] not null default '{}',
  existing_skills jsonb not null default '[]'::jsonb,
  preferred_opportunities text[] not null default '{}',
  learning_goals text[] not null default '{}',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_career_profiles_user_id on public.career_profiles(user_id);

drop trigger if exists trg_career_profiles_updated_at on public.career_profiles;
create trigger trg_career_profiles_updated_at
  before update on public.career_profiles
  for each row execute function public.set_updated_at();

-- 3. user_preferences (workspace & location preferences)
create table if not exists public.user_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  theme text not null default 'light' check (theme = 'light'),
  sidebar_collapsed boolean not null default false,
  preferred_city text,
  preferred_states text[] not null default '{}',
  remote_opportunities boolean not null default true,
  national_opportunities boolean not null default true,
  international_online boolean not null default true,
  travel_preference text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_user_preferences_updated_at on public.user_preferences;
create trigger trg_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- 4. notification_preferences
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.user_profiles(id) on delete cascade,
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  web_push_enabled boolean not null default false,
  daily_briefing_time text not null default '08:30',
  preferred_timezone text not null default 'UTC',
  quiet_hours_start text default '23:00',
  quiet_hours_end text default '07:00',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_notification_preferences_updated_at on public.notification_preferences;
create trigger trg_notification_preferences_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- 5. audit_logs (security & profile lifecycle audit trail)
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.user_profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_user_created on public.audit_logs(user_id, created_at desc);

-- ==============================================================================
-- Row Level Security Policies
-- ==============================================================================

alter table public.user_profiles enable row level security;
alter table public.career_profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.audit_logs enable row level security;

-- user_profiles policies
drop policy if exists "Users can view own profile" on public.user_profiles;
create policy "Users can view own profile"
  on public.user_profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.user_profiles;
create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.user_profiles;
create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- career_profiles policies
drop policy if exists "Users can manage own career profile" on public.career_profiles;
create policy "Users can manage own career profile"
  on public.career_profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- user_preferences policies
drop policy if exists "Users can manage own preferences" on public.user_preferences;
create policy "Users can manage own preferences"
  on public.user_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- notification_preferences policies
drop policy if exists "Users can manage own notification preferences" on public.notification_preferences;
create policy "Users can manage own notification preferences"
  on public.notification_preferences for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- audit_logs policies (users can read & append their own audit events)
drop policy if exists "Users can read own audit logs" on public.audit_logs;
create policy "Users can read own audit logs"
  on public.audit_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own audit logs" on public.audit_logs;
create policy "Users can insert own audit logs"
  on public.audit_logs for insert
  with check (auth.uid() = user_id);

-- ==============================================================================
-- Safe New-User Initialization Trigger
-- ==============================================================================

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

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ==============================================================================
-- Optional Private Avatars Bucket (for profile photo uploads)
-- ==============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "Users can view own avatars" on storage.objects;
create policy "Users can view own avatars"
  on storage.objects for select
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can upload own avatars" on storage.objects;
create policy "Users can upload own avatars"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can update own avatars" on storage.objects;
create policy "Users can update own avatars"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete own avatars" on storage.objects;
create policy "Users can delete own avatars"
  on storage.objects for delete
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
