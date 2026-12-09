import type {
  ApplicationStatus,
  OpportunityPriority,
  RegistrationStatus,
  VerificationStatus,
} from "@/types/opportunities";

export const OPPORTUNITY_STATUSES: Array<{
  value: ApplicationStatus;
  label: string;
  tone: "default" | "brand" | "info" | "success" | "warning" | "error";
}> = [
  { value: "discovered", label: "Discovered", tone: "default" },
  { value: "saved", label: "Saved", tone: "default" },
  { value: "interested", label: "Interested", tone: "info" },
  { value: "preparing", label: "Preparing", tone: "brand" },
  { value: "applied", label: "Applied", tone: "info" },
  { value: "assessment", label: "Assessment", tone: "warning" },
  { value: "interview", label: "Interview", tone: "brand" },
  { value: "shortlisted", label: "Shortlisted", tone: "success" },
  { value: "selected", label: "Selected", tone: "success" },
  { value: "rejected", label: "Rejected", tone: "error" },
  { value: "completed", label: "Completed", tone: "success" },
  { value: "expired", label: "Expired", tone: "default" },
  { value: "archived", label: "Archived", tone: "default" },
];

export const KANBAN_STATUSES: ApplicationStatus[] = [
  "saved",
  "interested",
  "preparing",
  "applied",
  "assessment",
  "interview",
  "shortlisted",
  "selected",
  "rejected",
  "completed",
];

export const OPPORTUNITY_PRIORITIES: Array<{
  value: OpportunityPriority;
  label: string;
  tone: "error" | "warning" | "info" | "default";
}> = [
  { value: "critical", label: "Critical", tone: "error" },
  { value: "high", label: "High", tone: "warning" },
  { value: "medium", label: "Medium", tone: "info" },
  { value: "normal", label: "Normal", tone: "default" },
  { value: "low", label: "Low", tone: "default" },
];

export const VERIFICATION_STATUSES: Array<{
  value: VerificationStatus;
  label: string;
  tone: "default" | "brand" | "info" | "success" | "warning" | "error";
}> = [
  { value: "user_provided", label: "User-provided", tone: "default" },
  { value: "unverified", label: "Unverified", tone: "default" },
  { value: "partially_verified", label: "Partially verified", tone: "warning" },
  { value: "officially_verified", label: "Officially verified", tone: "success" },
  { value: "upcoming_announcement", label: "Upcoming announcement", tone: "info" },
  { value: "suspicious", label: "Suspicious", tone: "error" },
];

export const REGISTRATION_STATUSES: Array<{
  value: RegistrationStatus;
  label: string;
  tone: "default" | "info" | "success" | "warning" | "error";
}> = [
  { value: "unknown", label: "Unknown", tone: "default" },
  { value: "upcoming", label: "Upcoming", tone: "info" },
  { value: "open", label: "Open", tone: "success" },
  { value: "closed", label: "Closed", tone: "error" },
  { value: "cancelled", label: "Cancelled", tone: "warning" },
];

export const DEFAULT_OPPORTUNITY_CATEGORIES = [
  { slug: "internships", name: "Internships", icon: "Briefcase", color: "#4F46E5", sort_order: 1 },
  { slug: "jobs", name: "Jobs", icon: "Building2", color: "#2563EB", sort_order: 2 },
  { slug: "hackathons", name: "Hackathons", icon: "Trophy", color: "#7C3AED", sort_order: 3 },
  { slug: "competitions", name: "Competitions", icon: "Award", color: "#D97706", sort_order: 4 },
  { slug: "technology-events", name: "Technology Events", icon: "Sparkles", color: "#0EA5E9", sort_order: 5 },
  { slug: "certifications", name: "Certifications", icon: "BadgeCheck", color: "#16A34A", sort_order: 6 },
  { slug: "certification-vouchers", name: "Certification Vouchers", icon: "Ticket", color: "#059669", sort_order: 7 },
  { slug: "courses", name: "Courses", icon: "BookOpen", color: "#0284C7", sort_order: 8 },
  { slug: "scholarships", name: "Scholarships", icon: "GraduationCap", color: "#CA8A04", sort_order: 9 },
  { slug: "fellowships", name: "Fellowships", icon: "Compass", color: "#4338CA", sort_order: 10 },
  { slug: "research-opportunities", name: "Research Opportunities", icon: "Microscope", color: "#6366F1", sort_order: 11 },
  { slug: "campus-ambassador-programs", name: "Campus Ambassador Programs", icon: "Megaphone", color: "#EC4899", sort_order: 12 },
  { slug: "student-leadership-programs", name: "Student Leadership Programs", icon: "Users", color: "#8B5CF6", sort_order: 13 },
  { slug: "workshops", name: "Workshops", icon: "Wrench", color: "#0D9488", sort_order: 14 },
  { slug: "webinars", name: "Webinars", icon: "Video", color: "#3B82F6", sort_order: 15 },
  { slug: "online-assessments", name: "Online Assessments", icon: "FileCheck", color: "#DC2626", sort_order: 16 },
  { slug: "interviews", name: "Interviews", icon: "MessageSquare", color: "#1D4ED8", sort_order: 17 },
  { slug: "other-opportunities", name: "Other Opportunities", icon: "Layers", color: "#64748B", sort_order: 18 },
] as const;

export const DASHBOARD_WIDGET_CATALOG = [
  { id: "overview_metrics", label: "Overview Metrics" },
  { id: "upcoming_deadlines", label: "Upcoming Deadlines" },
  { id: "important_opportunities", label: "Important Opportunities" },
  { id: "category_overview", label: "Category Distribution" },
  { id: "application_pipeline", label: "Application Pipeline" },
  { id: "recent_activity", label: "Recent Activity" },
  { id: "recent_opportunities", label: "Recent Opportunities" },
  { id: "upcoming_modules", label: "Upcoming Modules" },
] as const;

export const DEFAULT_DASHBOARD_WIDGET_ORDER = DASHBOARD_WIDGET_CATALOG.map((w) => w.id);

export const IMPORTANCE_REASON_SUGGESTIONS = [
  "Dream company",
  "Strong skill match",
  "High prize",
  "Important certification",
  "Need to prepare before applying",
] as const;
