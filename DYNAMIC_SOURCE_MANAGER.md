# OppSync — Dynamic Career Source Manager (`DYNAMIC_SOURCE_MANAGER.md`)

## Purpose
The Dynamic Career Source Manager allows users to add, configure, test, repair, version-rollback, pause, and delete arbitrary public career websites at runtime without code changes or redeployment.

## Database Tables
Defined in `supabase/migrations/202612060001_phase6_internships_discovery.sql`:
- **Adapter & Event Support (Phases 6–8):** `detectPortalAdapter` selects specialized adapters for careers (`greenhouse_public_api`, `lever_public_api`), hackathons (`devpost_public`, `hack2skill_portal`, `hackerearth_challenges`, `mlh_events_portal`, `hackerrank_contests`), and tech events (`meetup_limited_portal`, `luma_public`, `eventbrite_portal`, `townscript_portal`, `gdg_community_portal`, `aws_community_events`, `microsoft_events_portal`, `ics_calendar_feed`).
- `source_configuration_versions`: Immutable configuration snapshots allowing rollback via `rollbackSourceVersion`.
- `source_scan_runs`: Tracks every `baseline`, `test_scan`, and `incremental` run with `candidates_found`, `new_count`, `verified_count`, `review_count`, and `error_detail`.

## Source Lifecycle
1. **Validation & SSRF Guard**: URLs pass `validatePublicHttpUrlSyntax` and `safeFetchPublicWebPage` (no localhost, RFC1918, loopback, or metadata endpoints).
2. **Adapter Detection & Test Scan**: `detectPortalAdapter` selects the best supported strategy (`greenhouse_public_api`, `lever_public_api`, `rss_atom_feed`, `university_portal`, `generic_html_jsonld`, `workday_portal`, or `ats_limited_portal`).
3. **Gemini Configuration Enrichment**: Natural-language instructions (e.g., *"track Summer 2027 backend internships in Bengaluru"*) are normalized into structured keywords, preferred locations, and recommended frequency inside `createDynamicCareerSource`.
4. **Baseline vs. Incremental Scanning**: `runCareerSourceScan` hashes listing identity (`external_listing_id` / `canonical_url`), compares against prior `discovery_results`, records `discovery_change_history`, and updates `discovery_sources` health metrics.
5. **Safe Deletion**: Deleting a source removes its monitoring schedule without deleting canonical `opportunities` already saved by the user.
