# OppSync — Autonomous AI Hackathon Tracker (`HACKATHON_TRACKER.md`)

## Overview
Phase 7 activates `/hackathons` (`src/app/(workspace)/hackathons/page.tsx` and `src/components/hackathons/HackathonTrackerClient.tsx`), reusing Phase 6's generic discovery engine (`domain_type = 'hackathon'`) without creating duplicate verification or job queue systems.

## 12 Focused Subsections (Preserving 12 Primary Sidebar Items)
1. **Hackathon Overview** (`?section=overview`): Live KPI strip, search/gate/mode filters, Cards/Table/List views, Latest Daily Briefing, and configured Location Intelligence snapshot.
2. **Discover Hackathons** (`?section=discover`): Gemini Search Grounding discovery across Corporate, University, Nearby, and Online categories plus Hackathon AI Search Agents and strict Verified Open vs. Needs Review feed separation.
3. **My Hackathon Sources** (`?section=sources`): Runtime addition of Devpost, Devfolio, Unstop, Hack2skill, HackerEarth, MLH, HackerRank, IIT/NIT portals, and custom event pages.
4. **Corporate Hackathons** (`?section=corporate`): Dedicated discovery & filtering for corporate innovation programs (Imagine Cup, KPIT Sparkle, EY Techathon, Google, AWS, NVIDIA, Flipkart, etc.).
5. **IIT, NIT & University** (`?section=university`): Monitors premier institutional competitions while verifying whether external college students are permitted.
6. **Nearby Hackathons** (`?section=nearby`): Configurable Location Intelligence (`current_city`, `preferred_cities`, `preferred_states`, `preferred_countries`, `max_travel_distance_km`, `include_national_flagship_outside_radius`) showing verified venue cities without fabricating distances.
7. **Flagship Watchlist** (`?section=flagship`): Competition-name tracking across independent annual editions (`2026`, `2027`, `2028`).
8. **Social Media Discovery** (`?section=social-discovery`): Honest Phase 6/7 bridge directing uploaded posters and post URLs to Gemini Smart Import; autonomous social monitoring remains scoped to Phase 9.
9. **My Hackathons** (`?section=my-hackathons`): Granular 20-stage participation pipeline (`Table` / `Kanban` / `Timeline` / `List`), feasibility checks, and competition outcome logging.
10. **Teams & Submissions** (`?section=teams-submissions`): Deterministic Team Skill Gap Analysis, multi-round deadline tracking, and versioned Submission Readiness Checklist.
11. **Preparation Workspace** (`?section=preparation`): Problem Statement Intelligence, AI Ideation Assistant, and approval-gated preparation plans synced to Daily Task Tracker.
12. **Discovery History** (`?section=history`): Source scan run log and baseline/incremental error diagnostics.
