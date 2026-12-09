# OppSync — Smart Import Architecture (`SMART_IMPORT_ARCHITECTURE.md`)

> Last Updated: Phase 5 (Central Gemini AI Integration)

## 1. Supported Inputs

- **Public URLs & Batch URLs:** Company career pages, hackathon pages, competitions, scholarships, events, voucher announcements, accessible public social announcements.
- **Pasted Text:** Emails, Telegram/WhatsApp announcements, roundup lists containing multiple opportunities.
- **Images (PNG, JPEG, WebP · max 10 MB):** Event posters, hackathon flyers, screenshots. Legible text and QR URLs are extracted; blurry/unreadable codes trigger honest warnings rather than invented links.
- **Documents (PDF · max 10 MB):** Official rulebooks, brochures, schedules, multi-opportunity circulars.

## 2. Persistent 10-Stage Pipeline (`ai_import_jobs` + `ai_import_items`)

1. **Validating Source (`validating_source`):** URL syntax, `http:`/`https:` allowlist, private IP/CIDR/localhost/metadata SSRF blocklist (`src/lib/security/ssrf.ts`), DNS resolution verification, manual redirect validation (max 3 hops).
2. **Analyzing Content (`analyzing_content`):** Accessible server fetch (2 MB / 10s cap) or Gemini `urlContext` fallback; records explicit `url_retrieval_status`.
3. **Extracting Details & Classification (`extracting_details`):** Cache fingerprint check (`ai_cache`, 30m TTL) -> `@google/genai` structured JSON extraction into `multiOpportunityExtractionSchema` (supporting 1..15 distinct candidates per source), 30–60w Quick Summary, Detailed Brief, category normalization, and tags.
4. **Checking Official Info (`checking_official_info`):** Multi-stage official domain check + Google Search Grounding verification (`verifyExtractedOpportunity`).
5. **Evaluating Eligibility & Skills (`analyzing_eligibility`):** Deterministic profile match (`evaluateEligibilityAgainstProfile`) & explainable skill overlap (`evaluateSkillMatch`).
6. **Detecting Duplicates (`detecting_duplicates`):** Matches canonical URL, listing ID, and organization/title fingerprint against `opportunities`.
7. **Preparing Calendar & Reminders (`preparing_schedule`):** Proposes non-past offsets and strict date-only calendar entries (`buildScheduleSuggestions`).
8. **Ready for Review (`ready_for_review`):** Persists candidate records to `ai_import_items` for user editing, conflict resolution, and merge checks.
9. **Save & Downstream Sync (`/api/v1/ai/smart-import/[jobId]/approve`):** Saves approved opportunity to `opportunities`, attaches `ai_verification_reports`, `ai_verification_evidence`, and `ai_source_snapshots`, and creates linked Calendar events, Priority Reminders, and Daily Preparation Tasks.

## 3. Recovery, Cancellation & Graceful Degradation

Users can cancel running jobs, retry failed stages using persisted `raw_payload`, save candidates marked `requires_review`, or continue using manual entry, `.ics` calendars, tasks, and reminders whenever Gemini is disabled or unavailable.
