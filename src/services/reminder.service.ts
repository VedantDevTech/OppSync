import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_REMINDER_TEMPLATES,
  PRIORITY_DEFAULT_OFFSETS,
} from "@/lib/constants/productivity";
import type { OpportunityPriority } from "@/types/opportunities";
import type {
  ExtendedNotificationPreferences,
  InAppNotificationRecord,
  NotificationChannel,
  NotificationJobRecord,
  ReminderEntityType,
  ReminderRecord,
  ReminderTemplateRecord,
} from "@/types/productivity";

export class ReminderServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface ChannelReadiness {
  channel: NotificationChannel;
  label: string;
  configured: boolean;
  reason: string;
}

export function getChannelReadiness(): ChannelReadiness[] {
  return [
    {
      channel: "in_app",
      label: "In-App Notification Center",
      configured: true,
      reason: "Active — backed by OppSync PostgreSQL notification queue.",
    },
    {
      channel: "email",
      label: "Email Alerts & Digest",
      configured: Boolean(process.env.RESEND_API_KEY || process.env.SMTP_HOST),
      reason:
        process.env.RESEND_API_KEY || process.env.SMTP_HOST
          ? "SMTP / Resend API configured."
          : "Pending setup — configure RESEND_API_KEY or SMTP credentials.",
    },
    {
      channel: "web_push",
      label: "Browser Web Push",
      configured: Boolean(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
      ),
      reason:
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
          ? "VAPID push keys configured."
          : "Pending setup — configure VAPID keys to enable push subscriptions.",
    },
    {
      channel: "telegram",
      label: "Telegram Bot Alerts",
      configured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      reason: process.env.TELEGRAM_BOT_TOKEN
        ? "Telegram bot token configured."
        : "Pending setup — configure TELEGRAM_BOT_TOKEN and link chat ID.",
    },
    {
      channel: "google_calendar",
      label: "Google Calendar Sync",
      configured: Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
      reason:
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
          ? "Google OAuth configured."
          : "Pending OAuth setup — export via ICS is active immediately.",
    },
  ];
}

export async function getOrCreateExtendedNotificationPrefs(
  supabase: SupabaseClient,
  userId: string
): Promise<ExtendedNotificationPreferences> {
  const { data } = await supabase
    .from("notification_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) {
    return {
      user_id: userId,
      email_enabled: Boolean(data.email_enabled ?? true),
      in_app_enabled: Boolean(data.in_app_enabled ?? true),
      web_push_enabled: Boolean(data.web_push_enabled ?? false),
      telegram_enabled: Boolean(data.telegram_enabled ?? false),
      google_calendar_reminders_enabled: Boolean(
        data.google_calendar_reminders_enabled ?? false
      ),
      daily_briefing_time: (data.daily_briefing_time as string) ?? "08:00",
      preferred_timezone: (data.preferred_timezone as string) ?? "UTC",
      quiet_hours_start: (data.quiet_hours_start as string | null) ?? null,
      quiet_hours_end: (data.quiet_hours_end as string | null) ?? null,
      date_only_reminder_time:
        (data.date_only_reminder_time as string) ?? "09:00",
      critical_bypass_quiet_hours: Boolean(
        data.critical_bypass_quiet_hours ?? false
      ),
      weekend_behavior:
        (data.weekend_behavior as "normal" | "quiet" | "critical_only") ??
        "normal",
      notification_frequency:
        (data.notification_frequency as
          | "realtime"
          | "hourly_digest"
          | "daily_digest") ?? "realtime",
      sound_enabled: Boolean(data.sound_enabled ?? true),
      digest_enabled: Boolean(data.digest_enabled ?? true),
      learning_reminders_enabled: Boolean(
        data.learning_reminders_enabled ?? true
      ),
      pending_task_reminder_times: Array.isArray(data.pending_task_reminder_times)
        ? (data.pending_task_reminder_times as string[])
        : ["08:00", "14:00", "19:00", "21:30"],
    };
  }

  const { data: inserted } = await supabase
    .from("notification_preferences")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("*")
    .single();

  return {
    user_id: userId,
    email_enabled: Boolean(inserted?.email_enabled ?? true),
    in_app_enabled: Boolean(inserted?.in_app_enabled ?? true),
    web_push_enabled: false,
    telegram_enabled: false,
    google_calendar_reminders_enabled: false,
    daily_briefing_time: "08:00",
    preferred_timezone: "UTC",
    quiet_hours_start: null,
    quiet_hours_end: null,
    date_only_reminder_time: "09:00",
    critical_bypass_quiet_hours: false,
    weekend_behavior: "normal",
    notification_frequency: "realtime",
    sound_enabled: true,
    digest_enabled: true,
    learning_reminders_enabled: true,
    pending_task_reminder_times: ["08:00", "14:00", "19:00", "21:30"],
  };
}

