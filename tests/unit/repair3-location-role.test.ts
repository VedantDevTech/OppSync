import { describe, expect, it } from "vitest";
import {
  evaluateInternshipEmploymentType,
  evaluateLocationMatch,
  filterExtractedCandidateByPreferences,
  matchesLocationPreferences,
  matchesRolePreferences,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
import { evaluateEligibilityAgainstProfile } from "@/services/ai/personalization.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";

function makeCandidate(
  overrides: Partial<ExtractedOpportunityCandidate> = {}
): ExtractedOpportunityCandidate {
  const base: ExtractedOpportunityCandidate = {
    title: "Software Engineering Intern",
    organization: "Google",
    category: "Internship",
    subcategory: "Software Engineering",
    shortDescription: "Build backend systems.",
    detailedBrief: {
      overview: null,
      eligibilitySummary: null,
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
      degrees: [],
      graduationYears: [],
      academicYears: [],
      eligibleBranches: [],
      academicScoreRequirement: null,
      requiredSkills: [],
      preferredSkills: [],
      experience: null,
      locationRestrictions: null,
      workAuthorization: null,
      ageRequirement: null,
      additionalRequirements: [],
    },
    importantDates: [],
    location: "Bengaluru, India",
    participationMode: null,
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
    tags: ["internship"],
    missingFields: [],
    warnings: [],
    aiRecommendations: [],
  };
  return {
    ...base,
    ...overrides,
    eligibility: { ...base.eligibility, ...(overrides.eligibility ?? {}) },
  };
}

const indiaCtx: SourceSearchContext = {
  preferredCountries: ["India"],
  preferredLocations: ["Bengaluru", "Gurugram", "Remote"],
  preferredRoles: ["Software Engineering", "AI & Machine Learning", "Data Science"],
  allowRemote: true,
};

describe("Repair 3 — Location, Role & Internship-Type Filtering", () => {
  it("1. rejects foreign-only locations (Warsaw/Poland, Tokyo/Japan, Sydney/Australia, Dublin/Ireland, Israel) for India preferences", () => {
    for (const foreignLoc of [
      "Warsaw, Poland",
      "Tokyo, Japan",
      "Sydney, Australia",
      "Dublin, Ireland",
      "Tel Aviv, Israel",
    ]) {
      const locRes = evaluateLocationMatch(foreignLoc, indiaCtx);
      expect(locRes.decision).toBe("mismatch");
      expect(matchesLocationPreferences(foreignLoc, indiaCtx)).toBe(false);
    }
  });

  it("2. classifies missing/ambiguous location as unknown (review), not match", () => {
    const emptyLoc = evaluateLocationMatch(null, indiaCtx);
    expect(emptyLoc.decision).toBe("unknown");

    const unknownCity = evaluateLocationMatch("Metropolis, Neverland", indiaCtx);
    expect(unknownCity.decision).toBe("unknown");
  });

  it("3. ignores ordinary prose words ('us', 'can', 'in') and does not let description mention of India override foreign job location", () => {
    // "Join us in building..." must NOT detect USA or CAN or IND from lowercase prose
    const proseOnly = evaluateLocationMatch(
      null,
      { preferredCountries: ["United States"], preferredLocations: ["Seattle"] },
      "Join us! Can you build great software in our team?"
    );
    expect(proseOnly.detectedCountries).toEqual([]);

    // Explicit foreign location ("Warsaw, Poland") + India mentioned in description -> mismatch!
    const foreignWithIndiaInDesc = evaluateLocationMatch(
      "Warsaw, Poland",
      indiaCtx,
      "You will collaborate with our India engineering team."
    );
    expect(foreignWithIndiaInDesc.decision).toBe("mismatch");
    expect(matchesLocationPreferences("Warsaw, Poland", indiaCtx, "Collaborate with India team.")).toBe(false);
  });

  it("4. normalizes Bengaluru/Bangalore and Gurugram/Gurgaon, supports multiple locations and non-India configured countries", () => {
    expect(evaluateLocationMatch("Bangalore, Karnataka", indiaCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Gurgaon, Haryana", indiaCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Tokyo, Japan; Bengaluru, India", indiaCtx).decision).toBe("match");

    // Different configured country: Germany
    const germanyCtx: SourceSearchContext = {
      preferredCountries: ["Germany"],
      preferredLocations: ["Berlin", "Munich"],
      allowRemote: false,
    };
    expect(evaluateLocationMatch("Munich, Germany", germanyCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Bengaluru, India", germanyCtx).decision).toBe("mismatch");
  });

  it("5. distinguishes global remote, country-specific remote, foreign-restricted remote, bare remote/APAC, and allowRemote:false", () => {
    expect(evaluateLocationMatch("Remote, Worldwide", indiaCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Remote, India", indiaCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Remote, US", indiaCtx).decision).toBe("mismatch");

    // Bare "Remote" and regional "Remote, APAC" / "Asia" stay unknown (review), not match
    expect(evaluateLocationMatch("Remote", indiaCtx).decision).toBe("unknown");
    expect(evaluateLocationMatch("Remote, APAC", indiaCtx).decision).toBe("unknown");

    // allowRemote: false rejects remote-only
    const noRemoteCtx: SourceSearchContext = { ...indiaCtx, allowRemote: false };
    expect(evaluateLocationMatch("Remote, India", noRemoteCtx).decision).toBe("mismatch");
    expect(evaluateLocationMatch("Remote, Worldwide", noRemoteCtx).decision).toBe("mismatch");

    // Align personalization.service.ts locationRestrictions with APAC/remote rules
    const profile: UserProfile = {
      id: "u1",
      email: "u@example.com",
      full_name: "U",
      avatar_url: null,
      country: "India",
      city: "Bengaluru",
      timezone: "Asia/Kolkata",
      onboarding_completed: true,
      onboarding_step: 9,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    const career: CareerProfile = {
      id: "c1",
      user_id: "u1",
      education_level: "Undergraduate",
      degree: "B.Tech CS",
      institution: "Inst",
      academic_year: "3rd Year",
      graduation_year: 2027,
      academic_score: "8.5 CGPA",
      professional_status: "Student",
      career_interests: [],
      existing_skills: [],
      preferred_opportunities: [],
      learning_goals: [],
      updated_at: "2026-01-01T00:00:00Z",
    };
    const usOnlyRemote = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: "Remote, US only",
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    expect(evaluateEligibilityAgainstProfile(usOnlyRemote, profile, career).status).toBe("not_eligible");
  });

  it("6. enforces internship employment type independently of role relevance", () => {
    const fullTimeSwe = makeCandidate({
      title: "Software Engineer",
      subcategory: "Full-time",
      tags: ["engineering"],
      shortDescription: "Full-time backend software engineer building distributed systems.",
    });
    expect(evaluateInternshipEmploymentType(fullTimeSwe).status).toBe("non_internship");
    expect(filterExtractedCandidateByPreferences(fullTimeSwe, indiaCtx, "internship").accepted).toBe(false);

    const seniorNonIntern = makeCandidate({
      title: "SDE II",
      subcategory: "Software Engineering",
      tags: [],
    });
    expect(evaluateInternshipEmploymentType(seniorNonIntern).status).toBe("non_internship");
    expect(filterExtractedCandidateByPreferences(seniorNonIntern, indiaCtx, "internship").accepted).toBe(false);

    // Genuine full-time-hours internship MUST be accepted
    const fullTimeHoursIntern = makeCandidate({
      title: "Full-Time Software Engineering Intern (40 hrs/week)",
      subcategory: "Internship",
      tags: ["internship"],
    });
    expect(evaluateInternshipEmploymentType(fullTimeHoursIntern).status).toBe("internship");
    expect(filterExtractedCandidateByPreferences(fullTimeHoursIntern, indiaCtx, "internship").accepted).toBe(true);

    // Unknown employment type goes to review (not silently promoted)
    const unknownType = makeCandidate({
      title: "Software Engineering Fellow",
      subcategory: "Early Career",
      tags: [],
    });
    expect(evaluateInternshipEmploymentType(unknownType).status).toBe("unknown");
    const unknownFilter = filterExtractedCandidateByPreferences(unknownType, indiaCtx, "internship");
    expect(unknownFilter.needsReview).toBe(true);

    // Contradictory evidence (Senior Staff title + internship tag) must not be silently promoted
    const contradictory = makeCandidate({
      title: "Senior Staff Software Engineer",
      tags: ["internship"],
    });
    expect(evaluateInternshipEmploymentType(contradictory).status).toBe("contradictory");
    expect(filterExtractedCandidateByPreferences(contradictory, indiaCtx, "internship").accepted).toBe(false);
  });

  it("7. uses meaningful role families, rejects unrelated legal/finance interns for tech-only, respects explicit finance preference, and preserves hackathons/events", () => {
    expect(
      matchesRolePreferences(
        "Legal Counsel Intern",
        "Advise on tech contracts and software licensing.",
        indiaCtx
      )
    ).toBe(false);
    expect(
      matchesRolePreferences(
        "Accounts Payable Intern",
        "Manage software billing and financial operations.",
        indiaCtx
      )
    ).toBe(false);
    expect(
      matchesRolePreferences(
        "Logistics Coordinator Intern",
        "Available training in warehouse operations.", // contains substring "ai" in available/training!
        indiaCtx
      )
    ).toBe(false);

    // Positive control: technical role family
    expect(
      matchesRolePreferences(
        "Backend Developer Intern",
        "Build APIs and microservices.",
        indiaCtx
      )
    ).toBe(true);

    // Explicitly requested finance internship must NOT be globally excluded
    const financeCtx: SourceSearchContext = {
      preferredCountries: ["India"],
      preferredLocations: ["Mumbai"],
      preferredRoles: ["Finance", "Financial Analyst"],
    };
    expect(
      matchesRolePreferences(
        "Financial Analyst Intern",
        "Corporate finance and valuation.",
        financeCtx
      )
    ).toBe(true);

    // Legitimate hackathon/event must NOT be forced through internship-only rules
    const hackathon = makeCandidate({
      title: "Global AI Hackathon 2026",
      category: "Hackathon",
      subcategory: "Hackathon",
      location: "Bengaluru, India",
      tags: ["hackathon"],
    });
    expect(
      filterExtractedCandidateByPreferences(hackathon, indiaCtx, "hackathon").accepted
    ).toBe(true);
  });
});

describe("Repair 3 Closure — Nexa Review Corrections", () => {
  it("Nexa-R3-1: comprehensive ISO country coverage (Portugal), CA vs Canada, Hyderabad Pakistan vs India, city-only Pune vs Delhi, allowRemote:false with empty locs, negated prose", () => {
    // Portugal (outside previous 22-country list) must mismatch India preferences
    expect(evaluateLocationMatch("Lisbon, Portugal", indiaCtx).decision).toBe("mismatch");

    // "San Francisco, CA" is California (USA), NOT Canada!
    const canadaCtx: SourceSearchContext = {
      preferredCountries: ["Canada"],
      preferredLocations: ["Toronto"],
      allowRemote: false,
    };
    expect(evaluateLocationMatch("San Francisco, CA", canadaCtx).decision).toBe("mismatch");

    // "Hyderabad, Pakistan" has explicit country Pakistan -> must NOT match India!
    expect(evaluateLocationMatch("Hyderabad, Pakistan", indiaCtx).decision).toBe("mismatch");

    // City-only preference ("Pune", no preferredCountries) must NOT match "Delhi, India"
    const puneOnlyCtx: SourceSearchContext = {
      preferredLocations: ["Pune"],
      allowRemote: false,
    };
    expect(evaluateLocationMatch("Pune, India", puneOnlyCtx).decision).toBe("match");
    expect(evaluateLocationMatch("Delhi, India", puneOnlyCtx).decision).toBe("mismatch");

    // allowRemote: false with empty preferredLocations still rejects remote-only
    expect(
      evaluateLocationMatch("Remote, Worldwide", { allowRemote: false }).decision
    ).toBe("mismatch");

    // Negated monitoring prose ("exclude US") must NOT add USA to preferred countries
    const negatedCtx: SourceSearchContext = {
      preferredCountries: ["India"],
      monitoringInstructions: "Only India internships; exclude US and UK roles.",
    };
    expect(evaluateLocationMatch("Seattle, WA, USA", negatedCtx).decision).toBe("mismatch");
  });

  it("Nexa-R3-2: specific tech family does not match unrelated tech families, recognizes Cloud/SDE/Data Analysis, preserves cross-functional tech in finance/ops", () => {
    const devopsOnlyCtx: SourceSearchContext = {
      preferredCountries: ["India"],
      preferredLocations: ["Bengaluru"],
      preferredRoles: ["DevOps", "Site Reliability"],
    };
    expect(matchesRolePreferences("Cloud Intern", "Infrastructure team", devopsOnlyCtx)).toBe(true);
    expect(matchesRolePreferences("AI Research Intern", "LLM research", devopsOnlyCtx)).toBe(false);
    expect(matchesRolePreferences("Product Management Intern", "Consumer apps", devopsOnlyCtx)).toBe(false);

    expect(
      matchesRolePreferences("Software Development Engineer Intern", "", indiaCtx)
    ).toBe(true);
    expect(
      matchesRolePreferences("Data Analysis Intern", "", indiaCtx)
    ).toBe(true);

    // Cross-functional technical role inside Finance/Operations team MUST be preserved
    expect(
      matchesRolePreferences("Software Engineer Intern, Finance Technology", "", indiaCtx)
    ).toBe(true);
    expect(
      matchesRolePreferences("Data Engineering Intern - Operations Platform", "", indiaCtx)
    ).toBe(true);
  });

  it("Nexa-R3-3: accurate unknown employment reason, apprenticeship metadata check, and workplace vs legal eligibility in personalization", () => {
    const unknownEmpOnly = makeCandidate({
      title: "Software Engineering Fellow",
      location: "Bengaluru, India",
      subcategory: "Early Career",
      tags: [],
    });
    const res = filterExtractedCandidateByPreferences(unknownEmpOnly, indiaCtx, "internship");
    expect(res.accepted).toBe(true);
    expect(res.needsReview).toBe(true);
    expect(res.reason?.toLowerCase()).toContain("employment type");

    // Apprenticeship in metadata respects allowApprenticeships: false
    const apprenticeMeta = makeCandidate({
      title: "Software Engineering Trainee",
      subcategory: "Apprenticeship",
      tags: ["apprenticeship"],
    });
    expect(
      evaluateInternshipEmploymentType(apprenticeMeta, { allowApprenticeships: false }).status
    ).toBe("non_internship");

    // Personalization: foreign onsite workplace without legal restriction -> needs_confirmation (not hard not_eligible)
    const profile: UserProfile = {
      id: "u1",
      email: "u@example.com",
      full_name: "U",
      avatar_url: null,
      country: "India",
      city: "Bengaluru",
      timezone: "Asia/Kolkata",
      onboarding_completed: true,
      onboarding_step: 9,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    const career: CareerProfile = {
      id: "c1",
      user_id: "u1",
      education_level: "Undergraduate",
      degree: "B.Tech CS",
      institution: "Inst",
      academic_year: "3rd Year",
      graduation_year: 2027,
      academic_score: "8.5 CGPA",
      professional_status: "Student",
      career_interests: [],
      existing_skills: [],
      preferred_opportunities: [],
      learning_goals: [],
      updated_at: "2026-01-01T00:00:00Z",
    };
    const tokyoOnsite = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: "Tokyo, Japan (Onsite)",
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    expect(evaluateEligibilityAgainstProfile(tokyoOnsite, profile, career).status).toBe(
      "potentially_eligible"
    );
  });
});
