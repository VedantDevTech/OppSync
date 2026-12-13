import type {
  ApplicationStatus,
  DeadlinePrecision,
  EligibilityStatus,
  OpportunityPriority,
  ParticipationMode,
  RegistrationStatus,
  VerificationStatus,
} from "@/types/opportunities";

export type AiModelTier =
  | "fast"
  | "balanced"
  | "secondary"
  | "reasoning"
  | "search";

export type SearchBudgetModule =
  | "internship"
  | "hackathon"
  | "event"
  | "social"
  | "manual"
  | "diagnostic";

export interface ModelQuotaSpec {
  rpm: number;
  tpm: number;
  rpd: number;
  googleSearchRpd: number;
  mapGrounding: boolean;
  zeroFreeTierQuota?: boolean;
  retiredForNewUsers?: boolean;
}

export interface ModelCapabilities {
  id: string;
  tier: AiModelTier;
  textInput: boolean;
  imageInput: boolean;
  pdfInput: boolean;
  videoInput: boolean;
  structuredOutput: boolean;
  googleSearch: boolean;
  urlContext: boolean;
  functionCalling: boolean;
  quotas?: ModelQuotaSpec;
}

export type SmartImportInputType =
  | "url"
  | "batch_url"
  | "text"
  | "image"
  | "pdf"
  | "reanalyze";

export type SmartImportStage =
  | "validating_source"
  | "analyzing_content"
  | "extracting_details"
  | "checking_official_info"
  | "analyzing_eligibility"
  | "detecting_duplicates"
  | "preparing_schedule"
  | "ready_for_review"
  | "saved"
  | "failed"
  | "cancelled";

export type SmartImportJobStatus =
  | "queued"
  | "processing"
  | "awaiting_review"
  | "partially_completed"
  | "completed"
  | "failed"
  | "cancelled"
  | "archived";

export type UrlRetrievalStatus =
  | "retrieved"
  | "url_context_only"
  | "fallback_search"
  | "inaccessible"
  | "blocked_ssrf"
  | "not_applicable";

export interface ImportantDateItem {
  kind:
    | "announcement"
    | "registration_open"
    | "application_deadline"
    | "submission_deadline"
    | "event_start"
    | "event_end"
    | "assessment"
    | "interview"
    | "round"
    | "result"
    | "exam"
    | "voucher_expiry"
    | "other";
  label: string;
  date: string | null; // YYYY-MM-DD
  dateTimeIso: string | null; // ISO UTC
  precision: DeadlinePrecision;
  timezone: string | null;
  confidence: "high" | "medium" | "low";
  evidenceExcerpt: string | null;
}

export interface VerificationEvidenceItem {
  field: string;
  value: string | null;
  sourceUrl: string | null;
  sourceType: "official" | "partner" | "third_party" | "user_uploaded" | "unknown";
  evidenceExcerpt: string | null;
  retrievedAt: string | null;
  verificationStatus:
    | "verified"
    | "partially_verified"
    | "conflicting"
    | "unconfirmed";
}

export interface ConflictingFieldItem {
  field: string;
  values: Array<{
    value: string;
    sourceUrl: string | null;
    sourceType: "official" | "third_party" | "user_uploaded";
    observedAt: string | null;
  }>;
  recommendedValue: string;
  reason: string;
}

export interface ExtractedOpportunityCandidate {
  title: string | null;
  organization: string | null;
  category: string | null;
  subcategory: string | null;
  shortDescription: string | null;
  detailedBrief: {
    overview: string | null;
    eligibilitySummary: string | null;
    requiredSkillsSummary: string | null;
    benefitsSummary: string | null;
    importantDatesSummary: string | null;
    applicationProcessSummary: string | null;
    importantInstructions: string[];
    recommendedNextAction: string | null;
  };
  detailedDescription: string | null;
  officialWebsite: string | null;
  applicationUrl: string | null;
  sourceUrls: string[];
  eligibility: {
    education: string[];
    degrees: string[];
    graduationYears: number[];
    academicYears: string[];
    eligibleBranches: string[];
    academicScoreRequirement: string | null;
    requiredSkills: string[];
    preferredSkills: string[];
    experience: string | null;
    locationRestrictions: string | null;
    workAuthorization: string | null;
    ageRequirement: string | null;
    additionalRequirements: string[];
  };
  importantDates: ImportantDateItem[];
  location: string | null;
  participationMode: ParticipationMode | null;
  stipend: string | null;
  salary: string | null;
  prize: string | null;
  registrationFee: string | null;
  isFree: boolean | null;
  currency: string | null;
  travelSupport: string | null;
  accommodationSupport: string | null;
  duration: string | null;
  teamSize: string | null;
  rounds: string[];
  applicationInstructions: string[];
  submissionRequirements: string[];
  contactInfo: string | null;
  tags: string[];
  missingFields: string[];
  warnings: string[];
  aiRecommendations: string[];
}

