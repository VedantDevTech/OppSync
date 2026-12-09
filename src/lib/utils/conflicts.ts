import type { CalendarEventRecord, ScheduleConflict } from "@/types/productivity";

/**
 * Deterministic scheduling conflict detector.
 * Rules:
 * - Date-only deadlines (`date_precision === 'date'`) and all-day events
 *   NEVER block the entire day or trigger false time-overlap conflicts.
 * - Only fixed/scheduled timed events (`date_precision === 'datetime'`) with
 *   overlapping [start_at, end_at) intervals trigger conflicts.
 */
export function detectCalendarConflicts(
  events: CalendarEventRecord[]
): ScheduleConflict[] {
  const timed = events
    .filter(
      (e) =>
        e.date_precision === "datetime" &&
        Boolean(e.start_at) &&
        Boolean(e.end_at)
    )
    .map((e) => ({
      raw: e,
      startMs: new Date(e.start_at!).getTime(),
      endMs: Math.max(
        new Date(e.end_at!).getTime(),
        new Date(e.start_at!).getTime() + 15 * 60_000
      ),
    }))
    .filter((e) => !Number.isNaN(e.startMs) && !Number.isNaN(e.endMs))
    .sort((a, b) => a.startMs - b.startMs);

  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < timed.length; i++) {
    const a = timed[i]!;
    for (let j = i + 1; j < timed.length; j++) {
      const b = timed[j]!;
      if (b.startMs >= a.endMs) break; // sorted by startMs

      const durationMs = Math.max(30 * 60_000, b.endMs - b.startMs);
      const suggestedSlots = findOpenSlotsOnDay(
        timed,
        new Date(b.startMs),
        durationMs
      );

      conflicts.push({
        id: `${a.raw.id}__${b.raw.id}`,
        eventA: {
          id: a.raw.id,
          title: a.raw.title,
          start: a.raw.start_at!,
          end: a.raw.end_at!,
        },
        eventB: {
          id: b.raw.id,
          title: b.raw.title,
          start: b.raw.start_at!,
          end: b.raw.end_at!,
        },
        severity:
          a.raw.event_kind === "task_block" || b.raw.event_kind === "task_block"
            ? "task_collision"
            : "overlap",
        suggestedSlots,
      });
    }
  }

  return conflicts;
}

function findOpenSlotsOnDay(
  timed: Array<{ startMs: number; endMs: number }>,
  referenceDate: Date,
  durationMs: number
): Array<{ start: string; end: string; label: string }> {
  const dayStart = new Date(referenceDate);
  dayStart.setHours(8, 0, 0, 0);
  const dayEnd = new Date(referenceDate);
  dayEnd.setHours(21, 0, 0, 0);

  const candidates: Array<{ start: string; end: string; label: string }> = [];
  let cursor = dayStart.getTime();

  while (cursor + durationMs <= dayEnd.getTime() && candidates.length < 3) {
    const slotEnd = cursor + durationMs;
    const overlaps = timed.some(
      (ev) => ev.startMs < slotEnd && ev.endMs > cursor
    );
    if (!overlaps) {
      const s = new Date(cursor);
      const e = new Date(slotEnd);
      candidates.push({
        start: s.toISOString(),
        end: e.toISOString(),
        label: `${s.toTimeString().slice(0, 5)} – ${e.toTimeString().slice(0, 5)}`,
      });
      cursor = slotEnd + 30 * 60_000;
    } else {
      cursor += 30 * 60_000;
    }
  }

  return candidates;
}
