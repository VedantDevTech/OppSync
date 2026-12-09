# OppSync — Source Adapter Architecture (`SOURCE_ADAPTER_ARCHITECTURE.md`)

Implemented in `src/services/discovery/adapters.service.ts` to remain stateless, HTTP-bounded, and portable to standalone Phase 12.5 Docker worker containers.

## Supported Adapters
| Adapter Name | Target Portals | Strategy |
| :--- | :--- | :--- |
| `greenhouse_public_api` | `boards.greenhouse.io` | Fetches official JSON job board feed (`boards-api.greenhouse.io/v1/boards/{token}/jobs`) with strict timeout. |
| `lever_public_api` | `jobs.lever.co` | Fetches official JSON postings endpoint (`api.lever.co/v0/postings/{company}?mode=json`). |
| `rss_atom_feed` | `.xml`, `/rss`, `feed` URLs | Parses RSS/Atom `<item>` and `<entry>` entries (`parseRssFeedListings`). |
| `jobposting_jsonld` / `generic_html_jsonld` | Standard career pages | Extracts Schema.org `JobPosting` JSON-LD blocks (`extractJsonLdJobPostings`) and bounded readable text. |
| `university_portal` | `.edu`, `.ac.in` sites | Uses public HTML/JSON-LD extraction without bypassing institutional login walls. |
| `workday_portal` / `ats_limited_portal` | `myworkdayjobs.com`, `ashbyhq.com`, `smartrecruiters.com`, `icims.com` | Detects client-rendered/limited ATS behavior, records honest `limited_access` diagnostic status when automated HTML yields no public listings, and supports search-grounded fallback or manual Smart Import. |

## Safety & Honesty Boundaries
- Never bypasses CAPTCHAs, anti-bot interstitials, or authenticated portals.
- Truncates extracted HTML text and wraps external content through `wrapUntrustedSource` before Gemini analysis.
- Candidate titles are filtered using `isInternshipCandidateTitle` (`intern`, `internship`, `co-op`, `apprentice`, `fellowship`, `summer analyst`, `step`) while excluding senior full-time roles unless overridden.
