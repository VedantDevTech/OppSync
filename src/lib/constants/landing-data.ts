export type ProductPreviewTabId =
  | "overview"
  | "opportunities"
  | "internships"
  | "hackathons"
  | "calendar"
  | "skills"
  | "assets"
  | "ai";

export interface SampleOpportunityCard {
  id: string;
  title: string;
  organization: string;
  category: "Internship" | "Hackathon" | "Event" | "Certification";
  deadlineLabel: string;
  countdown: string;
  mode: "Remote" | "Hybrid" | "In-Person" | "Online";
  location: string;
  verification: "Officially Verified" | "Upcoming Announcement";
  priority: "Critical" | "High" | "Medium";
  eligibility: string;
  officialDomain: string;
  summary: string;
}

export const SAMPLE_OPPORTUNITIES: SampleOpportunityCard[] = [
  {
    id: "opp-1",
    title: "Software Engineering Intern — Summer Cohort",
    organization: "Atlassian",
    category: "Internship",
    deadlineLabel: "Dec 28, 2026",
    countdown: "23 days left",
    mode: "Hybrid",
    location: "Bengaluru, India",
    verification: "Officially Verified",
    priority: "Critical",
    eligibility: "Eligible · B.Tech / B.E. (2027/2028 Grad)",
    officialDomain: "atlassian.com/company/careers",
    summary:
      "12-week engineering internship working on distributed cloud services, REST/GraphQL APIs, and React frontend systems.",
  },
  {
    id: "opp-2",
    title: "KPIT Sparkle Innovation Challenge",
    organization: "KPIT Technologies",
    category: "Hackathon",
    deadlineLabel: "Jan 10, 2027",
    countdown: "36 days left",
    mode: "Hybrid",
    location: "Pune, Maharashtra",
    verification: "Officially Verified",
    priority: "High",
    eligibility: "Eligible · Undergraduate & Postgraduate Engineering",
    officialDomain: "sparkle.kpit.com",
    summary:
      "National mobility and clean-energy engineering hackathon with prototype evaluation rounds hosted in Pune.",
  },
  {
    id: "opp-3",
    title: "AWS Community Day — Cloud & AI Track",
    organization: "AWS User Group Pune",
    category: "Event",
    deadlineLabel: "Jan 18, 2027",
    countdown: "44 days left",
    mode: "In-Person",
    location: "Pune, India",
    verification: "Officially Verified",
    priority: "Medium",
    eligibility: "Open to students & developers",
    officialDomain: "community.aws",
    summary:
      "Full-day developer conference covering serverless architectures, vector databases, and production observability.",
  },
];

export interface SmartImportPreset {
  id: string;
  label: string;
  url: string;
  organization: string;
  title: string;
  category: string;
  description: string;
  eligibility: string;
  deadline: string;
  officialSource: string;
  verificationStatus: "Officially Verified";
  priority: "High" | "Critical";
  calendarEntry: string;
  reminderOffsets: string[];
}

export const SMART_IMPORT_PRESETS: SmartImportPreset[] = [
  {
    id: "preset-intern",
    label: "Company Career Listing",
    url: "https://careers.example-cloud.com/students/swe-intern-2027",
    organization: "CloudScale Systems",
    title: "Backend & Distributed Systems Intern (Summer 2027)",
    category: "Internship",
    description:
      "Paid 12-week internship focused on Go/TypeScript microservices, PostgreSQL query tuning, and automated testing.",
    eligibility: "Pursuing B.S./B.Tech in CS or related field; graduating 2027–2028.",
    deadline: "Jan 15, 2027 (Date-only published deadline)",
    officialSource: "careers.example-cloud.com (TLS & Domain Verified)",
    verificationStatus: "Officially Verified",
    priority: "Critical",
    calendarEntry: "Jan 15, 2027 · All-day Deadline · Synced to Calendar",
    reminderOffsets: ["14 days before", "7 days before", "1 day before"],
  },
  {
    id: "preset-hack",
    label: "Hackathon Portal URL",
    url: "https://hackathons.example-dev.org/pune-ai-builders-2027",
    organization: "CivicAI Foundation",
    title: "Pune Applied AI Builders Hackathon — Edition IV",
    category: "Hackathon",
    description:
      "36-hour weekend build sprint focused on developer tooling, healthcare triage, and sustainable transit.",
    eligibility: "Teams of 2–4; college students & early-career developers.",
    deadline: "Jan 24, 2027 · 23:59 IST",
    officialSource: "hackathons.example-dev.org (Official Organizer Page)",
    verificationStatus: "Officially Verified",
    priority: "High",
    calendarEntry: "Jan 24, 2027 · Registration Closes 23:59 IST",
    reminderOffsets: ["7 days before", "3 days before", "2 hours before"],
  },
];

