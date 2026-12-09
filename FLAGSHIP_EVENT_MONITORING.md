# OppSync — Flagship Event Series Monitoring (`FLAGSHIP_EVENT_MONITORING.md`)

Phase 8 extends Phase 7's `flagship_competitions` (`series_domain = 'event'`) and `competition_editions` tables so recurring conferences and developer series (e.g., Google I/O, AWS re:Invent, Microsoft Build, Microsoft Ignite, NVIDIA GTC, GDG DevFest, AWS Community Days) share one normalized edition engine without duplicate tables.

## Guarantees
- Each annual edition (`Google I/O 2026`, `Google I/O 2027`, etc.) is stored independently (`competition_editions`), preserving previous years verbatim.
- `checkFlagshipEventSeriesUpdates` marks pattern-only future cycles with `is_estimated_prediction = true` and keeps unconfirmed estimates strictly out of Verified Open Event feeds.
- Preserves explicit distinction between company-organized events (`AWS Summit`, `Microsoft Build`) and community-organized series (`GDG DevFest`, `AWS Community Day`).
