import { describe, expect, it } from "vitest";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";
import {
  createFlagshipCompetitionSchema,
  participationActionSchema,
  problemStatementActionSchema,
  updateFlagshipActionSchema,
  updateHackathonPreferencesSchema,
} from "@/lib/validation/hackathons";
import { buildHackathonSearchQueries } from "@/services/hackathons/hackathon-discovery.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { HackathonPreferencesRecord } from "@/types/hackathons";

describe("Phase 7 Validation, SSRF & Configurable Location Queries", () => {
  it("validates location preferences, flagship creation, editions, PS & submissions schemas", () => {
    expect(
      updateHackathonPreferencesSchema.safeParse({
        currentCity: "Austin",
        preferredCities: ["Austin", "Dallas"],
        maxTravelDistanceKm: 200,
        allowOnline: true,
        freeOnly: true,
      }).success
    ).toBe(true);

    expect(
      createFlagshipCompetitionSchema.safeParse({
        competitionName: "KPIT Sparkle",
        organizerName: "KPIT Technologies",
        competitionKind: "corporate",
        officialWebsite: "https://sparkle.kpit.com/",
        initialEditionYear: 2027,
      }).success
    ).toBe(true);

    expect(
      updateFlagshipActionSchema.safeParse({
        action: "add_edition",
        editionIdentifier: "KPIT Sparkle 2028",
        editionYear: 2028,
        editionStatus: "awaiting_announcement",
        isEstimatedPrediction: true,
      }).success
    ).toBe(true);

    expect(
      problemStatementActionSchema.safeParse({
        action: "import_text",
        title: "Automated Water Quality Anomaly Detection",
        officialDescription: "Build a real-time IoT and anomaly detection pipeline using public telemetry.",
      }).success
    ).toBe(true);

    expect(
      participationActionSchema.safeParse({
        action: "save_submission",
        githubUrl: "https://github.com/team/oppsync-demo",
        checklist: [{ id: "ps", label: "PS selected", completed: true }],
      }).success
    ).toBe(true);
  });

  it("blocks private network URLs cleanly via SSRF validator", () => {
    expect(() => validatePublicHttpUrlSyntax("http://10.0.0.5/hack")).toThrow();
    expect(validatePublicHttpUrlSyntax("https://devpost.com/hackathons").hostname).toBe("devpost.com");
  });

  it("builds search queries from user-configured city instead of hardcoded defaults", () => {
    const profile = { id: "u1", email: "a@b.com", city: "Seattle", country: "USA" } as UserProfile;
    const career = { career_interests: ["Generative AI"] } as unknown as CareerProfile;
    const prefs = {
      user_id: "u1",
      current_city: "Seattle",
      preferred_cities: ["Seattle"],
      preferred_states: ["Washington"],
      preferred_countries: ["USA"],
      preferred_themes: ["Robotics", "Cloud Computing"],
      allow_online: true,
    } as unknown as HackathonPreferencesRecord;

    const queries = buildHackathonSearchQueries({
      profile,
      career,
      prefs,
      flagshipNames: ["Microsoft Imagine Cup"],
      focusCategory: "nearby",
    });

    expect(queries[0]).toContain("Seattle");
    expect(queries[0]).not.toContain("Pune");
    expect(queries.some((q) => q.includes("Microsoft Imagine Cup"))).toBe(true);
  });
});
