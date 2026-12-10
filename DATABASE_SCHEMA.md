# OppSync — Unified PostgreSQL Database Architecture

> **Database Engine:** PostgreSQL (Supabase)  
> **Security Model:** Row Level Security (`RLS`) enabled on every user-owned and tenant-scoped table  
> **Version:** 1.0 (Phase 1 Baseline)  
> **Last Updated:** 2026-12-05

---

## 1. Core Data Modeling Principles

1. **Single Canonical Opportunity Record:** All modules (*Important Opportunities*, *Opportunity Tracker*, *Internship Tracker*, *Hackathon Tracker*, *Event Tracker*) reference the canonical `opportunities` table plus per-user `user_opportunity_states` (status, priority, bookmark, pin, notes). No duplicate opportunity copies are created across modules.
2. **Centralized Time & Task Truth:** `tasks`, `calendar_events`, and `reminders` form one linked productivity graph. Learning sessions, internship prep tasks, and project milestones are tasks/events with nullable foreign keys (`opportunity_id`, `tracker_id`, `project_id`) rather than duplicated records.
3. **Strict Deadline Precision:** Externally published deadlines preserve precision:
   - `deadline_date DATE` + `deadline_at TIMESTAMPTZ` + `deadline_precision TEXT CHECK (deadline_precision IN ('date', 'datetime', 'unknown'))`.
   - Date-only deadlines never fabricate an arbitrary timestamp.
