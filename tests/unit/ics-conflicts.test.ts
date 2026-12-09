import { describe, expect, it } from "vitest";
import { detectCalendarConflicts } from "@/lib/utils/conflicts";
import { eventsToIcsString, parseIcsCalendar } from "@/lib/utils/ics";
import type { CalendarEventRecord } from "@/types/productivity";

function makeCalEvent(
  overrides: Partial<CalendarEventRecord>
): CalendarEventRecord {
  return {
    id: "evt-1",
    user_id: "user-1",
    category_id: null,
    opportunity_id: null,
    opportunity_event_id: null,
    task_id: null,
    title: "Sample Event",
    description: null,
    event_kind: "personal",
    date_precision: "datetime",
    start_date: "2026-12-15",
    end_date: "2026-12-15",
    start_at: "2026-12-15T10:00:00Z",
    end_at: "2026-12-15T11:00:00Z",
    timezone: "UTC",
    location: null,
    meeting_link: null,
    priority: "normal",
    is_source_controlled: false,
    source_key: null,
    rrule: null,
    recurrence_end_date: null,
    custom_tags: [],
    notes: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("ICS Import / Export & Schedule Conflict Detection", () => {
  it("exports and re-imports date-only deadlines and exact-time events without losing precision", () => {
    const events: CalendarEventRecord[] = [
      makeCalEvent({
        id: "date-only-1",
        title: "GSOC Proposal Deadline",
        date_precision: "date",
        start_date: "2026-12-15",
        end_date: "2026-12-15",
        start_at: null,
        end_at: null,
      }),
      makeCalEvent({
        id: "timed-1",
        title: "Stripe Technical Screen",
        date_precision: "datetime",
        start_at: "2026-12-16T14:00:00Z",
        end_at: "2026-12-16T15:00:00Z",
        rrule: "FREQ=WEEKLY;INTERVAL=1",
      }),
    ];

    const ics = eventsToIcsString(events);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261215");
    expect(ics).toContain("DTSTART:20261216T140000Z");

    const parsed = parseIcsCalendar(ics);
    expect(parsed.errors).toEqual([]);
    expect(parsed.events).toHaveLength(2);
    expect(parsed.events[0]?.datePrecision).toBe("date");
    expect(parsed.events[0]?.startDate).toBe("2026-12-15");
    expect(parsed.events[0]?.startAt).toBeNull();
    expect(parsed.events[1]?.datePrecision).toBe("datetime");
    expect(parsed.events[1]?.rrule).toContain("FREQ=WEEKLY");
  });

  it("never lets date-only deadlines trigger false conflicts against timed events", () => {
    const conflicts = detectCalendarConflicts([
      makeCalEvent({
        id: "deadline-date-only",
        title: "Date-only Deadline",
        date_precision: "date",
        start_date: "2026-12-15",
        end_date: "2026-12-15",
        start_at: null,
        end_at: null,
      }),
      makeCalEvent({
        id: "interview-morning",
        title: "Morning Mock Interview",
        date_precision: "datetime",
        start_at: "2026-12-15T10:00:00Z",
        end_at: "2026-12-15T11:00:00Z",
      }),
    ]);

    expect(conflicts).toHaveLength(0);
  });

  it("detects overlapping timed events and suggests alternative free slots", () => {
    const conflicts = detectCalendarConflicts([
      makeCalEvent({
        id: "a",
        title: "DSA Sprint",
        start_at: "2026-12-15T10:00:00Z",
        end_at: "2026-12-15T11:30:00Z",
      }),
      makeCalEvent({
        id: "b",
        title: "Hackathon Sync",
        event_kind: "task_block",
        start_at: "2026-12-15T11:00:00Z",
        end_at: "2026-12-15T12:00:00Z",
      }),
    ]);

    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.severity).toBe("task_collision");
    expect(conflicts[0]?.suggestedSlots.length).toBeGreaterThan(0);
  });
});
