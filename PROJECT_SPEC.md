# OppSync — Master Product Specification

> **Product:** OppSync — Autonomous AI Career & Productivity OS  
> **Tagline:** *Discover. Organize. Learn. Achieve. Showcase.*  
> **Version:** 1.0 (Phase 1 Baseline)  
> **Last Updated:** 2026-12-05

---

## 1. Executive Summary & Product Vision

**OppSync** is an intelligent, cloud-backed personal operating system built for students, software engineers, and early-to-mid-career professionals. It unifies autonomous opportunity discovery, verification, deadline orchestration, daily productivity, skill and DSA mastery, career asset curation, recruiter-ready portfolio generation, and AI mentorship inside a single enterprise-grade SaaS workspace.

OppSync is **not** a static CRUD dashboard, generic wrapper, or prototype. Every subsystem is designed around:
- **Canonical data integrity:** One canonical record per opportunity; centralized source of truth for tasks, calendar events, and reminders.
- **Verification before publication:** Autonomously discovered opportunities must pass structured verification checks before entering the primary active feed.
- **Cloud-first reliability:** Deadlines, scheduled scans, and priority reminders execute via persistent cloud jobs independent of whether the user's browser or laptop is open.
- **Strict honesty & privacy:** Unknown fields stay unknown; relevance scores are never presented as hiring probabilities; career assets are private by default; sample/demo data is clearly labeled.

---

## 2. Target Personas & Core Jobs-to-be-Done

| Persona | Primary Goals | Key OppSync Workflows |
| :--- | :--- | :--- |
| **University Student / Internship Seeker** | Never miss application windows, verify eligibility, prepare systematically for technical interviews and OAs | Internship Tracker (My Sources + Autonomous + Social), Skill Gap Analyzer, DSA Tracker, Priority Reminders |
| **Competitive Builder / Hackathon Participant** | Track regional & national flagship hackathons, manage team milestones, archive certificates & projects | Hackathon Tracker (Location Intelligence + Flagship Discovery), Daily Task Tracker, Career Assets, Portfolio Builder |
| **Continuous Learner / Career Switcher** | Turn multi-month learning goals into daily execution without overloading existing commitments | AI Custom Tracker Builder, Certification Prep, AI Schedule Planner, Mistake Analyzer |
| **Job-Ready Developer / Researcher** | Curate verifiable proof-of-work and share role-tailored portfolios with recruiters | Career Assets (Projects, Certs, Coding Profiles), Role-Specific Portfolio Builder, Resume Analyzer |

---

## 3. Non-Negotiable Product Guardrails

1. **No Fabricated Data:** Unknown deadlines, stipends, eligibility rules, or registration statuses remain explicitly unknown (`null` / "Not specified"). Never invent dates, times, metrics, testimonials, or user statistics.
2. **Preserve External Deadlines:** Date-only externally published deadlines must be stored as date-only (`deadline_date` + `deadline_precision = 'date'`) without inventing an arbitrary time-of-day. Never silently overwrite externally published deadlines.
3. **Verification Gate:** AI generation alone does not mark an opportunity as verified. Every discovered item carries verification status, evidence links, and verification timestamp.
4. **Ethical & Compliant Retrieval:** Never bypass authentication, CAPTCHAs, paywalls, anti-bot gates, or private platform restrictions. Use official APIs, RSS/feeds, Gemini Google Search Grounding, URL Context, and publicly accessible pages only.
5. **No Arbitrary AI Code Execution:** Gemini may suggest source repair configs as structured JSON validated by Zod schemas, never executable code or raw SQL.
6. **Premium Light-First UI:** Default primary theme is a crisp, spacious light theme (`#FFFFFF` / `#F8FAFC` / `#0F172A` / `#4F46E5`) inspired by enterprise productivity tools (Linear, Notion, Stripe, Vercel, Attio), with an original OppSync identity.
7. **Free-Tier-Compatible Infrastructure:** Default to free-tier-compatible Vercel, Supabase, and API configurations during development; never enable paid billing without explicit approval.
8. **Clear Platform Disclosure:** Clearly communicate browser/OS push notification limitations (e.g., iOS Safari PWA requirements, browser permission dependencies).

