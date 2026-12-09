import type { DeadlinePrecision } from "@/types/opportunities";

export type DeadlineBucket =
  | "closing_today"
  | "closing_tomorrow"
  | "this_week"
  | "this_month"
  | "later"
  | "passed"
  | "unknown";

export interface DeadlineAnalysis {
  bucket: DeadlineBucket;
  precision: DeadlinePrecision;
  displayDate: string;
  remainingLabel: string;
  urgencyTone: "error" | "warning" | "info" | "default";
  daysRemaining: number | null;
  hoursRemaining: number | null;
  minutesRemaining: number | null;
  timeUnspecified: boolean;
  isPassed: boolean;
}

function getLocalYmdParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = formatter.formatToParts(date);
    const year = Number(parts.find((p) => p.type === "year")?.value ?? date.getUTCFullYear());
    const month = Number(parts.find((p) => p.type === "month")?.value ?? date.getUTCMonth() + 1);
    const day = Number(parts.find((p) => p.type === "day")?.value ?? date.getUTCDate());
    return { year, month, day };
  } catch {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }
}

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function formatDateYmd(ymd: string): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return ymd;
  const utcDate = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(utcDate);
}

export function analyzeDeadline(
  params: {
    deadline_date: string | null | undefined;
    deadline_at: string | null | undefined;
    deadline_precision: DeadlinePrecision | null | undefined;
  },
  userTimeZone = "UTC",
  now: Date = new Date()
): DeadlineAnalysis {
  const precision: DeadlinePrecision =
    params.deadline_precision ??
    (params.deadline_at ? "datetime" : params.deadline_date ? "date" : "unknown");

  if (precision === "unknown" || (!params.deadline_at && !params.deadline_date)) {
    return {
      bucket: "unknown",
      precision: "unknown",
      displayDate: "Deadline unknown",
      remainingLabel: "Deadline unknown",
      urgencyTone: "default",
      daysRemaining: null,
      hoursRemaining: null,
      minutesRemaining: null,
      timeUnspecified: false,
      isPassed: false,
    };
  }

  // Exact timestamp deadline
  if (precision === "datetime" && params.deadline_at) {
    const target = new Date(params.deadline_at);
    if (!Number.isNaN(target.getTime())) {
      const diffMs = target.getTime() - now.getTime();
      const displayDate = new Intl.DateTimeFormat("en-US", {
        timeZone: userTimeZone,
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(target);

      if (diffMs <= 0) {
        return {
          bucket: "passed",
          precision: "datetime",
          displayDate,
          remainingLabel: "Deadline passed",
          urgencyTone: "default",
          daysRemaining: 0,
          hoursRemaining: 0,
          minutesRemaining: 0,
          timeUnspecified: false,
          isPassed: true,
        };
      }

      const totalMinutes = Math.floor(diffMs / 60_000);
      const totalHours = Math.floor(diffMs / 3_600_000);
      const days = Math.floor(totalHours / 24);
      const hours = totalHours % 24;
      const minutes = totalMinutes % 60;

      const todayParts = getLocalYmdParts(now, userTimeZone);
      const targetParts = getLocalYmdParts(target, userTimeZone);
      const todayEpoch = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
      const targetEpoch = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day);
      const calendarDayDiff = Math.round((targetEpoch - todayEpoch) / 86_400_000);

      let remainingLabel = "";
      if (days >= 1) {
        remainingLabel = `${days}d ${hours}h left`;
      } else if (totalHours >= 1) {
        remainingLabel = `${totalHours}h ${minutes}m left`;
      } else {
        remainingLabel = `${Math.max(1, totalMinutes)}m left`;
      }

      const bucket: DeadlineBucket =
        calendarDayDiff <= 0
          ? "closing_today"
          : calendarDayDiff === 1
            ? "closing_tomorrow"
            : calendarDayDiff <= 7
              ? "this_week"
              : calendarDayDiff <= 30
                ? "this_month"
                : "later";

      const urgencyTone =
        bucket === "closing_today" || bucket === "closing_tomorrow"
          ? "error"
          : bucket === "this_week"
            ? "warning"
            : "info";

      return {
        bucket,
        precision: "datetime",
        displayDate,
        remainingLabel,
        urgencyTone,
        daysRemaining: days,
        hoursRemaining: hours,
        minutesRemaining: minutes,
        timeUnspecified: false,
        isPassed: false,
      };
    }
  }

  // Date-only deadline: preserve original calendar date, never invent an exact closing time
  const dateStr = params.deadline_date ?? params.deadline_at?.slice(0, 10) ?? "";
  const parsedTarget = parseYmd(dateStr);
  if (!parsedTarget) {
    return {
      bucket: "unknown",
      precision: "unknown",
      displayDate: "Deadline unknown",
      remainingLabel: "Deadline unknown",
      urgencyTone: "default",
      daysRemaining: null,
      hoursRemaining: null,
      minutesRemaining: null,
      timeUnspecified: false,
      isPassed: false,
    };
  }

  const todayParts = getLocalYmdParts(now, userTimeZone);
  const todayUtc = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
  const targetUtc = Date.UTC(parsedTarget.year, parsedTarget.month - 1, parsedTarget.day);
  const dayDiff = Math.round((targetUtc - todayUtc) / 86_400_000);
  const formatted = formatDateYmd(dateStr);

  if (dayDiff < 0) {
    return {
      bucket: "passed",
      precision: "date",
      displayDate: formatted,
      remainingLabel: "Deadline passed",
      urgencyTone: "default",
      daysRemaining: dayDiff,
      hoursRemaining: null,
      minutesRemaining: null,
      timeUnspecified: true,
      isPassed: true,
    };
  }

  if (dayDiff === 0) {
    return {
      bucket: "closing_today",
      precision: "date",
      displayDate: formatted,
      remainingLabel: "Closes today (time unspecified)",
      urgencyTone: "error",
      daysRemaining: 0,
      hoursRemaining: null,
      minutesRemaining: null,
      timeUnspecified: true,
      isPassed: false,
    };
  }

  if (dayDiff === 1) {
    return {
      bucket: "closing_tomorrow",
      precision: "date",
      displayDate: formatted,
      remainingLabel: "Closes tomorrow (time unspecified)",
      urgencyTone: "error",
      daysRemaining: 1,
      hoursRemaining: null,
      minutesRemaining: null,
      timeUnspecified: true,
      isPassed: false,
    };
  }

  const bucket: DeadlineBucket =
    dayDiff <= 7 ? "this_week" : dayDiff <= 30 ? "this_month" : "later";
  const urgencyTone = bucket === "this_week" ? "warning" : "info";

  return {
    bucket,
    precision: "date",
    displayDate: formatted,
    remainingLabel: `${dayDiff} days left (time unspecified)`,
    urgencyTone,
    daysRemaining: dayDiff,
    hoursRemaining: null,
    minutesRemaining: null,
    timeUnspecified: true,
    isPassed: false,
  };
}
