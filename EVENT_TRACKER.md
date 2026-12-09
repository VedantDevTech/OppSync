# OppSync — Autonomous AI Event Tracker (`EVENT_TRACKER.md`)

## Overview
Phase 8 activates `/events` (`src/app/(workspace)/events/page.tsx` and `src/components/events/EventTrackerClient.tsx`), reusing Phases 6 and 7's shared discovery infrastructure (`domain_type = 'event'`) without creating a third discovery engine.

## 13 Subsections (Within 12 Primary Sidebar Modules)
1. **Event Overview** (`?section=overview`): Live KPI metrics, filters (Gate, Format, Free Only), Cards/Table/List views, Latest Daily Event Intelligence Report, and configured Location Priority Tiers.
2. **Discover Events** (`?section=discover`): Search-grounded Gemini discovery across All, Nearby Offline, Corporate Flagships, Developer Communities, IIT/NIT/University Events, and Free Workshops/Webinars, plus Event AI Search Agents and strict Verified vs. Needs Review feed separation.
3. **My Event Sources** (`?section=sources`): Dynamic addition of Meetup, Luma, Eventbrite, Townscript, GDG, AWS Events, Microsoft Reactor, university event sites, and `.ics` calendars.
4. **Nearby Events** (`?section=nearby`): Priority 1 (Local), Priority 2 (Regional), and Priority 3 (National) city configuration paired with format, free-only, weekend, and radius filters.
5. **Corporate & Flagship** (`?section=corporate`): Recurring flagship event series watchlists (Google I/O, AWS re:Invent, Microsoft Build, NVIDIA GTC, GDG DevFest, AWS Community Days).
6. **Developer Communities** (`?section=community`): Community-organized events clearly distinguished from company-sponsored flagship events.
7. **University & Student** (`?section=university`): IIT, NIT, IIIT, IISc, and university technical seminars/festivals verifying external student access.
8. **Workshops & Webinars** (`?section=workshops`): Hands-on technical labs, certification prep webinars, and free training events.
9. **Followed Organizers** (`?section=organizers`): Dynamic organizer and chapter watchlist stored in `followed_organizations`.
10. **Social Media Discovery** (`?section=social-discovery`): Manual poster and URL checks via Gemini Smart Import; automated social/YouTube sweeps remain scoped to Phase 9.
11. **My Events** (`?section=my-events`): 16-stage personal attendance tracker, separate organizer approval tracker, private ticket/registration references, agenda planner, and learning journals.
12. **Event Calendar** (`?section=event-calendar`): Conflict-checked Smart Calendar integration.
13. **Discovery History** (`?section=history`): Source scan run log and baseline/incremental error diagnostics.