export const SMART_IMPORT_STAGES = [
  "Analyze source",
  "Extract information",
  "Verify official details",
  "Categorize opportunity",
  "Identify deadline",
  "Generate summary",
  "Create calendar event",
  "Schedule reminders",
] as const;

export interface SkillTrackerPreset {
  id: string;
  name: string;
  prompt: string;
  targetDays: number;
  dailyTarget: string;
  milestones: string[];
  topics: { id: string; title: string; duration: string; defaultDone: boolean }[];
}

export const SKILL_TRACKER_PRESETS: SkillTrackerPreset[] = [
  {
    id: "data-analytics",
    name: "Data Analytics",
    prompt:
      "I want to learn Data Analytics in 60 days and solve two DSA questions every day.",
    targetDays: 60,
    dailyTarget: "2h Analytics + 2 DSA Problems/day",
    milestones: [
      "Week 1–2: SQL Joins, Window Functions & Aggregations",
      "Week 3–4: Python Pandas, Cleaning & Exploratory Analysis",
      "Week 5–6: Power BI / Tableau Dashboards & Storytelling",
      "Week 7–8: 2 Capstone Case Studies + Mock SQL Interviews",
    ],
    topics: [
      { id: "t1", title: "SQL Window Functions (ROW_NUMBER, RANK, LAG)", duration: "45 min", defaultDone: true },
      { id: "t2", title: "Pandas GroupBy & Multi-Index Pivot Tables", duration: "50 min", defaultDone: true },
      { id: "t3", title: "Solve 2 Medium Array/HashMap DSA Problems", duration: "40 min", defaultDone: false },
      { id: "t4", title: "Build Cohort Retention Funnel Chart", duration: "60 min", defaultDone: false },
    ],
  },
  {
    id: "dsa",
    name: "DSA",
    prompt: "Master core Data Structures & Algorithms in 75 days with spaced revision.",
    targetDays: 75,
    dailyTarget: "2 New Problems + 1 Revision Problem",
    milestones: [
      "Weeks 1–3: Arrays, Two Pointers, Sliding Window & Hashing",
      "Weeks 4–6: Trees, Graphs, BFS/DFS & Shortest Paths",
      "Weeks 7–10: Dynamic Programming, Tries & Segment Trees",
    ],
    topics: [
      { id: "d1", title: "Sliding Window Maximum (Monotonic Deque)", duration: "35 min", defaultDone: true },
      { id: "d2", title: "Course Schedule II (Topological Sort)", duration: "40 min", defaultDone: false },
      { id: "d3", title: "Log Complexity & Edge-Case Mistakes in Journal", duration: "15 min", defaultDone: false },
    ],
  },
  {
    id: "python",
    name: "Python",
    prompt: "Build production Python fluency with typing, async I/O, and pytest.",
    targetDays: 45,
    dailyTarget: "90 min/day",
    milestones: ["Core Idioms & Typing", "Asyncio & APIs", "Testing & Packaging"],
    topics: [
      { id: "p1", title: "Dataclasses, Protocols & TypeVar Generics", duration: "40 min", defaultDone: true },
      { id: "p2", title: "FastAPI Dependency Injection & Pydantic v2", duration: "50 min", defaultDone: false },
    ],
  },
  {
    id: "sql",
    name: "SQL",
    prompt: "Prepare for analytical and backend SQL interviews in 30 days.",
    targetDays: 30,
    dailyTarget: "60 min/day",
    milestones: ["CTEs & Subqueries", "Window Analytics", "Query Plans & Indexing"],
    topics: [
      { id: "s1", title: "Recursive CTEs for Hierarchical Data", duration: "35 min", defaultDone: true },
      { id: "s2", title: "EXPLAIN ANALYZE Index Scan Optimization", duration: "45 min", defaultDone: false },
    ],
  },
  {
    id: "aiml",
    name: "AI and Machine Learning",
    prompt: "Learn supervised ML, PyTorch fundamentals, and RAG evaluation in 60 days.",
    targetDays: 60,
    dailyTarget: "2h/day",
    milestones: ["Feature Engineering & Scikit-learn", "Neural Nets in PyTorch", "LLM Evals & Retrieval"],
    topics: [
      { id: "m1", title: "Cross-Validation & Precision-Recall Tradeoffs", duration: "45 min", defaultDone: true },
      { id: "m2", title: "Implement Mini-Batch Gradient Loop in PyTorch", duration: "60 min", defaultDone: false },
    ],
  },
  {
    id: "cloud",
    name: "Cloud Computing",
    prompt: "Master IAM, VPC networking, containers, and serverless deployments.",
    targetDays: 45,
    dailyTarget: "75 min/day",
    milestones: ["IAM & Networking", "Containers & ECS/Cloud Run", "Observability & IaC"],
    topics: [
      { id: "c1", title: "Least-Privilege IAM Policies & Role Assumption", duration: "40 min", defaultDone: true },
      { id: "c2", title: "Configure Private Subnets & NAT Routing", duration: "50 min", defaultDone: false },
    ],
  },
  {
    id: "gate",
    name: "GATE",
    prompt: "Structured GATE CS preparation across OS, DBMS, CN, and Algorithms.",
    targetDays: 120,
    dailyTarget: "3h Concept + 25 PYQs",
    milestones: ["Discrete Math & TOC", "OS, DBMS & Computer Networks", "Full-Length Mock Analysis"],
    topics: [
      { id: "g1", title: "B+ Tree Order & Disk Block Calculations", duration: "50 min", defaultDone: true },
      { id: "g2", title: "TCP Congestion Control PYQ Set (15 Qs)", duration: "45 min", defaultDone: false },
    ],
  },
  {
    id: "cert-prep",
    name: "Certification Preparation",
    prompt: "Pass Cloud Architect Associate with domain labs and mock exam scoring.",
    targetDays: 40,
    dailyTarget: "90 min/day",
    milestones: ["Domain Blueprint", "Hands-On Labs", "3 Timed Mock Exams (>80%)"],
    topics: [
      { id: "cp1", title: "Multi-Region Failover & RPO/RTO Architecture Lab", duration: "55 min", defaultDone: true },
      { id: "cp2", title: "Review Weak-Topic Mistakes from Mock #1", duration: "35 min", defaultDone: false },
    ],
  },
];

