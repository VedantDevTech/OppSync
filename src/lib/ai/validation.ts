import { z } from "zod";
import {
  deadlinePrecisionEnum,
  opportunityPriorityEnum,
  participationModeEnum,
} from "@/lib/validation/opportunities";

export const importantDateItemSchema = z.object({
  kind: z
    .enum([
      "announcement",
      "registration_open",
      "application_deadline",
      "submission_deadline",
      "event_start",
      "event_end",
      "assessment",
      "interview",
      "round",
      "result",
      "exam",
      "voucher_expiry",
      "other",
    ])
    .default("other"),
  label: z.string().trim().min(1).max(160),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .catch(null),
  dateTimeIso: z.string().nullable().catch(null),
  precision: deadlinePrecisionEnum.catch("unknown"),
  timezone: z.string().max(60).nullable().catch(null),
  confidence: z.enum(["high", "medium", "low"]).catch("medium"),
  evidenceExcerpt: z.string().max(500).nullable().catch(null),
});

export const extractedOpportunityCandidateSchema = z.object({
  title: z.string().trim().max(240).nullable(),
  organization: z.string().trim().max(180).nullable().catch(null),
  category: z.string().trim().max(100).nullable().catch(null),
  subcategory: z.string().trim().max(100).nullable().catch(null),
  shortDescription: z.string().trim().max(700).nullable().catch(null),
  detailedBrief: z
    .object({
      overview: z.string().nullable().catch(null),
      eligibilitySummary: z.string().nullable().catch(null),
      requiredSkillsSummary: z.string().nullable().catch(null),
      benefitsSummary: z.string().nullable().catch(null),
      importantDatesSummary: z.string().nullable().catch(null),
      applicationProcessSummary: z.string().nullable().catch(null),
      importantInstructions: z.array(z.string()).catch([]),
      recommendedNextAction: z.string().nullable().catch(null),
    })
    .catch({
      overview: null,
      eligibilitySummary: null,
      requiredSkillsSummary: null,
      benefitsSummary: null,
      importantDatesSummary: null,
      applicationProcessSummary: null,
      importantInstructions: [],
      recommendedNextAction: null,
    }),
  detailedDescription: z.string().max(6000).nullable().catch(null),
  officialWebsite: z.string().max(1000).nullable().catch(null),
  applicationUrl: z.string().max(1000).nullable().catch(null),
  sourceUrls: z.array(z.string().max(1000)).catch([]),
  eligibility: z
    .object({
      education: z.array(z.string()).catch([]),
      degrees: z.array(z.string()).catch([]),
      graduationYears: z.array(z.number().int()).catch([]),
      academicYears: z.array(z.string()).catch([]),
      eligibleBranches: z.array(z.string()).catch([]),
      academicScoreRequirement: z.string().nullable().catch(null),
      requiredSkills: z.array(z.string()).catch([]),
      preferredSkills: z.array(z.string()).catch([]),
      experience: z.string().nullable().catch(null),
      locationRestrictions: z.string().nullable().catch(null),
      workAuthorization: z.string().nullable().catch(null),
      ageRequirement: z.string().nullable().catch(null),
      additionalRequirements: z.array(z.string()).catch([]),
    })
    .catch({
      education: [],
      degrees: [],
      graduationYears: [],
      academicYears: [],
      eligibleBranches: [],
      academicScoreRequirement: null,
      requiredSkills: [],
      preferredSkills: [],
      experience: null,
      locationRestrictions: null,
      workAuthorization: null,
      ageRequirement: null,
      additionalRequirements: [],
    }),
  importantDates: z.array(importantDateItemSchema).catch([]),
  location: z.string().max(300).nullable().catch(null),
  participationMode: participationModeEnum.nullable().catch(null),
  stipend: z.string().max(160).nullable().catch(null),
  salary: z.string().max(160).nullable().catch(null),
  prize: z.string().max(200).nullable().catch(null),
  registrationFee: z.string().max(120).nullable().catch(null),
  isFree: z.boolean().nullable().catch(null),
  currency: z.string().max(16).nullable().catch(null),
  travelSupport: z.string().max(200).nullable().catch(null),
  accommodationSupport: z.string().max(200).nullable().catch(null),
  duration: z.string().max(120).nullable().catch(null),
  teamSize: z.string().max(120).nullable().catch(null),
  rounds: z.array(z.string()).catch([]),
  applicationInstructions: z.array(z.string()).catch([]),
  submissionRequirements: z.array(z.string()).catch([]),
  contactInfo: z.string().max(300).nullable().catch(null),
  tags: z.array(z.string().max(50)).catch([]),
  missingFields: z.array(z.string()).catch([]),
  warnings: z.array(z.string()).catch([]),
  aiRecommendations: z.array(z.string()).catch([]),
});

