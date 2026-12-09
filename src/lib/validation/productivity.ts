import { z } from "zod";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { opportunityPriorityEnum } from "@/lib/validation/opportunities";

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

const optionalTimeSchema = z
  .string()
  .trim()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM format.")
  .optional()
  .nullable()
  .or(z.literal("").transform(() => null));

// ---------------------------------------------------------------------------
// Calendar schemas
// ---------------------------------------------------------------------------

export const calendarViewEnum = z.enum([
  "timeGridDay",
  "timeGridWeek",
  "dayGridMonth",
  "multiMonthYear",
  "listWeek",
  "timeline",
]);

export const calendarEventKindEnum = z.enum([
  "personal",
  "meeting",
  "opportunity_deadline",
  "registration_open",
  "assessment",
  "interview",
  "hackathon_event",
  "competition",
  "tech_event",
  "certification_exam",
  "voucher_expiry",
  "university_exam",
  "learning_session",
  "dsa_practice",
  "revision_session",
  "project_milestone",
  "task_block",
]);

export const calendarDatePrecisionEnum = z.enum(["date", "all_day", "datetime"]);

export const createCalendarEventSchema = z.object({
  categoryId: z.string().uuid().optional().nullable(),
  opportunityId: z.string().uuid().optional().nullable(),
  taskId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, "Event title is required.").max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  eventKind: calendarEventKindEnum.default("personal"),
  datePrecision: calendarDatePrecisionEnum.default("datetime"),
  startDate: optionalDateSchema,
  endDate: optionalDateSchema,
  startAt: z.string().datetime({ offset: true }).optional().nullable(),
  endAt: z.string().datetime({ offset: true }).optional().nullable(),
  timezone: z.string().trim().max(80).default("UTC"),
  location: z.string().trim().max(200).optional().nullable(),
  meetingLink: optionalUrlSchema,
  priority: opportunityPriorityEnum.default("normal"),
  rrule: z.string().trim().max(500).optional().nullable(),
  recurrenceEndDate: optionalDateSchema,
  customTags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  notes: z.string().trim().max(3000).optional().nullable(),
  reminderOffsets: z.array(z.number().int().min(-1440).max(86400)).max(10).optional().default([]),
});

export const updateCalendarEventSchema = createCalendarEventSchema.partial().extend({
  occurrenceDate: optionalDateSchema,
  recurrenceScope: z.enum(["single", "series"]).optional().default("series"),
});

export const calendarPreferencesSchema = z.object({
  defaultView: calendarViewEnum.optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  autoSyncOpportunities: z.boolean().optional(),
  sidebarCollapsed: z.boolean().optional(),
  weekStartsOn: z.number().int().min(0).max(6).optional(),
});

export const updateCalendarCategorySchema = z.object({
  id: z.string().uuid(),
  isVisible: z.boolean().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

export const createCalendarCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#4F46E5"),
  icon: z.string().trim().min(1).max(40).default("Calendar"),
});

export const importIcsSchema = z.object({
  icsContent: z.string().min(10, "ICS content is required.").max(1_000_000),
  categoryId: z.string().uuid().optional().nullable(),
});

// ---------------------------------------------------------------------------
// Reminder & Notification schemas
// ---------------------------------------------------------------------------

export const notificationChannelEnum = z.enum([
  "in_app",
  "email",
  "web_push",
  "telegram",
  "google_calendar",
]);

export const reminderEntityTypeEnum = z.enum([
  "opportunity",
  "calendar_event",
  "task",
  "personal",
  "custom",
]);

export const reminderStatusEnum = z.enum([
  "active",
  "snoozed",
  "acknowledged",
  "cancelled",
  "disabled",
]);

export const createReminderSchema = z.object({
  entityType: reminderEntityTypeEnum.default("personal"),
  entityId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, "Reminder title is required.").max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  category: z.string().trim().min(1).max(60).default("general"),
  priority: opportunityPriorityEnum.default("normal"),
  targetDate: optionalDateSchema,
  targetAt: z.string().datetime({ offset: true }).optional().nullable(),
  targetPrecision: z.enum(["date", "datetime"]).default("date"),
  timezone: z.string().trim().max(80).default("UTC"),
  offsetsMinutes: z
    .array(z.number().int().min(-1440).max(86400))
    .min(1, "Select at least one reminder offset.")
    .max(12),
  channels: z
    .array(notificationChannelEnum)
    .min(1, "Select at least one channel.")
    .default(["in_app"]),
  rrule: z.string().trim().max(500).optional().nullable(),
  quietHoursOverride: z.boolean().default(false),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const updateReminderSchema = createReminderSchema.partial().extend({
  status: reminderStatusEnum.optional(),
  snoozedUntil: z.string().datetime({ offset: true }).optional().nullable(),
  action: z
    .enum(["snooze", "acknowledge", "disable", "enable", "duplicate"])
    .optional(),
  snoozeMinutes: z.number().int().min(5).max(10080).optional(),
});

export const createReminderTemplateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().min(1).max(60).default("general"),
  offsetsMinutes: z.array(z.number().int().min(-1440).max(86400)).min(1).max(12),
});

