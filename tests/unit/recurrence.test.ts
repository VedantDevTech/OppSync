import { describe, expect, it } from "vitest";
import {
  buildRRuleString,
  describeRRule,
  expandRRuleOccurrences,
} from "@/lib/utils/recurrence";

describe("Recurrence Utilities (RRULE)", () => {
  it("builds valid RRULE strings and human descriptions", () => {
    const rrule = buildRRuleString({
      freq: "WEEKLY",
      interval: 1,
      byWeekDays: ["MO", "WE", "FR"],
      untilDate: "2026-12-31",
    });

    expect(rrule).toContain("FREQ=WEEKLY");
    expect(rrule).toContain("BYDAY=MO,WE,FR");
    expect(describeRRule(rrule)).toBeTruthy();
  });

  it("expands occurrences strictly within bounded window and caps maxInstances", () => {
    const rule = buildRRuleString({ freq: "DAILY", interval: 1 });
    const dates = expandRRuleOccurrences({
      rruleStr: rule,
      dtStartIso: "2026-01-01T09:00:00Z",
      rangeStart: new Date("2026-01-01T00:00:00Z"),
      rangeEnd: new Date("2026-12-31T23:59:59Z"),
      maxInstances: 30,
    });

    expect(dates.length).toBe(30);
    expect(dates[0]?.toISOString().slice(0, 10)).toBe("2026-01-01");
  });

  it("returns empty array safely for malformed rrule strings", () => {
    const dates = expandRRuleOccurrences({
      rruleStr: "NOT_VALID_RULE",
      dtStartIso: "2026-01-01T09:00:00Z",
      rangeStart: new Date("2026-01-01T00:00:00Z"),
      rangeEnd: new Date("2026-02-01T00:00:00Z"),
    });
    expect(dates).toEqual([]);
  });
});
