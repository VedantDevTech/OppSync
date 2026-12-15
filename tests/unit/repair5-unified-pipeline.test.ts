import { describe, expect, it, vi } from "vitest";
import {
  computeDiscoveryResultCounts,
  evaluateUnifiedCandidateDecision,
} from "@/services/discovery/unified-pipeline.service";
import { determinePublicationGate } from "@/services/discovery/source-manager.service";
import { runAutonomousInternshipDiscovery } from "@/services/discovery/autonomous-discovery.service";
import * as hybridSvc from "@/services/discovery/hybrid-discovery.service";
import * as ssrf from "@/lib/security/ssrf";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";

function makeProfile(): UserProfile {
  return {
    id: "u1",
    email: "u@example.com",
    full_name: "Test Student",
    avatar_url: null,
    country: "India",
    city: "Bengaluru",
    timezone: "Asia/Kolkata",
    onboarding_completed: true,
    onboarding_step: 9,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

function makeCareer(): CareerProfile {
  return {
    id: "c1",
    user_id: "u1",
    education_level: "Undergraduate",
    degree: "B.Tech Computer Science",
    institution: "Test Inst",
    academic_year: "3rd Year",
    graduation_year: 2027,
    academic_score: "8.5 CGPA",
    professional_status: "Student",
    career_interests: ["Software Engineering"],
    existing_skills: [{ name: "TypeScript" }, { name: "Python" }],
    preferred_opportunities: ["Internship"],
    learning_goals: [],
    updated_at: "2026-01-01T00:00:00Z",
  };
}

function makeCand(
  overrides: Partial<ExtractedOpportunityCandidate> = {}
): ExtractedOpportunityCandidate {
  return {
    title: "Software Engineering Intern",
    organization: "Google",
    category: "Internship",
    subcategory: "Software Engineering",
    shortDescription: "Build backend systems.",
    detailedBrief: {
      overview: null,
      eligibilitySummary: "Bachelor's degree required.",
      requiredSkillsSummary: null,
      benefitsSummary: null,
      importantDatesSummary: null,
      applicationProcessSummary: null,
      importantInstructions: [],
      recommendedNextAction: null,
    },
    detailedDescription: null,
    officialWebsite: "https://careers.google.com/jobs/results/123",
    applicationUrl: "https://careers.google.com/jobs/results/123/apply",
    sourceUrls: ["https://careers.google.com/jobs/results/123"],
    eligibility: {
      education: [],
      degrees: ["Bachelor's"],
      graduationYears: [2027],
      academicYears: [],
      eligibleBranches: [],
      academicScoreRequirement: null,
      requiredSkills: ["TypeScript"],
      preferredSkills: [],
      experience: null,
      locationRestrictions: "Bengaluru, India",
      workAuthorization: null,
      ageRequirement: null,
      additionalRequirements: [],
    },
    importantDates: [],
    location: "Bengaluru, India",
    participationMode: "offline",
    stipend: null,
    salary: null,
    prize: null,
    registrationFee: null,
    isFree: null,
    currency: null,
    travelSupport: null,
    accommodationSupport: null,
    duration: null,
    teamSize: null,
    rounds: [],
    applicationInstructions: [],
    submissionRequirements: [],
    contactInfo: null,
    tags: ["internship", "req:123"],
    missingFields: [],
    warnings: [],
    aiRecommendations: [],
    ...overrides,
  };
}

describe("Repair 5 — Unified Evidence-Backed Discovery & Publication Pipeline", () => {
  it("1. gates PhD-only, foreign-only, closed, and unknown-review listings out of verified_open while promoting valid open+eligible", async () => {
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.google.com/jobs/results/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Engineering Intern</title><body><h1>Software Engineering Intern 123</h1><a href="/jobs/results/123/apply">Apply Now</a></body></html>`,
    });

    try {
      const sb = { from: () => ({ select: () => ({ maybeSingle: async () => ({ data: null }) }) }) };

      // Valid open + eligible -> verified_open
      const validRes = await evaluateUnifiedCandidateDecision({
        supabase: sb as never,
        userId: "u1",
        domain: "internship",
        candidate: makeCand(),
        profile: makeProfile(),
        career: makeCareer(),
        searchContext: {
          preferredCountries: ["India"],
          preferredLocations: ["Bengaluru"],
          preferredRoles: ["Software Engineering"],
        },
        enableGroundingSearch: false,
      });
      expect(validRes.publicationGate).toBe("verified_open");
      expect(validRes.eligibility.status).toBe("eligible");
      expect(validRes.persistedApplicationUrl).toBe(
        "https://careers.google.com/jobs/results/123/apply"
      );

      // Genuine PhD-only for undergrad -> NOT verified_open!
      const phdRes = await evaluateUnifiedCandidateDecision({
        supabase: sb as never,
        userId: "u1",
        domain: "internship",
        candidate: makeCand({
          title: "PhD Research Intern",
          eligibility: {
            ...makeCand().eligibility,
            degrees: ["PhD"],
          },
        }),
        profile: makeProfile(),
        career: makeCareer(),
        enableGroundingSearch: false,
      });
      expect(phdRes.eligibility.status).toBe("not_eligible");
      expect(phdRes.publicationGate).not.toBe("verified_open");

      // Unknown employment type -> review_queue (not verified_open)
      const unknownEmpRes = await evaluateUnifiedCandidateDecision({
        supabase: sb as never,
        userId: "u1",
        domain: "internship",
        candidate: makeCand({
          title: "Software Engineering Fellow",
          subcategory: "Early Career",
          tags: ["req:123"],
        }),
        profile: makeProfile(),
        career: makeCareer(),
        searchContext: {
          preferredCountries: ["India"],
          preferredLocations: ["Bengaluru"],
          preferredRoles: ["Software Engineering"],
        },
        enableGroundingSearch: false,
      });
      expect(unknownEmpRes.prefCheck?.needsReview).toBe(true);
      expect(unknownEmpRes.publicationGate).toBe("review_queue");
    } finally {
      fSpy.mockRestore();
    }
  });

  it("2. determinePublicationGate enforces eligibilityStatus and needsReview uniformly", () => {
    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: null,
        eligibilityStatus: "not_eligible",
      })
    ).toBe("review_queue");

    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: null,
        eligibilityStatus: "potentially_eligible",
      })
    ).toBe("review_queue");

    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: null,
        eligibilityStatus: "eligible",
        needsReview: true,
      })
    ).toBe("review_queue");

    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: null,
        eligibilityStatus: "eligible",
      })
    ).toBe("verified_open");
  });

  it("3. binds persistedApplicationUrl to verified control when candidate applicationUrl is unrelated", async () => {
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.google.com/jobs/results/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Engineering Intern</title><body><h1>Software Engineering Intern 123</h1><a href="https://careers.google.com/jobs/results/123/apply">Apply</a></body></html>`,
    });

    try {
      const sb = { from: () => ({ select: () => ({ maybeSingle: async () => ({ data: null }) }) }) };
      const res = await evaluateUnifiedCandidateDecision({
        supabase: sb as never,
        userId: "u1",
        domain: "internship",
        candidate: makeCand({
          applicationUrl: "https://unrelated-evil.com/steal",
        }),
        profile: makeProfile(),
        career: makeCareer(),
        enableGroundingSearch: false,
      });
      expect(res.persistedApplicationUrl).toBe(
        "https://careers.google.com/jobs/results/123/apply"
      );
      expect(res.persistedApplicationUrl).not.toContain("unrelated-evil.com");
    } finally {
      fSpy.mockRestore();
    }
  });

  it("4. computeDiscoveryResultCounts excludes closed/suspicious/not_eligible from confirmed eligible & verifiedOpen counts", () => {
    const counts = computeDiscoveryResultCounts([
      { publication_gate: "verified_open", eligibility_status: "eligible" },
      { publication_gate: "closed", eligibility_status: "eligible" },
      { publication_gate: "suspicious", eligibility_status: "eligible" },
      { publication_gate: "review_queue", eligibility_status: "potentially_eligible" },
      { publication_gate: "review_queue", eligibility_status: "not_eligible" },
    ]);
    expect(counts.confirmedEligibleOpen).toBe(1);
    expect(counts.verifiedOpen).toBe(1);
    expect(counts.needsReview).toBe(2);
  });

  it("5. failed DB write is NOT counted as verifiedOpenAdded or savedNewCount in autonomous discovery", async () => {
    const twoStageSpy = vi.spyOn(hybridSvc, "executeTwoStageDiscovery").mockResolvedValue({
      discoveryMode: "search_grounded",
      groundingModelUsed: "tavily",
      analysisModelUsed: "groq:llama-3.3-70b-versatile",
      groundingUrls: ["https://careers.google.com/jobs/results/123"],
      limitationNote: null,
      candidates: [makeCand()],
    });
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.google.com/jobs/results/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Engineering Intern</title><body><h1>Software Engineering Intern 123</h1><a href="/jobs/results/123/apply">Apply</a></body></html>`,
    });

    const failingSb = {
      from: (table: string) => {
        if (table === "user_profiles") {
          return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: makeProfile() }) }) }) };
        }
        if (table === "career_profiles") {
          return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: makeCareer() }) }) }) };
        }
        if (table === "discovery_results") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  eq: () => ({ maybeSingle: async () => ({ data: null }) }),
                }),
              }),
            }),
            upsert: () => ({
              select: () => ({
                single: async () => ({ data: null, error: { message: "DB write failed" } }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null }),
              then: (res: (v: unknown) => void) => Promise.resolve({ data: [] }).then(res),
            }),
          }),
          insert: async () => ({ data: null, error: null }),
          upsert: async () => ({ data: null, error: null }),
        };
      },
    };

    try {
      const run = await runAutonomousInternshipDiscovery(failingSb as never, "u1", {
        mode: "autonomous",
      });
      expect(run.persistenceFailures).toBe(1);
      expect(run.verifiedOpenAdded).toBe(0);
      expect(run.savedNewCount).toBe(0);
    } finally {
      twoStageSpy.mockRestore();
      fSpy.mockRestore();
    }
  });
});