export interface SampleAIPromptItem {
  id: string;
  prompt: string;
  contextTag: string;
  responseTitle: string;
  bullets: string[];
  recommendedAction: string;
}

export const SAMPLE_AI_PROMPTS: SampleAIPromptItem[] = [
  {
    id: "ai-internships",
    prompt: "Find internships matching my profile.",
    contextTag: "Internship Intelligence · Sample Output",
    responseTitle: "3 Verified Matches for B.Tech CS (2027) — TypeScript & SQL",
    bullets: [
      "Atlassian — Software Engineering Intern (Officially Verified · Deadline Dec 28). Matches React, TypeScript, REST APIs; missing GraphQL practice.",
      "CloudScale Systems — Backend & Distributed Systems Intern (Officially Verified · Deadline Jan 15). Matches PostgreSQL & Git; suggest building 1 concurrency lab.",
      "FinStack Labs — Data & Platform Intern (Partially Verified — awaiting official career portal confirmation before moving to active feed).",
    ],
    recommendedAction: "Pin Atlassian & CloudScale to Important Opportunities and schedule 7d/3d/1d reminders.",
  },
  {
    id: "ai-study-today",
    prompt: "What should I study today?",
    contextTag: "AI Learning Coach · Sample Output",
    responseTitle: "Today's Balanced Plan (115 min total, aligned with 18:00 exam prep)",
    bullets: [
      "45 min — Data Analytics Tracker: Complete SQL Window Functions (LAG/LEAD) module.",
      "40 min — DSA Target (2 problems): Solve 1 Sliding Window + 1 Binary Search on Answer problem.",
      "30 min — Spaced Revision: Revisit 2 previously missed Dynamic Programming state transitions.",
    ],
    recommendedAction: "Approve adding these 3 time blocks to Today's Calendar (no schedule conflicts detected).",
  },
  {
    id: "ai-pune-hackathons",
    prompt: "Find upcoming hackathons in Pune.",
    contextTag: "Location Intelligence · Sample Output",
    responseTitle: "Verified Pune & Maharashtra Hackathons",
    bullets: [
      "KPIT Sparkle Innovation Challenge — Hybrid / Pune Finale (Officially Verified · Deadline Jan 10).",
      "Pune Applied AI Builders Hackathon — In-Person, Baner Tech Park (Officially Verified · Deadline Jan 24).",
      "Smart India Hackathon (Institutional Pre-Qualifiers) — Upcoming Announcement (Monitoring official portal).",
    ],
    recommendedAction: "Enable city radius notifications (50 km around Pune) in Hackathon Tracker.",
  },
  {
    id: "ai-skill-gaps",
    prompt: "Analyze my skill gaps.",
    contextTag: "Skill Gap Analyzer · Sample Output",
    responseTitle: "Target Role: Full-Stack / Backend Software Intern",
    bullets: [
      "Verified Strengths: TypeScript (2 projects), PostgreSQL (1 hackathon project), Git workflows.",
      "Missing / Unverified Evidence: System Design fundamentals (caching, rate limiting) and automated integration testing.",
      "Actionable Bridge: Add Playwright/Vitest suite to your flagship project and log 10 system design notes.",
    ],
    recommendedAction: "Generate a 14-day Internship Preparation sub-tracker.",
  },
  {
    id: "ai-cert-roadmap",
    prompt: "Create a certification preparation roadmap.",
    contextTag: "AI Custom Tracker Builder · Sample Output",
    responseTitle: "40-Day Cloud Associate Blueprint",
    bullets: [
      "Days 1–14: Identity, VPC Networking, Storage tiers, and Compute autoscaling.",
      "Days 15–28: Serverless workflows, managed databases, security, and cost optimization.",
      "Days 29–40: 3 full-length timed mock exams + automated weak-domain revision loop.",
    ],
    recommendedAction: "Review module targets and approve syncing exam date + voucher expiry reminders.",
  },
  {
    id: "ai-mistakes",
    prompt: "Analyze my coding mistakes.",
    contextTag: "Mistake Analyzer · Sample Output",
    responseTitle: "Top 3 Recurring Patterns Across Last 18 Logged Attempts",
    bullets: [
      "Off-by-one boundary errors in Binary Search upper/lower bound variants (5 occurrences).",
      "Missing empty-input / single-node base cases in Tree recursion (4 occurrences).",
      "Time-limit exceeded due to nested O(n^2) lookups where a HashMap reduces to O(n) (3 occurrences).",
    ],
    recommendedAction: "Queue a 3-problem Binary Search boundary drill in your Daily Task Tracker.",
  },
  {
    id: "ai-report",
    prompt: "Generate my professional career report.",
    contextTag: "Daily & Weekly Career Report · Sample Output",
    responseTitle: "Weekly Readiness Snapshot (Sample Profile)",
    bullets: [
      "Applications: 4 active (2 Preparing, 1 Applied, 1 Assessment scheduled).",
      "Learning Velocity: 11/14 daily DSA targets met; SQL module 78% complete.",
      "Portfolio Readiness: 3 projects documented with GitHub + live links; 2 verified hackathon certificates.",
    ],
    recommendedAction: "Export role-specific Software Engineering portfolio snapshot.",
  },
];

