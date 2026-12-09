import type {
  EditionStatus,
  HackathonParticipationStatus,
  SubmissionChecklistItem,
} from "@/types/hackathons";

export const HACKATHON_SECTIONS = [
  { id: "overview", label: "Hackathon Overview" },
  { id: "discover", label: "Discover Hackathons" },
  { id: "sources", label: "My Hackathon Sources" },
  { id: "corporate", label: "Corporate Hackathons" },
  { id: "university", label: "IIT, NIT & University" },
  { id: "nearby", label: "Nearby Hackathons" },
  { id: "flagship", label: "Flagship Watchlist" },
  { id: "social-discovery", label: "Social Media Discovery" },
  { id: "my-hackathons", label: "My Hackathons" },
  { id: "teams-submissions", label: "Teams & Submissions" },
  { id: "preparation", label: "Preparation Workspace" },
  { id: "history", label: "Discovery History" },
] as const;

export const HACKATHON_THEMES = [
  "Artificial Intelligence",
  "Machine Learning",
  "Generative AI",
  "Data Analytics",
  "Cloud Computing",
  "Cybersecurity",
  "Blockchain",
  "Web Development",
  "Mobile Development",
  "FinTech",
  "HealthTech",
  "EdTech",
  "Sustainability",
  "Smart Cities",
  "Open Innovation",
] as const;

export const HACKATHON_TEAM_ROLES = [
  "Team Leader",
  "Frontend Developer",
  "Backend Developer",
  "AI/ML Developer",
  "Cloud and DevOps Engineer",
  "UI/UX Designer",
  "Researcher",
  "Presentation Lead",
] as const;

export const HACKATHON_PARTICIPATION_STAGES: Array<{
  id: HackathonParticipationStatus;
  label: string;
}> = [
  { id: "discovered", label: "Discovered" },
  { id: "interested", label: "Interested" },
  { id: "preparing", label: "Preparing" },
  { id: "team_formation", label: "Team Formation" },
  { id: "registered", label: "Registered" },
  { id: "ps_selected", label: "PS Selected" },
  { id: "idea_pending", label: "Idea Pending" },
  { id: "idea_submitted", label: "Idea Submitted" },
  { id: "prototype_in_progress", label: "Prototype Building" },
  { id: "prototype_submitted", label: "Prototype Submitted" },
  { id: "under_evaluation", label: "Under Evaluation" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "round_qualified", label: "Round Qualified" },
  { id: "finalist", label: "Finalist" },
  { id: "winner", label: "Winner" },
  { id: "runner_up", label: "Runner-up" },
  { id: "completed", label: "Completed" },
  { id: "not_selected", label: "Not Selected" },
  { id: "withdrawn", label: "Withdrawn" },
  { id: "archived", label: "Archived" },
];

export const EDITION_STATUS_LABELS: Record<EditionStatus, string> = {
  previous_edition: "Previous Edition",
  awaiting_announcement: "Awaiting Announcement",
  officially_announced: "Officially Announced",
  registration_upcoming: "Registration Upcoming",
  registration_open: "Registration Open",
  registration_closed: "Registration Closed",
  in_progress: "Competition In Progress",
  results_announced: "Results Announced",
  cancelled: "Cancelled",
  unknown: "Unknown",
};

export const DEFAULT_SUBMISSION_CHECKLIST: SubmissionChecklistItem[] = [
  { id: "ps", label: "Problem statement selected", completed: false },
  { id: "team", label: "Team information completed", completed: false },
  { id: "writeup", label: "Solution write-up prepared", completed: false },
  { id: "prototype", label: "Working prototype verified", completed: false },
  { id: "github", label: "GitHub repository link accessible", completed: false },
  { id: "demo", label: "Live demonstration accessible", completed: false },
  { id: "slides", label: "Presentation completed", completed: false },
  { id: "video", label: "Video demonstration completed", completed: false },
  { id: "form", label: "Official external submission form reviewed & confirmed", completed: false },
];

export const HACKATHON_RELEVANCE_WEIGHTS = {
  themeAndSkillWeight: 35,
  eligibilityAndTeamWeight: 20,
  locationAndModeWeight: 20,
  organizerAndFlagshipWeight: 15,
  feeAndTimingWeight: 10,
} as const;

export const SUGGESTED_FLAGSHIP_COMPETITIONS = [
  {
    name: "Microsoft Imagine Cup",
    organizer: "Microsoft",
    kind: "corporate" as const,
    officialWebsite: "https://imaginecup.microsoft.com/",
    typicalPeriod: "Usually announced Q4–Q1 (Check official portal)",
  },
  {
    name: "Smart India Hackathon",
    organizer: "Ministry of Education Innovation Cell & AICTE",
    kind: "national" as const,
    officialWebsite: "https://www.sih.gov.in/",
    typicalPeriod: "Typically announced mid-to-late year (Verify active edition)",
  },
  {
    name: "KPIT Sparkle",
    organizer: "KPIT Technologies",
    kind: "corporate" as const,
    officialWebsite: "https://sparkle.kpit.com/",
    typicalPeriod: "Annual mobility & sustainability innovation cycle",
  },
  {
    name: "EY Techathon",
    organizer: "Ernst & Young (EY)",
    kind: "corporate" as const,
    officialWebsite: "https://www.ey.com/en_in",
    typicalPeriod: "Annual student innovation challenge",
  },
  {
    name: "Google Solution Challenge / Developer Competitions",
    organizer: "Google",
    kind: "corporate" as const,
    officialWebsite: "https://developers.google.com/",
    typicalPeriod: "Annual developer & student challenge",
  },
  {
    name: "IIT Bombay Techfest Competitions",
    organizer: "IIT Bombay",
    kind: "university" as const,
    officialWebsite: "https://techfest.org/",
    typicalPeriod: "Annual technical festival (Verify open external competitions)",
  },
  {
    name: "IIT Madras Shaastra Competitions",
    organizer: "IIT Madras",
    kind: "university" as const,
    officialWebsite: "https://shaastra.org/",
    typicalPeriod: "Annual technical festival",
  },
  {
    name: "Flipkart GRiD",
    organizer: "Flipkart",
    kind: "corporate" as const,
    officialWebsite: "https://www.flipkartcareers.com/",
    typicalPeriod: "Annual engineering & robotics challenge",
  },
] as const;

export const SUGGESTED_HACKATHON_PLATFORMS = [
  { name: "Devpost", url: "https://devpost.com/hackathons", category: "Global Platform" },
  { name: "Devfolio", url: "https://devfolio.co/hackathons", category: "Student & Web3/AI Platform" },
  { name: "Hack2skill", url: "https://hack2skill.com/", category: "National & Corporate Challenges" },
  { name: "Unstop", url: "https://unstop.com/hackathons", category: "Corporate & University Challenges" },
  { name: "HackerEarth", url: "https://www.hackerearth.com/challenges/hackathon/", category: "Developer Challenges" },
  { name: "Major League Hacking (MLH)", url: "https://mlh.io/seasons/2026/events", category: "University & Global Events" },
  { name: "HackerRank Contests", url: "https://www.hackerrank.com/contests", category: "Competitive Coding" },
] as const;

export const UNIVERSITY_MONITORING_TARGETS = [
  "IIT Bombay",
  "IIT Madras",
  "IIT Delhi",
  "IIT Kanpur",
  "IIT Kharagpur",
  "IIT Hyderabad",
  "IIT Roorkee",
  "NIT Trichy",
  "NIT Surathkal",
  "IIIT Hyderabad",
  "BITS Pilani",
  "IISc Bengaluru",
  "VIT Vellore",
] as const;
