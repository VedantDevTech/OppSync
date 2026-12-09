export type OpportunityPriority = "critical" | "high" | "medium" | "normal" | "low";

export type ApplicationStatus =
  | "discovered"
  | "saved"
  | "interested"
  | "preparing"
  | "applied"
  | "assessment"
  | "interview"
  | "shortlisted"
  | "selected"
  | "rejected"
  | "completed"
  | "expired"
  | "archived";

export type VerificationStatus =
  | "user_provided"
  | "unverified"
  | "partially_verified"
  | "officially_verified"
  | "upcoming_announcement"
  | "suspicious";

export type RegistrationStatus =
  | "unknown"
  | "upcoming"
  | "open"
  | "closed"
  | "cancelled";

export type ParticipationMode = "online" | "offline" | "hybrid" | "unknown";
export type DeadlinePrecision = "date" | "datetime" | "unknown";
export type DiscoveryMethod =
  | "manual"
  | "quick_save"
  | "csv_import"
  | "json_import"
  | "smart_import"
  | "autonomous"
  | "source_scan"
  | "social";

export type EligibilityStatus =
  | "eligible"
  | "potentially_eligible"
  | "unclear"
  | "not_eligible"
  | "unknown";

export interface OpportunityCategory {
  id: string;
  user_id: string;
  parent_category_id: string | null;
  slug: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  is_system: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface TagRecord {
  id: string;
  user_id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface OpportunityBookmark {
  id: string;
  user_id: string;
  opportunity_id: string;
  is_pinned: boolean;
  pin_order: number;
  importance_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface OpportunityEventRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  event_kind: string;
  title: string;
  event_date: string | null;
  event_at: string | null;
  precision: DeadlinePrecision;
  timezone: string;
  notes: string | null;
  created_at: string;
}

export interface OpportunitySourceRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  source_type: string;
  source_url: string | null;
  source_label: string | null;
  external_listing_id: string | null;
  discovered_at: string;
}

export interface OpportunityEvidenceRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  evidence_type: string;
  evidence_url: string | null;
  snippet: string | null;
  verified_by: string;
  captured_at: string;
}

export interface OpportunityAttachmentRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  storage_bucket: string;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  attachment_kind: string;
  created_at: string;
  signed_url?: string | null;
}

export interface OpportunityNoteRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  title: string | null;
  content: string;
  note_category: string;
  is_private: boolean;
  created_at: string;
  updated_at: string;
}

export interface OpportunityStatusHistoryRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  changed_at: string;
}

export interface OpportunityActivityRecord {
  id: string;
  user_id: string;
  opportunity_id: string | null;
  action_type: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ApplicationRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  application_date: string | null;
  status: string;
  reference_number: string | null;
  resume_version: string | null;
  application_notes: string | null;
  assessment_info: string | null;
  interview_info: string | null;
  result_text: string | null;
  follow_up_date: string | null;
  timeline: Array<{ date: string; event: string; note?: string }>;
  created_at: string;
  updated_at: string;
}

export interface CustomFieldDefinition {
  id: string;
  user_id: string;
  category_id: string | null;
  field_key: string;
  label: string;
  field_type:
    | "text"
    | "number"
    | "date"
    | "checkbox"
    | "single_select"
    | "multi_select"
    | "url"
    | "notes";
  options: string[];
  sort_order: number;
  created_at: string;
}

export interface OpportunityRecord {
  id: string;
  user_id: string;
  created_by_user_id: string | null;
  is_global: boolean;
  category_id: string | null;
  subcategory: string | null;

  title: string;
  organization: string | null;
  organization_logo_url: string | null;
  short_description: string | null;
  detailed_description: string | null;
  official_website_url: string | null;
  application_url: string | null;
  source_url: string | null;
  discovery_source: string | null;
  discovery_method: DiscoveryMethod;
  enrichment_status: "pending_enrichment" | "complete";

  education_requirements: string | null;
  degree_requirements: string | null;
  academic_year_requirements: string | null;
  graduation_year_min: number | null;
  graduation_year_max: number | null;
  academic_score_requirements: string | null;
  required_skills: string[];
  preferred_skills: string[];
  experience_requirements: string | null;
  location_restrictions: string | null;
  work_authorization_requirements: string | null;
  additional_eligibility: string | null;
  eligibility_status: EligibilityStatus;

  announcement_date: string | null;
  registration_open_date: string | null;
  deadline_date: string | null;
  deadline_at: string | null;
  deadline_precision: DeadlinePrecision;
  event_start_date: string | null;
  event_end_date: string | null;
  assessment_date: string | null;
  interview_date: string | null;
  result_date: string | null;
  timezone: string;

  stipend_text: string | null;
  salary_text: string | null;
  prize_text: string | null;
  registration_fee_text: string | null;
  is_free: boolean | null;
  currency: string | null;
  duration_text: string | null;
  participation_mode: ParticipationMode;
  team_size_text: string | null;
  location_text: string | null;
  travel_requirements: string | null;

  priority: OpportunityPriority;
  application_status: ApplicationStatus;
  is_archived: boolean;
  archived_at: string | null;
  deleted_at: string | null;
  custom_fields: Record<string, unknown>;

  verification_status: VerificationStatus;
  registration_status: RegistrationStatus;
  verification_notes: string | null;
  last_verified_at: string | null;

  ai_summary: string | null;
  relevance_score: number | null;
  matching_skills: string[];
  missing_skills: string[];
  extraction_confidence: number | null;
  ai_recommendations: unknown;
  discovery_agent_id: string | null;
  source_config_id: string | null;
  last_source_scan_at: string | null;
  source_change_history: unknown[];

  normalized_application_url: string | null;
  normalized_source_url: string | null;
  dedupe_fingerprint: string | null;
  external_listing_id: string | null;
  edition: string | null;

  created_at: string;
  updated_at: string;

  // Hydrated relations
  category?: OpportunityCategory | null;
  bookmark?: OpportunityBookmark | null;
  tags?: TagRecord[];
  notes?: OpportunityNoteRecord[];
  application?: ApplicationRecord | null;
}

export interface OpportunityDetailBundle {
  opportunity: OpportunityRecord;
  events: OpportunityEventRecord[];
  sources: OpportunitySourceRecord[];
  evidence: OpportunityEvidenceRecord[];
  attachments: OpportunityAttachmentRecord[];
  notes: OpportunityNoteRecord[];
  statusHistory: OpportunityStatusHistoryRecord[];
  activity: OpportunityActivityRecord[];
  application: ApplicationRecord | null;
  customFieldDefinitions: CustomFieldDefinition[];
}

export interface SavedFilterPreset {
  id: string;
  name: string;
  filters: Record<string, string | string[] | boolean | undefined>;
}

export interface DashboardPreferencesRecord {
  user_id: string;
  layout_density: "compact" | "comfortable";
  widget_order: string[];
  hidden_widgets: string[];
  opportunity_table_prefs: {
    pageSize?: number;
    hiddenColumns?: string[];
  };
  important_view_pref: "card" | "table" | "list";
  saved_filter_presets: SavedFilterPreset[];
  updated_at: string;
}

export interface DuplicateMatch {
  opportunity: OpportunityRecord;
  matchReason: "exact_application_url" | "exact_source_url" | "external_listing_id" | "org_title_match";
  confidenceLabel: "High" | "Possible";
}
