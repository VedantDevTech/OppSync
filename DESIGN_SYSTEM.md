# OppSync — Enterprise SaaS Design System

> **Version:** 1.0 (Phase 1 Baseline)  
> **Primary Theme:** Precision Light Mode (Linear / Notion / Stripe / Vercel / Attio Inspired — Original OppSync Identity)  
> **Last Updated:** 2026-12-05

---

## 1. Visual Philosophy & Guardrails

OppSync looks and behaves like a calm, high-trust enterprise operating system. Clarity comes from typographic hierarchy, crisp `1px` borders, generous whitespace, and disciplined color usage—never decorative noise.

- **Do:** Use clean surfaces, hairline borders (`#E2E8F0`), subtle hover state shifts, high-contrast tabular numbers for deadlines/metrics, and purposeful micro-interactions.
- **Avoid:** Heavy drop shadows, excessive gradients, neon/cyberpunk hues, glassmorphism blurs on data cards, cartoon clip-art, crowded multi-column cards, or gratuitous animations.

---

## 2. Color System & Design Tokens

All colors are defined as CSS custom properties in `src/styles/tokens.css` and mapped into Tailwind tokens via `src/app/globals.css`. Raw hex values must **not** be scattered inside feature components.

### Brand Vector Assets (`public/brand/`, `src/app/icon.svg`, `src/components/shared/OppSyncLogo.tsx`)
- **Primary Horizontal Logo:** `public/brand/oppsync-logo.svg` & `<OppSyncLogo variant="full" />`
- **Compact Icon:** `public/brand/oppsync-icon.svg` & `<OppSyncLogo variant="compact" />`
- **Monochrome Logo:** `public/brand/oppsync-mono.svg` & `<OppSyncLogo variant="mono" />`
- **Favicon & OG:** `src/app/icon.svg`, `src/app/opengraph-image.tsx`, `public/manifest.webmanifest`

### 2.1 Core Light-Mode Tokens (Default & Primary)

| Token Name | Hex | Role |
| :--- | :--- | :--- |
| `--bg-primary` | `#FFFFFF` | Primary application canvas, cards, inputs, modals |
| `--bg-secondary` | `#F8FAFC` | Sidebar rail, subtle table headers, secondary panels |
| `--bg-muted` | `#F1F5F9` | Hover fills, inactive pills, skeleton base |
| `--surface-elevated` | `#FFFFFF` | Popovers, dropdowns, command palette (paired with `--border-default` + subtle shadow) |
| `--text-primary` | `#0F172A` | Headings, body copy, primary values |
| `--text-secondary` | `#64748B` | Captions, metadata, timestamps, muted labels |
| `--text-tertiary` | `#94A3B8` | Placeholders, disabled text |
| `--border-default` | `#E2E8F0` | Card outlines, dividers, input borders, table rules |
| `--border-strong` | `#CBD5E1` | Hover borders, active input outlines |
| `--accent-primary` | `#4F46E5` | Primary CTAs, active nav indicator, focus rings, brand anchor |
| `--accent-primary-hover` | `#4338CA` | Primary button hover |
| `--accent-primary-soft` | `#EEF2FF` | Active sidebar item fill, selected pill background |
| `--accent-secondary` | `#2563EB` | Informational badges, links, discovery highlights |
| `--accent-secondary-soft` | `#EFF6FF` | Info tint background |

### 2.2 Semantic & Status Tokens

| Token | Text / Foreground | Subtle Background | Border | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Success** (`--status-success`) | `#16A34A` | `#F0FDF4` | `#BBF7D0` | Officially Verified, Completed, Eligible, Healthy Source |
| **Warning** (`--status-warning`) | `#D97706` | `#FFFBEB` | `#FDE68A` | Closing Soon, Partially Verified, Potentially Eligible, Degraded Source |
| **Error** (`--status-error`) | `#DC2626` | `#FEF2F2` | `#FECACA` | Overdue, Critical Priority, Suspicious Link, Failed Scan |
| **Neutral** (`--status-neutral`) | `#475569` | `#F8FAFC` | `#E2E8F0` | Unverified, Draft, Archived, Closed |
| **Upcoming** (`--status-info`) | `#2563EB` | `#EFF6FF` | `#BFDBFE` | Upcoming Announcement, In Progress, Interview Scheduled |

### 2.3 Calendar Category Palette

| Category | Dot / Accent | Soft Event Pill |
| :--- | :--- | :--- |
| Opportunity / Application Deadline | `#DC2626` | `#FEF2F2` |
| Interview / Online Assessment | `#4F46E5` | `#EEF2FF` |
| Hackathon / Tech Event | `#2563EB` | `#EFF6FF` |
| Learning / DSA / Revision | `#16A34A` | `#F0FDF4` |
| Certification / University Exam | `#D97706` | `#FFFBEB` |
| Personal / Project Milestone | `#64748B` | `#F1F5F9` |

