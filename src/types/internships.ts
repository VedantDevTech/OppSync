import type {
  EligibilityAnalysisPayload,
  SkillMatchPayload,
  VerificationEvidenceItem,
} from "@/types/ai";
import type {
  DeadlinePrecision,
  EligibilityStatus,
  OpportunityPriority,
  ParticipationMode,
  RegistrationStatus,
  VerificationStatus,
} from "@/types/opportunities";

export type DiscoveryDomainType = "internship" | "hackathon" | "event" | "social";

export type CareerSourceType =
  | "company_careers"
  | "ats_board"
  | "university_portal"
  | "rss_feed"
  | "api"
  | "aggregator"
  | "custom";

export type SourceRetrievalMethod =
  | "official_api"
  | "public_ats_api"
  | "rss_feed"
  | "jobposting_jsonld"
  | "public_html"
  | "url_context"
  | "google_search"
  | "manual_review";

export type ScanFrequency =
  | "6h"
  | "12h"
  | "daily"
  | "2d"
  | "weekly"
  | "custom"
  | "manual";

export type SourceHealthStatus =
  | "active"
  | "healthy"
  | "limited_access"
  | "temporarily_unavailable"
  | "rate_limited"
  | "outdated"
  | "auth_required"
  | "requires_review"
  | "paused"
  | "failed";

export type PublicationGate =
  | "verified_open"
  | "upcoming"
  | "review_queue"
  | "closed"
  | "suspicious";

export interface DiscoverySourceRecord {
  id: string;
  user_id: string;
  domain_type: DiscoveryDomainType;
  organization_name: string;
  original_url: string;
  canonical_url: string;
  official_domain: string;
  source_type: CareerSourceType;
  retrieval_method: SourceRetrievalMethod;
  adapter_name: string;
  relevant_listing_urls: string[];
  supported_categories: string[];
  role_keywords: string[];
  excluded_keywords: string[];
  preferred_locations: string[];
  experience_filters: string[];
  graduation_years: number[];
  custom_instructions: string | null;
  scan_frequency: ScanFrequency;
  custom_interval_hours: number | null;
  preferred_scan_time: string;
  timezone: string;
  verification_policy: "official_required" | "allow_authorized_ats" | "permissive";
  pagination_limit: number;
  request_budget_daily: number;
  status: SourceHealthStatus;
  last_successful_scan_at: string | null;
  last_attempted_scan_at: string | null;
  next_scheduled_scan_at: string | null;
  total_discoveries: number;
  new_discoveries: number;
  last_error: string | null;
  consecutive_failures: number;
  active_version: number;
  last_content_fingerprint?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DiscoveryAgentRecord {
  id: string;
  user_id: string;
  domain_type: DiscoveryDomainType;
  name: string;
  natural_language_prompt: string;
  categories: string[];
  search_keywords: string[];
  target_roles: string[];
  target_companies: string[];
  preferred_locations: string[];
  excluded_keywords: string[];
  eligibility_filters: Record<string, unknown>;
  frequency: "6h" | "12h" | "daily" | "weekly" | "manual";
  preferred_time: string;
  timezone: string;
  max_results: number;
  daily_ai_budget: number;
  notify_on_new: boolean;
  status: "draft" | "active" | "paused";
  last_run_at: string | null;
  next_run_at: string | null;
  created_at: string;
}

export interface DiscoveryResultRecord {
  id: string;
  user_id: string;
  domain_type: DiscoveryDomainType;
  source_id: string | null;
  agent_id: string | null;
  saved_opportunity_id: string | null;
  external_listing_id: string | null;
  requisition_id: string | null;
  canonical_url: string;
  application_url: string | null;
  title: string;
  company_name: string;
  role_category: string | null;
  employment_type: string | null;
  short_summary: string | null;
  detailed_brief: Record<string, unknown> | null;
  location_text: string | null;
  country: string | null;
  city: string | null;
  work_mode: ParticipationMode;
  work_type: "full_time" | "part_time" | "unknown";
  duration_text: string | null;
  stipend_text: string | null;
  stipend_min_numeric: number | null;
  currency: string | null;
  is_paid: boolean | null;
  posting_date: string | null;
  opening_date: string | null;
  deadline_date: string | null;
  deadline_at: string | null;
  deadline_precision: DeadlinePrecision;
  verification_status: VerificationStatus;
  registration_status: RegistrationStatus;
  publication_gate: PublicationGate;
  eligibility_status: EligibilityStatus;
  eligibility_reasons: EligibilityAnalysisPayload["reasons"];
  skill_match: SkillMatchPayload;
  relevance_score: number | null;
  relevance_explanation: string | null;
  extracted_details: Record<string, unknown>;
  verification_evidence: VerificationEvidenceItem[];
  change_classification:
    | "newly_discovered"
    | "newly_posted"
    | "unchanged"
    | "updated"
    | "reopened"
    | "closed"
    | "removed"
    | "requires_review";
  is_dismissed: boolean;
  is_viewed: boolean;
  last_verified_at: string | null;
  discovered_at: string;
}

export interface FollowedOrganizationRecord {
  id: string;
  user_id: string;
  organization_name: string;
  group_name: string;
  official_website: string | null;
  career_website: string | null;
  preferred_roles: string[];
  preferred_locations: string[];
  priority: OpportunityPriority;
  monitoring_enabled: boolean;
  notifications_enabled: boolean;
  notes: string | null;
  last_scan_at: string | null;
  new_discoveries: number;
}

export interface InternshipSearchPreferencesRecord {
  user_id: string;
  preferred_roles: string[];
  preferred_locations: string[];
  preferred_cities: string[];
  preferred_countries: string[];
  allow_remote: boolean;
  allow_hybrid: boolean;
  allow_onsite: boolean;
  willing_to_relocate: boolean;
  work_authorization: string | null;
  paid_only: boolean;
  min_stipend_numeric: number | null;
  preferred_duration: string | null;
  availability_start: string | null;
  availability_end: string | null;
  full_time_available: boolean;
  part_time_available: boolean;
  notify_mode: "immediate" | "daily_digest" | "weekly_digest";
  notify_eligible_only: boolean;
  min_relevance_threshold: number;
}

export interface ApplicationReferralRecord {
  id: string;
  user_id: string;
  opportunity_id: string | null;
  company_name: string;
  role_title: string | null;
  contact_name: string;
  contact_role: string | null;
  contact_profile_url: string | null;
  date_contacted: string | null;
  referral_status:
    | "not_contacted"
    | "contacted"
    | "awaiting_response"
    | "referral_requested"
    | "referral_received"
    | "declined";
  follow_up_date: string | null;
  draft_message: string | null;
  notes: string | null;
}

export interface DiscoveryReportRecord {
  id: string;
  report_date: string;
  sources_scanned: number;
  sources_succeeded: number;
  sources_failed: number;
  new_count: number;
  verified_open_count: number;
  eligible_count: number;
  deadline_changes_count: number;
  report_payload: {
    summary: string;
    recommendations: string[];
  };
  generated_at: string;
}

export interface SourceScanRunRecord {
  id: string;
  source_id: string | null;
  status: "running" | "completed" | "limited" | "failed";
  is_baseline: boolean;
  is_test_scan: boolean;
  candidates_found: number;
  new_count: number;
  updated_count: number;
  verified_count: number;
  review_count: number;
  error_detail: string | null;
  started_at: string;
  completed_at: string | null;
}
