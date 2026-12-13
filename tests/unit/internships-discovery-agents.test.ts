import { describe, expect, it } from "vitest";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";
import {
  bulkCreateSourcesSchema,
  createCareerSourceSchema,
  createDiscoveryAgentSchema,
  createFollowedCompanySchema,
  createReferralSchema,
  updateSearchPreferencesSchema,
} from "@/lib/validation/internships";
import { buildProfileSearchQueries } from "@/services/discovery/autonomous-discovery.service";
import type { CareerProfile, UserProfile } from "@/types/database";

describe("Phase 6 Discovery Validation & Security Guards", () => {
  it("validates single and bulk career source payloads cleanly", () => {
    const parsed = createCareerSourceSchema.safeParse({
      organizationName: "Stripe",
      url: "https://stripe.com/jobs/university",
      scanFrequency: "daily",
      runTestScan: true,
    });
    expect(parsed.success).toBe(true);

    const bulk = bulkCreateSourcesSchema.safeParse({
      urls: [
        "https://boards.greenhouse.io/figma",
        "https://jobs.lever.co/scaleai",
      ],
      scanFrequency: "12h",
    });
    expect(bulk.success).toBe(true);
  });

  it("blocks localhost and private IP syntax via SSRF validator", () => {
    expect(() =>
      validatePublicHttpUrlSyntax("http://127.0.0.1:8080/careers")
    ).toThrow();
    expect(() =>
      validatePublicHttpUrlSyntax("http://169.254.169.254/latest")
    ).toThrow();
    expect(
      validatePublicHttpUrlSyntax("https://careers.google.com").hostname
    ).toBe("careers.google.com");
  });

  it("validates AI Search Agent, preferences, watchlist, and referral schemas", () => {
    expect(
      createDiscoveryAgentSchema.safeParse({
        naturalLanguagePrompt: "Find paid Software Engineering Summer 2027 internships in Remote or Bengaluru",
        frequency: "daily",
        activateImmediately: true,
      }).success
    ).toBe(true);

    expect(
      updateSearchPreferencesSchema.safeParse({
        preferredRoles: ["Software Engineering", "AI & Machine Learning"],
        allowRemote: true,
        paidOnly: true,
        minRelevanceThreshold: 60,
      }).success
    ).toBe(true);

    expect(
      createFollowedCompanySchema.safeParse({
        organizationName: "Razorpay",
        careerWebsite: "https://razorpay.com/jobs/",
        priority: "high",
      }).success
    ).toBe(true);

    expect(
      createReferralSchema.safeParse({
        companyName: "Stripe",
        contactName: "Alex Rivera",
        generateDraft: true,
      }).success
    ).toBe(true);
  });

  it("builds search-grounded queries from user profile, skills, and followed companies", () => {
    const profile = {
      id: "u1",
      email: "user@example.com",
      full_name: "Asha Rao",
      avatar_url: null,
      country: "India",
      city: "Bengaluru",
      timezone: "Asia/Kolkata",
    } as UserProfile;

    const career = {
      degree: "B.Tech Computer Science",
      graduation_year: 2027,
      career_interests: ["Backend Development", "Cloud Computing"],
      existing_skills: [
        { name: "TypeScript", proficiency: "advanced" },
        { name: "PostgreSQL", proficiency: "intermediate" },
      ],
    } as unknown as CareerProfile;

    const queries = buildProfileSearchQueries({
      profile,
      career,
      searchPrefs: null,
      followedCompanies: ["Atlassian", "Razorpay"],
      agent: null,
    });

    expect(queries.length).toBeGreaterThanOrEqual(3);
    expect(queries[0]).toContain("Backend Development");
    expect(queries[0]).toContain("India");
    expect(queries[0]).not.toContain("batch 2027");
    expect(queries.some((q) => q.includes("TypeScript"))).toBe(true);
    expect(queries.some((q) => q.includes("Atlassian"))).toBe(true);
  });
});