export const extendedNotificationPrefsSchema = z.object({
  emailEnabled: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
  webPushEnabled: z.boolean().optional(),
  telegramEnabled: z.boolean().optional(),
  googleCalendarRemindersEnabled: z.boolean().optional(),
  dailyBriefingTime: optionalTimeSchema,
  preferredTimezone: z.string().trim().min(1).max(80).optional(),
  quietHoursStart: optionalTimeSchema,
  quietHoursEnd: optionalTimeSchema,
  dateOnlyReminderTime: optionalTimeSchema,
  criticalBypassQuietHours: z.boolean().optional(),
  weekendBehavior: z.enum(["normal", "quiet", "critical_only"]).optional(),
  notificationFrequency: z
    .enum(["realtime", "hourly_digest", "daily_digest"])
    .optional(),
  soundEnabled: z.boolean().optional(),
  digestEnabled: z.boolean().optional(),
  learningRemindersEnabled: z.boolean().optional(),
  pendingTaskReminderTimes: z.array(z.string().regex(/^\d{2}:\d{2}$/)).max(5).optional(),
});

export const updateInAppNotificationSchema = z.object({
  id: z.string().uuid().optional(),
  action: z.enum(["mark_read", "mark_all_read", "dismiss", "snooze"]),
  snoozeMinutes: z.number().int().min(5).max(10080).optional(),
});

// ---------------------------------------------------------------------------
// Task, Subtask, Checklist, Dependency, Target & Focus schemas
// ---------------------------------------------------------------------------

export const taskStatusEnum = z.enum([
  "pending",
  "in_progress",
  "on_hold",
  "completed",
  "cancelled",
]);

export const createTaskSchema = z.object({
  categoryId: z.string().uuid().optional().nullable(),
  opportunityId: z.string().uuid().optional().nullable(),
  projectId: z.string().uuid().optional().nullable(),
  learningGoalId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2, "Task title is required.").max(200),
  description: z.string().trim().max(3000).optional().nullable(),
  priority: opportunityPriorityEnum.default("normal"),
  status: taskStatusEnum.default("pending"),
  isMyDay: z.boolean().default(false),
  myDayOrder: z.number().int().min(0).max(10000).default(0),
  isUrgent: z.boolean().default(false),
  isImportant: z.boolean().default(false),
  startDate: optionalDateSchema,
  dueDate: optionalDateSchema,
  scheduledStartAt: z.string().datetime({ offset: true }).optional().nullable(),
  scheduledEndAt: z.string().datetime({ offset: true }).optional().nullable(),
  timezone: z.string().trim().max(80).default("UTC"),
  estimatedMinutes: z.number().int().min(1).max(1440).optional().nullable(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  notes: z.string().trim().max(3000).optional().nullable(),
  rrule: z.string().trim().max(500).optional().nullable(),
  recurrenceEndDate: optionalDateSchema,
  autoCompleteFromSubtasks: z.boolean().default(false),
  subtasks: z.array(z.string().trim().min(1).max(200)).max(30).optional().default([]),
  checklists: z.array(z.string().trim().min(1).max(200)).max(30).optional().default([]),
  syncToCalendar: z.boolean().default(false),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  isArchived: z.boolean().optional(),
  occurrenceDate: optionalDateSchema,
  actualMinutes: z.number().int().min(0).max(10000).optional(),
});

export const taskItemActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("subtask"),
    action: z.enum(["add", "toggle", "delete", "rename"]),
    itemId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    isCompleted: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("checklist"),
    action: z.enum(["add", "toggle", "delete", "rename"]),
    itemId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    isCompleted: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("dependency"),
    action: z.enum(["add", "remove"]),
    dependsOnTaskId: z.string().uuid(),
  }),
]);

export const createDailyTargetSchema = z.object({
  targetDate: optionalDateSchema,
  title: z.string().trim().min(2).max(160),
  targetType: z.enum(["numeric", "checkbox", "time", "practice", "custom"]).default("numeric"),
  targetValue: z.number().int().min(1).max(10000).default(1),
  completedValue: z.number().int().min(0).max(10000).default(0),
  unitLabel: z.string().trim().max(30).default("items"),
  linkedTaskId: z.string().uuid().optional().nullable(),
});

export const updateDailyTargetSchema = z.object({
  id: z.string().uuid(),
  completedValue: z.number().int().min(0).max(10000).optional(),
  targetValue: z.number().int().min(1).max(10000).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  delta: z.number().int().min(-1000).max(1000).optional(),
});

export const focusSessionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    taskId: z.string().uuid().optional().nullable(),
    categoryName: z.string().trim().max(80).optional().nullable(),
    sessionKind: z.enum(["focus", "short_break", "long_break", "custom"]).default("focus"),
    plannedMinutes: z.number().int().min(1).max(180).default(25),
    notes: z.string().trim().max(500).optional().nullable(),
  }),
  z.object({
    action: z.enum(["pause", "resume", "complete", "stop"]),
    sessionId: z.string().uuid(),
  }),
]);

export const recoverMissedTasksSchema = z.object({
  taskIds: z.array(z.string().uuid()).min(1).max(50),
  strategy: z.enum(["move_to_today", "move_to_tomorrow", "add_my_day", "archive"]),
});