export const multiOpportunityExtractionSchema = z.object({
  opportunities: z.array(extractedOpportunityCandidateSchema).min(1).max(15),
  sourceNotes: z.string().nullable().catch(null),
});

export const geminiVerificationOutputSchema = z.object({
  verificationStatus: z
    .enum([
      "officially_verified",
      "partially_verified",
      "unverified",
      "upcoming_announcement",
      "suspicious",
    ])
    .catch("unverified"),
  registrationStatus: z
    .enum(["open", "upcoming", "closed", "cancelled", "unknown"])
    .catch("unknown"),
  officialDomainVerified: z.boolean().catch(false),
  summary: z.string().max(1000).catch("Verification summary unavailable."),
  evidence: z
    .array(
      z.object({
        field: z.string(),
        value: z.string().nullable().catch(null),
        sourceUrl: z.string().nullable().catch(null),
        sourceType: z
          .enum(["official", "partner", "third_party", "user_uploaded", "unknown"])
          .catch("unknown"),
        evidenceExcerpt: z.string().max(500).nullable().catch(null),
        verificationStatus: z
          .enum(["verified", "partially_verified", "conflicting", "unconfirmed"])
          .catch("unconfirmed"),
      })
    )
    .catch([]),
  conflicts: z
    .array(
      z.object({
        field: z.string(),
        recommendedValue: z.string(),
        reason: z.string(),
        values: z.array(
          z.object({
            value: z.string(),
            sourceUrl: z.string().nullable().catch(null),
            sourceType: z
              .enum(["official", "third_party", "user_uploaded"])
              .catch("third_party"),
            observedAt: z.string().nullable().catch(null),
          })
        ),
      })
    )
    .catch([]),
});

export const assistantAnswerSchema = z.object({
  answer: z.string().min(1),
  factsFromRecord: z.array(z.string()).catch([]),
  recommendations: z.array(z.string()).catch([]),
  citations: z.array(z.string()).catch([]),
});

export const smartImportRequestSchema = z.object({
  inputType: z.enum(["url", "batch_url", "text", "image", "pdf"]),
  url: z.string().trim().max(2000).optional(),
  urls: z.array(z.string().trim().max(2000)).max(25).optional(),
  text: z.string().trim().max(50000).optional(),
  fileName: z.string().trim().max(200).optional(),
  mimeType: z.string().trim().max(100).optional(),
  fileBase64: z.string().max(14_000_000).optional(), // ~10 MB binary
});

export const aiPreferencesUpdateSchema = z.object({
  aiEnabled: z.boolean().optional(),
  importMode: z.enum(["review_everything", "smart_auto_save"]).optional(),
  autoOrganize: z.boolean().optional(),
  autoCalendar: z.boolean().optional(),
  autoReminders: z.boolean().optional(),
  autoBookmark: z.boolean().optional(),
  dailyRequestLimit: z.number().int().min(1).max(5000).optional(),
  batchSizeLimit: z.number().int().min(1).max(25).optional(),
  preferredModelTier: z.enum(["fast", "balanced", "reasoning"]).optional(),
  primaryModelId: z.string().trim().max(80).optional().nullable(),
  secondaryModelId: z.string().trim().max(80).optional().nullable(),
  reasoningModelId: z.string().trim().max(80).optional().nullable(),
  searchModelId: z.string().trim().max(80).optional().nullable(),
  searchDailyBudget: z.number().int().min(1).max(1500).optional(),
});

export const approveImportItemSchema = z.object({
  itemId: z.string().uuid(),
  mode: z.enum([
    "save_opportunity",
    "save_important",
    "save_and_schedule",
    "save_for_review",
    "merge_existing",
    "discard",
  ]),
  mergeTargetOpportunityId: z.string().uuid().optional().nullable(),
  createCalendarEvents: z.boolean().default(true),
  createReminders: z.boolean().default(true),
  createTasks: z.boolean().default(false),
  overrides: z
    .object({
      title: z.string().trim().min(2).max(240).optional(),
      organization: z.string().trim().max(180).optional().nullable(),
      categoryId: z.string().uuid().optional().nullable(),
      shortDescription: z.string().trim().max(700).optional().nullable(),
      applicationUrl: z.string().trim().max(1000).optional().nullable(),
      deadlineDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional()
        .nullable(),
      priority: opportunityPriorityEnum.optional(),
      notes: z.string().trim().max(3000).optional().nullable(),
      tags: z.array(z.string().trim().max(50)).optional(),
    })
    .optional(),
});