4. **Dynamic Custom Fields:** User-defined Skill Tracker columns and Custom Career Asset fields use structured schema definitions (`tracker_field_definitions`) and typed JSONB/value validation (`tracker_records`) rather than altering database tables at runtime.
5. **Private by Default:** All personal data, career assets, uploaded documents, and portfolios default to private (`visibility = 'private'`).

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    user_profiles ||--|| user_preferences : has
    user_profiles ||--o{ career_profiles : owns
    user_profiles ||--o{ user_opportunity_states : tracks
    opportunities }o--|| opportunity_categories : belongs_to
    opportunities ||--o{ user_opportunity_states : referenced_by
    opportunities ||--o{ opportunity_evidence : verified_by
    opportunities ||--o{ opportunity_events : schedules
    user_profiles ||--o{ source_configs : configures
    source_configs ||--o{ source_scan_history : logs
    discovery_agents ||--o{ discovery_runs : executes
    discovery_runs ||--o{ discovery_results : produces
    discovery_results }o--o| opportunities : resolves_to
    user_profiles ||--o{ calendar_events : owns
    user_profiles ||--o{ tasks : owns
    tasks ||--o{ subtasks : contains
    user_profiles ||--o{ reminders : configures
    reminders ||--o{ notification_jobs : queues
    notification_jobs ||--o{ notification_logs : records
    user_profiles ||--o{ custom_trackers : creates
    custom_trackers ||--o{ tracker_field_definitions : defines
    custom_trackers ||--o{ tracker_records : stores
    custom_trackers ||--o{ learning_modules : contains
    learning_modules ||--o{ learning_topics : contains
    user_profiles ||--o{ coding_problems : tracks
    coding_problems ||--o{ coding_attempts : logs
    user_profiles ||--o{ skills : owns
    user_profiles ||--o{ certificates : owns
    user_profiles ||--o{ projects : owns
    user_profiles ||--o{ career_assets : owns
    user_profiles ||--o{ portfolio_configs : publishes
    portfolio_configs ||--o{ portfolio_visibility : selects
```

---

## 3. Domain Tables & Relationships

### 3.1 Identity, Preferences & Career Profile
- **`user_profiles`** (`id UUID PK -> auth.users.id`, `email`, `full_name`, `avatar_url`, `timezone TEXT DEFAULT 'UTC'`, `home_city`, `home_state`, `home_country`, `onboarding_completed BOOLEAN`, `created_at`, `updated_at`)
- **`user_preferences`** (`user_id PK/FK`, `theme TEXT DEFAULT 'light'`, `dashboard_layout JSONB`, `travel_radius_km INT`, `preferred_states TEXT[]`, `include_national BOOLEAN`, `include_international_online BOOLEAN`, `preferred_fee_filter TEXT`, `quiet_hours_start TIME`, `quiet_hours_end TIME`, `updated_at`)
- **`career_profiles`** (`id UUID PK`, `user_id FK`, `education_level`, `institution`, `degree`, `graduation_year INT`, `academic_year`, `target_roles TEXT[]`, `career_interests TEXT[]`, `preferred_companies TEXT[]`, `work_authorization`, `learning_goals TEXT[]`, `preferred_categories TEXT[]`, `updated_at`)

### 3.2 Canonical Opportunities, Sources & Verification
- **`opportunity_categories`** (`id UUID PK`, `user_id UUID NULL` for system vs. custom categories, `slug`, `name`, `icon`, `color`, `is_system BOOLEAN`)
- **`opportunities`** (`id UUID PK`, `created_by_user_id UUID NULL`, `is_global BOOLEAN`, `category_id FK`, `title`, `organization`, `edition`, `short_description`, `detailed_description`, `source_url`, `official_application_url`, `eligibility_summary`, `required_skills TEXT[]`, `preferred_skills TEXT[]`, `location_text`, `city`, `state`, `country`, `mode` `'online'|'offline'|'hybrid'|'unknown'`, `registration_open_date DATE`, `deadline_date DATE`, `deadline_at TIMESTAMPTZ`, `deadline_precision`, `event_start_date DATE`, `event_end_date DATE`, `stipend_text`, `prize_text`, `registration_fee_text`, `duration_text`, `application_instructions`, `verification_status` `'officially_verified'|'partially_verified'|'unverified'|'upcoming_announcement'|'closed'|'suspicious'`, `last_verified_at TIMESTAMPTZ`, `dedupe_fingerprint TEXT`, `metadata JSONB`, `created_at`, `updated_at`)
- **`opportunity_sources`** (`id UUID PK`, `opportunity_id FK`, `source_type` `'manual'|'user_source'|'autonomous_search'|'youtube'|'social'|'rss'|'api'`, `source_config_id UUID NULL`, `source_url`, `discovered_at TIMESTAMPTZ`)
- **`opportunity_evidence`** (`id UUID PK`, `opportunity_id FK`, `evidence_type` `'official_page'|'search_grounding'|'url_context'|'youtube_video'|'uploaded_document'`, `evidence_url`, `snippet`, `captured_at TIMESTAMPTZ`, `verified_by` `'system'|'gemini'|'user'`)
- **`opportunity_events`** (`id UUID PK`, `opportunity_id FK`, `event_kind` `'registration_open'|'application_deadline'|'online_assessment'|'interview'|'hackathon_round'|'event_day'`, `title`, `event_date DATE`, `event_at TIMESTAMPTZ`, `precision`, `notes`)
- **`user_opportunity_states`** (`id UUID PK`, `user_id FK`, `opportunity_id FK`, `application_status` `'discovered'|'saved'|'interested'|'preparing'|'applied'|'assessment'|'interview'|'shortlisted'|'selected'|'rejected'|'completed'|'expired'|'archived'`, `priority` `'critical'|'high'|'medium'|'normal'`, `is_bookmarked BOOLEAN`, `is_pinned BOOLEAN`, `eligibility_fit` `'eligible'|'potentially_eligible'|'unclear'|'not_eligible'`, `relevance_score NUMERIC(5,2)`, `relevance_explanation JSONB`, `personal_notes TEXT`, `applied_at TIMESTAMPTZ`, `UNIQUE(user_id, opportunity_id)`)
- **`bookmarks`**, **`tags`**, **`entity_tags`** (polymorphic or explicit join tables for opportunities, tasks, assets), **`attachments`** (`id`, `user_id`, `entity_type`, `entity_id`, `storage_bucket`, `storage_path`, `file_name`, `mime_type`, `size_bytes`, `created_at`)

### 3.3 Dynamic Source Manager, Discovery & Verification
- **`source_configs`** (`id UUID PK`, `user_id FK`, `domain_type` `'internship'|'hackathon'|'event'`, `name`, `base_url`, `listing_urls TEXT[]`, `retrieval_strategy` `'url_context'|'rss'|'api'|'search_grounded'`, `monitoring_instructions TEXT`, `keywords TEXT[]`, `filters JSONB`, `scan_frequency` `'hourly'|'6h'|'daily'|'weekly'|'manual'`, `status` `'active'|'paused'|'degraded'|'error'`, `health_score INT`, `last_scan_at TIMESTAMPTZ`, `next_scan_at TIMESTAMPTZ`)
- **`source_config_versions`** (`id UUID PK`, `source_config_id FK`, `version INT`, `config_snapshot JSONB`, `change_reason`, `created_by` `'user'|'gemini_repair'`, `created_at`)
- **`source_scan_history`** (`id UUID PK`, `source_config_id FK`, `status` `'success'|'partial'|'failed'`, `http_status INT`, `items_found INT`, `items_new INT`, `error_message`, `duration_ms INT`, `started_at`, `finished_at`)
- **`discovery_agents`** (`id UUID PK`, `user_id FK`, `name`, `prompt`, `domain_scope TEXT[]`, `filters JSONB`, `cadence`, `daily_budget_calls INT`, `is_active BOOLEAN`, `last_run_at TIMESTAMPTZ`)
- **`discovery_runs`** (`id UUID PK`, `agent_id UUID NULL FK`, `user_id FK`, `run_type` `'autonomous'|'source_scan'|'social_youtube'|'smart_import'`, `status`, `tokens_used INT`, `started_at`, `finished_at`)
- **`discovery_results`** (`id UUID PK`, `run_id FK`, `raw_url`, `extracted_payload JSONB`, `matched_opportunity_id UUID NULL FK`, `action_taken` `'created'|'updated'|'duplicate_skipped'|'rejected'`)
- **`verification_reports`** (`id UUID PK`, `opportunity_id FK`, `run_id UUID NULL FK`, `status`, `checks_passed JSONB`, `checks_failed JSONB`, `confidence_notes TEXT`, `verified_at TIMESTAMPTZ`)
- **`verification_evidence`** (`id UUID PK`, `report_id FK`, `source_url`, `domain`, `is_official_domain BOOLEAN`, `http_status INT`, `checked_at`)

### 3.4 Calendar, Tasks, Reminders & Cloud Notifications
- **`calendar_events`** (`id UUID PK`, `user_id FK`, `opportunity_id UUID NULL FK`, `task_id UUID NULL FK`, `title`, `description`, `category`, `color_token`, `start_at TIMESTAMPTZ`, `end_at TIMESTAMPTZ`, `is_all_day BOOLEAN`, `timezone`, `rrule TEXT NULL`, `external_provider` `'local'|'google'`, `external_event_id TEXT NULL`, `is_locked_external BOOLEAN DEFAULT FALSE`)
- **`tasks`** (`id UUID PK`, `user_id FK`, `parent_task_id UUID NULL`, `opportunity_id UUID NULL FK`, `tracker_id UUID NULL FK`, `project_id UUID NULL FK`, `title`, `notes`, `category`, `priority` `'critical'|'high'|'medium'|'normal'`, `status` `'todo'|'in_progress'|'done'|'cancelled'`, `is_my_day BOOLEAN`, `is_ai_generated BOOLEAN`, `start_date DATE`, `due_date DATE`, `due_at TIMESTAMPTZ`, `rrule TEXT NULL`, `blocked_by_task_id UUID NULL`, `estimated_minutes INT`, `actual_minutes INT`, `completed_at TIMESTAMPTZ`)
- **`subtasks`** (`id UUID PK`, `task_id FK`, `title`, `is_completed BOOLEAN`, `sort_order INT`)
- **`reminders`** (`id UUID PK`, `user_id FK`, `entity_type` `'opportunity'|'calendar_event'|'task'|'exam'|'custom'`, `entity_id UUID NULL`, `title`, `priority` `'critical'|'high'|'medium'|'normal'|'custom'`, `target_at TIMESTAMPTZ`, `offsets_minutes INT[]`, `channels TEXT[]`, `rrule TEXT NULL`, `is_active BOOLEAN`, `snoozed_until TIMESTAMPTZ NULL`)
- **`notification_jobs`** (`id UUID PK`, `user_id FK`, `reminder_id FK`, `channel` `'email'|'web_push'|'in_app'|'telegram'|'google_calendar'`, `scheduled_for TIMESTAMPTZ`, `status` `'queued'|'processing'|'sent'|'failed'|'cancelled'`, `idempotency_key TEXT UNIQUE`, `attempts INT DEFAULT 0`, `last_error TEXT`, `locked_at TIMESTAMPTZ`)
- **`notification_logs`** (`id UUID PK`, `job_id FK`, `user_id FK`, `channel`, `status`, `provider_message_id`, `delivered_at TIMESTAMPTZ`, `error_detail`)
- **`notification_preferences`** (`user_id PK/FK`, `email_enabled BOOLEAN`, `web_push_enabled BOOLEAN`, `in_app_enabled BOOLEAN`, `telegram_enabled BOOLEAN`, `telegram_chat_id TEXT NULL`, `digest_time TIME`)
- **`push_subscriptions`** (`id UUID PK`, `user_id FK`, `endpoint TEXT UNIQUE`, `p256dh TEXT`, `auth TEXT`, `user_agent`, `created_at`)
- **`automation_jobs`** (`id UUID PK`, `job_type`, `user_id UUID NULL`, `payload JSONB`, `idempotency_key TEXT UNIQUE`, `status`, `attempts INT`, `max_attempts INT`, `next_run_at TIMESTAMPTZ`, `locked_at TIMESTAMPTZ`, `last_error TEXT`, `created_at`)

### 3.5 Skill Tracker, Learning Intelligence & DSA
- **`learning_goals`** (`id UUID PK`, `user_id FK`, `title`, `category` `'certification'|'custom'|'internship_prep'`, `opportunity_id UUID NULL FK`, `target_date DATE`, `daily_minutes_target INT`, `status`, `created_at`)
- **`custom_trackers`** (`id UUID PK`, `user_id FK`, `learning_goal_id FK`, `title`, `tracker_kind`, `description`, `target_date DATE`, `ai_generated BOOLEAN`, `is_approved BOOLEAN`)
- **`tracker_field_definitions`** (`id UUID PK`, `tracker_id FK`, `field_key`, `label`, `field_type` `'text'|'number'|'date'|'checkbox'|'checklist'|'url'|'attachment'|'code'|'score'|'rating'|'status'|'duration'`, `options JSONB`, `sort_order INT`)
- **`tracker_records`** (`id UUID PK`, `tracker_id FK`, `user_id FK`, `title`, `values JSONB`, `created_at`, `updated_at`)
- **`learning_modules`** (`id UUID PK`, `tracker_id FK`, `title`, `description`, `sort_order INT`, `target_week INT`)
- **`learning_topics`** (`id UUID PK`, `module_id FK`, `parent_topic_id UUID NULL`, `title`, `is_completed BOOLEAN`, `estimated_minutes INT`, `completed_at TIMESTAMPTZ`, `next_revision_at DATE`, `revision_interval_days INT`)
- **`learning_sessions`** (`id UUID PK`, `user_id FK`, `tracker_id UUID NULL FK`, `topic_id UUID NULL FK`, `started_at TIMESTAMPTZ`, `duration_minutes INT`, `notes TEXT`)
- **`daily_targets`** (`id UUID PK`, `user_id FK`, `target_date DATE`, `dsa_target_count INT`, `study_minutes_target INT`, `dsa_completed_count INT`, `study_minutes_completed INT`, `UNIQUE(user_id, target_date)`)
- **`coding_problems`** (`id UUID PK`, `user_id FK`, `platform`, `external_problem_id`, `title`, `problem_url`, `difficulty`, `topic`, `algorithm`, `pattern`, `is_solved BOOLEAN`, `first_solved_at TIMESTAMPTZ`, `UNIQUE(user_id, platform, title)`)
- **`coding_attempts`** (`id UUID PK`, `problem_id FK`, `user_id FK`, `language`, `solution_code TEXT`, `time_complexity`, `space_complexity`, `time_taken_minutes INT`, `hints_used INT`, `is_accepted BOOLEAN`, `alternative_approaches TEXT`, `learning_notes TEXT`, `attempted_at TIMESTAMPTZ`)
- **`coding_journals`** & **`mistake_records`** (`id UUID PK`, `user_id FK`, `source_type` `'dsa'|'assessment'|'mock_test'|'topic'`, `reference_id UUID NULL`, `mistake_category`, `description`, `root_cause`, `correction_note`, `created_at`)
- **`assessments`**, **`revision_schedules`**, **`learning_resources`** (linked to `tracker_id` / `topic_id`)

### 3.6 Career Assets & Professional Portfolio
- **`skills`** (`id UUID PK`, `user_id FK`, `name`, `category`, `proficiency` `'beginner'|'intermediate'|'advanced'|'expert'`, `years_experience NUMERIC(4,1)`, `is_demonstrated BOOLEAN`, `evidence_summary JSONB`, `last_practiced_at DATE`)
- **`certificates`** (`id UUID PK`, `user_id FK`, `asset_group` `'hackathon'|'skill'`, `sub_category` `'winner'|'achievement'|'participation'|'exam'|'course'|'badge'`, `title`, `issuer_or_organizer`, `edition`, `credential_id`, `issue_date DATE`, `expiry_date DATE`, `rank_or_prize`, `verification_url`, `attachment_id UUID NULL FK`, `ai_extracted BOOLEAN`, `user_verified BOOLEAN`, `related_skill_ids UUID[]`)
- **`projects`** (`id UUID PK`, `user_id FK`, `name`, `stage` `'ideation'|'planning'|'in_development'|'completed'|'live'|'archived'`, `short_description`, `detailed_description`, `problem_statement`, `proposed_solution`, `tech_stack TEXT[]`, `github_url`, `live_url`, `team_members TEXT[]`, `personal_contributions TEXT`, `achievements TEXT`, `related_skill_ids UUID[]`, `related_hackathon_id UUID NULL`)
- **`career_assets`** (`id UUID PK`, `user_id FK`, `asset_type` `'education'|'work_experience'|'internship'|'leadership'|'research'|'publication'|'award'|'open_source'|'volunteering'|'recommendation'|'article'|'coding_profile'|'resume_version'|'custom'`, `title`, `organization`, `start_date DATE`, `end_date DATE`, `summary`, `custom_fields JSONB`, `attachment_id UUID NULL FK`)
- **`portfolio_configs`** (`id UUID PK`, `user_id FK`, `slug TEXT UNIQUE`, `role_variant`, `headline`, `introduction`, `theme_config JSONB`, `section_order TEXT[]`, `visibility` `'private'|'unlisted'|'public'`, `share_token_hash TEXT NULL`, `resume_attachment_id UUID NULL`, `view_count INT DEFAULT 0`)
- **`portfolio_visibility`** (`id UUID PK`, `portfolio_id FK`, `asset_table`, `asset_id UUID`, `is_visible BOOLEAN DEFAULT FALSE`, `display_order INT`)

### 3.7 AI, Integrations & Audit Logs
- **`ai_conversations`** (`id UUID PK`, `user_id FK`, `context_module`, `title`, `created_at`) & **`ai_messages`** (`id UUID PK`, `conversation_id FK`, `role`, `content`, `structured_payload JSONB`, `created_at`)
- **`ai_reports`** (`id UUID PK`, `user_id FK`, `report_type` `'daily_intelligence'|'skill_gap'|'resume_analysis'|'mistake_analysis'|'weekly_learning'`, `content_json JSONB`, `generated_at TIMESTAMPTZ`)
- **`ai_usage_logs`** (`id UUID PK`, `user_id FK`, `operation`, `model_id`, `input_tokens INT`, `output_tokens INT`, `latency_ms INT`, `status`, `created_at`)
- **`external_integrations`** (`id UUID PK`, `user_id FK`, `provider` `'google_calendar'|'telegram'`, `encrypted_tokens TEXT NULL`, `external_account_id`, `status`, `last_synced_at`)
- **`audit_logs`** (`id UUID PK`, `user_id UUID NULL`, `action`, `entity_type`, `entity_id UUID NULL`, `metadata JSONB`, `ip_hash`, `created_at`)

---

## 4. Indexing, Constraints & Storage Strategy

- **Hot Path Indexes:**
  - `opportunities(verification_status, deadline_date)` for active verified feed & closing soon queries.
  - `opportunities(dedupe_fingerprint)` for duplicate detection.
  - `user_opportunity_states(user_id, application_status, is_pinned)` for Dashboard and Important Opportunities.
  - `tasks(user_id, status, due_date)` and `calendar_events(user_id, start_at, end_at)`.
  - `notification_jobs(status, scheduled_for) WHERE status = 'queued'` partial index for zero-lag reminder dispatch.
  - `automation_jobs(status, next_run_at) WHERE status = 'queued'` partial index.
- **Supabase Storage Buckets:**
  - `private-attachments` (private, user-prefixed `user_id/...`, signed URL access only)
  - `private-certificates` (private, user-prefixed, signed URL access only)
  - `private-resumes` (private; explicitly attached resumes served via controlled portfolio endpoint if user enables resume download)
  - `portfolio-media` (public-read only for explicitly published project screenshots)
- **RLS Policy Pattern:** Every user table enforces `auth.uid() = user_id` on `SELECT`, `INSERT`, `UPDATE`, `DELETE`. Public portfolio reads go through strict server-side queries or `SECURITY DEFINER` read views verifying `portfolio_configs.visibility = 'public'` (or matching `share_token_hash`) and `portfolio_visibility.is_visible = true`.

---

## 5. Implemented Migrations

### Phase 2 Foundation Migration
- **File:** [`supabase/migrations/202612050001_phase2_foundation.sql`](./supabase/migrations/202612050001_phase2_foundation.sql)
- **Tables Created:** `user_profiles`, `career_profiles`, `user_preferences`, `notification_preferences`, `audit_logs`
- **Automation:** `set_updated_at()` trigger across all mutable tables + `handle_new_user()` trigger on `auth.users` initializing foundational records on registration.
- **Storage:** Private `avatars` bucket with user-folder RLS (`(storage.foldername(name))[1] = auth.uid()::text`).

### Phase 3 Centralized Opportunity Management Migration
- **File:** [`supabase/migrations/202612050002_phase3_opportunities.sql`](./supabase/migrations/202612050002_phase3_opportunities.sql)
- **Tables Created:** `opportunity_categories`, `opportunities`, `opportunity_sources`, `opportunity_events`, `opportunity_evidence`, `opportunity_bookmarks`, `tags`, `opportunity_tags`, `opportunity_custom_field_definitions`, `opportunity_attachments`, `opportunity_notes`, `opportunity_status_history`, `opportunity_activity`, `applications`, `dashboard_preferences`
- **Security & Automation:** Strict per-user RLS (`auth.uid() = user_id`) on all 15 tables, `ensure_default_opportunity_categories(uuid)` seeding all 18 default categories idempotently, extended `handle_new_user()` trigger, and private `opportunity-attachments` Storage bucket (10 MB limit, MIME allowlist, signed URLs).

### Phase 4 Productivity & Notification Queue Migration
- **File:** [`supabase/migrations/202612050003_phase4_productivity.sql`](./supabase/migrations/202612050003_phase4_productivity.sql)
- **Extensions:** Extends existing `notification_preferences` with quiet hours, weekend behavior, date-only reminder time, frequency, digest, and learning reminder columns.
- **Tables Created (24 tables):**
  - *Calendar:* `calendar_categories`, `calendar_preferences`, `calendar_events` (unique `(user_id, source_key)` for idempotent opportunity/task sync), `recurrence_exceptions`, `event_participants`, `event_attachments`, `calendar_integrations`, `external_calendar_mappings`.
  - *Tasks & Focus:* `task_categories`, `tasks`, `task_subtasks`, `task_checklists`, `task_dependencies`, `task_completion_history`, `task_activity`, `task_templates`, `daily_targets`, `focus_sessions`.
  - *Reminders & Delivery:* `reminder_templates`, `reminders`, `notification_jobs`, `notification_logs`, `in_app_notifications`, `push_subscriptions`.
- **Atomic Worker RPC:** `public.claim_due_notification_jobs(p_limit, p_lease_seconds)` using `FOR UPDATE SKIP LOCKED` lease locking with strict RLS on every user-owned table.

### Phase 5 Central Gemini AI & Smart Import Migration
- **File:** [`supabase/migrations/202612050004_phase5_ai_smart_import.sql`](./supabase/migrations/202612050004_phase5_ai_smart_import.sql)
- **Extensions:** Extends existing `opportunities` with `ai_summary_detailed`, `eligibility_reasoning`, `skill_match_details`, `import_source_type`, `last_ai_analyzed_at`, `requires_review`, and `source_fingerprint`.
- **Tables Created (10 tables):** `ai_user_preferences`, `ai_import_jobs`, `ai_import_items`, `ai_verification_reports`, `ai_verification_evidence`, `ai_source_snapshots`, `ai_source_changes`, `ai_usage_logs`, `ai_cache`, `ai_error_logs`.
- **Security & Queue RPC:** Per-user RLS (`auth.uid() = user_id`) on all 10 tables plus atomic `public.claim_due_ai_import_jobs(p_limit, p_lease_seconds)` `FOR UPDATE SKIP LOCKED` queue claiming.

### Phase 6 Internship Tracker & Dynamic Discovery Migration
- **File:** [`supabase/migrations/202612060001_phase6_internships_discovery.sql`](./supabase/migrations/202612060001_phase6_internships_discovery.sql)
- **Extensions:** Extends existing `applications` with `resume_version_label`, `applied_via`, `interview_round`, and `offer_details`.
- **Tables Created (13 tables):** `discovery_sources`, `source_configuration_versions`, `source_scan_runs`, `discovery_agents`, `discovery_results`, `discovery_result_sources`, `discovery_change_history`, `discovery_feedback`, `discovery_reports`, `followed_organizations`, `internship_search_preferences`, `application_referrals`, `discovery_jobs`.
- **Domain Reusability & Worker RPC:** `domain_type` (`internship`, `hackathon`, `event`, `social`) enables Phases 7–9 to reuse the same verified discovery tables cleanly, paired with strict per-user RLS and atomic `public.claim_due_discovery_jobs(p_limit, p_lease_seconds)` `FOR UPDATE SKIP LOCKED` lease claiming.

### Phase 7 Hackathon Tracker & Flagship Competition Migration
- **File:** [`supabase/migrations/202612060002_phase7_hackathons_flagships.sql`](./supabase/migrations/202612060002_phase7_hackathons_flagships.sql)
- **Extensions:** Extends `discovery_jobs` check constraint with Phase 7 hackathon/flagship job types (`hackathon_source_scan`, `flagship_monitor`, `edition_verification`, `autonomous_hackathon_discovery`, `hackathon_daily_report`) and adds `entity_kind` to `followed_organizations`.
- **Tables Created (11 RLS-protected tables):** `hackathon_preferences`, `flagship_competitions`, `competition_editions`, `hackathon_problem_statements`, `hackathon_participations`, `hackathon_participation_history`, `hackathon_teams`, `hackathon_team_members`, `hackathon_rounds`, `hackathon_submissions`, `hackathon_ideas`.

### Phase 8 Event Tracker, Location & Attendance Migration
- **File:** [`supabase/migrations/202612060003_phase8_events_intelligence.sql`](./supabase/migrations/202612060003_phase8_events_intelligence.sql)
- **Extensions:** Extends `discovery_jobs` with Phase 8 job types (`event_source_scan`, `event_series_monitor`, `community_event_monitor`, `event_daily_report`), extends `followed_organizations.entity_kind` with `'community'`, extends `flagship_competitions` with `series_domain` (`'hackathon' | 'event'`) & `known_locations` to avoid duplicating recurring-series infrastructure, and expands `discovery_results.publication_gate` with `approval_required`, `waitlist`, `completed`, and `cancelled`.
- **Tables Created (7 RLS-protected tables):** `event_preferences`, `event_sessions`, `event_participations`, `event_participation_history`, `event_learning_journals`, `event_resources`, `event_benefits`.

### Live Supabase Grants & Security Hardening Migration
- **File:** [`supabase/migrations/202612060004_supabase_grants_and_security_hardening.sql`](./supabase/migrations/202612060004_supabase_grants_and_security_hardening.sql)
- **Grants & Hardening:** Explicitly configures `USAGE` on `schema public`, revokes `anon` privileges on private tables/sequences, grants RLS-governed DML (`SELECT, INSERT, UPDATE, DELETE`) to `authenticated` and full access to `service_role`, restricts `claim_due_notification_jobs`, `claim_due_ai_import_jobs`, `claim_due_discovery_jobs`, and `ensure_default_opportunity_categories` RPC execution strictly to `service_role`, and verifies `on_auth_user_created` attachment to `auth.users`.
- **Live Project Verification (`zskhlwgtiojufuxypqqd`):** `11 / 11` migrations applied (`202612050001`–`202612090002`), `103` live `public` tables, private `avatars/` + `opportunity-attachments/` storage buckets verified.

### Phase 9 YouTube & Public Social Media Discovery Migration
- **File:** [`supabase/migrations/202612090001_phase9_social_youtube_discovery.sql`](./supabase/migrations/202612090001_phase9_social_youtube_discovery.sql)
- **Extensions:** Extends `discovery_jobs` check constraint with Phase 9 social/YouTube job types (`social_source_scan`, `youtube_channel_monitor`, `youtube_video_analysis`, `autonomous_social_discovery`, `social_daily_report`), extends `followed_organizations.entity_kind` (`'youtube_channel'`, `'social_creator'`), and adds `social_platform`, `social_post_url`, `source_video_id`, and `source_video_timestamp` to `discovery_results`.
- **Tables Created (3 RLS-protected tables with explicit `authenticated` + `service_role` grants):** `social_monitoring_preferences`, `youtube_channels`, `youtube_videos_processed`.

### Phase 8.5 Multi-API Intelligence, Quotas, Caching & Crawler Migration
- **File:** [`supabase/migrations/202612090002_phase85_multi_api_intelligence.sql`](./supabase/migrations/202612090002_phase85_multi_api_intelligence.sql)
- **Extensions:** Extends `discovery_jobs` check constraint with Phase 8.5 job types (`web_search`, `semantic_discovery`, `targeted_discovery`, `website_extraction`, `scrapy_crawl`, `crawler_sync`, `provider_diagnostics`, `usage_reconciliation`).
- **Tables Added (15 tables — zero raw API keys stored in DB):**
  - *Reference tables (`SELECT` authenticated):* `provider_capabilities`, `provider_quota_definitions`.
  - *Per-user RLS (`auth.uid() = user_id` + explicit `authenticated` grants, zero `anon`):* `provider_configurations`, `provider_quota_counters`, `provider_usage_records`, `provider_health_checks`, `provider_error_logs`, `provider_routing_logs`, `provider_benchmarks`, `search_cache`, `extraction_cache`, `crawl_jobs`, `crawl_results`, `discovery_runs`, `intelligence_jobs`.
- **Atomic RPCs:** `public.increment_provider_quota_counter(...)` (auth-checked atomic increments) and `public.claim_due_intelligence_jobs(p_limit, p_lease_seconds)` (`FOR UPDATE SKIP LOCKED`, restricted strictly to `service_role`).

### Phase 9 Full Multi-API & YouTube Integration Migration
- **File:** [`supabase/migrations/202612100001_phase9_social_youtube_multiapi.sql`](./supabase/migrations/202612100001_phase9_social_youtube_multiapi.sql)
- **Extensions:** Registers `'youtube'` in `provider_capabilities`, `provider_quota_definitions` (`billing_model = 'daily_quota_units'`, `10,000` units/day default planning cap), and `provider_configurations`; adds `thumbnail_url`, `uploads_playlist_id`, `priority_level`, `custom_keywords`, `last_error`, `last_successful_scan_at`, and `last_processed_video_id` on `youtube_channels`; adds `thumbnail_url` and `analysis_method` on `youtube_videos_processed`; adds `fee_classification`, `risk_flags`, `evidence_freshness_at`, and `'conflicting_information' | 'expired'` verification states on `discovery_results`; adds `'deferred'` status and `'youtube_intelligent_search' | 'social_verification'` job types on `discovery_jobs`.
- **Live Project Verification (`zskhlwgtiojufuxypqqd`):** `12 / 12` migrations applied (`202612050001`–`202612100001`).
