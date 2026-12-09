# OppSync Smart Calendar Architecture (`CALENDAR_ARCHITECTURE.md`)

> Last Updated: Phase 4 (Smart Calendar, Priority Reminders & Daily Task Tracker)

## 1. Design Principles

1. **Centralized Source of Truth:** Opportunity deadlines, registration openings, assessments, interviews, project milestones, learning blocks, and task time blocks live in one unified PostgreSQL `calendar_events` table without creating parallel scheduling databases.
2. **Date-Only Fidelity:** Deadlines lacking an explicit closing time remain strictly `date_precision = 'date'` (`YYYY-MM-DD`). OppSync renders them as non-blocking all-day/date badges (`Date-only — closing time not specified`) and **never** fabricates an artificial closing timestamp (such as `23:59` or `09:00`) on calendar cards or conflict checks.
3. **Official Source Immutability:** Calendar entries synchronized from verified or externally sourced opportunities carry `is_source_controlled = true`. Drag-and-drop rescheduling on the calendar is blocked (`409 Conflict` on backend + UI revert + warning banner), directing the user to inspect/edit the canonical opportunity record instead.
4. **Open-Source Engine:** Built on FullCalendar v6 MIT plugins (`@fullcalendar/react`, `daygrid`, `timegrid`, `list`, `multimonth`, `interaction`) plus a custom chronological **Timeline** view and RFC 5545 `rrule` recurrence expansion.

## 2. Database Entities

| Entity | Role |
| :--- | :--- |
| `calendar_categories` | 20 seeded system categories + user custom categories with color tokens, visibility toggles, and sort order. |
| `calendar_preferences` | Default view (`timeGridDay`, `timeGridWeek`, `dayGridMonth`, `multiMonthYear`, `listWeek`, `timeline`), timezone, auto-sync, sidebar state, week start day. |
| `calendar_events` | Unified event store linking optionally to `opportunity_id`, `opportunity_event_id`, and `task_id`, keyed by unique `(user_id, source_key)` for idempotent opportunity sync. |
| `recurrence_exceptions` | Per-occurrence overrides (`cancelled` or `modified`) preserving recurring series history. |
| `event_participants` & `event_attachments` | Structured participant roster and private attachment metadata. |
| `calendar_integrations` & `external_calendar_mappings` | External Google Calendar integration status and external ID mapping table. |

## 3. Synchronization Flows

- **Opportunity -> Calendar (`syncOpportunityToCalendar`):** Runs on opportunity create, update, archive, restore, delete, and manual `Sync Opportunities` trigger (`POST /api/v1/calendar/sync-opportunities`).
- **Task -> Calendar (`createTask`):** Optional time-blocking creates a linked `task_block` entry keyed by `task:<task_id>`.
- **ICS Interoperability (`/api/v1/calendar/ics`):** Bidirectional RFC 5545 `.ics` parser & exporter preserving `VALUE=DATE` vs `UTC` timestamps and `RRULE` recurrences.
- **Conflict Detection (`detectCalendarConflicts`):** Scans overlapping `date_precision = 'datetime'` intervals and proposes 1-hour free slots between `08:00` and `21:00`, strictly excluding `date` and `all_day` records.
