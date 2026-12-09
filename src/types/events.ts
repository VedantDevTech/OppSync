import type { OpportunityPriority, ParticipationMode } from "@/types/opportunities";

export type EventAttendanceStatus =
  | "discovered"
  | "interested"
  | "saved"
  | "planning_to_register"
  | "registered"
  | "approval_pending"
  | "approved"
  | "waitlisted"
  | "registration_rejected"
  | "preparing"
  | "attending"
  | "attended"
  | "partially_attended"
  | "missed"
  | "cancelled"
  | "archived";

export type EventApprovalStatus =
  | "not_required"
  | "submitted"
  | "approval_pending"
  | "approved"
  | "waitlisted"
  | "rejected"
  | "invitation_received";

export interface EventPreferencesRecord {
  user_id: string;
  current_city: string | null;
  preferred_cities: string[];
  regional_cities: string[];
  national_cities: string[];
  preferred_states: string[];
  preferred_countries: string[];
  max_travel_distance_km: number;
  willing_to_travel: boolean;
  travel_budget: string | null;
  accommodation_required: boolean;
  allow_online: boolean;
  allow_offline: boolean;
  allow_hybrid: boolean;
  free_only: boolean;
  max_registration_fee: number | null;
  include_national_flagship_outside_radius: boolean;
  preferred_topics: string[];
  preferred_formats: string[];
  experience_level: "any" | "beginner" | "intermediate" | "advanced";
  weekend_only: boolean;
  preferred_event_days: string[];
  preferred_event_times: string | null;
  notify_mode: "immediate" | "daily_digest" | "weekly_digest";
  notify_nearby: boolean;
  notify_corporate: boolean;
  notify_flagship: boolean;
  notify_free_workshops: boolean;
  notify_communities: boolean;
  notify_schedule_changes: boolean;
  min_relevance_threshold: number;
}

export interface EventSessionRecord {
  id: string;
  user_id: string;
  opportunity_id: string | null;
  discovery_result_id: string | null;
  title: string;
  speaker_name: string | null;
  speaker_role: string | null;
  description: string | null;
  topics: string[];
  track: string | null;
  room_or_venue: string | null;
  experience_level: string | null;
  prerequisites: string | null;
  start_at: string | null;
  end_at: string | null;
  is_selected: boolean;
  ai_recommended: boolean;
  ai_reason: string | null;
  has_conflict: boolean;
  calendar_event_id: string | null;
  source_url: string | null;
}

export interface EventParticipationRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  discovery_result_id: string | null;
  attendance_status: EventAttendanceStatus;
  approval_status: EventApprovalStatus;
  registration_date: string | null;
  registration_ref: string | null;
  ticket_label: string | null;
  payment_status: "not_applicable" | "free" | "pending" | "paid" | "refunded";
  amount_paid: string | null;
  check_in_instructions: string | null;
  venue_address: string | null;
  map_url: string | null;
  travel_time_notes: string | null;
  transport_cost_note: string | null;
  departure_at: string | null;
  accommodation_note: string | null;
  required_equipment: string | null;
  prep_plan: {
    summary: string;
    tasks: Array<{ title: string; isMandatoryRequirement: boolean; priority: OpportunityPriority }>;
  } | null;
  networking_prep: {
    elevatorPitch: string;
    discussionTopics: string[];
    speakerQuestions: string[];
    followUpTemplate: string;
  } | null;
  post_event_followup: {
    summary: string;
    actions: Array<{ title: string; kind: string }>;
  } | null;
  certificate_title: string | null;
  certificate_issuer: string | null;
  certificate_issue_date: string | null;
  certificate_id_code: string | null;
  certificate_url: string | null;
  notes: string | null;
  updated_at: string;
  opportunity?: {
    id: string;
    title: string;
    organization: string;
    deadline_date: string | null;
    event_start_date: string | null;
    event_end_date: string | null;
    application_url: string | null;
    priority: OpportunityPriority;
    location_text: string | null;
    participation_mode: ParticipationMode;
    is_free: boolean | null;
  };
  sessions?: EventSessionRecord[];
}

export interface EventLearningJournalRecord {
  id: string;
  user_id: string;
  participation_id: string | null;
  opportunity_id: string | null;
  sessions_attended: string[];
  topics_learned: string[];
  important_concepts: string | null;
  technical_notes: string;
  project_ideas: string | null;
  action_items: string | null;
  reflections: string | null;
  ai_summary: string | null;
  links: string[];
  created_at: string;
}

export interface EventResourceRecord {
  id: string;
  opportunity_id: string | null;
  title: string;
  resource_type:
    | "slides"
    | "repo"
    | "documentation"
    | "tutorial"
    | "recording"
    | "sample_project"
    | "article"
    | "other";
  url: string | null;
  topic: string | null;
  notes: string | null;
  is_completed: boolean;
  created_at: string;
}

export interface EventBenefitRecord {
  id: string;
  opportunity_id: string | null;
  benefit_type:
    | "voucher"
    | "discount"
    | "cloud_credit"
    | "training_credit"
    | "certificate"
    | "swag"
    | "networking"
    | "other";
  title: string;
  eligibility_note: string | null;
  claim_process: string | null;
  claim_deadline: string | null;
  expiry_date: string | null;
  official_source_url: string | null;
  is_saved_opportunity: boolean;
}
