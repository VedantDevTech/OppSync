# OppSync — Flagship Competition & Edition Monitoring (`FLAGSHIP_COMPETITION_MONITORING.md`)

## Independent Annual Editions
Defined in `supabase/migrations/202612060002_phase7_hackathons_flagships.sql`:
- `flagship_competitions`: Follows a recurring competition by name (`Microsoft Imagine Cup`, `Smart India Hackathon`, `KPIT Sparkle`, `EY Techathon`, `IIT Bombay Techfest`, etc.) with `official_website`, `known_official_sources`, `typical_announcement_period`, and `scan_frequency`.
- `competition_editions`: Stores each edition year independently (e.g., `Imagine Cup 2026`, `Imagine Cup 2027`, `Imagine Cup 2028`) keyed by `(flagship_competition_id, edition_identifier)`. New editions create new rows and never overwrite prior years.

## Supported Edition Statuses
- `previous_edition`
- `awaiting_announcement`
- `officially_announced`
- `registration_upcoming`
- `registration_open`
- `registration_closed`
- `in_progress`
- `results_announced`
- `cancelled`
- `unknown`

## Honesty Policy on Estimated Future Editions
`checkFlagshipCompetitionUpdates` sets `is_estimated_prediction = true` whenever a future edition is inferred only from historical cycle timing without an official announcement. Estimated predictions are labeled explicitly in the UI and excluded from Verified Open Hackathon feeds.