---

## 4. Public Marketing & Interactive Landing Page

The public landing page (`/`) must match the visual polish and conversion clarity of modern enterprise SaaS products while strictly labeling demonstration data as sample data.

### 4.1 Required Sections
1. **Sticky Navigation Bar:** OppSync logo, `Product`, `Features`, `Solutions`, `AI Intelligence`, `How It Works`, `FAQ`, `Sign In`, `Get Started`, responsive mobile menu, subtle scroll transition.
2. **Hero Section:**
   - Eyebrow badge introducing OppSync as an Autonomous AI Career & Productivity OS.
   - Headline: *"Your entire career journey. Intelligently connected."*
   - Subheadline: *"Discover verified opportunities, manage deadlines, master new skills and build your professional future — all in one AI-powered workspace."*
   - CTAs: Primary `Get Started`, Secondary `Explore OppSync`.
   - Interactive live-style product preview using clearly labeled sample data.
3. **Interactive Product Showcase:** Tabbed preview allowing visitors to switch across:
   - `Opportunity Intelligence`, `Internship Discovery`, `Hackathon Discovery`, `Smart Calendar`, `Skill Tracker`, `Career Assets`, `AI Intelligence`.
   - Displays sample cards, deadline countdowns, calendar events, daily checklists, skill progress, achievements, and AI recommendations (all clearly marked *Sample Data*).
