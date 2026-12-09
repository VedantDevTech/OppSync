import { describe, expect, it } from "vitest";
import { DEFAULT_OPPORTUNITY_CATEGORIES } from "@/lib/constants/opportunities";
import {
  bulkOpportunitySchema,
  createOpportunitySchema,
  dashboardPreferencesSchema,
  quickSaveSchema,
} from "@/lib/validation/opportunities";

describe("Phase 3 Opportunity Validation & Categories", () => {
  it("contains all 18 default opportunity categories", () => {
    expect(DEFAULT_OPPORTUNITY_CATEGORIES.length).toBe(18);
    expect(DEFAULT_OPPORTUNITY_CATEGORIES.map((c) => c.name)).toContain(
      "Certification Vouchers"
    );
    expect(DEFAULT_OPPORTUNITY_CATEGORIES.map((c) => c.name)).toContain(
      "Campus Ambassador Programs"
    );
  });

  it("validates quick save URLs and rejects javascript URLs", () => {
    expect(
      quickSaveSchema.safeParse({ url: "https://example.com/intern" }).success
    ).toBe(true);
    expect(
      quickSaveSchema.safeParse({ url: "javascript:alert(1)" }).success
    ).toBe(false);
  });

  it("validates opportunity creation and defaults manual verification safety", () => {
    const parsed = createOpportunitySchema.safeParse({
      title: "Backend Intern",
      deadline_precision: "date",
      deadline_date: "2027-01-15",
      required_skills: ["TypeScript", "SQL"],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.deadline_at).toBeUndefined();
      expect(parsed.data.priority).toBe("normal");
    }
  });

  it("validates bulk actions and dashboard preferences", () => {
    expect(
      bulkOpportunitySchema.safeParse({
        ids: ["11111111-1111-4111-8111-111111111111"],
        action: "archive",
      }).success
    ).toBe(true);

    expect(
      dashboardPreferencesSchema.safeParse({
        layout_density: "compact",
        hidden_widgets: ["recent_activity"],
      }).success
    ).toBe(true);
  });
});