---

## 3. Typography Hierarchy

- **Primary Sans:** `Geist` (`next/font/google` or `geist/font/sans`), fallback `Inter, -apple-system, BlinkMacSystemFont, sans-serif`.
- **Monospace:** `Geist Mono` for code snippets, DSA complexities (`O(n log n)`), credential IDs, and tabular timestamps (`tabular-nums`).

| Role | Size / Line-Height | Weight | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Marketing Hero** | `48px–56px` / `1.08` | `700` | `-0.03em` | Landing hero headline |
| **Marketing H2** | `32px–36px` / `1.15` | `600` | `-0.025em` | Landing section titles |
| **App Page Title** | `24px` / `32px` | `600` | `-0.02em` | Top of every module |
| **Section Heading** | `16px` / `24px` | `600` | `-0.01em` | Card headers, drawers |
| **Dashboard Metric** | `28px` / `34px` | `600` | `-0.02em` (`tabular-nums`) | KPI numbers |
| **Body Text** | `14px` / `22px` | `400` | `0` | Descriptions, notes, AI answers |
| **Table Content** | `13px` / `20px` | `400–500` | `0` | Data grids, opportunity rows |
| **Labels & Buttons** | `13px–14px` / `20px` | `500` | `0` | Form labels, nav items, buttons |
| **Captions & Micro** | `12px` / `16px` | `400–500` | `0.01em` | Timestamps, helper text, badges |

---

## 4. Spacing, Radii, Borders & Elevation

