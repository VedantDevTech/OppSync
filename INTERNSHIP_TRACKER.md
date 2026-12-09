# OppSync — Autonomous AI Internship Tracker (`INTERNSHIP_TRACKER.md`)

## Overview
Phase 6 introduces `/internships` (`src/app/(workspace)/internships/page.tsx` and `src/components/internships/InternshipTrackerClient.tsx`), providing an autonomous AI-assisted career opportunity workspace organized into eight focused subsections inside the preserved 12-item sidebar architecture:

1. **Internship Overview** (`/internships?section=overview`): Live KPI strip, search/gate/eligibility filters, Cards/Table/List views, latest Daily Internship Report card, and Source Health snapshot.
2. **My Career Sources** (`/internships?section=career-sources`): Runtime management of user-added career websites, scan schedules, Test Scan, Scan Now, Gemini Repair, Config Rollback, Pause/Resume, and safe Delete.
3. **AI Internship Discovery** (`/internships?section=ai-discovery`): Gemini Search Grounding discovery runs, recurring AI Search Agents, and strict separation between **Verified Open Feed** and **Verification & Review Queue**.
4. **Social Media Discovery** (`/internships?section=social-discovery`): Honest Phase 6 foundation directing manual post/screenshot checks to Smart Import while keeping automated social channel monitoring scoped cleanly to Phase 9.
5. **Eligibility & Skill Matching** (`/internships?section=eligibility-matching`): Editable search, location, compensation, and notification preferences paired with transparent weighted relevance explanations (`0–100`) and skill-gap diagnostics.
6. **Application Tracker** (`/internships?section=applications`): Canonical opportunity pipeline synchronized across Table and Kanban views plus Referral & Outreach tracking with optional Gemini draft generation.
7. **Target Companies** (`/internships?section=target-companies`): Followed organization watchlist and curated company directories with one-click follow and career-source monitoring shortcuts.
8. **Discovery History** (`/internships?section=history`): Source scan audit trail recording baseline/test scans, new discovery counts, review quarantine counts, and error diagnostics.

## Workspace Integration & Honest Scheduling Notice
- **One Canonical Opportunity Table**: Saving or tracking a discovery promotes it into `public.opportunities` via `promoteDiscoveryResultToCanonicalOpportunity`, preserving Smart Calendar, Daily Task Tracker, and Priority Reminders linkage.
- **Unattended Execution Requirement**: Automatic recurring monitoring requires an active cloud scheduler invoking the database-backed worker (`claim_due_discovery_jobs`). When no background scheduler is active, users run scans, Test Scan, and AI Discovery live on demand.
