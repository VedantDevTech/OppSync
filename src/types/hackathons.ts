import type { ParticipationMode, OpportunityPriority } from "@/types/opportunities";

export type FlagshipCompetitionKind =
  | "corporate"
  | "university"
  | "national"
  | "international"
  | "other";

export type EditionStatus =
  | "previous_edition"
  | "awaiting_announcement"
  | "officially_announced"
  | "registration_upcoming"
  | "registration_open"
  | "registration_closed"
  | "in_progress"
  | "results_announced"
  | "cancelled"
  | "unknown";

export type HackathonParticipationStatus =
  | "discovered"
  | "interested"
  | "preparing"
  | "team_formation"
  | "registered"
  | "ps_selected"
  | "idea_pending"
  | "idea_submitted"
  | "prototype_in_progress"
  | "prototype_submitted"
  | "under_evaluation"
  | "shortlisted"
  | "round_qualified"
  | "finalist"
  | "winner"
  | "runner_up"
  | "completed"
  | "not_selected"
  | "withdrawn"
  | "archived";

export type FeasibilityStatus =
  | "feasible"
  | "requires_preparation"
  | "requires_team"
  | "scheduling_conflict"
  | "travel_required"
  | "insufficient_info";

export interface HackathonPreferencesRecord {
  user_id: string;
  current_city: string | null;
  preferred_cities: string[];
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
  include_national_flagship_outside_radius: boolean;
  preferred_themes: string[];
  preferred_domains: string[];
  min_team_size: number;
  max_team_size: number;
  notify_mode: "immediate" | "daily_digest" | "weekly_digest";
  notify_flagship: boolean;
  notify_nearby: boolean;
  notify_corporate: boolean;
  notify_university: boolean;
  notify_eligible_only: boolean;
  notify_deadline_extensions: boolean;
  min_relevance_threshold: number;
}

export interface CompetitionEditionRecord {
  id: string;
  user_id: string;
  flagship_competition_id: string | null;
  discovery_result_id: string | null;
  competition_name: string;
  organizer_name: string;
  edition_year: number | null;
  edition_identifier: string;
  official_announcement_url: string | null;
  registration_url: string | null;
  announcement_date: string | null;
  registration_open_date: string | null;
  registration_deadline: string | null;
  event_start_date: string | null;
  event_end_date: string | null;
  edition_status: EditionStatus;
  is_estimated_prediction: boolean;
  eligibility_summary: string | null;
  change_notes: string | null;
  evidence_urls: string[];
  verified_at: string | null;
  created_at: string;
}

export interface FlagshipCompetitionRecord {
  id: string;
  user_id: string;
  competition_name: string;
  organizer_name: string;
  competition_kind: FlagshipCompetitionKind;
  official_website: string | null;
  known_official_sources: string[];
  typical_announcement_period: string | null;
  monitoring_instructions: string | null;
  monitoring_enabled: boolean;
  notifications_enabled: boolean;
  scan_frequency: "6h" | "12h" | "daily" | "2d" | "weekly" | "manual";
  preferred_scan_time: string;
  timezone: string;
  last_checked_at: string | null;
  next_scheduled_check_at: string | null;
  source_evidence: Array<{ url: string; note: string }>;
  editions?: CompetitionEditionRecord[];
}

export interface ProblemStatementAnalysis {
  simpleExplanation: string;
  coreProblem: string;
  targetUsers: string;
  expectedOutcome: string;
  technicalRequirements: string[];
  possibleApproaches: string[];
  relevantExistingSkills: string[];
  missingSkills: string[];
  suggestedTechStack: string[];
  complexityEstimate: "low" | "moderate" | "high";
  estimatedWorkload: string;
  technicalRisks: string[];
  dataRequirements: string[];
  deploymentConsiderations: string[];
  aiDisclaimer: string;
}

export interface HackathonProblemStatementRecord {
  id: string;
  user_id: string;
  opportunity_id: string | null;
  discovery_result_id: string | null;
  ps_code: string | null;
  title: string;
  domain: string | null;
  official_description: string;
  target_users: string | null;
  expected_solution: string | null;
  deliverables: string[];
  technical_constraints: string[];
  evaluation_criteria: string[];
  mandatory_technologies: string[];
  submission_instructions: string | null;
  source_url: string | null;
  ai_analysis: ProblemStatementAnalysis | null;
  created_at: string;
}

export interface HackathonTeamMemberRecord {
  id: string;
  team_id: string;
  member_name: string;
  role_name: string;
  skills: string[];
  contact_note: string | null;
  responsibility: string | null;
  is_user: boolean;
}

export interface HackathonTeamRecord {
  id: string;
  participation_id: string;
  team_name: string;
  leader_name: string | null;
  required_min_size: number;
  required_max_size: number;
  formation_deadline: string | null;
  notes: string | null;
  members: HackathonTeamMemberRecord[];
}

export interface HackathonRoundRecord {
  id: string;
  participation_id: string;
  round_order: number;
  title: string;
  start_date: string | null;
  deadline_date: string | null;
  submission_requirements: string | null;
  evaluation_criteria: string | null;
  status:
    | "upcoming"
    | "in_progress"
    | "submitted"
    | "qualified"
    | "not_selected"
    | "completed";
  notes: string | null;
}

export interface SubmissionChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface HackathonSubmissionRecord {
  id: string;
  participation_id: string;
  round_id: string | null;
  version_number: number;
  problem_statement_title: string | null;
  idea_writeup: string | null;
  solution_description: string | null;
  github_url: string | null;
  live_demo_url: string | null;
  video_demo_url: string | null;
  presentation_url: string | null;
  diagram_url: string | null;
  doc_url: string | null;
  submission_ref: string | null;
  submitted_at: string | null;
  checklist: SubmissionChecklistItem[];
  completion_percentage: number;
  notes: string | null;
}

export interface HackathonIdeaRecord {
  id: string;
  problem_statement_id: string | null;
  participation_id: string | null;
  title: string;
  summary: string;
  features: string[];
  tech_stack: string[];
  gemini_integration_notes: string | null;
  cloud_architecture: string | null;
  mvp_scope: string | null;
  roadmap: string[];
  demo_flow: string | null;
  presentation_outline: string[];
  technical_risks: string[];
  is_ai_generated: boolean;
  saved_for_career_assets: boolean;
  created_at: string;
}

export interface HackathonParticipationRecord {
  id: string;
  user_id: string;
  opportunity_id: string;
  discovery_result_id: string | null;
  edition_id: string | null;
  participation_status: HackathonParticipationStatus;
  custom_status_label: string | null;
  participation_mode: ParticipationMode;
  selected_ps_id: string | null;
  selected_idea_title: string | null;
  project_title: string | null;
  project_description: string | null;
  tech_stack: string[];
  feasibility_status: FeasibilityStatus;
  feasibility_notes: string | null;
  prep_plan: {
    summary: string;
    tasks: Array<{ title: string; stage: string; priority: OpportunityPriority }>;
  } | null;
  outcome_rank: string | null;
  prize_received: string | null;
  certificate_url: string | null;
  official_result_url: string | null;
  personal_contribution: string | null;
  notes: string | null;
  updated_at: string;
  opportunity?: {
    id: string;
    title: string;
    organization: string;
    deadline_date: string | null;
    application_url: string | null;
    priority: OpportunityPriority;
    location_text: string | null;
    participation_mode: ParticipationMode;
    prize_text: string | null;
  };
  team?: HackathonTeamRecord | null;
  rounds?: HackathonRoundRecord[];
  submissions?: HackathonSubmissionRecord[];
}
