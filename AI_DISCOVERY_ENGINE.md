# OppSync — AI Discovery Engine (`AI_DISCOVERY_ENGINE.md`)

Implemented across `src/services/discovery/autonomous-discovery.service.ts`, `src/services/discovery/source-manager.service.ts`, `src/services/hackathons/hackathon-discovery.service.ts` (`domain_type = 'hackathon'`), and `src/services/events/event-discovery.service.ts` (`domain_type = 'event'`).

## Search Grounding Pipeline
1. **Profile Query Synthesis (`buildProfileSearchQueries`)**: Combines user `career_profiles` (degree, graduation year, top skills, interests), `internship_search_preferences` (preferred roles, locations, work mode), `followed_organizations`, and optional active `discovery_agents` parameters.
2. **Gemini Google Search Grounding**: Calls the central Gemini Gateway (`generateStructuredWithGemini`) with Google Search Grounding enabled and strict untrusted-source prompt boundaries.
3. **Structured Candidate Normalization**: Parses candidates through `multiOpportunityExtractionSchema` (capturing title, company, official URL, application URL, location, stipend, posting date, deadline precision, and summary).
4. **Verification & Publication Gate**: Routes every candidate through `verifyExtractedOpportunity` and `determinePublicationGate`:
   - `verified_open`: Verified official source + open/unknown registration status + future/null deadline.
   - `upcoming`: Verified upcoming cohort announcement.
   - `review_queue`: Unverified, aggregator-only, incomplete dates, or uncertain ownership.
   - `closed` / `suspicious`: Expired or flagged links quarantined from primary feeds.
5. **Explainable Weighted Relevance Scoring (`computeExplainableInternshipRelevance`)**:
   - Required skills match: `35` pts
   - Preferred skills match: `15` pts
   - Preferred role title match: `25` pts
   - Location / remote preference match: `15` pts
   - Target company watchlist match: `10` pts
   Every score includes a readable breakdown string and never fabricates "hiring probability."