export interface VerificationResultPayload {
  status: VerificationStatus;
  registrationStatus: RegistrationStatus;
  officialDomainVerified: boolean;
  evidence: VerificationEvidenceItem[];
  conflicts: ConflictingFieldItem[];
  groundingQueries: string[];
  groundingUrls: string[];
  summary: string;
  lastVerifiedAt: string;
  verifiedApplicationUrl?: string | null;
}

export interface EligibilityAnalysisPayload {
  status: EligibilityStatus;
  reasons: Array<{
    criterion: string;
    requirement: string | null;
    userValue: string | null;
    outcome: "matches" | "mismatch" | "needs_confirmation" | "not_specified";
    explanation: string;
  }>;
  summary: string;
}

export interface SkillMatchPayload {
  matchingRequired: string[];
  matchingPreferred: string[];
  missingRequired: string[];
  missingPreferred: string[];
  unconfirmedSkills: string[];
  relevanceScore: number | null;
  calculationExplanation: string;
}

export interface ScheduleSuggestionsPayload {
  calendarEvents: Array<{
    title: string;
    eventKind: string;
    datePrecision: "date" | "datetime";
    startDate: string | null;
    startAt: string | null;
    needsReview: boolean;
  }>;
  reminders: Array<{
    title: string;
    targetPrecision: "date" | "datetime";
    targetDate: string | null;
    targetAt: string | null;
    offsetsMinutes: number[];
    dateOnlyNote: string | null;
  }>;
  preparationTasks: Array<{
    title: string;
    priority: OpportunityPriority;
    estimatedMinutes: number;
    checklist: string[];
  }>;
}

export interface AiUserPreferencesRecord {
  user_id: string;
  ai_enabled: boolean;
  import_mode: "review_everything" | "smart_auto_save";
  auto_organize: boolean;
  auto_calendar: boolean;
  auto_reminders: boolean;
  auto_bookmark: boolean;
  daily_request_limit: number;
  batch_size_limit: number;
  preferred_model_tier: "fast" | "balanced" | "reasoning";
  primary_model_id?: string | null;
  secondary_model_id?: string | null;
  reasoning_model_id?: string | null;
  search_model_id?: string | null;
  search_daily_budget?: number;
}

export interface AiImportJobRecord {
  id: string;
  user_id: string;
  input_type: SmartImportInputType;
  source_url: string | null;
  normalized_source_url: string | null;
  source_domain: string | null;
  raw_text_excerpt: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  status: SmartImportJobStatus;
  current_stage: SmartImportStage;
  attempts: number;
  model_used: string | null;
  url_retrieval_status: UrlRetrievalStatus | null;
  error_code: string | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  items?: AiImportItemRecord[];
}

export interface AiImportItemRecord {
  id: string;
  user_id: string;
  job_id: string;
  item_index: number;
  title: string;
  organization: string | null;
  category_slug: string | null;
  extracted_payload: ExtractedOpportunityCandidate;
  verification_payload: VerificationResultPayload;
  eligibility_payload: EligibilityAnalysisPayload;
  skill_match_payload: SkillMatchPayload;
  schedule_suggestions: ScheduleSuggestionsPayload;
  duplicate_candidates: Array<{
    opportunityId: string;
    title: string;
    organization: string | null;
    reason: string;
    score: number;
  }>;
  priority_recommendation: {
    priority: OpportunityPriority;
    reason: string;
    suggestedStatus: ApplicationStatus;
  };
  review_status: "pending_review" | "approved" | "saved" | "discarded" | "merged";
  saved_opportunity_id: string | null;
  created_at: string;
}

export interface PerModelUsageStats {
  modelId: string;
  role: string;
  requestsToday: number;
  rpdLimit: number;
  rpmLimit: number;
  tpmLimit: number;
  tokensToday: number;
  groundingRequestsToday: number;
  groundingRpdLimit: number;
}

export interface SearchBudgetAllocation {
  totalBudget: number;
  groundingUsedToday: number;
  remainingTotal: number;
  reservedManualRemaining: number;
  modules: {
    internship: { allocated: number; used: number };
    hackathon: { allocated: number; used: number };
    event: { allocated: number; used: number };
    social: { allocated: number; used: number };
    manual: { allocated: number; used: number };
    reserved: { allocated: number; used: number };
  };
}

export interface AiUsageSummary {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  requestsToday: number;
  dailyLimit: number;
  remainingEstimatedBudget?: number;
  totalTokens: number;
  groundedRequests: number;
  multimodalRequests: number;
  lastSuccessfulRequestAt?: string | null;
  lastSuccessfulGroundingAt?: string | null;
  byFeature: Array<{ feature: string; count: number }>;
  byModel: Array<{ model: string; count: number }>;
  perModelUsage?: PerModelUsageStats[];
  searchBudgetAllocation?: SearchBudgetAllocation;
  recentErrors?: Array<{
    id: string;
    feature: string;
    model_id: string;
    error_code: string | null;
    status: string;
    created_at: string;
  }>;
  diagnosticsNote?: string;
  recentLogs: Array<{
    id: string;
    feature: string;
    model_id: string;
    total_tokens: number | null;
    latency_ms: number;
    status: string;
    error_code?: string | null;
    search_module?: string | null;
    created_at: string;
  }>;
}
