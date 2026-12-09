import { describe, expect, it } from "vitest";
import {
  BOTTOM_UTILITY_NAV,
  PRIMARY_SIDEBAR_MODULES,
} from "@/lib/constants/navigation";

describe("Workspace Sidebar & Route Specification", () => {
  it("contains exactly 12 primary modules in the exact required order", () => {
    expect(PRIMARY_SIDEBAR_MODULES.map((m) => m.label)).toEqual([
      "Dashboard",
      "Important Opportunities",
      "Calendar",
      "Priority Reminders",
      "Daily Task Tracker",
      "Opportunity Tracker",
      "Internship Tracker",
      "Hackathon Tracker",
      "Event Tracker",
      "Skill Tracker",
      "Career Assets",
      "AI Intelligence",
    ]);
  });

  it("maps to the exact primary routes defined in Phase 2 Section 15", () => {
    expect(PRIMARY_SIDEBAR_MODULES.map((m) => m.href)).toEqual([
      "/dashboard",
      "/important-opportunities",
      "/calendar",
      "/priority-reminders",
      "/daily-tasks",
      "/opportunities",
      "/internships",
      "/hackathons",
      "/events",
      "/skills",
      "/career-assets",
      "/ai-intelligence",
    ]);

    expect(BOTTOM_UTILITY_NAV.map((u) => u.href)).toEqual([
      "/settings",
      "/help",
      "/profile",
    ]);
  });

  it("defines subsections for Internship, Hackathon, Event, Skill, Career Assets, and AI modules", () => {
    const withSubsections = PRIMARY_SIDEBAR_MODULES.filter(
      (m) => m.subsections && m.subsections.length > 0
    ).map((m) => m.id);

    expect(withSubsections).toEqual([
      "internships",
      "hackathons",
      "events",
      "skills",
      "career-assets",
      "ai-intelligence",
    ]);
  });
});
