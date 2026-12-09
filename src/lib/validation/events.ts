import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

const optionalUrlSchema = z
  .string()
  .trim()
  .max(1500)
  .optional()
  .nullable()
  .transform((v) => (v ? sanitizeExternalUrl(v) : null));

const optionalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .nullable();

export const updateEventPreferencesSchema = z.object({
  currentCity: z.string().trim().max(120).optional().nullable(),
  preferredCities: z.array(z.string().trim().max(80)).max(25).optional(),
  regionalCities: z.array(z.string().trim().max(80)).max(25).optional(),
  nationalCities: z.array(z.string().trim().max(80)).max(25).optional(),
  preferredStates: z.array(z.string().trim().max(80)).max(20).optional(),
  preferredCountries: z.array(z.string().trim().max(80)).max(20).optional(),
  maxTravelDistanceKm: z.number().int().min(5).max(20000).optional(),
  willingToTravel: z.boolean().optional(),
  travelBudget: z.string().trim().max(120).optional().nullable(),
  accommodationRequired: z.boolean().optional(),
  allowOnline: z.boolean().optional(),
  allowOffline: z.boolean().optional(),
  allowHybrid: z.boolean().optional(),
  freeOnly: z.boolean().optional(),
  maxRegistrationFee: z.number().min(0).max(500000).optional().nullable(),
  includeNationalFlagshipOutsideRadius: z.boolean().optional(),
  preferredTopics: z.array(z.string().trim().max(80)).max(30).optional(),
  preferredFormats: z.array(z.string().trim().max(60)).max(15).optional(),
  experienceLevel: z.enum(["any", "beginner", "intermediate", "advanced"]).optional(),
  weekendOnly: z.boolean().optional(),
  notifyMode: z.enum(["immediate", "daily_digest", "weekly_digest"]).optional(),
  notifyNearby: z.boolean().optional(),
  notifyCorporate: z.boolean().optional(),
  notifyFlagship: z.boolean().optional(),
  notifyFreeWorkshops: z.boolean().optional(),
  notifyCommunities: z.boolean().optional(),
  notifyScheduleChanges: z.boolean().optional(),
  minRelevanceThreshold: z.number().int().min(0).max(100).optional(),
});

export const createFlagshipEventSeriesSchema = z.object({
  seriesName: z.string().trim().min(2).max(150),
  organizerName: z.string().trim().min(2).max(150),
  officialWebsite: optionalUrlSchema,
  knownOfficialSources: z.array(z.string().trim().url().max(1000)).max(10).default([]),
  knownLocations: z.array(z.string().trim().max(80)).max(15).default([]),
  typicalAnnouncementPeriod: z.string().trim().max(200).optional().nullable(),
  monitoringInstructions: z.string().trim().max(1500).optional().nullable(),
  scanFrequency: z.enum(["6h", "12h", "daily", "2d", "weekly", "manual"]).default("daily"),
  monitoringEnabled: z.boolean().default(true),
  initialEditionYear: z.number().int().min(2020).max(2035).optional().nullable(),
  initialEditionStatus: z
    .enum([
      "previous_edition",
      "awaiting_announcement",
      "officially_announced",
      "registration_upcoming",
      "registration_open",
      "registration_closed",
      "in_progress",
      "results_announced",
      "cancelled",
      "unknown",
    ])
    .default("awaiting_announcement"),
});

export const followOrganizerSchema = z.object({
  organizationName: z.string().trim().min(2).max(140),
  entityKind: z.enum(["company", "organizer", "university", "community"]).default("community"),
  groupName: z.string().trim().min(2).max(80).default("Developer Communities"),
  officialWebsite: optionalUrlSchema,
  careerWebsite: optionalUrlSchema,
  preferredLocations: z.array(z.string().trim().max(80)).default([]),
  preferredRoles: z.array(z.string().trim().max(80)).default([]),
  monitoringEnabled: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const eventParticipationActionSchema = z.object({
  action: z.enum([
    "update_status",
    "update_registration",
    "save_travel",
    "save_certificate",
    "generate_prep_plan",
    "approve_prep_tasks",
    "generate_networking",
    "generate_followup",
    "approve_followup_tasks",
    "add_session",
    "toggle_session",
    "plan_agenda",
    "sync_sessions_calendar",
    "add_journal",
    "summarize_journal",
    "add_resource",
    "add_benefit",
  ]),
  attendanceStatus: z
    .enum([
      "discovered",
      "interested",
      "saved",
      "planning_to_register",
      "registered",
      "approval_pending",
      "approved",
      "waitlisted",
      "registration_rejected",
      "preparing",
      "attending",
      "attended",
      "partially_attended",
      "missed",
      "cancelled",
      "archived",
    ])
    .optional(),
  approvalStatus: z
    .enum([
      "not_required",
      "submitted",
      "approval_pending",
      "approved",
      "waitlisted",
      "rejected",
      "invitation_received",
    ])
    .optional(),
  statusNote: z.string().trim().max(400).optional(),
  registrationDate: optionalDateSchema,
  registrationRef: z.string().trim().max(120).optional().nullable(),
  ticketLabel: z.string().trim().max(140).optional().nullable(),
  paymentStatus: z.enum(["not_applicable", "free", "pending", "paid", "refunded"]).optional(),
  amountPaid: z.string().trim().max(60).optional().nullable(),
  venueAddress: z.string().trim().max(300).optional().nullable(),
  mapUrl: optionalUrlSchema,
  travelTimeNotes: z.string().trim().max(300).optional().nullable(),
  transportCostNote: z.string().trim().max(120).optional().nullable(),
  departureAt: z.string().trim().max(80).optional().nullable(),
  accommodationNote: z.string().trim().max(300).optional().nullable(),
  certificateTitle: z.string().trim().max(160).optional().nullable(),
  certificateIssuer: z.string().trim().max(140).optional().nullable(),
  certificateIssueDate: optionalDateSchema,
  certificateIdCode: z.string().trim().max(120).optional().nullable(),
  certificateUrl: optionalUrlSchema,
  approvedTasks: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        dueDate: optionalDateSchema,
        priority: z.enum(["critical", "high", "medium", "normal", "low"]).default("medium"),
      })
    )
    .optional(),
  sessionId: z.string().uuid().optional(),
  sessionTitle: z.string().trim().min(2).max(200).optional(),
  speakerName: z.string().trim().max(120).optional().nullable(),
  sessionTrack: z.string().trim().max(80).optional().nullable(),
  sessionStartAt: z.string().trim().max(60).optional().nullable(),
  sessionEndAt: z.string().trim().max(60).optional().nullable(),
  sessionTopics: z.array(z.string().trim().max(60)).optional(),
  technicalNotes: z.string().trim().max(6000).optional(),
  topicsLearned: z.array(z.string().trim().max(60)).optional(),
  importantConcepts: z.string().trim().max(2000).optional().nullable(),
  journalId: z.string().uuid().optional(),
  resourceTitle: z.string().trim().min(2).max(200).optional(),
  resourceType: z
    .enum(["slides", "repo", "documentation", "tutorial", "recording", "sample_project", "article", "other"])
    .optional(),
  resourceUrl: optionalUrlSchema,
  benefitType: z
    .enum(["voucher", "discount", "cloud_credit", "training_credit", "certificate", "swag", "networking", "other"])
    .optional(),
  benefitTitle: z.string().trim().min(2).max(200).optional(),
  claimDeadline: optionalDateSchema,
  expiryDate: optionalDateSchema,
  notes: z.string().trim().max(2000).optional().nullable(),
});
