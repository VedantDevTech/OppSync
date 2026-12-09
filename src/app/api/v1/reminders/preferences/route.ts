import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { extendedNotificationPrefsSchema } from "@/lib/validation/productivity";
import {
  getChannelReadiness,
  getOrCreateExtendedNotificationPrefs,
} from "@/services/reminder.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const preferences = await getOrCreateExtendedNotificationPrefs(
    auth.supabase,
    auth.user.id
  );
  return NextResponse.json({
    data: {
      preferences,
      channelReadiness: getChannelReadiness(),
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = extendedNotificationPrefsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (d.emailEnabled !== undefined) patch.email_enabled = d.emailEnabled;
  if (d.inAppEnabled !== undefined) patch.in_app_enabled = d.inAppEnabled;
  if (d.webPushEnabled !== undefined) patch.web_push_enabled = d.webPushEnabled;
  if (d.telegramEnabled !== undefined) patch.telegram_enabled = d.telegramEnabled;
  if (d.googleCalendarRemindersEnabled !== undefined)
    patch.google_calendar_reminders_enabled = d.googleCalendarRemindersEnabled;
  if (d.dailyBriefingTime !== undefined)
    patch.daily_briefing_time = d.dailyBriefingTime;
  if (d.preferredTimezone !== undefined)
    patch.preferred_timezone = d.preferredTimezone;
  if (d.quietHoursStart !== undefined) patch.quiet_hours_start = d.quietHoursStart;
  if (d.quietHoursEnd !== undefined) patch.quiet_hours_end = d.quietHoursEnd;
  if (d.dateOnlyReminderTime !== undefined)
    patch.date_only_reminder_time = d.dateOnlyReminderTime;
  if (d.criticalBypassQuietHours !== undefined)
    patch.critical_bypass_quiet_hours = d.criticalBypassQuietHours;
  if (d.weekendBehavior !== undefined) patch.weekend_behavior = d.weekendBehavior;
  if (d.notificationFrequency !== undefined)
    patch.notification_frequency = d.notificationFrequency;
  if (d.soundEnabled !== undefined) patch.sound_enabled = d.soundEnabled;
  if (d.digestEnabled !== undefined) patch.digest_enabled = d.digestEnabled;
  if (d.learningRemindersEnabled !== undefined)
    patch.learning_reminders_enabled = d.learningRemindersEnabled;
  if (d.pendingTaskReminderTimes !== undefined)
    patch.pending_task_reminder_times = d.pendingTaskReminderTimes;

  const { error } = await auth.supabase
    .from("notification_preferences")
    .upsert(patch, { onConflict: "user_id" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const preferences = await getOrCreateExtendedNotificationPrefs(
    auth.supabase,
    auth.user.id
  );
  return NextResponse.json({ data: preferences });
}
