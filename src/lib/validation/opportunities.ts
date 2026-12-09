import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

const optionalUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    return sanitizeExternalUrl(val);
  });

const optionalDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format.")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

export const opportunityPriorityEnum = z.enum([
  "critical",
  "high",
  "medium",
  "normal",
  "low",
]);

export const applicationStatusEnum = z.enum([
  "discovered",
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
  "expired",
  "archived",
]);

export const verificationStatusEnum = z.enum([
  "user_provided",
  "unverified",
  "partially_verified",
  "officially_verified",
  "upcoming_announcement",
  "suspicious",
]);

export const registrationStatusEnum = z.enum([
  "unknown",
  "upcoming",
  "open",
  "closed",
  "cancelled",
]);

export const participationModeEnum = z.enum([
  "online",
  "offline",
  "hybrid",
  "unknown",
]);

export const deadlinePrecisionEnum = z.enum(["date", "datetime", "unknown"]);

export const eligibilityStatusEnum = z.enum([
  "eligible",
  "potentially_eligible",
  "unclear",
  "not_eligible",
  "unknown",
]);

export const createOpportunitySchema = z.object({
  title: z.string().trim().min(2, "Opportunity title is required.").max(240),
  organization: z.string().trim().max(160).optional().nullable(),
  organization_logo_url: optionalUrlSchema,
  category_id: z.string().uuid().optional().nullable(),
  subcategory: z.string().trim().max(120).optional().nullable(),
  short_description: z.string().trim().max(600).optional().nullable(),
  detailed_description: z.string().trim().max(8000).optional().nullable(),
  official_website_url: optionalUrlSchema,
  application_url: optionalUrlSchema,
  source_url: optionalUrlSchema,
  discovery_source: z.string().trim().max(160).optional().nullable(),
  discovery_method: z
    .enum([
      "manual",
      "quick_save",
      "csv_import",
      "json_import",
      "smart_import",
      "autonomous",
      "source_scan",
      "social",
    ])
    .default("manual"),

  // Eligibility
  education_requirements: z.string().trim().max(400).optional().nullable(),
  degree_requirements: z.string().trim().max(400).optional().nullable(),
  academic_year_requirements: z.string().trim().max(200).optional().nullable(),
  graduation_year_min: z.number().int().min(1990).max(2040).optional().nullable(),
  graduation_year_max: z.number().int().min(1990).max(2040).optional().nullable(),
  academic_score_requirements: z.string().trim().max(200).optional().nullable(),
  required_skills: z.array(z.string().trim().max(80)).default([]),
  preferred_skills: z.array(z.string().trim().max(80)).default([]),
  experience_requirements: z.string().trim().max(300).optional().nullable(),
  location_restrictions: z.string().trim().max(300).optional().nullable(),
  work_authorization_requirements: z.string().trim().max(300).optional().nullable(),
  additional_eligibility: z.string().trim().max(1000).optional().nullable(),
  eligibility_status: eligibilityStatusEnum.default("unknown"),

  // Dates
  announcement_date: optionalDateSchema,
  registration_open_date: optionalDateSchema,
  deadline_date: optionalDateSchema,
  deadline_at: z.string().datetime({ offset: true }).optional().nullable(),
  deadline_precision: deadlinePrecisionEnum.default("unknown"),
  event_start_date: optionalDateSchema,
  event_end_date: optionalDateSchema,
  assessment_date: optionalDateSchema,
  interview_date: optionalDateSchema,
  result_date: optionalDateSchema,
  timezone: z.string().trim().max(80).default("UTC"),

  // Financial & Participation
  stipend_text: z.string().trim().max(120).optional().nullable(),
  salary_text: z.string().trim().max(120).optional().nullable(),
  prize_text: z.string().trim().max(160).optional().nullable(),
  registration_fee_text: z.string().trim().max(120).optional().nullable(),
  is_free: z.boolean().optional().nullable(),
  currency: z.string().trim().max(16).optional().nullable(),
  duration_text: z.string().trim().max(120).optional().nullable(),
  participation_mode: participationModeEnum.default("unknown"),
  team_size_text: z.string().trim().max(100).optional().nullable(),
  location_text: z.string().trim().max(200).optional().nullable(),
  travel_requirements: z.string().trim().max(300).optional().nullable(),

  // Organization & Status
  priority: opportunityPriorityEnum.default("normal"),
  application_status: applicationStatusEnum.default("saved"),
  registration_status: registrationStatusEnum.default("unknown"),
  verification_notes: z.string().trim().max(1000).optional().nullable(),
  edition: z.string().trim().max(60).optional().nullable(),
  external_listing_id: z.string().trim().max(160).optional().nullable(),
  custom_fields: z.record(z.string(), z.unknown()).default({}),

  // Optional immediate organization helpers
  bookmark: z.boolean().default(false),
  pin: z.boolean().default(false),
  importance_reason: z.string().trim().max(400).optional().nullable(),
  initial_note: z.string().trim().max(4000).optional().nullable(),
  tag_ids: z.array(z.string().uuid()).default([]),
  additional_events: z
    .array(
      z.object({
        event_kind: z.string().trim().max(60).default("custom"),
        title: z.string().trim().min(1).max(160),
        event_date: optionalDateSchema,
        event_at: z.string().datetime({ offset: true }).optional().nullable(),
        precision: deadlinePrecisionEnum.default("date"),
        notes: z.string().trim().max(400).optional().nullable(),
      })
    )
    .default([]),
  allow_duplicate: z.boolean().default(false),
});

