# OppSync — Opportunity Verification & Source Evidence (`OPPORTUNITY_VERIFICATION.md`)

> Last Updated: Phase 5 (Central Gemini AI Integration)

## 1. Verification Statuses vs. Registration Statuses

OppSync separates **authenticity verification** from **registration window availability**:

- **Verification Statuses (`verification_status`):**
  - `officially_verified`: Corroborated by an official organization domain or official platform announcement matching the active edition with recorded URL citations.
  - `partially_verified`: Announcement or registration page exists, though key dates or official domain alignment remain incomplete.
  - `unverified`: Insufficient corroborating evidence exists (search snippet alone never grants `officially_verified`).
  - `upcoming_announcement`: Official communication confirms registration will open at a future date.
  - `suspicious`: Flagged due to link shorteners, phishing-like mismatches, or conflicting warning signals.
- **Registration Statuses (`registration_status`):** `open`, `upcoming`, `closed`, `cancelled`, `unknown`. An old accessible registration form is never blindly assumed `open`.

## 2. Field-Level Evidence (`ai_verification_evidence`) & Conflicts

Each verified import stores structured evidence records (`field_name`, `field_value`, `source_url`, `source_type`, `evidence_excerpt`, `verification_status`, `retrieved_at`).

When a third-party platform (e.g., Dec 15) disagrees with a newer official source (e.g., Dec 20), both values and their source attributions are preserved inside `ai_verification_reports.conflicts` and highlighted in the review & detail views so existing deadlines are never silently overwritten.

## 3. Source Change Monitoring (`ai_source_snapshots` & `ai_source_changes`)

Each analyzed URL records a content fingerprint and date/registration snapshot. Clicking **Recheck Source** on an opportunity triggers `reanalyzeExistingOpportunity`, logging field-level diffs into `ai_source_changes` and updating verification timestamps cleanly.
