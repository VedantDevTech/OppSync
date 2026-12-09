# OppSync — Hackathon Source Adapters (`HACKATHON_SOURCE_ADAPTERS.md`)

Extended in `src/services/discovery/adapters.service.ts` alongside Phase 6 career adapters.

| Platform / Pattern | Adapter Name | Method & Actual Capabilities |
| :--- | :--- | :--- |
| `devpost.com` | `devpost_public` | Fetches public HTML, Schema.org `Event`/`Hackathon` JSON-LD (`extractJsonLdEvents`), and RSS feeds where exposed. |
| `hack2skill.com` | `hack2skill_portal` | Inspects accessible public HTML & JSON-LD metadata without bypassing login gates. |
| `hackerearth.com` | `hackerearth_challenges` | Reads accessible challenge metadata & HTML text; falls back gracefully when client-rendered. |
| `mlh.io` | `mlh_events_portal` | Extracts public season listings via Schema.org / readable HTML. |
| `hackerrank.com` | `hackerrank_contests` | Inspects public contest listings cleanly within SSRF and HTTP timeout budgets. |
| `devfolio.co`, `unstop.com` | `devfolio_limited_portal`, `unstop_limited_portal` | Marks SPA/anti-bot boundaries honestly as `limited_access` and routes discovery to Google Search Grounding + Smart Import without attempting bypasses. |
| `.edu` / `.ac.in` campus portals | `university_portal` | Extracts public IIT/NIT/university festival pages and flags external-student eligibility for verification. |
