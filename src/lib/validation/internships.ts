import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { opportunityPriorityEnum } from "@/lib/validation/opportunities";

const optionalUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .transform((val) => (val ? sanitizeExternalUrl(val) : null));

export const scanFrequencyEnum = z.enum([
  "6h",
  "12h",
  "daily",
  "2d",
  "weekly",
  "custom",
  "manual",
]);

export const createCareerSourceSchema = z.object({
  organizationName: z.string().trim().min(1).max(120).optional(),
  url: z.string().trim().url("Enter a valid public career URL.").max(2000),
  customInstructions: z.string().trim().max(2000).optional().nullable(),
  scanFrequency: scanFrequencyEnum.default("daily"),
  customIntervalHours: z.number().int().min(6).max(720).optional().nullable(),
  preferredScanTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .default("08:00"),
  timezone: z.string().trim().max(80).default("UTC"),
  roleKeywords: z.array(z.string().trim().max(60)).max(25).optional(),
  excludedKeywords: z.array(z.string().trim().max(60)).max(25).optional(),
  preferredLocations: z.array(z.string().trim().max(80)).max(20).optional(),
  graduationYears: z.array(z.number().int().min(2020).max(2035)).max(10).optional(),
  runTestScan: z.boolean().default(true),
  activateImmediately: z.boolean().default(true),
});

export const bulkCreateSourcesSchema = z.object({
  urls: z.array(z.string().trim().url().max(2000)).min(1).max(15),
  customInstructions: z.string().trim().max(1500).optional().nullable(),
  scanFrequency: scanFrequencyEnum.default("daily"),
  timezone: z.string().trim().max(80).default("UTC"),
});

export const updateCareerSourceSchema = z.object({
  organizationName: z.string().trim().min(1).max(120).optional(),
  customInstructions: z.string().trim().max(2000).optional().nullable(),
  scanFrequency: scanFrequencyEnum.optional(),
  customIntervalHours: z.number().int().min(6).max(720).optional().nullable(),
  preferredScanTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  roleKeywords: z.array(z.string().trim().max(60)).max(25).optional(),
  excludedKeywords: z.array(z.string().trim().max(60)).max(25).optional(),
  preferredLocations: z.array(z.string().trim().max(80)).max(20).optional(),
  action: z
    .enum(["pause", "resume", "scan_now", "test_scan", "repair", "rollback"])
    .optional(),
  rollbackVersion: z.number().int().min(1).optional(),
});

export const createDiscoveryAgentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  naturalLanguagePrompt: z.string().trim().min(8).max(2000),
  frequency: z.enum(["6h", "12h", "daily", "weekly", "manual"]).default("daily"),
  preferredTime: z.string().regex(/^\d{2}:\d{2}$/).default("08:00"),
  timezone: z.string().trim().max(80).default("UTC"),
  maxResults: z.number().int().min(1).max(25).default(12),
  activateImmediately: z.boolean().default(false),
});

export const updateDiscoveryAgentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  naturalLanguagePrompt: z.string().trim().min(8).max(2000).optional(),
  targetRoles: z.array(z.string().trim().max(60)).optional(),
  targetCompanies: z.array(z.string().trim().max(80)).optional(),
  preferredLocations: z.array(z.string().trim().max(80)).optional(),
  excludedKeywords: z.array(z.string().trim().max(60)).optional(),
  frequency: z.enum(["6h", "12h", "daily", "weekly", "manual"]).optional(),
  action: z.enum(["run_now", "activate", "pause", "duplicate"]).optional(),
});

export const updateSearchPreferencesSchema = z.object({
  preferredRoles: z.array(z.string().trim().max(80)).max(20).optional(),
  preferredLocations: z.array(z.string().trim().max(80)).max(20).optional(),
  preferredCities: z.array(z.string().trim().max(80)).max(20).optional(),
  preferredCountries: z.array(z.string().trim().max(80)).max(20).optional(),
  allowRemote: z.boolean().optional(),
  allowHybrid: z.boolean().optional(),
  allowOnsite: z.boolean().optional(),
  willingToRelocate: z.boolean().optional(),
  workAuthorization: z.string().trim().max(160).optional().nullable(),
  paidOnly: z.boolean().optional(),
  minStipendNumeric: z.number().int().min(0).max(500000).optional().nullable(),
  preferredDuration: z.string().trim().max(80).optional().nullable(),
  availabilityStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  availabilityEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  fullTimeAvailable: z.boolean().optional(),
  partTimeAvailable: z.boolean().optional(),
  notifyMode: z.enum(["immediate", "daily_digest", "weekly_digest"]).optional(),
  notifyEligibleOnly: z.boolean().optional(),
  minRelevanceThreshold: z.number().int().min(0).max(100).optional(),
});

export const createFollowedCompanySchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  groupName: z.string().trim().min(2).max(80).default("Target Companies"),
  officialWebsite: optionalUrlSchema,
  careerWebsite: optionalUrlSchema,
  preferredRoles: z.array(z.string().trim().max(60)).optional().default([]),
  preferredLocations: z.array(z.string().trim().max(60)).optional().default([]),
  priority: opportunityPriorityEnum.default("high"),
  monitoringEnabled: z.boolean().default(true),
  notificationsEnabled: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const resultActionSchema = z.object({
  action: z.enum([
    "save",
    "save_important",
    "track_application",
    "dismiss",
    "feedback",
    "recheck",
    "create_prep_tasks",
    "schedule_calendar",
    "create_reminder",
  ]),
  feedbackType: z
    .enum([
      "interested",
      "not_interested",
      "relevant",
      "not_relevant",
      "wrong_location",
      "not_eligible",
      "missing_skills",
      "already_applied",
      "duplicate",
      "incorrect_info",
      "suspicious",
    ])
    .optional(),
  feedbackNote: z.string().trim().max(500).optional(),
  prepWindow: z.string().trim().max(40).optional(),
});

export const createReferralSchema = z.object({
  opportunityId: z.string().uuid().optional().nullable(),
  companyName: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().max(120).optional().nullable(),
  contactName: z.string().trim().min(2).max(120),
  contactRole: z.string().trim().max(120).optional().nullable(),
  contactProfileUrl: optionalUrlSchema,
  dateContacted: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  referralStatus: z
    .enum([
      "not_contacted",
      "contacted",
      "awaiting_response",
      "referral_requested",
      "referral_received",
      "declined",
    ])
    .default("not_contacted"),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  generateDraft: z.boolean().default(false),
});