export const updateOpportunitySchema = createOpportunitySchema.partial();

export const quickSaveSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Enter a valid http:// or https:// URL.")
    .refine((v) => Boolean(sanitizeExternalUrl(v)), {
      message: "Only http:// and https:// URLs are supported.",
    }),
  title: z.string().trim().max(240).optional().nullable(),
  organization: z.string().trim().max(160).optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  priority: opportunityPriorityEnum.default("normal"),
  bookmark: z.boolean().default(false),
  pin: z.boolean().default(false),
  allow_duplicate: z.boolean().default(false),
});

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  icon: z.string().trim().min(1).max(40).default("Folder"),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default("#4F46E5"),
  parent_category_id: z.string().uuid().optional().nullable(),
});

export const categoryUpdateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).max(80).optional(),
  icon: z.string().trim().min(1).max(40).optional(),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  sort_order: z.number().int().min(0).optional(),
  is_archived: z.boolean().optional(),
  parent_category_id: z.string().uuid().optional().nullable(),
});

export const tagCreateSchema = z.object({
  name: z.string().trim().min(1).max(50),
  color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default("#4F46E5"),
});

export const customFieldDefSchema = z.object({
  label: z.string().trim().min(1).max(80),
  field_type: z.enum([
    "text",
    "number",
    "date",
    "checkbox",
    "single_select",
    "multi_select",
    "url",
    "notes",
  ]),
  category_id: z.string().uuid().optional().nullable(),
  options: z.array(z.string().trim().max(60)).default([]),
});

export const bookmarkUpsertSchema = z.object({
  is_pinned: z.boolean().optional(),
  pin_order: z.number().int().min(0).optional(),
  importance_reason: z.string().trim().max(500).optional().nullable(),
});

export const noteSchema = z.object({
  title: z.string().trim().max(160).optional().nullable(),
  content: z.string().trim().min(1, "Note cannot be empty.").max(8000),
  note_category: z.string().trim().max(60).default("general"),
});

export const applicationUpdateSchema = z.object({
  application_date: optionalDateSchema,
  status: z.string().trim().max(60).default("preparing"),
  reference_number: z.string().trim().max(120).optional().nullable(),
  resume_version: z.string().trim().max(120).optional().nullable(),
  application_notes: z.string().trim().max(4000).optional().nullable(),
  assessment_info: z.string().trim().max(2000).optional().nullable(),
  interview_info: z.string().trim().max(2000).optional().nullable(),
  result_text: z.string().trim().max(500).optional().nullable(),
  follow_up_date: optionalDateSchema,
  timeline_entry: z
    .object({
      date: z.string().trim().max(40),
      event: z.string().trim().min(1).max(200),
      note: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const bulkOpportunitySchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
  action: z.enum([
    "change_category",
    "change_priority",
    "change_status",
    "add_tags",
    "bookmark",
    "remove_bookmark",
    "archive",
    "restore",
    "delete",
  ]),
  category_id: z.string().uuid().optional(),
  priority: opportunityPriorityEnum.optional(),
  application_status: applicationStatusEnum.optional(),
  tag_ids: z.array(z.string().uuid()).optional(),
});

export const mergeOpportunitySchema = z.object({
  targetId: z.string().uuid(),
  sourceId: z.string().uuid(),
});

export const dashboardPreferencesSchema = z.object({
  layout_density: z.enum(["compact", "comfortable"]).optional(),
  widget_order: z.array(z.string().trim().max(60)).optional(),
  hidden_widgets: z.array(z.string().trim().max(60)).optional(),
  opportunity_table_prefs: z
    .object({
      pageSize: z.number().int().min(10).max(100).optional(),
      hiddenColumns: z.array(z.string().trim().max(60)).optional(),
    })
    .optional(),
  important_view_pref: z.enum(["card", "table", "list"]).optional(),
  saved_filter_presets: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        name: z.string().trim().min(1).max(80),
        filters: z.record(z.string(), z.unknown()),
      })
    )
    .optional(),
});

export type CreateOpportunityInput = z.infer<typeof createOpportunitySchema>;
export type UpdateOpportunityInput = z.infer<typeof updateOpportunitySchema>;
export type QuickSaveInput = z.infer<typeof quickSaveSchema>;
export type BulkOpportunityInput = z.infer<typeof bulkOpportunitySchema>;
export type DashboardPreferencesInput = z.infer<typeof dashboardPreferencesSchema>;