4. **Smart Import Demonstration:** Interactive pipeline visualization (`URL -> AI Extraction -> Verification -> Categorization -> Calendar -> Reminder`) transforming a sample opportunity URL into structured fields without hitting live APIs from anonymous visitors.
5. **AI Discovery Showcase:** Animated workflow illustrating compliant discovery across company career sites, hackathon platforms, event platforms, public social announcements, YouTube, and official sites, culminating in the Verification Pipeline.
6. **Feature Showcase (Bento Grid):** Interactive product previews highlighting autonomous discovery, verified internships, hackathon/event intelligence, smart calendar, priority reminders, daily tasks, AI roadmaps, DSA tracking, career assets, portfolio generation, AI mentorship, and skill gap analysis.
7. **How It Works (5-Step Workflow):** (1) Discover opportunities -> (2) Verify and organize them -> (3) Plan deadlines and preparation -> (4) Develop skills and achieve goals -> (5) Showcase achievements professionally.
8. **Skill Tracker Showcase:** Interactive natural-language prompt demo (e.g., *"I want to learn Data Analytics in 60 days and solve two DSA questions daily"*) showing the generated sample roadmap, topic checklist, calendar schedule, and progress tracker.
9. **Professional Portfolio Showcase:** Realistic sample portfolio preview (intro, skills, featured projects, certifications, hackathon achievements, GitHub/live links, resume download).
10. **AI Intelligence Showcase:** Interactive prompt-and-response preview covering the 6 example queries (profile-matched internships, today's study plan, skill gaps, Pune hackathons, weekly report, internship prep roadmap) with clearly labeled sample responses.
11. **Security & Privacy Section:** Honest explanation of private workspaces, Supabase Auth, user-controlled portfolio visibility, secure server-side AI, verified sources, and data export/ownership (no unverified compliance badges).
12. **FAQ Accordion:** 8 interactive questions covering OppSync overview, AI discovery, custom websites, verification, custom learning trackers, background reminders, recruiter sharing, and privacy protection.
13. **Final CTA:** Headline *"Build your future with intention."*, description *"Stop missing opportunities. Start managing your career, skills and goals intelligently."*, `Get Started` button.
14. **Footer:** Multi-column links (`Product`, `Features`, `Resources`, `Legal` -> Privacy Policy, Terms of Service, Contact, GitHub if configured). No fabricated customer logos, testimonials, awards, or usage numbers.
15. **Accessibility & Motion:** Keyboard accessible, smooth scroll, subtle scroll reveals, strict `prefers-reduced-motion` compliance.

---

## 5. Authentication & Onboarding

- **Auth Methods:** Google OAuth Sign-In, Email + Password Sign-Up/Sign-In, Email Verification, Password Reset (`/forgot-password`, `/reset-password`).
- **Session & Route Protection:** HTTP-only cookie-backed Supabase SSR sessions; middleware-protected `/app/*` (or route-group protected modules); clean sign-out.
- **Account Lifecycle:** Profile editing, full JSON/ZIP data export, and self-service account deletion with cascading cleanup.
- **Onboarding Flow (`/onboarding`):** Progressive, skippable multi-step onboarding collecting optional personalization fields:
  - Name, Education, Institution, Degree, Graduation Year, Current Academic Year
  - Location (City, State, Country, Timezone)
  - Career Interests, Existing Skills, Target Roles, Preferred Companies
  - Learning Goals, Preferred Opportunity Categories, Notification Preferences
- Every field is optional and editable later in Profile/Settings.

---

## 6. Authenticated Workspace & Exact Sidebar Architecture

The authenticated shell provides:
- Collapsible left sidebar (`240px` expanded / `64px` collapsed)
- Top utility bar (`56px`): Breadcrumb navigation, Global Search, Command Palette trigger (`Cmd/Ctrl + K`), Quick-Create (`+`) menu, Notification Center, Context-Aware AI Assistant toggle, Profile dropdown.
- Responsive mobile drawer & touch-friendly controls.

### Mandatory Sidebar Order (Exactly 12 Primary Modules)
1. **Dashboard** (`/dashboard`)
2. **Important Opportunities** (`/important-opportunities`)
3. **Calendar** (`/calendar`)
4. **Priority Reminders** (`/priority-reminders`)
5. **Daily Task Tracker** (`/daily-tasks`)
6. **Opportunity Tracker** (`/opportunities`)
7. **Internship Tracker** (`/internships`)
8. **Hackathon Tracker** (`/hackathons`)
9. **Event Tracker** (`/events`)
10. **Skill Tracker** (`/skills`)
11. **Career Assets** (`/career-assets`)
12. **AI Intelligence** (`/ai-intelligence`)

### Bottom Utility Controls (Fixed Footer Group)
- **Settings** (`/settings`)
- **Help** (`/help`)
- **My Profile** (`/profile`)

*Constraint:* No additional primary sidebar items may be added. Sub-features live inside module tabs, secondary nav, drawers, or modals.

---

## 7. Detailed Module Specifications

### Module 1 — Dashboard (`/dashboard`) *(Implemented in Phase 3)*
Centralized personal command center driven exclusively by actual stored user data:
- Summary KPIs & feeds: Total saved, active, important, upcoming deadlines, submitted applications, shortlisted, selected, closing soon (7d).
- Execution panels: Upcoming deadlines (`Today`, `Tomorrow`, `Next 7d`, `Next 14d`, `Next 30d`), Important Opportunities widget, interactive Category Distribution chart, interactive Application Pipeline counts, Recent Activity feed, Recent Opportunities feed.
- Upcoming module placeholders: Calendar, Daily Task Tracker, Priority Reminders, Skill Tracker, Career Assets, AI Intelligence, Source Monitoring, Daily Intelligence Report.
- Customization: Reorderable and toggleable dashboard widgets, compact/comfortable density, and default layout reset persisted in `dashboard_preferences`.

### Module 2 — Important Opportunities (`/important-opportunities`) *(Implemented in Phase 3)*
High-priority workspace referencing canonical `opportunities` + `opportunity_bookmarks` (no duplication):
- Quick URL saving, manual creation, bookmarks, pinning (`is_pinned` + reorderable `pin_order`), custom priority levels (`critical`, `high`, `medium`, `normal`, `low`), live deadline countdowns.
- Card, Table, and Compact List views (persisted), Priority and Deadline Bucket grouping, private importance reasons, and quick inline actions.

### Module 3 — Calendar (`/calendar`) *(Implemented in Phase 4)*
Unified time-management engine:
- **Views:** Day, Week, Month, Year, Agenda, Timeline.
- **Event Sources:** Personal events, recurring events (RRULE), opportunity deadlines, registration deadlines, interviews, online assessments, certification exams, university exams, hackathon rounds, tech events, learning sessions, DSA practice, revision sessions, project milestones.
- **Capabilities:** Category colors, multi-facet filters, search, event detail drawer, multiple reminders per event, drag-and-drop rescheduling for editable personal events, Google Calendar two-way/one-way authorized sync, ICS import/export, timezone awareness, AI conflict detection, deadline countdowns.
- **Integrity Rules:** Store UTC timestamps + explicit IANA timezone; preserve date-only deadlines (`deadline_precision = 'date'`) as all-day/date-only markers; never silently alter external deadlines.

### Module 4 — Priority Reminders (`/priority-reminders`) *(Implemented in Phase 4)*
Cloud-executed notification engine independent of active browser sessions:
- **Priorities:** Critical, High, Medium, Normal, Custom.
- **Offsets:** `30d`, `14d`, `7d`, `3d`, `1d`, `12h`, `2h`, `30m`, `5m`, and custom intervals; recurring reminders.
- **Channels:** Email (Resend), Mobile Web Push, Desktop Web Push (VAPID), In-App Notifications, Telegram Bot, Google Calendar (when authorized).
- **Reliability:** Persistent `notification_jobs` queue, idempotency keys (duplicate prevention), retries with exponential backoff, delivery logs, snooze, quiet hours, user channel preferences, test notifications, automatic rescheduling/cancellation when linked deadlines change.

### Module 5 — Daily Task Tracker (`/daily-tasks`) *(Implemented in Phase 4)*
Full personal productivity system linked to opportunities, learning modules, and projects without duplication:
- **Task Features:** Manual + AI-generated tasks, daily targets, recurring tasks, subtasks, checklists, task dependencies (`blocked_by`), priority, start/due dates, notes, attachments, tags, categories, estimated vs. actual duration, completion history.
- **Views:** My Day, List, Kanban, Calendar, Upcoming, Overdue, Completed.
- **Productivity Intelligence:** Daily completion %, built-in Focus/Pomodoro timer, weekly productivity analytics, pending task reminders, AI daily planning, AI schedule recovery suggestions when behind.

### Module 6 — Opportunity Tracker (`/opportunities` & `/opportunities/[id]`) *(Implemented in Phase 3)*
Centralized canonical opportunity database:
- **Categories:** Internships, Jobs, Hackathons, Competitions, Events, Certifications, Certification Vouchers, Courses, Scholarships, Fellowships, Research Opportunities, Campus Ambassador Programs, Student Leadership Programs, Workshops, Webinars, Online Assessments, plus user-defined custom categories.
- **Data Fields:** Title, organization, category, short/detailed description, source URL, official application URL, eligibility, required skills, location, mode (`online` | `offline` | `hybrid`), registration open date, application deadline, event/interview/assessment dates, stipend, prize, registration fee, duration, application instructions, personal notes, tags, priority, verification status, verification evidence, `last_verified_at`.
- **Application Pipeline:** `Discovered`, `Saved`, `Interested`, `Preparing`, `Applied`, `Assessment`, `Interview`, `Shortlisted`, `Selected`, `Rejected`, `Completed`, `Expired`, `Archived`.
- **Workspace Features:** Card, Table, List, Kanban, and Timeline views; advanced filtering, sorting, search, bulk actions, duplicate detection.

### Module 7 — Internship Tracker (`/internships`)
Three discovery tabs + Internship Intelligence:
1. **My Career Sources:** Add/edit/pause/delete/repair/scan any company career URL (Google, Microsoft, Amazon, Salesforce, Adobe, NVIDIA, etc.) without redeployment. Gemini analyzes the site, identifies listing pages, proposes structured monitoring config, runs a test scan, verifies discoveries, and activates scheduled monitoring.
2. **Autonomous Internship Discovery:** Gemini Google Search Grounding + permitted official retrieval personalized to education, academic/graduation year, location, target roles, skills, industries, work authorization, duration, and experience.
   - Eligibility classification: `Eligible`, `Potentially eligible`, `Eligibility unclear`, `Not eligible`. Missing *preferred* skills must not automatically trigger `Not eligible`.
3. **Social Media Internship Discovery:** Public announcements from LinkedIn, Instagram, YouTube, and other supported public sources, cross-verified against official company sources before verified publication.
- **Internship Intelligence Panel:** Quick summary, official link, eligibility breakdown, required vs. matching vs. missing skills, matching user projects/certs, prep recommendations, explainable relevance score (explicitly labeled *Relevance Match*, never *Hiring Probability*), deadline, verification evidence, and 1-click *Generate Preparation Tracker* (with user approval).

### Module 8 — Hackathon Tracker (`/hackathons`)
Three discovery tabs + Location Intelligence + Participation Tracking:
1. **My Hackathon Sources:** Monitor Hack2skill, Unstop, HackerEarth, HackCulture, Devpost, Devfolio, and custom URLs; detect new hackathons, registration openings, deadline extensions, and status changes.
2. **Autonomous Flagship Hackathon Discovery:** Discover recurring corporate and institutional competitions (Microsoft Imagine Cup, KPIT Sparkle, EY Techathon, Smart India Hackathon, Google/AWS/Salesforce competitions, IIT/NIT/IIIT/BITS hackathons).
3. **Social Media Hackathon Discovery:** Public LinkedIn/Instagram/YouTube announcements, poster/video extraction, cross-verified against official organizer pages.
- **Location Intelligence:** Home city, travel radius, preferred states, national flagship toggle, international online toggle, travel & fee preferences (e.g., prioritizing Pune offline + Maharashtra + top national competitions for a Pune user).
- **Hackathon Metadata & Tracking:** Organizer, edition, themes, problem statements, eligibility, team size, deadlines, rounds, location, mode, prize, fee, travel support, hiring opportunities, required skills, official link, verification evidence, plus user participation/submission/result/certificate linking.

### Module 9 — Event Tracker (`/events`)
Three discovery tabs + Event Discovery Filters:
1. **My Event Sources:** Meetup, Luma, Eventbrite, Townscript, community sites, university sites, custom URLs.
2. **Autonomous Corporate & Flagship Event Discovery:** Google DevFest, Google I/O, Microsoft Build/Ignite, AWS re:Invent/Summit/Community Day, NVIDIA GTC, Salesforce events, developer conferences, university tech fests, AI/cloud conferences.
3. **Social Media Event Discovery:** Verified public announcements from LinkedIn, Instagram, YouTube, etc.
- **Filters & Modes:** Nearby offline events, city-based discovery, national flagship, international online, free vs. paid, workshops, networking, conferences, community meetups.

### Shared Engine — Dynamic Source Manager
Embedded inside Modules 7, 8, and 9 using one unified backend service:
- Single & bulk source add, AI source analysis, test scan, manual `Scan Now`, edit instructions/keywords/filters/frequency, view discovered items & monitoring history, pause/resume, repair, delete.
- Health monitoring detects failed scans, unexpected redirects, changed DOM/listing patterns, and inaccessible URLs.
- Gemini recommends structured repair configs (JSON), validated and tested before activation, with config version history and rollback support.

### Shared Engine — Autonomous Discovery, Verification & Social/YouTube Intelligence
- **Discovery Engine:** Server-scheduled (`pg_cron` / Vercel Cron / job worker) + manual runs using `@google/genai` (`googleSearch`, `urlContext`, structured JSON), official APIs/RSS, YouTube Data API (metadata filtering before multimodal video analysis), and permitted retrieval. Tracks API quotas, caching, incremental deltas, and deduplication.
- **Verification Engine:** Checks organization identity, official source/registration link, current edition, dates, registration status, eligibility, location, suspicious links, conflicting info, and duplicates.
  - Statuses: `officially_verified`, `partially_verified`, `unverified`, `upcoming_announcement`, `closed`, `suspicious`.
  - Default active feed displays `officially_verified` + confirmed open items; `upcoming_announcement` and `partially_verified` appear in dedicated secondary tabs/sections.

### Module 10 — Skill Tracker (`/skills`)
Three primary categories + AI Custom Builder + DSA Tracker + Learning Intelligence:
1. **Certification Preparation:** Exam objectives, topic roadmap, daily targets, practical labs, practice assessments, mock tests, scores, weak-topic analysis, revision sessions, exam date, voucher expiry, analytics.
2. **Custom Learning Trackers:** Any subject (DSA, Python, SQL, C++, Java, Data Analytics, Data Science, AI/ML, Cloud, AWS, Azure, GCP, DevOps, Web Dev, System Design, GATE, academic courses, custom goals).
3. **Internship Preparation:** Compares internship requirements vs. Career Assets to generate a tailored plan (missing skills, concepts, coding practice, interview prep, projects, resources, daily targets). Requires user approval before writing to Calendar/Daily Tasks.
- **AI Custom Tracker Builder:** Natural-language prompt -> generates Goal, Target Date, Modules, Topics, Subtopics, Daily Tasks, Weekly Milestones, Checklists, Exercises, Projects, Assessments, Revision Schedules, Reminders, and Dynamic Custom Fields (`text`, `number`, `date`, `checkbox`, `checklist`, `url`, `attachment`, `code`, `score`, `rating`, `status`, `duration`). User reviews/edits before saving.
- **DSA & Coding Tracker:** Supports LeetCode, HackerRank, Codeforces, CodeChef, GeeksforGeeks, and manual logging. Stores platform, problem #, title, URL, difficulty, topic, algorithm, pattern, language, solution code, time/space complexity, attempts, time taken, hints used, solved date, mistakes, learning notes, alternative approaches, revision history. Tracks unique solved count separately from repeated attempts.
- **Learning Intelligence:** Daily topic checklists, streaks, activity heatmaps, study time logs, mistake journals, AI weakness analysis, spaced repetition, weekly reports, goal completion forecasts, delay alerts, schedule recovery plans, and multi-goal workload balancing.

### Module 11 — Career Assets (`/career-assets`)
Private-by-default professional evidence repository + Portfolio Builder:
- **My Skills:** Skill name, category (built-in & custom), proficiency, experience, linked projects/certs, supporting evidence, learning history, last practiced date; distinguishes *self-reported* vs. *demonstrated* skills.
- **Hackathon Certificates:** `Winner`, `Achievement & Appreciation`, `Participation` (hackathon, organizer, edition, date, rank, prize, team, project, file, verification link, description).
- **Skill Certificates:** `Exam-Based Certifications`, `Course Completion Certificates`, `Skill Badges` (title, issuer, credential ID, issue/expiry dates, verification URL, related skills, attachment). Gemini extracts metadata from uploaded PDFs/images with mandatory user review for uncertain fields.
- **Projects:** Stages (`Ideation`, `Planning`, `In development`, `Completed`, `Live and published`, `Archived`), problem/solution, tech stack, GitHub & live URLs, screenshots, architecture diagrams, team, personal contributions, milestones (syncable with Daily Task Tracker), skills, hackathons.
- **Custom Career Assets:** Education, Work Experience, Internships, Leadership, Research, Publications, Awards, Open-Source Contributions, Volunteering, Recommendations, Technical Articles, Coding Profiles, Resume Versions, and user-defined asset types with dynamic fields.
- **Professional Portfolio Builder (`/assets/portfolio` & public `/u/[slug]`):**
  - Generate multiple role-specific portfolio versions (SWE, Data Analytics, Cloud, AI/ML).
  - Customize intro, headline, featured assets, section order, theme, contact/social/coding links, resume download, verification links.
  - Visibility modes: `private` (default), `unlisted` (revocable token URL), `public`, plus per-asset visibility flags.
  - Outputs: Responsive web portfolio, live preview, shareable QR code, downloadable report/role-tailored resume summary, privacy-respecting view analytics.

### Module 12 — AI Intelligence (`/ai-intelligence`) *(Foundation & Smart Import Implemented in Phase 5)*
Centralized AI workspace powered by the unified Gemini service:
- **Phase 5 Active Entry Points:** Gemini Smart Import (URL, Batch URL, Text, Image Poster, PDF), Smart Import Inbox & 10-Stage Job Queue, Source Verification Inspector, Eligibility & Skill Matching Review Panel, Configured Gemini Model Telemetry, and Context-Aware AI Opportunity Assistant on Opportunity Detail pages.
- **Future Phases (6–12) Built on This Shared Engine:**
  - **AI Coach, Mentor, Skill Gap Analyzer, Mistake Analyzer, AI Learning Coach, Resume Analyzer, AI Search Agents, AI Schedule Planner, Daily Intelligence Report.**

---

## 8. Cross-Cutting Non-Functional Requirements

- **Resilience:** Core non-AI CRUD, calendar, tasks, reminders, and portfolio features remain fully operational if Gemini API is unavailable or rate-limited.
- **Performance & Accessibility:** SSR/RSC where appropriate, pagination, DB indexing, lazy loading, skeletons, WCAG 2.1 AA contrast, keyboard navigation, screen-reader semantics, `prefers-reduced-motion` support, verifiable Lighthouse audits.
- **PWA & Responsive:** Desktop, laptop, tablet, mobile breakpoints; installable manifest + service worker for Web Push & offline read/queue safety.
- **Testing:** Unit, integration, API contract, Supabase RLS isolation tests, AI Zod validation tests, duplicate detection tests, notification scheduling tests, portfolio privacy tests, source monitoring tests, and Playwright E2E/visual inspection.
- **Docker Compatibility Mandate (Phases 6–14, Containerization Post-Phase 12):**
  - All services must remain stateless, environment-variable driven, and free of local-filesystem persistence, hardcoded `localhost` URLs, or OS-specific dependencies so OppSync runs cleanly on both **Vercel** (frontend + serverless APIs) and **Docker / Docker Compose** (web container, AI discovery worker, background job worker, notification worker, and scheduler).
  - Data and file persistence remain anchored strictly in **Supabase PostgreSQL** (with `FOR UPDATE SKIP LOCKED` job queues) and **Supabase Storage**.
  - Do not introduce Redis, Kubernetes, or paid infrastructure unless technically justified and explicitly approved.
- **Phase 6 Discovery Standards:** Shared `domain_type` (`internship`, `hackathon`, `event`, `social`) tables (`discovery_sources`, `discovery_agents`, `discovery_results`, `discovery_jobs`), runtime career website management without code redeployment, strict `verified_open` vs. `review_queue` separation, explainable relevance scoring (`0–100`), and honest disclosure when cloud scheduling or live API keys are inactive.
- **Phase 7 Hackathon Standards:** Extends `domain_type = 'hackathon'` without duplicating source/worker queues; independent annual edition tracking (`competition_editions`); configurable Location Intelligence; deterministic team skill-gap analysis; and approval-gated preparation plans synced cleanly with Daily Task Tracker, Smart Calendar, and Priority Reminders.
- **Phase 8 Event Standards:** Extends `domain_type = 'event'`, shared `followed_organizations` (communities), and `flagship_competitions` (`series_domain = 'event'`); Priority 1–4 configurable location discovery; calendar conflict awareness; approval/waitlist status tracking; session agendas; private registration tickets; learning journals; and benefit voucher tracking.
- **Phase 9 YouTube & Public Social Discovery Standards:** Extends `domain_type = 'social'` (`youtube_channels`, `youtube_videos_processed`, `social_monitoring_preferences`) directly inside Internship/Hackathon/Event Social Discovery tabs and `/ai-intelligence`, uses deterministic metadata pre-filtering before invoking multimodal video AI (`gemini-4-hydrogen` / `gemini-3.8-flash` fallback `gemini-3.5-flash-lite` text), falls back cleanly to public YouTube Atom XML + oEmbed when `YOUTUBE_API_KEY` is unset, enforces ethical non-bypassing adapters for LinkedIn/Instagram/Telegram, and requires official organizer corroboration before any social discovery enters `verified_open`.
- **Free-Tier Hybrid AI & Quota Optimization Standards:** Replaces single-model dependence with capability- and quota-aware hybrid routing (`gemini-3.5-flash-lite` primary, `gemini-3.1-flash-lite` secondary, `gemini-4-hydrogen` / `gemini-3.8-flash` reasoning, `gemini-2.5-flash-lite` search candidate capped at 20 RPD; zero-quota `gemini-4-neon`/`carbon`/`argon` blocked; Map Grounding disabled), separates two-stage Discovery (search grounding OR permitted official source retrieval) from Stage 2 structured analysis, applies SHA-256 content-fingerprint change skipping on source scans (`skipped_unchanged`), enforces reserved manual search capacity, pauses background jobs cleanly on quota exhaustion, and provides live diagnostics & local-vs-provider quota disclosure in Settings (`/settings`).