- **Spacing Scale:** `4px` base unit (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64`).
- **Border Radius:** Restrained, crisp geometry:
  - Inputs, buttons, badges, nav items: `6px` (`rounded-md`)
  - Cards, panels, tables: `8px` (`rounded-lg`)
  - Modals, drawers, command palette: `10px` (`rounded-xl`)
  - Avatars, status dots: `9999px` (`rounded-full`)
- **Borders & Shadows:** Prefer `1px solid var(--border-default)` over heavy shadows.
  - `--shadow-xs`: `0 1px 2px 0 rgb(15 23 42 / 0.04)` (subtle card lift)
  - `--shadow-popover`: `0 8px 24px -4px rgb(15 23 42 / 0.08), 0 2px 6px -1px rgb(15 23 42 / 0.04)` (menus, modals, command palette)

---

## 5. Layout Architecture & App Shell

- **Landing Container:** `max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8`; generous vertical section rhythm (`py-20 lg:py-28`).
- **Authenticated Shell:**
  - **Left Sidebar:** `240px` expanded, `64px` icon-only collapsed (desktop), slide-over sheet on `<1024px`. Contains **strictly** the 12 ordered modules + 3 bottom utilities (`Settings`, `Help`, `My Profile`).
  - **Top Utility Bar (`56px` height):** Left breadcrumbs + mobile menu toggle; center/right Global Search / `Cmd+K` Command Palette trigger, Quick-Create `+` dropdown, Notification Center bell with unread indicator, AI Assistant drawer button, User Profile menu.
  - **Main Content Canvas:** `bg-[#F8FAFC]` outer canvas with crisp `#FFFFFF` module cards, max width `1440px`, `p-4 md:p-6` padding.

---

## 6. Reusable Component Inventory

Every UI primitive lives under `src/components/ui/` or `src/components/layout/` and must support keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2`), disabled states, and accessible ARIA attributes.

| Component | Variants / Capabilities |
| :--- | :--- |
| **Buttons** | `primary` (`#4F46E5`), `secondary` (white + border), `ghost`, `destructive` (`#DC2626`), `outline`, `sm`/`md`/`lg`, `loading` spinner state |
| **Inputs & Textareas** | Label, helper text, inline Zod error message, character counter, prefix/suffix icon slots |
| **Search Bars** | Debounced search input, clear button, keyboard shortcut hint (`/`) |
| **Dropdown Menus & Selects** | Keyboard navigable, searchable combobox for skills/categories/timezones |
| **Tables & Data Grids** | TanStack Table wrapper with sticky headers, sorting, column visibility, row selection, pagination, mobile responsive card fallback |
| **Cards** | Standard content card, KPI metric card, interactive opportunity card, clearly labeled `SamplePreviewCard` for marketing |
| **Tabs** | Underline tabs (module sub-sections) and segmented pill tabs (view switchers: Card / Table / List / Kanban / Timeline) |
| **Modals & Drawers** | Center dialog (forms, quick import) and right-hand slide-over detail drawer (opportunity details, verification evidence, source health) |
| **Tooltips** | Accessible hover/focus tooltips for relevance explanations, truncated labels, and keyboard shortcuts |
| **Empty States** | Clean icon, concise explanation, primary CTA (never broken or blank panels) |
| **Loading Skeletons** | Table, card, calendar, and KPI shimmer skeletons matching exact layout dimensions |
| **Progress Bars** | Linear progress (skill modules, daily task completion, upload progress) with accessible `aria-valuenow` |
| **Status Indicators** | Verification badges (`Officially Verified`, `Partially Verified`, `Unverified`, `Upcoming`, `Closed`, `Suspicious`), Priority pills, Application pipeline badges |
| **Calendar Events** | Compact month pill, detailed week/day block, deadline countdown chip, conflict alert badge |
| **Notification Panels** | Bell popover with unread dot, priority tags, mark-read, snooze quick-actions |
| **Charts** | Recharts wrapper styled with OppSync tokens (subtle `#E2E8F0` gridlines, `#4F46E5`/`#2563EB`/`#16A34A` series, custom white tooltip) |
| **Command Palette** | `Cmd/Ctrl + K` global search & action launcher across all 12 modules, saved opportunities, tasks, and quick actions |
| **AI Assistant Panels** | Context-aware slide-over drawer showing active module context, prompt chips, structured responses, and explicit approval cards before mutating user schedules |
| **File Upload Components** | Drag-and-drop zone with client/server MIME & size validation, upload progress, preview, and signed-URL download |
| **Confirmation Dialogs** | Destructive action guards (delete account, delete opportunity, revoke portfolio link, delete source) |
| **Opportunity Components (Phase 3)** | `OpportunityTable` (TanStack Table with column resizing, visibility, sticky headers, mobile cards), `OpportunityCardView`, `OpportunityListView`, `OpportunityKanbanView`, `OpportunityTimelineView`, `DeadlineBadge`, `VerificationBadge`, `RegistrationBadge`, `OrganizationAvatar` |
| **Productivity Components (Phase 4)** | `CalendarClient` (FullCalendar Day/Week/Month/Year/Agenda + custom Timeline, sidebar category toggles, mini calendar, conflict panel, drag-drop protection), `CalendarEventModal`, `IcsModal`, `RemindersClient` (KPI cards, List/Table/Timeline, multi-offset badges), `ReminderFormModal`, `NotificationPrefsModal`, `DailyTasksClient` (My Day, List, Kanban, Eisenhower Matrix, Upcoming, Overdue recovery, Completed, Timeline, Recharts Analytics, Daily Targets), `FocusTimerWidget`, `TaskFormModal`, `TaskDetailDrawer` |
| **Smart Import & Verification UI (Phase 5)** | `SmartImportModal` (Single URL, Batch URLs, Pasted Text, Poster Image, PDF Rulebook + real 8-step stage progression with cancel/retry), `SmartImportReviewPanel` (editable overview, verification evidence & conflict alerts, eligibility criterion breakdown, explainable skill match, duplicate merge guard, downstream Calendar/Reminder/Task preview), `AIIntelligenceClient` (Smart Import Inbox & model readiness), `AiSettingsPanel` (live usage telemetry & automation controls), inline Opportunity Assistant inside `OpportunityDetailClient` |

---

## 7. Motion, Responsiveness & Accessibility

- **Motion Policy:** Subtle `150ms–220ms` cubic-bezier transitions (`[0.16, 1, 0.3, 1]`). All Framer Motion animations wrap or respect `useReducedMotion()` and CSS `@media (prefers-reduced-motion: reduce)` by disabling transforms/scroll reveals.
- **Responsive Breakpoints:** Mobile (`<640px`), Tablet (`640px–1023px`), Laptop (`1024px–1279px`), Desktop (`>=1280px`). Minimum touch target `40x40px` on mobile controls.
- **WCAG 2.1 AA Compliance:** Minimum `4.5:1` contrast on body text (`#0F172A` on `#FFFFFF` is `17.4:1`; `#64748B` on `#FFFFFF` is `4.76:1`), semantic landmarks (`header`, `nav`, `main`, `aside`), skip-to-content link, and full keyboard operability.
- **Phase 6 Internship Tracker Surfaces:** `/internships` preserves the enterprise light palette (`#FFFFFF` cards, `#F8FAFC` subtle panels, `#0F172A` headings, `#4F46E5` primary tab/action accent) across 8 focused tabs, strict Verification/Review Queue separation, and Table/Card/List/Kanban views without dark or neon theme drift.
- **Phase 7 Hackathon Tracker Surfaces:** `/hackathons` applies the exact same enterprise competition-intelligence aesthetic (no gaming graphics or excessive gradients) across 12 focused tabs, edition timelines, deterministic team skill-gap cards, and readiness checklists.
- **Phase 8 Event Tracker Surfaces:** `/events` maintains the crisp enterprise SaaS light palette across 13 focused tabs, location priority tier panels, approval/attendance views, session agenda selectors, and private learning journals without generic event marketplace clutter.
