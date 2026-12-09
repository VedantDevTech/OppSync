# OppSync — Event Attendance, Tickets, Journals & Benefits (`EVENT_ATTENDANCE_TRACKER.md`)

## Registration, Approval & Private Tickets
- `event_participations` links 1-to-1 with canonical `opportunities` across 16 personal attendance states (`discovered` -> `planning_to_register` -> `registered` -> `approval_pending` -> `approved` / `waitlisted` -> `attending` -> `attended`) plus separate `approval_status`.
- Private `registration_ref`, `ticket_label`, `payment_status`, and manual travel plans (`venue_address`, `travel_time_notes`, `transport_cost_note`, `accommodation_note`) remain RLS-protected and strictly excluded from public portfolio views.

## Learning Journals, Resources & Verified Benefits
- `event_learning_journals` captures user-entered session notes, topics learned, and optional Gemini note summaries (`summarizeEventLearningJournalWithGemini`) without fabricating unprovided content.
- `event_resources` preserves workshop slides, repositories, docs, and completion toggles (ready for Phase 10 Skill Tracker).
- `event_benefits` tracks published vouchers, cloud credits, and certificates (`claim_deadline` triggers optional Priority Reminders) while cleanly separating attendance certificates from exam-based professional certifications (ready for Phase 11 Career Assets).