export const FAQ_ITEMS = [
  {
    q: "What is OppSync?",
    a: "OppSync is an AI-powered career and productivity operating system that unifies opportunity discovery, official verification, deadline calendars, cloud reminders, daily tasks, skill & DSA trackers, career assets, and recruiter-ready portfolios in one workspace.",
  },
  {
    q: "Who can use OppSync?",
    a: "University students, internship seekers, hackathon builders, self-taught developers, and early-career professionals preparing for roles, certifications, or competitive exams.",
  },
  {
    q: "How does opportunity discovery work?",
    a: "OppSync combines user-configured sources (company career pages, hackathon portals, event sites), Gemini Search Grounding and URL Context for autonomous discovery, and supported public social/YouTube integrations—filtering every result through a verification step before active publication.",
  },
  {
    q: "Can I add my own websites?",
    a: "Yes. Through the Dynamic Source Manager inside Internship, Hackathon, and Event Trackers, you can add any accessible career, competition, or community URL at any time without redeploying the application.",
  },
  {
    q: "How are opportunities verified?",
    a: "Each candidate opportunity is checked for organization identity, official registration domain, current edition, published dates, and link safety. OppSync separates Officially Verified open opportunities from Upcoming Announcements and Partially Verified leads, and never fabricates missing deadlines.",
  },
  {
    q: "Can I create customized learning trackers?",
    a: "Yes. You can build trackers manually or describe your goal in natural language (such as 'Learn Data Analytics in 60 days and solve 2 DSA problems daily') to generate modules, checklists, daily targets, and dynamic tracking fields that you review before saving.",
  },
  {
    q: "Will reminders work when the website is closed?",
    a: "Yes—when cloud automation and notification channels are enabled in later phases. Priority Reminders run on persistent server-side queues delivering via Email, Telegram, Google Calendar, and standards-based Web Push (subject to browser/OS push permissions).",
  },
  {
    q: "Can I share my portfolio with recruiters?",
    a: "Yes. You can create role-specific portfolio views (e.g., Software Engineering or Data Analytics) with public or revocable unlisted links, QR codes, and verified credential links. Every asset stays private unless you explicitly select it for display.",
  },
  {
    q: "How is my personal information protected?",
    a: "OppSync uses Supabase Authentication, PostgreSQL Row Level Security (RLS) so users can only access their own records, private storage with signed URLs, server-only AI API keys, SSRF URL checks, and self-service data export and account deletion.",
  },
] as const;
