# OppSync — Hackathon Verification & Anti-Noise Policy (`HACKATHON_VERIFICATION.md`)

## Publication Gate Separation
Reuses `determinePublicationGate` cleanly:
- `verified_open`: Confirmed official organizer/authorized platform URL + open/unknown registration status + non-expired deadline.
- `upcoming`: Verified upcoming edition (`officially_announced` / `registration_upcoming`) or teaser.
- `review_queue`: Missing registration URL, ambiguous third-party listing, or incomplete date evidence (`Needs Review`).
- `closed` / `suspicious`: Closed/expired registrations and flagged domains quarantined from default open feeds.

## Integrity Rules
1. **Individual vs. Team Eligibility**: Missing teammates marks team readiness as requiring members rather than falsely rejecting individual eligibility.
2. **Relevance != Winning Probability**: `computeExplainableHackathonRelevance` (`0–100`) blends theme/skill fit (`35`), eligibility readiness (`20`), location/mode (`20`), flagship watchlist (`15`), and fee/timing (`10`), explicitly labeled `"Not a winning probability."`
3. **External Registration Safety**: Opening an official registration URL never automatically marks a user as registered.
4. **Deadline Change Propagation**: Verified deadline extensions update `discovery_change_history`, linked canonical `opportunities.deadline_date`, calendar events (`syncOpportunityToCalendar`), and cancel obsolete queued reminder jobs while preserving user notes.
