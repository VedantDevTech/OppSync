# OppSync — Event Agenda, Conflict Detection & Preparation (`EVENT_AGENDA_AND_PREPARATION.md`)

Implemented in `src/services/events/event-intelligence.service.ts` and `src/services/events/event-workspace.service.ts`.

## Event Agenda Intelligence & Session Selection
- `event_sessions` stores officially listed keynotes, workshops, talks, and breakout sessions (`title`, `speaker_name`, `track`, `room_or_venue`, `start_at`, `end_at`, `is_selected`).
- **AI Personalized Agenda Planner (`recommendPersonalizedAgendaWithGemini`)**: Scores sessions against user skills and career interests while detecting time overlaps (`has_conflict`) deterministically without inventing sessions or altering official session times.
- Approved selected sessions sync into `calendar_events` idempotently (`calendar_event_id`).

## Calendar Conflicts, Prep Plans & Networking
- **Conflict Assessment (`assessEventCalendarConflictStatus`)**: Reuses OppSync's `detectCalendarConflicts` utility (`src/lib/utils/conflicts.ts`) returning `no_conflict`, `partial_overlap`, `full_overlap`, or `insufficient_info` when timed intervals overlap vs. date-only deadlines.
- **Event Preparation & Post-Event Follow-Up**: Gemini-generated preparation checklists and post-event revision plans require explicit user approval (`approve_prep_tasks` / `approve_followup_tasks`) before creating tasks in Daily Task Tracker.
- **Networking Prep (`generateNetworkingPrepWithGemini`)**: Drafts elevator pitches, speaker questions, and follow-up templates strictly from user profile skills without auto-messaging anyone.
