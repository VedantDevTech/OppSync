import type { OpportunityPriority } from "@/types/opportunities";
import type {
  ExtractedOpportunityCandidate,
  ScheduleSuggestionsPayload,
  VerificationResultPayload,
} from "@/types/ai";

const CANDIDATE_OFFSETS_MINUTES = [
  14 * 1440,
  7 * 1440,
  3 * 1440,
  1440,
  720,
  120,
  30,
];

export function buildScheduleSuggestions(params: {
  candidate: ExtractedOpportunityCandidate;
  verification: VerificationResultPayload;
  priority: OpportunityPriority;
  dateOnlyReminderTime?: string;
}): ScheduleSuggestionsPayload {
  const nowMs = Date.now();
  const title = params.candidate.title ?? "Imported Opportunity";
  const calendarEvents: ScheduleSuggestionsPayload["calendarEvents"] = [];
  const reminders: ScheduleSuggestionsPayload["reminders"] = [];

  for (const d of params.candidate.importantDates) {
    if (!d.date && !d.dateTimeIso) continue;
    const isExactTime = d.precision === "datetime" && Boolean(d.dateTimeIso);
    const uncertain =
      d.confidence === "low" ||
      params.verification.status === "unverified" ||
      params.verification.conflicts.some((c) => c.field.includes("Deadline"));

    calendarEvents.push({
      title: `${d.label}: ${title}`,
      eventKind:
        d.kind === "interview"
          ? "interview"
          : d.kind === "assessment"
          ? "assessment"
          : d.kind === "registration_open"
          ? "registration_open"
          : d.kind === "exam"
          ? "certification_exam"
          : "opportunity_deadline",
      datePrecision: isExactTime ? "datetime" : "date",
      startDate: d.date,
      startAt: isExactTime ? d.dateTimeIso : null,
      needsReview: uncertain,
    });

    if (
      d.kind === "application_deadline" ||
      d.kind === "submission_deadline" ||
      d.kind === "interview" ||
      d.kind === "assessment" ||
      d.kind === "exam"
    ) {
      const targetMs = isExactTime
        ? new Date(d.dateTimeIso!).getTime()
        : d.date
        ? new Date(
            `${d.date}T${(params.dateOnlyReminderTime ?? "09:00").slice(0, 5)}:00Z`
          ).getTime()
        : NaN;

      if (!Number.isNaN(targetMs) && targetMs > nowMs) {
        // Filter out reminder offsets that would fire in the past!
        const validOffsets = CANDIDATE_OFFSETS_MINUTES.filter((mins) => {
          if (!isExactTime && mins < 1440) return false; // skip short hour offsets on date-only deadlines
          return targetMs - mins * 60_000 > nowMs;
        }).slice(0, 4);

        if (validOffsets.length > 0) {
          reminders.push({
            title: `${d.label}: ${title}`,
            targetPrecision: isExactTime ? "datetime" : "date",
            targetDate: d.date,
            targetAt: isExactTime ? d.dateTimeIso : null,
            offsetsMinutes: validOffsets,
            dateOnlyNote: isExactTime
              ? null
              : `Date-only deadline: personal reminder fires at ${params.dateOnlyReminderTime ?? "09:00"} per your preferences.`,
          });
        }
      }
    }
  }

  const checklist: string[] = [
    "Review official eligibility & instructions",
    ...params.candidate.aiRecommendations.slice(0, 4),
    "Finalize resume / supporting documents before submission",
  ];

  const preparationTasks: ScheduleSuggestionsPayload["preparationTasks"] = [
    {
      title: `Prepare & apply for ${title}`,
      priority: params.priority,
      estimatedMinutes: 60,
      checklist,
    },
  ];

  return {
    calendarEvents,
    reminders,
    preparationTasks,
  };
}
