export type SidebarModuleId =
  | "dashboard"
  | "important-opportunities"
  | "calendar"
  | "priority-reminders"
  | "daily-tasks"
  | "opportunities"
  | "internships"
  | "hackathons"
  | "events"
  | "skills"
  | "career-assets"
  | "ai-intelligence";

export interface SidebarSubsection {
  id: string;
  label: string;
  href: string;
  phase: number;
  description: string;
}

export interface SidebarModuleConfig {
  id: SidebarModuleId;
  label: string;
  href: string;
  iconName:
    | "LayoutDashboard"
    | "BookmarkCheck"
    | "CalendarDays"
    | "BellRing"
    | "CheckSquare"
    | "Compass"
    | "Briefcase"
    | "Trophy"
    | "Sparkles"
    | "GraduationCap"
    | "FolderKanban"
    | "Bot";
  description: string;
  phase: number;
  subsections?: SidebarSubsection[];
}

export interface UtilityNavItem {
  id: "settings" | "help" | "profile";
  label: string;
  href: string;
  iconName: "Settings" | "HelpCircle" | "UserCircle";
}

export const PRIMARY_SIDEBAR_MODULES: SidebarModuleConfig[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    href: "/dashboard",
    iconName: "LayoutDashboard",
    description: "Centralized command center for opportunities, deadlines, tasks, and learning progress.",
    phase: 3,
  },
  {
    id: "important-opportunities",
    label: "Important Opportunities",
    href: "/important-opportunities",
    iconName: "BookmarkCheck",
    description: "Pinned and high-priority opportunities with countdowns, notes, and calendar sync.",
    phase: 3,
  },
  {
    id: "calendar",
    label: "Calendar",
    href: "/calendar",
    iconName: "CalendarDays",
    description: "Unified smart calendar across deadlines, interviews, exams, and study blocks.",
    phase: 4,
  },
  {
    id: "priority-reminders",
    label: "Priority Reminders",
    href: "/priority-reminders",
    iconName: "BellRing",
    description: "Cloud-scheduled multi-channel reminders that run independently of open tabs.",
    phase: 4,
  },
  {
    id: "daily-tasks",
    label: "Daily Task Tracker",
    href: "/daily-tasks",
    iconName: "CheckSquare",
    description: "Daily execution, Kanban, subtasks, Pomodoro timer, and preparation checklists.",
    phase: 4,
  },
  {
    id: "opportunities",
    label: "Opportunity Tracker",
    href: "/opportunities",
    iconName: "Compass",
    description: "Canonical database of verified opportunities, application pipeline, and deduplication.",
    phase: 3,
  },
  {
    id: "internships",
    label: "Internship Tracker",
    href: "/internships",
    iconName: "Briefcase",
    description: "Career site monitoring, autonomous internship discovery, and eligibility intelligence.",
    phase: 6,
    subsections: [
      {
        id: "overview",
        label: "Internship Overview",
        href: "/internships?section=overview",
        phase: 6,
        description: "Personalized internship discovery dashboard, closing alerts, and source health.",
      },
      {
        id: "career-sources",
        label: "My Career Sources",
        href: "/internships?section=career-sources",
        phase: 6,
        description: "Monitor company career pages dynamically without redeployment.",
      },
      {
        id: "ai-internship-discovery",
        label: "AI Internship Discovery",
        href: "/internships?section=ai-discovery",
        phase: 6,
        description: "Search-grounded discovery matched to your academic profile and skills.",
      },
      {
        id: "internship-social",
        label: "Social Media Discovery",
        href: "/internships?section=social-discovery",
        phase: 6,
        description: "Manual social URL imports and public announcement foundation (scheduled Phase 9).",
      },
      {
        id: "eligibility-matching",
        label: "Eligibility and Skill Matching",
        href: "/internships?section=eligibility-matching",
        phase: 6,
        description: "Transparent breakdown of eligible roles, matching skills, and missing skills.",
      },
      {
        id: "internship-applications",
        label: "Application Tracker",
        href: "/internships?section=applications",
        phase: 6,
        description: "Track internship applications from discovery through OA, interview, and offer.",
      },
      {
        id: "target-companies",
        label: "Target Companies",
        href: "/internships?section=target-companies",
        phase: 6,
        description: "Custom company watchlists and watchlist discovery tracking.",
      },
      {
        id: "discovery-history",
        label: "Discovery History",
        href: "/internships?section=history",
        phase: 6,
        description: "Daily internship briefings, source scan runs, and listing change history.",
      },
    ],
  },
  {
    id: "hackathons",
    label: "Hackathon Tracker",
    href: "/hackathons",
    iconName: "Trophy",
    description: "Regional, national flagship, and institutional hackathons with location intelligence.",
    phase: 7,
    subsections: [
      {
        id: "overview",
        label: "Hackathon Overview",
        href: "/hackathons?section=overview",
        phase: 7,
        description: "Personalized hackathon dashboard, deadlines, and preparation progress.",
      },
      {
        id: "discover",
        label: "Discover Hackathons",
        href: "/hackathons?section=discover",
        phase: 7,
        description: "Search-grounded AI discovery and verified open competitions feed.",
      },
      {
        id: "hackathon-sources",
        label: "My Hackathon Sources",
        href: "/hackathons?section=sources",
        phase: 7,
        description: "Track Hack2skill, Unstop, Devpost, Devfolio, HackerEarth, MLH, and custom sites.",
      },
      {
        id: "corporate-hackathons",
        label: "Corporate Hackathons",
        href: "/hackathons?section=corporate",
        phase: 7,
        description: "Discover corporate innovation programs and developer competitions.",
      },
      {
        id: "college-hackathons",
        label: "IIT, NIT and University Hackathons",
        href: "/hackathons?section=university",
        phase: 7,
        description: "Monitor premier university competitions and verify external eligibility.",
      },
      {
        id: "nearby-hackathons",
        label: "Nearby Hackathons",
        href: "/hackathons?section=nearby",
        phase: 7,
        description: "Configure home city, travel radius, and offline/hybrid participation preferences.",
      },
      {
        id: "flagship-watchlist",
        label: "Flagship Competition Watchlist",
        href: "/hackathons?section=flagship",
        phase: 7,
        description: "Follow recurring competitions across independent annual editions (2026–2028).",
      },
      {
        id: "hackathon-social",
        label: "Social Media Discovery",
        href: "/hackathons?section=social-discovery",
        phase: 7,
        description: "Public hackathon posters and announcements verified via official links (Phase 9 autonomous).",
      },
      {
        id: "my-hackathons",
        label: "My Hackathons",
        href: "/hackathons?section=my-hackathons",
        phase: 7,
        description: "Track registrations, feasibility, round results, and hackathon outcomes.",
      },
      {
        id: "teams-submissions",
        label: "Teams and Submissions",
        href: "/hackathons?section=teams-submissions",
        phase: 7,
        description: "Manage team skill gaps, competition rounds, links, and readiness checklists.",
      },
      {
        id: "preparation-workspace",
        label: "Preparation Workspace",
        href: "/hackathons?section=preparation",
        phase: 7,
        description: "Problem statement intelligence, AI ideation, and approved prep task sync.",
      },
      {
        id: "discovery-history",
        label: "Discovery History",
        href: "/hackathons?section=history",
        phase: 7,
        description: "Audit trail of hackathon source scans, baseline tests, and change alerts.",
      },
    ],
  },
  {
    id: "events",
    label: "Event Tracker",
    href: "/events",
    iconName: "Sparkles",
    description: "Conferences, developer meetups, workshops, and nearby tech events.",
    phase: 8,
    subsections: [
      {
        id: "overview",
        label: "Event Overview",
        href: "/events?section=overview",
        phase: 8,
        description: "Personalized technology event intelligence dashboard and conflicts.",
      },
      {
        id: "discover",
        label: "Discover Events",
        href: "/events?section=discover",
        phase: 8,
        description: "Search-grounded AI event discovery and verified vs. review queue.",
      },
      {
        id: "event-sources",
        label: "My Event Sources",
        href: "/events?section=sources",
        phase: 8,
        description: "Monitor Meetup, Luma, Eventbrite, Townscript, GDG, AWS, and `.ics` calendars.",
      },
      {
        id: "nearby-events",
        label: "Nearby Events",
        href: "/events?section=nearby",
        phase: 8,
        description: "City, regional, national, and format-filtered nearby tech events.",
      },
      {
        id: "corporate-events",
        label: "Corporate and Flagship Events",
        href: "/events?section=corporate",
        phase: 8,
        description: "Google I/O, AWS re:Invent, Microsoft Build, NVIDIA GTC, and series editions.",
      },
      {
        id: "community-events",
        label: "Developer Community Events",
        href: "/events?section=community",
        phase: 8,
        description: "GDG DevFest, AWS Community Days, CNCF, Python, and local meetups.",
      },
      {
        id: "university-events",
        label: "University and Student Events",
        href: "/events?section=university",
        phase: 8,
        description: "IIT, NIT, IIIT, IISc seminars, techfests, and external student checks.",
      },
      {
        id: "workshops",
        label: "Workshops and Webinars",
        href: "/events?section=workshops",
        phase: 8,
        description: "Free hands-on workshops, labs, webinars, and training sessions.",
      },
      {
        id: "followed-organizers",
        label: "Followed Organizers",
        href: "/events?section=organizers",
        phase: 8,
        description: "Dynamic watchlist for developer communities and event organizers.",
      },
      {
        id: "event-social",
        label: "Social Media Discovery",
        href: "/events?section=social-discovery",
        phase: 8,
        description: "Public social posters & event links via Smart Import (Phase 9 autonomous).",
      },
      {
        id: "my-events",
        label: "My Events",
        href: "/events?section=my-events",
        phase: 8,
        description: "Track registration, approval/waitlist, agenda sessions, and learning journals.",
      },
      {
        id: "event-calendar",
        label: "Event Calendar",
        href: "/events?section=event-calendar",
        phase: 8,
        description: "Conflict-aware Smart Calendar synchronization for events and sessions.",
      },
      {
        id: "event-history",
        label: "Discovery History",
        href: "/events?section=history",
        phase: 8,
        description: "Event source scan audit trail and change logs.",
      },
    ],
  },
  {
    id: "skills",
    label: "Skill Tracker",
    href: "/skills",
    iconName: "GraduationCap",
    description: "AI learning roadmaps, certification prep, DSA logging, and mistake intelligence.",
    phase: 10,
    subsections: [
      {
        id: "cert-prep",
        label: "Certification Preparation",
        href: "/skills?section=certifications",
        phase: 10,
        description: "Exam objectives, mock scores, weak-topic analytics, and voucher expiry tracking.",
      },
      {
        id: "dsa-tracker",
        label: "DSA and Coding Tracker",
        href: "/skills?section=dsa",
        phase: 10,
        description: "Daily problem targets, unique solved tracking, complexity logs, and revisions.",
      },
      {
        id: "learning-goals",
        label: "My Learning Goals",
        href: "/skills?section=goals",
        phase: 10,
        description: "Track custom learning roadmaps across any technical or academic subject.",
      },
      {
        id: "internship-prep",
        label: "Internship Preparation",
        href: "/skills?section=internship-prep",
        phase: 10,
        description: "Role-specific preparation plans comparing requirements to your Career Assets.",
      },
      {
        id: "custom-ai-builder",
        label: "Custom AI Tracker Builder",
        href: "/skills?section=ai-builder",
        phase: 10,
        description: "Turn natural-language goals into structured modules, tasks, and custom fields.",
      },
      {
        id: "learning-journal",
        label: "Learning Journal",
        href: "/skills?section=journal",
        phase: 10,
        description: "Study sessions, mistake logs, spaced repetition, and reflection notes.",
      },
    ],
  },
  {
    id: "career-assets",
    label: "Career Assets",
    href: "/career-assets",
    iconName: "FolderKanban",
    description: "Private-by-default skills, certificates, projects, and role-specific portfolios.",
    phase: 11,
    subsections: [
      {
        id: "my-skills",
        label: "My Skills",
        href: "/career-assets?section=skills",
        phase: 11,
        description: "Distinguish self-reported skills from project- and certificate-backed skills.",
      },
      {
        id: "hackathon-certs",
        label: "Hackathon Certificates",
        href: "/career-assets?section=hackathon-certificates",
        phase: 11,
        description: "Winner, achievement, and participation certificates linked to projects.",
      },
      {
        id: "skill-certs",
        label: "Skill Certificates and Badges",
        href: "/career-assets?section=skill-certificates",
        phase: 11,
        description: "Exam certifications, course completions, and badges with AI metadata extraction.",
      },
      {
        id: "projects",
        label: "Projects",
        href: "/career-assets?section=projects",
        phase: 11,
        description: "End-to-end project documentation, GitHub links, milestones, and screenshots.",
      },
      {
        id: "achievements",
        label: "Achievements",
        href: "/career-assets?section=achievements",
        phase: 11,
        description: "Awards, honors, research publications, and leadership milestones.",
      },
      {
        id: "custom-assets",
        label: "Custom Assets",
        href: "/career-assets?section=custom",
        phase: 11,
        description: "Education, experience, open-source contributions, articles, and resume versions.",
      },
      {
        id: "portfolio",
        label: "Professional Portfolio",
        href: "/career-assets?section=portfolio",
        phase: 11,
        description: "Role-tailored public or unlisted recruiter portfolios with QR & revocation.",
      },
      {
        id: "career-reports",
        label: "Career Reports",
        href: "/career-assets?section=reports",
        phase: 11,
        description: "Downloadable career summaries and evidence-backed readiness reports.",
      },
    ],
  },
  {
    id: "ai-intelligence",
    label: "AI Intelligence",
    href: "/ai-intelligence",
    iconName: "Bot",
    description: "Central Gemini workspace for coaching, skill gaps, Smart Import, and agents.",
    phase: 12,
    subsections: [
      {
        id: "ai-coach",
        label: "AI Coach",
        href: "/ai-intelligence?section=coach",
        phase: 12,
        description: "Actionable career, interview, and goal execution coaching.",
      },
      {
        id: "ai-mentor",
        label: "AI Mentor",
        href: "/ai-intelligence?section=mentor",
        phase: 12,
        description: "Long-term strategic career guidance tailored to your trajectory.",
      },
      {
        id: "skill-gap-analyzer",
        label: "Skill Gap Analyzer",
        href: "/ai-intelligence?section=skill-gap",
        phase: 12,
        description: "Compare verified opportunity requirements against your stored Career Assets.",
      },
      {
        id: "daily-report",
        label: "Daily Intelligence Report",
        href: "/ai-intelligence?section=daily-report",
        phase: 12,
        description: "Daily briefing on new opportunities, closing deadlines, and study priorities.",
      },
      {
        id: "mistake-analyzer",
        label: "Mistake Analyzer",
        href: "/ai-intelligence?section=mistake-analyzer",
        phase: 12,
        description: "Identify recurring patterns across coding journals and mock assessments.",
      },
      {
        id: "smart-import",
        label: "Gemini Smart Import",
        href: "/ai-intelligence?section=smart-import",
        phase: 5,
        description: "Turn URLs, posters, screenshots, or PDFs into verified structured records.",
      },
      {
        id: "search-agents",
        label: "AI Search Agents",
        href: "/ai-intelligence?section=search-agents",
        phase: 12,
        description: "Natural-language recurring discovery workflows with usage budgets.",
      },
      {
        id: "ai-learning-coach",
        label: "AI Learning Coach",
        href: "/ai-intelligence?section=learning-coach",
        phase: 12,
        description: "Adaptive study schedules, quizzes, and spaced revision recommendations.",
      },
      {
        id: "resume-analyzer",
        label: "Resume Analyzer",
        href: "/ai-intelligence?section=resume-analyzer",
        phase: 12,
        description: "Evidence-based resume feedback benchmarked against verified opportunities.",
      },
      {
        id: "ai-schedule-planner",
        label: "AI Schedule Planner",
        href: "/ai-intelligence?section=schedule-planner",
        phase: 12,
        description: "Workload-balanced weekly schedules requiring approval before calendar changes.",
      },
    ],
  },
];

export const BOTTOM_UTILITY_NAV: UtilityNavItem[] = [
  { id: "settings", label: "Settings", href: "/settings", iconName: "Settings" },
  { id: "help", label: "Help", href: "/help", iconName: "HelpCircle" },
  { id: "profile", label: "My Profile", href: "/profile", iconName: "UserCircle" },
];
