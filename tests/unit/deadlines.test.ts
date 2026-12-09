import { describe, expect, it } from "vitest";
import { analyzeDeadline } from "@/lib/utils/deadlines";

describe("Deadline Intelligence & Date-Only Preservation", () => {
  const fixedNow = new Date("2026-12-05T10:00:00Z");

  it("preserves date-only deadlines without inventing an exact closing time", () => {
    const res = analyzeDeadline(
      {
        deadline_date: "2026-12-10",
        deadline_at: null,
        deadline_precision: "date",
      },
      "UTC",
      fixedNow
    );

    expect(res.precision).toBe("date");
    expect(res.timeUnspecified).toBe(true);
    expect(res.daysRemaining).toBe(5);
    expect(res.hoursRemaining).toBeNull();
    expect(res.bucket).toBe("this_week");
    expect(res.remainingLabel).toContain("time unspecified");
  });

  it("computes days, hours, and minutes for exact datetime deadlines", () => {
    const res = analyzeDeadline(
      {
        deadline_date: "2026-12-05",
        deadline_at: "2026-12-05T12:30:00Z",
        deadline_precision: "datetime",
      },
      "UTC",
      fixedNow
    );

    expect(res.precision).toBe("datetime");
    expect(res.timeUnspecified).toBe(false);
    expect(res.bucket).toBe("closing_today");
    expect(res.hoursRemaining).toBe(2);
    expect(res.minutesRemaining).toBe(30);
    expect(res.remainingLabel).toBe("2h 30m left");
  });

  it("classifies passed and unknown deadlines accurately", () => {
    const passed = analyzeDeadline(
      {
        deadline_date: "2026-12-01",
        deadline_at: null,
        deadline_precision: "date",
      },
      "Asia/Kolkata",
      fixedNow
    );
    expect(passed.isPassed).toBe(true);
    expect(passed.bucket).toBe("passed");

    const unknown = analyzeDeadline(
      {
        deadline_date: null,
        deadline_at: null,
        deadline_precision: "unknown",
      },
      "UTC",
      fixedNow
    );
    expect(unknown.bucket).toBe("unknown");
    expect(unknown.remainingLabel).toBe("Deadline unknown");
  });
});
