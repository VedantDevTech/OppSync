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

export const updateHackathonPreferencesSchema = z.object({
  currentCity: z.string().trim().max(120).optional().nullable(),
  preferredCities: z.array(z.string().trim().max(80)).max(20).optional(),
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
  includeNationalFlagshipOutsideRadius: z.boolean().optional(),
  preferredThemes: z.array(z.string().trim().max(80)).max(25).optional(),
  preferredDomains: z.array(z.string().trim().max(80)).max(25).optional(),
  minTeamSize: z.number().int().min(1).max(20).optional(),
  maxTeamSize: z.number().int().min(1).max(20).optional(),
  notifyMode: z.enum(["immediate", "daily_digest", "weekly_digest"]).optional(),
  notifyFlagship: z.boolean().optional(),
  notifyNearby: z.boolean().optional(),
  notifyCorporate: z.boolean().optional(),
  notifyUniversity: z.boolean().optional(),
  notifyEligibleOnly: z.boolean().optional(),
  notifyDeadlineExtensions: z.boolean().optional(),
  minRelevanceThreshold: z.number().int().min(0).max(100).optional(),
});

export const createFlagshipCompetitionSchema = z.object({
  competitionName: z.string().trim().min(2).max(150),
  organizerName: z.string().trim().min(2).max(150),
  competitionKind: z
    .enum(["corporate", "university", "national", "international", "other"])
    .default("corporate"),
  officialWebsite: optionalUrlSchema,
  knownOfficialSources: z.array(z.string().trim().url().max(1000)).max(10).default([]),
  typicalAnnouncementPeriod: z.string().trim().max(200).optional().nullable(),
  monitoringInstructions: z.string().trim().max(1500).optional().nullable(),
  scanFrequency: z.enum(["6h", "12h", "daily", "2d", "weekly", "manual"]).default("daily"),
  monitoringEnabled: z.boolean().default(true),
  notificationsEnabled: z.boolean().default(true),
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

export const updateFlagshipActionSchema = z.object({
  action: z
    .enum(["check_now", "pause", "resume", "add_edition"])
    .optional(),
  editionIdentifier: z.string().trim().max(40).optional(),
  editionYear: z.number().int().min(2020).max(2035).optional().nullable(),
  editionStatus: z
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
    .optional(),
  registrationUrl: optionalUrlSchema,
  officialAnnouncementUrl: optionalUrlSchema,
  registrationDeadline: optionalDateSchema,
  isEstimatedPrediction: z.boolean().optional(),
  changeNotes: z.string().trim().max(500).optional().nullable(),
});

export const problemStatementActionSchema = z.object({
  action: z.enum(["import_text", "import_url", "analyze", "ideate"]),
  opportunityId: z.string().uuid().optional().nullable(),
  discoveryResultId: z.string().uuid().optional().nullable(),
  problemStatementId: z.string().uuid().optional().nullable(),
  participationId: z.string().uuid().optional().nullable(),
  psCode: z.string().trim().max(40).optional().nullable(),
  title: z.string().trim().min(2).max(200).optional(),
  domain: z.string().trim().max(80).optional().nullable(),
  officialDescription: z.string().trim().min(10).max(20000).optional(),
  sourceUrl: optionalUrlSchema,
});

export const participationActionSchema = z.object({
  action: z.enum([
    "update_status",
    "update_outcome",
    "generate_prep_plan",
    "approve_prep_tasks",
    "save_team",
    "add_team_member",
    "delete_team_member",
    "upsert_round",
    "save_submission",
  ]),
  participationStatus: z
    .enum([
      "discovered",
      "interested",
      "preparing",
      "team_formation",
      "registered",
      "ps_selected",
      "idea_pending",
      "idea_submitted",
      "prototype_in_progress",
      "prototype_submitted",
      "under_evaluation",
      "shortlisted",
      "round_qualified",
      "finalist",
      "winner",
      "runner_up",
      "completed",
      "not_selected",
      "withdrawn",
      "archived",
    ])
    .optional(),
  statusNote: z.string().trim().max(400).optional(),
  selectedPsId: z.string().uuid().optional().nullable(),
  projectTitle: z.string().trim().max(150).optional().nullable(),
  projectDescription: z.string().trim().max(2000).optional().nullable(),
  techStack: z.array(z.string().trim().max(60)).optional(),
  outcomeRank: z.string().trim().max(80).optional().nullable(),
  prizeReceived: z.string().trim().max(120).optional().nullable(),
  officialResultUrl: optionalUrlSchema,
  personalContribution: z.string().trim().max(1000).optional().nullable(),
  approvedTasks: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        dueDate: optionalDateSchema,
        priority: z.enum(["critical", "high", "medium", "normal", "low"]).default("medium"),
      })
    )
    .optional(),
  teamName: z.string().trim().min(2).max(120).optional(),
  leaderName: z.string().trim().max(120).optional().nullable(),
  requiredMinSize: z.number().int().min(1).max(20).optional(),
  requiredMaxSize: z.number().int().min(1).max(20).optional(),
  formationDeadline: optionalDateSchema,
  memberId: z.string().uuid().optional(),
  memberName: z.string().trim().min(2).max(120).optional(),
  memberRole: z.string().trim().max(80).optional(),
  memberSkills: z.array(z.string().trim().max(60)).optional(),
  memberResponsibility: z.string().trim().max(300).optional().nullable(),
  roundId: z.string().uuid().optional(),
  roundTitle: z.string().trim().min(2).max(140).optional(),
  roundOrder: z.number().int().min(1).max(20).optional(),
  roundStartDate: optionalDateSchema,
  roundDeadlineDate: optionalDateSchema,
  roundStatus: z
    .enum(["upcoming", "in_progress", "submitted", "qualified", "not_selected", "completed"])
    .optional(),
  submissionRequirements: z.string().trim().max(1000).optional().nullable(),
  githubUrl: optionalUrlSchema,
  liveDemoUrl: optionalUrlSchema,
  videoDemoUrl: optionalUrlSchema,
  presentationUrl: optionalUrlSchema,
  diagramUrl: optionalUrlSchema,
  docUrl: optionalUrlSchema,
  submissionRef: z.string().trim().max(120).optional().nullable(),
  ideaWriteup: z.string().trim().max(4000).optional().nullable(),
  solutionDescription: z.string().trim().max(4000).optional().nullable(),
  checklist: z
    .array(
      z.object({
        id: z.string().max(40),
        label: z.string().max(200),
        completed: z.boolean(),
      })
    )
    .optional(),
  notes: z.string().trim().max(2000).optional().nullable(),
});