export async function ensureReminderTemplatesInitialized(
  supabase: SupabaseClient,
  userId: string
): Promise<ReminderTemplateRecord[]> {
  const { data: existing } = await supabase
    .from("reminder_templates")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (existing && existing.length > 0) {
    return existing as ReminderTemplateRecord[];
  }

  const rows = DEFAULT_REMINDER_TEMPLATES.map((t) => ({
    user_id: userId,
    slug: t.slug,
    name: t.name,
    category: t.category,
    offsets_minutes: [...t.offsets_minutes],
    is_system: true,
  }));

  const { data: seeded } = await supabase
    .from("reminder_templates")
    .upsert(rows, { onConflict: "user_id,slug" })
    .select("*")
    .order("name", { ascending: true });

  return (seeded ?? []) as ReminderTemplateRecord[];
}

export function computeBaseTargetDate(params: {
  targetPrecision: "date" | "datetime";
  targetAt: string | null;
  targetDate: string | null;
  dateOnlyReminderTime?: string;
}): Date | null {
  if (params.targetPrecision === "datetime" && params.targetAt) {
    const d = new Date(params.targetAt);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (params.targetDate) {
    const hhmm = (params.dateOnlyReminderTime ?? "09:00").slice(0, 5);
    const d = new Date(`${params.targetDate}T${hhmm}:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function applyQuietHoursAdjustment(
  fireAt: Date,
  prefs: ExtendedNotificationPreferences,
  priority: OpportunityPriority,
  quietHoursOverride: boolean
): Date {
  if (
    quietHoursOverride ||
    (priority === "critical" && prefs.critical_bypass_quiet_hours)
  ) {
    return fireAt;
  }

  // Weekend suppression
  const day = fireAt.getUTCDay();
  const isWeekend = day === 0 || day === 6;
  if (isWeekend) {
    if (
      prefs.weekend_behavior === "quiet" ||
      (prefs.weekend_behavior === "critical_only" && priority !== "critical")
    ) {
      const monday = new Date(fireAt);
      const addDays = day === 6 ? 2 : 1;
      monday.setUTCDate(monday.getUTCDate() + addDays);
      const [h, m] = prefs.daily_briefing_time.split(":").map(Number);
      monday.setUTCHours(h || 8, m || 0, 0, 0);
      return monday;
    }
  }

  // Daily quiet hours window (e.g. 22:00 to 07:00)
  if (prefs.quiet_hours_start && prefs.quiet_hours_end) {
    const [sh, sm] = prefs.quiet_hours_start.split(":").map(Number);
    const [eh, em] = prefs.quiet_hours_end.split(":").map(Number);
    if (
      sh !== undefined &&
      eh !== undefined &&
      !Number.isNaN(sh) &&
      !Number.isNaN(eh)
    ) {
      const startMins = sh * 60 + (sm || 0);
      const endMins = eh * 60 + (em || 0);
      const curMins = fireAt.getUTCHours() * 60 + fireAt.getUTCMinutes();

      const inQuiet =
        startMins > endMins
          ? curMins >= startMins || curMins < endMins
          : curMins >= startMins && curMins < endMins;

      if (inQuiet) {
        const adjusted = new Date(fireAt);
        if (startMins > endMins && curMins >= startMins) {
          adjusted.setUTCDate(adjusted.getUTCDate() + 1);
        }
        adjusted.setUTCHours(eh, em || 0, 0, 0);
        return adjusted;
      }
    }
  }

  return fireAt;
}

export async function scheduleNotificationJobsForReminder(
  supabase: SupabaseClient,
  userId: string,
  reminder: ReminderRecord
): Promise<NotificationJobRecord[]> {
  // Cancel stale queued jobs for this reminder before rebuilding
  await supabase
    .from("notification_jobs")
    .update({ status: "cancelled" })
    .eq("reminder_id", reminder.id)
    .eq("user_id", userId)
    .eq("status", "queued");

  if (reminder.status === "disabled" || reminder.status === "cancelled") {
    return [];
  }

  const prefs = await getOrCreateExtendedNotificationPrefs(supabase, userId);

  if (reminder.status === "snoozed" && reminder.snoozed_until) {
    const snoozeKey = `${reminder.id}:snooze:${reminder.snoozed_until}`;
    const channels = reminder.channels.length > 0 ? reminder.channels : ["in_app"];
    const rows = channels.map((channel) => ({
      user_id: userId,
      reminder_id: reminder.id,
      related_entity_type: reminder.entity_type,
      related_entity_id: reminder.entity_id,
      channel,
      scheduled_for: reminder.snoozed_until!,
      status: "queued",
      idempotency_key: `${snoozeKey}:${channel}`,
    }));

    const { data } = await supabase
      .from("notification_jobs")
      .upsert(rows, { onConflict: "idempotency_key" })
      .select("*");
    return (data ?? []) as NotificationJobRecord[];
  }

  const baseTarget = computeBaseTargetDate({
    targetPrecision: reminder.target_precision,
    targetAt: reminder.target_at,
    targetDate: reminder.target_date,
    dateOnlyReminderTime: prefs.date_only_reminder_time,
  });

  if (!baseTarget) return [];

  const offsets =
    reminder.offsets_minutes.length > 0
      ? reminder.offsets_minutes
      : [...PRIORITY_DEFAULT_OFFSETS[reminder.priority]];
  const channels = reminder.channels.length > 0 ? reminder.channels : ["in_app"];

  const jobRows: Array<Record<string, unknown>> = [];
  for (const offsetMins of offsets) {
    const rawFire = new Date(baseTarget.getTime() - offsetMins * 60_000);
    const adjustedFire = applyQuietHoursAdjustment(
      rawFire,
      prefs,
      reminder.priority,
      reminder.quiet_hours_override
    );
    const iso = adjustedFire.toISOString();

    for (const channel of channels) {
      jobRows.push({
        user_id: userId,
        reminder_id: reminder.id,
        related_entity_type: reminder.entity_type,
        related_entity_id: reminder.entity_id,
        channel,
        scheduled_for: iso,
        status: "queued",
        idempotency_key: `${reminder.id}:${channel}:${offsetMins}:${baseTarget.toISOString()}`,
      });
    }
  }

  if (jobRows.length === 0) return [];

  const { data } = await supabase
    .from("notification_jobs")
    .upsert(jobRows, { onConflict: "idempotency_key" })
    .select("*")
    .order("scheduled_for", { ascending: true });

  return (data ?? []) as NotificationJobRecord[];
}

export async function listRemindersBundle(
  supabase: SupabaseClient,
  userId: string,
  filters: {
    status?: string;
    priority?: string;
    category?: string;
    entityType?: string;
    search?: string;
  } = {}
): Promise<{
  reminders: ReminderRecord[];
  templates: ReminderTemplateRecord[];
  preferences: ExtendedNotificationPreferences;
  channelReadiness: ChannelReadiness[];
  counts: {
    active: number;
    snoozed: number;
    acknowledged: number;
    critical: number;
    dueToday: number;
  };
}> {
  const [templates, preferences] = await Promise.all([
    ensureReminderTemplatesInitialized(supabase, userId),
    getOrCreateExtendedNotificationPrefs(supabase, userId),
  ]);

  const { data: reminderRows } = await supabase
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .order("target_at", { ascending: true, nullsFirst: false })
    .order("target_date", { ascending: true, nullsFirst: false });

  const allReminders = (reminderRows ?? []) as ReminderRecord[];
  const reminderIds = allReminders.map((r) => r.id);

  const jobsByReminder = new Map<string, NotificationJobRecord[]>();
  if (reminderIds.length > 0) {
    const { data: jobRows } = await supabase
      .from("notification_jobs")
      .select("*")
      .in("reminder_id", reminderIds)
      .order("scheduled_for", { ascending: true });

    for (const j of (jobRows ?? []) as NotificationJobRecord[]) {
      const list = jobsByReminder.get(j.reminder_id) ?? [];
      list.push(j);
      jobsByReminder.set(j.reminder_id, list);
    }
  }

  const enriched = allReminders.map((r) => ({
    ...r,
    jobs: jobsByReminder.get(r.id) ?? [],
  }));

  const todayIso = new Date().toISOString().slice(0, 10);
  const counts = {
    active: enriched.filter((r) => r.status === "active").length,
    snoozed: enriched.filter((r) => r.status === "snoozed").length,
    acknowledged: enriched.filter((r) => r.status === "acknowledged").length,
    critical: enriched.filter(
      (r) => r.priority === "critical" && r.status === "active"
    ).length,
    dueToday: enriched.filter(
      (r) =>
        r.status === "active" &&
        ((r.target_date && r.target_date === todayIso) ||
          (r.target_at && r.target_at.slice(0, 10) === todayIso))
    ).length,
  };

  const filtered = enriched.filter((r) => {
    if (filters.status && r.status !== filters.status) return false;
    if (filters.priority && r.priority !== filters.priority) return false;
    if (filters.category && r.category !== filters.category) return false;
    if (filters.entityType && r.entity_type !== filters.entityType) return false;
    if (filters.search) {
      const q = filters.search.toLowerCase();
      const hay = `${r.title} ${r.description ?? ""} ${r.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    reminders: filtered,
    templates,
    preferences,
    channelReadiness: getChannelReadiness(),
    counts,
  };
}

export async function createReminder(
  supabase: SupabaseClient,
  userId: string,
  input: {
    entityType?: ReminderEntityType;
    entityId?: string | null;
    title: string;
    description?: string | null;
    category?: string;
    priority?: OpportunityPriority;
    targetDate?: string | null;
    targetAt?: string | null;
    targetPrecision?: "date" | "datetime";
    timezone?: string;
    offsetsMinutes?: number[];
    channels?: NotificationChannel[];
    rrule?: string | null;
    quietHoursOverride?: boolean;
    notes?: string | null;
  }
): Promise<ReminderRecord> {
  const priority = input.priority ?? "normal";
  const precision =
    input.targetPrecision ?? (input.targetAt ? "datetime" : "date");

  const { data, error } = await supabase
    .from("reminders")
    .insert({
      user_id: userId,
      entity_type: input.entityType ?? "personal",
      entity_id: input.entityId ?? null,
      title: input.title,
      description: input.description ?? null,
      category: input.category ?? "General",
      priority,
      target_date:
        precision === "date"
          ? input.targetDate ?? null
          : input.targetAt
          ? input.targetAt.slice(0, 10)
          : input.targetDate ?? null,
      target_at: precision === "datetime" ? input.targetAt ?? null : null,
      target_precision: precision,
      timezone: input.timezone ?? "UTC",
      offsets_minutes:
        input.offsetsMinutes && input.offsetsMinutes.length > 0
          ? input.offsetsMinutes
          : [...PRIORITY_DEFAULT_OFFSETS[priority]],
      channels:
        input.channels && input.channels.length > 0
          ? input.channels
          : ["in_app"],
      rrule: input.rrule ?? null,
      status: "active",
      quiet_hours_override: input.quietHoursOverride ?? false,
      notes: input.notes ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new ReminderServiceError(
      error?.message ?? "Failed to create reminder.",
      500
    );
  }

  const reminder = data as ReminderRecord;
  const jobs = await scheduleNotificationJobsForReminder(
    supabase,
    userId,
    reminder
  );
  return { ...reminder, jobs };
}

export async function updateReminder(
  supabase: SupabaseClient,
  userId: string,
  id: string,
  input: {
    title?: string;
    description?: string | null;
    category?: string;
    priority?: OpportunityPriority;
    targetDate?: string | null;
    targetAt?: string | null;
    targetPrecision?: "date" | "datetime";
    offsetsMinutes?: number[];
    channels?: NotificationChannel[];
    status?: ReminderRecord["status"];
    snoozedUntil?: string | null;
    quietHoursOverride?: boolean;
    notes?: string | null;
    action?: "snooze" | "acknowledge" | "disable" | "enable" | "duplicate";
    snoozeMinutes?: number;
  }
): Promise<ReminderRecord> {
  const { data: existingRow, error: fetchErr } = await supabase
    .from("reminders")
    .select("*")
    .eq("id", id)
    .eq("user_id", userId)
    .single();

  if (fetchErr || !existingRow) {
    throw new ReminderServiceError("Reminder not found.", 404);
  }
  const existing = existingRow as ReminderRecord;

  if (input.action === "duplicate") {
    return createReminder(supabase, userId, {
      entityType: existing.entity_type,
      entityId: existing.entity_id,
      title: `${existing.title} (Copy)`,
      description: existing.description,
      category: existing.category,
      priority: existing.priority,
      targetDate: existing.target_date,
      targetAt: existing.target_at,
      targetPrecision: existing.target_precision,
      timezone: existing.timezone,
      offsetsMinutes: existing.offsets_minutes,
      channels: existing.channels,
      rrule: existing.rrule,
      quietHoursOverride: existing.quiet_hours_override,
      notes: existing.notes,
    });
  }

  const patch: Record<string, unknown> = {};
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.category !== undefined) patch.category = input.category;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.targetPrecision !== undefined) patch.target_precision = input.targetPrecision;
  if (input.targetDate !== undefined) patch.target_date = input.targetDate;
  if (input.targetAt !== undefined) patch.target_at = input.targetAt;
  if (input.offsetsMinutes !== undefined) patch.offsets_minutes = input.offsetsMinutes;
  if (input.channels !== undefined) patch.channels = input.channels;
  if (input.quietHoursOverride !== undefined)
    patch.quiet_hours_override = input.quietHoursOverride;
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.status !== undefined) patch.status = input.status;
  if (input.snoozedUntil !== undefined) patch.snoozed_until = input.snoozedUntil;

  if (input.action === "snooze") {
    const mins = input.snoozeMinutes ?? 30;
    patch.status = "snoozed";
    patch.snoozed_until = new Date(Date.now() + mins * 60_000).toISOString();
  } else if (input.action === "acknowledge") {
    patch.status = "acknowledged";
    patch.snoozed_until = null;
  } else if (input.action === "disable") {
    patch.status = "disabled";
  } else if (input.action === "enable") {
    patch.status = "active";
    patch.snoozed_until = null;
  }

  const { data: updated, error: updErr } = await supabase
    .from("reminders")
    .update(patch)
    .eq("id", id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updErr || !updated) {
    throw new ReminderServiceError(
      updErr?.message ?? "Failed to update reminder.",
      500
    );
  }

  const reminder = updated as ReminderRecord;
  const jobs = await scheduleNotificationJobsForReminder(
    supabase,
    userId,
    reminder
  );
  return { ...reminder, jobs };
}

export async function recalculateRemindersForDeadlineChange(
  supabase: SupabaseClient,
  userId: string,
  entityType: ReminderEntityType,
  entityId: string,
  nextTarget: {
    targetPrecision: "date" | "datetime";
    targetDate: string | null;
    targetAt: string | null;
  }
): Promise<number> {
  const { data: linked } = await supabase
    .from("reminders")
    .select("*")
    .eq("user_id", userId)
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .in("status", ["active", "snoozed"]);

  let updatedCount = 0;
  for (const r of (linked ?? []) as ReminderRecord[]) {
    const { data: updated } = await supabase
      .from("reminders")
      .update({
        target_precision: nextTarget.targetPrecision,
        target_date: nextTarget.targetDate,
        target_at: nextTarget.targetAt,
        status: "active",
        snoozed_until: null,
      })
      .eq("id", r.id)
      .eq("user_id", userId)
      .select("*")
      .single();

    if (updated) {
      await scheduleNotificationJobsForReminder(
        supabase,
        userId,
        updated as ReminderRecord
      );
      updatedCount += 1;
    }
  }
  return updatedCount;
}

export async function dispatchDueInAppNotificationsForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<{ delivered: number; skippedExternal: number }> {
  const nowIso = new Date().toISOString();
  const { data: dueJobs } = await supabase
    .from("notification_jobs")
    .select("*, reminders(title, description, priority, category, entity_type, entity_id)")
    .eq("user_id", userId)
    .eq("status", "queued")
    .lte("scheduled_for", nowIso)
    .limit(50);

  let delivered = 0;
  let skippedExternal = 0;
  const readiness = new Map(getChannelReadiness().map((c) => [c.channel, c]));

  for (const job of dueJobs ?? []) {
    const channel = job.channel as NotificationChannel;
    const rem = job.reminders as
      | {
          title?: string;
          description?: string | null;
          priority?: OpportunityPriority;
          category?: string;
          entity_type?: string | null;
          entity_id?: string | null;
        }
      | null;

    if (channel === "in_app") {
      // Idempotent insert based on job_id check
      const { data: existingNotif } = await supabase
        .from("in_app_notifications")
        .select("id")
        .eq("job_id", job.id)
        .maybeSingle();

      if (!existingNotif) {
        await supabase.from("in_app_notifications").insert({
          user_id: userId,
          reminder_id: job.reminder_id,
          job_id: job.id,
          title: rem?.title ?? "Upcoming Reminder",
          body: rem?.description ?? null,
          priority: rem?.priority ?? "normal",
          category: rem?.category ?? "General",
          entity_type: rem?.entity_type ?? job.related_entity_type,
          entity_id: rem?.entity_id ?? job.related_entity_id,
        });
      }

      await supabase
        .from("notification_jobs")
        .update({
          status: "delivered",
          attempts: (job.attempts as number) + 1,
          last_attempt_at: nowIso,
        })
        .eq("id", job.id);

      await supabase.from("notification_logs").insert({
        user_id: userId,
        job_id: job.id,
        reminder_id: job.reminder_id,
        channel: "in_app",
        status: "delivered",
        detail: "Delivered to OppSync In-App Notification Center.",
      });

      delivered += 1;
    } else {
      const chStatus = readiness.get(channel);
      if (!chStatus?.configured) {
        await supabase
          .from("notification_jobs")
          .update({
            status: "failed",
            attempts: (job.attempts as number) + 1,
            last_attempt_at: nowIso,
            error_detail: chStatus?.reason ?? "External provider not configured.",
          })
          .eq("id", job.id);

        await supabase.from("notification_logs").insert({
          user_id: userId,
          job_id: job.id,
          reminder_id: job.reminder_id,
          channel,
          status: "failed",
          detail: chStatus?.reason ?? "Provider credentials missing.",
        });
        skippedExternal += 1;
      }
    }
  }

  return { delivered, skippedExternal };
}

export async function listInAppNotifications(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  notifications: InAppNotificationRecord[];
  unreadCount: number;
}> {
  // Process any newly due in-app reminders lazily when the user opens workspace/bell
  await dispatchDueInAppNotificationsForUser(supabase, userId);

  const { data } = await supabase
    .from("in_app_notifications")
    .select("*")
    .eq("user_id", userId)
    .eq("is_dismissed", false)
    .order("created_at", { ascending: false })
    .limit(50);

  const now = new Date();
  const notifications = ((data ?? []) as InAppNotificationRecord[]).filter(
    (n) => !n.snoozed_until || new Date(n.snoozed_until) <= now
  );

  return {
    notifications,
    unreadCount: notifications.filter((n) => !n.is_read).length,
  };
}
