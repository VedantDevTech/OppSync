import { describe, expect, it } from "vitest";
import {
  createReminderSchema,
  extendedNotificationPrefsSchema,
} from "@/lib/validation/productivity";
import {
  applyQuietHoursAdjustment,
  computeBaseTargetDate,
  getChannelReadiness,
} from "@/services/reminder.service";
import type { ExtendedNotificationPreferences } from "@/types/productivity";

const basePrefs: ExtendedNotificationPreferences = {
  user_id: "user-1",
  email_enabled: true,
  in_app_enabled: true,
  web_push_enabled: false,
  telegram_enabled: false,
  google_calendar_reminders_enabled: false,
  daily_briefing_time: "08:00",
  preferred_timezone: "UTC",
  quiet_hours_start: "22:00",
  quiet_hours_end: "07:00",
  date_only_reminder_time: "09:00",
  critical_bypass_quiet_hours: true,
  weekend_behavior: "quiet",
  notification_frequency: "realtime",
  sound_enabled: true,
  digest_enabled: true,
  learning_reminders_enabled: true,
  pending_task_reminder_times: ["08:00", "19:00"],
};

describe("Priority Reminders, Quiet Hours & Job Queue Validation", () => {
  it("resolves date-only target dates to user's configured morning reminder hour", () => {
    const target = computeBaseTargetDate({
      targetPrecision: "date",
      targetDate: "2026-12-20",
      targetAt: null,
      dateOnlyReminderTime: "09:30",
    });

    expect(target?.toISOString()).toBe("2026-12-20T09:30:00.000Z");
  });

  it("defers weekend/quiet-hours notifications for normal priority while letting critical alerts bypass", () => {
    // 2026-12-19 is a Saturday at 23:00 UTC
    const saturdayNight = new Date("2026-12-19T23:00:00Z");

    const deferred = applyQuietHoursAdjustment(
      saturdayNight,
      basePrefs,
      "normal",
      false
    );
    expect(deferred.toISOString().slice(0, 10)).toBe("2026-12-21"); // Monday

    const critical = applyQuietHoursAdjustment(
      saturdayNight,
      basePrefs,
      "critical",
      false
    );
    expect(critical.toISOString()).toBe(saturdayNight.toISOString());
  });

  it("reports honest channel readiness with in-app active and unconfigured external providers clearly marked", () => {
    const channels = getChannelReadiness();
    const inApp = channels.find((c) => c.channel === "in_app");
    expect(inApp?.configured).toBe(true);
    expect(channels.some((c) => c.channel === "email")).toBe(true);
    expect(channels.some((c) => c.channel === "telegram")).toBe(true);
  });

  it("validates reminder & extended notification preference payloads", () => {
    const parsedRem = createReminderSchema.safeParse({
      title: "Submit Codeforces Round",
      offsetsMinutes: [1440, 120, 30],
      channels: ["in_app"],
      targetPrecision: "date",
      targetDate: "2026-12-18",
    });
    expect(parsedRem.success).toBe(true);

    const parsedPrefs = extendedNotificationPrefsSchema.safeParse({
      dateOnlyReminderTime: "08:30",
      weekendBehavior: "critical_only",
      criticalBypassQuietHours: true,
    });
    expect(parsedPrefs.success).toBe(true);
  });
});
