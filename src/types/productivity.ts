import type { OpportunityPriority } from "@/types/opportunities";

export type CalendarViewType =
  | "timeGridDay"
  | "timeGridWeek"
  | "dayGridMonth"
  | "multiMonthYear"
  | "listWeek"
  | "timeline";

export type CalendarEventKind =
  | "personal"
  | "meeting"
  | "opportunity_deadline"
  | "registration_open"
  | "assessment"
  | "interview"
  | "hackathon_event"
  | "competition"
  | "tech_event"
  | "certification_exam"
  | "voucher_expiry"
  | "university_exam"
  | "learning_session"
  | "dsa_practice"
  | "revision_session"
  | "project_milestone"
  | "task_block";

export type CalendarDatePrecision = "date" | "all_day" | "datetime";

export interface CalendarCategory {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  is_visible: boolean;
  is_system: boolean;
}

export interface CalendarPreferences {
  user_id: string;
  default_view: CalendarViewType;
  timezone: string;
  auto_sync_opportunities: boolean;
  sidebar_collapsed: boolean;
  week_starts_on: number;
}

export interface CalendarEventRecord {
  id: string;
  user_id: string;
  category_id: string | null;
  opportunity_id: string | null;
  opportunity_event_id: string | null;
  task_id: string | null;
  title: string;
  description: string | null;
  event_kind: CalendarEventKind;
  date_precision: CalendarDatePrecision;
  start_date: string | null;
  end_date: string | null;
  start_at: string | null;
  end_at: string | null;
  timezone: string;
  location: string | null;
  meeting_link: string | null;
  priority: OpportunityPriority;
  is_source_controlled: boolean;
  source_key: string | null;
  rrule: string | null;
  recurrence_end_date: string | null;
  custom_tags: string[];
  notes: string | null;
  created_at: string;
  updated_at: string;
  category?: CalendarCategory | null;
  is_recurring_instance?: boolean;
  occurrence_date?: string;
}

export interface CalendarIntegrationRecord {
  id: string;
  user_id: string;
  provider: string;
  status: "disconnected" | "connected" | "error";
  target_calendar_id: string | null;
  target_calendar_name: string | null;
  sync_enabled: boolean;
  sync_direction: string;
  last_sync_at: string | null;
  last_error: string | null;
}

export interface ScheduleConflict {
  id: string;
  eventA: { id: string; title: string; start: string; end: string };
  eventB: { id: string; title: string; start: string; end: string };
  severity: "overlap" | "task_collision";
  suggestedSlots: Array<{ start: string; end: string; label: string }>;
}

export type NotificationChannel =
  | "in_app"
  | "email"
  | "web_push"
  | "telegram"
  | "google_calendar";

export type ReminderEntityType =
  | "opportunity"
  | "calendar_event"
  | "task"
  | "personal"
  | "custom";

export type ReminderStatus =
  | "active"
  | "snoozed"
  | "acknowledged"
  | "cancelled"
  | "disabled";

export interface ReminderRecord {
  id: string;
  user_id: string;
  entity_type: ReminderEntityType;
  entity_id: string | null;
  title: string;
  description: string | null;
  category: string;
  priority: OpportunityPriority;
  target_date: string | null;
  target_at: string | null;
  target_precision: "date" | "datetime";
  timezone: string;
  offsets_minutes: number[];
  channels: NotificationChannel[];
  rrule: string | null;
  status: ReminderStatus;
  snoozed_until: string | null;
  quiet_hours_override: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  jobs?: NotificationJobRecord[];
}

export interface ReminderTemplateRecord {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  category: string;
  offsets_minutes: number[];
  is_system: boolean;
}

export interface NotificationJobRecord {
  id: string;
  user_id: string;
  reminder_id: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  channel: NotificationChannel;
  scheduled_for: string;
  status: "queued" | "claimed" | "delivered" | "failed" | "cancelled";
  attempts: number;
  max_attempts: number;
  last_attempt_at: string | null;
  next_retry_at: string | null;
  error_detail: string | null;
  provider_message_id: string | null;
  idempotency_key: string;
  created_at: string;
}

export interface InAppNotificationRecord {
  id: string;
  user_id: string;
  reminder_id: string | null;
  job_id: string | null;
  title: string;
  body: string | null;
  priority: OpportunityPriority;
  category: string;
  entity_type: string | null;
  entity_id: string | null;
  is_read: boolean;
  is_dismissed: boolean;
  snoozed_until: string | null;
  created_at: string;
}

export interface ExtendedNotificationPreferences {
  user_id: string;
  email_enabled: boolean;
  in_app_enabled: boolean;
  web_push_enabled: boolean;
  telegram_enabled: boolean;
  google_calendar_reminders_enabled: boolean;
  daily_briefing_time: string;
  preferred_timezone: string;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  date_only_reminder_time: string;
  critical_bypass_quiet_hours: boolean;
  weekend_behavior: "normal" | "quiet" | "critical_only";
  notification_frequency: "realtime" | "hourly_digest" | "daily_digest";
  sound_enabled: boolean;
  digest_enabled: boolean;
  learning_reminders_enabled: boolean;
  pending_task_reminder_times: string[];
}

export type TaskStatus =
  | "pending"
  | "in_progress"
  | "on_hold"
  | "completed"
  | "cancelled";

export interface TaskCategoryRecord {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  is_system: boolean;
}

export interface TaskSubtaskRecord {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
}

export interface TaskChecklistRecord {
  id: string;
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  category_id: string | null;
  opportunity_id: string | null;
  project_id: string | null;
  learning_goal_id: string | null;
  title: string;
  description: string | null;
  priority: OpportunityPriority;
  status: TaskStatus;
  is_my_day: boolean;
  my_day_order: number;
  is_urgent: boolean;
  is_important: boolean;
  start_date: string | null;
  due_date: string | null;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  timezone: string;
  estimated_minutes: number | null;
  actual_minutes: number;
  tags: string[];
  notes: string | null;
  rrule: string | null;
  recurrence_end_date: string | null;
  auto_complete_from_subtasks: boolean;
  is_archived: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  category?: TaskCategoryRecord | null;
  subtasks?: TaskSubtaskRecord[];
  checklists?: TaskChecklistRecord[];
  depends_on_ids?: string[];
  blocked_by_count?: number;
  is_overdue?: boolean;
}

export interface TaskTemplateRecord {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  description: string | null;
  default_priority: OpportunityPriority;
  estimated_minutes: number | null;
  checklist_items: string[];
  is_system: boolean;
}

export interface DailyTargetRecord {
  id: string;
  user_id: string;
  target_date: string;
  title: string;
  target_type: "numeric" | "checkbox" | "time" | "practice" | "custom";
  target_value: number;
  completed_value: number;
  unit_label: string;
  linked_task_id: string | null;
}

export interface FocusSessionRecord {
  id: string;
  user_id: string;
  task_id: string | null;
  category_name: string | null;
  session_kind: "focus" | "short_break" | "long_break" | "custom";
  planned_minutes: number;
  accumulated_seconds: number;
  started_at: string;
  last_resumed_at: string | null;
  ended_at: string | null;
  status: "running" | "paused" | "completed" | "stopped";
  notes: string | null;
}
