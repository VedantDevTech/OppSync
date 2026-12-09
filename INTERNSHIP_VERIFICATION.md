# OppSync — Internship Verification & Anti-Noise Policy (`INTERNSHIP_VERIFICATION.md`)

## Zero-Fabrication & Honesty Standards
1. **No Invented Dates or Compensation**: Missing posting dates, stipends, or deadlines remain `null` / `"Not stated"` with explicit `deadline_precision` (`exact`, `month_only`, `rolling`, `unknown`).
2. **Strict Publication Gate Separation**:
   - Aggregator-only, incomplete, or ambiguous links default to `publication_gate = 'review_queue'` and never mix into `verified_open` primary feeds.
   - Expired deadlines or closed requisitions transition cleanly to `closed` and trigger `discovery_change_history` entries (`deadline_updated`, `status_changed`).
   - Flagged URLs enter `suspicious`.
3. **Explainable Matching Only**: Relevance scores combine transparent profile criteria (`35%` required skills, `15%` preferred skills, `25%` role match, `15%` location/work mode, `10%` target company) and never make unverified "chance of getting hired" claims.
4. **Canonical Source Integrity**: Discovered internships promote idempotently to `public.opportunities` (tracking `saved_opportunity_id`), linking seamlessly to Smart Calendar events, Priority Reminders, and Daily Tasks.
