# OppSync Notification & Priority Reminder Engine (`NOTIFICATION_ENGINE.md`)

> Last Updated: Phase 4 (Smart Calendar, Priority Reminders & Daily Task Tracker)

## 1. Architecture Overview

OppSync separates **Reminder Definitions** (`reminders`) from **Scheduled Delivery Jobs** (`notification_jobs`), **In-App Inbox Delivery** (`in_app_notifications`), and **Immutable Audit Logs** (`notification_logs`).

## 2. Persistence & Scheduling Pipeline

1. **Multi-Offset Scheduling:** Each reminder specifies an `offsets_minutes` array (supporting presets from `60 days before` down to `5 minutes before`, `At event time`, and `+1 day after` follow-up) and selected `channels`.
2. **Date-Only Resolution:** Reminders targeting a date-only deadline (`target_precision = 'date'`) resolve their trigger base timestamp dynamically from `notification_preferences.date_only_reminder_time` (default `09:00`), without altering the source opportunity's `deadline_precision`.
3. **Quiet Hours & Weekend Protection:** `applyQuietHoursAdjustment` shifts non-critical reminders firing during `quiet_hours_start..quiet_hours_end` or deferred weekends (`weekend_behavior = 'quiet' | 'critical_only'`) while permitting `critical_bypass_quiet_hours` or per-reminder `quiet_hours_override`.
4. **Deterministic Idempotency:** Each job uses `idempotency_key = "<reminder_id>:<channel>:<offset_minutes>:<target_iso>"`, preventing duplicate delivery when deadlines change or workers retry.
5. **Atomic Claiming RPC:** `public.claim_due_notification_jobs(p_limit, p_lease_seconds)` performs `SELECT ... FOR UPDATE SKIP LOCKED` with lease timestamps so background workers cannot double-deliver.
6. **Deadline Recalculation (`recalculateRemindersForDeadlineChange`):** Updating an opportunity's deadline updates linked reminders, cancels stale `queued` jobs, and recomputes new offset triggers without erasing unrelated notes or interview reminders.

## 3. Channel Honesty & Readiness

`getChannelReadiness()` inspects runtime environment configuration explicitly:
- `in_app`: Always active, persisted in `in_app_notifications` and surfaced in the Topbar Notification Center.
- `email`: Active only when `RESEND_API_KEY` or `SMTP_HOST` is configured.
- `web_push`: Active only when `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are configured.
- `telegram`: Active only when `TELEGRAM_BOT_TOKEN` is configured.
- `google_calendar`: Active only when Google OAuth client credentials are configured.

Unconfigured external channels fail cleanly with explicit configuration guidance in `notification_jobs.error_detail` and `notification_logs`, never faking external delivery confirmations.
