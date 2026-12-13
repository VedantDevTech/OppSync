import { describe, expect, it } from "vitest";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
  extractExplicitGraduationYears,
  filterEligibleForDefaultFeed,
} from "@/services/ai/personalization.service";
import { buildDirectSourceCandidate } from "@/services/discovery/hybrid-discovery.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";

function makeCandidate(
  overrides: Partial<ExtractedOpportunityCandidate> = {}
): ExtractedOpportunityCandidate {
  const base: ExtractedOpportunityCandidate = {
    title: "Software Engineering Intern",
    organization: "Acme Corp",
    category: "Internship",
    subcategory: "Software Engineering",
    shortDescription: null,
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
    location: "Bengaluru",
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
    tags: [],
    missingFields: [],
    warnings: [],
    aiRecommendations: [],
  };

  return {
    ...base,
    ...overrides,
    detailedBrief: {
      ...base.detailedBrief,
      ...(overrides.detailedBrief ?? {}),
    },
    eligibility: {
      ...base.eligibility,
      ...(overrides.eligibility ?? {}),
    },
  };
}

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: "u1",
    email: "student@example.com",
    full_name: "Test Student",
    avatar_url: null,
    country: "India",
    city: "Bengaluru",
    timezone: "Asia/Kolkata",
    onboarding_completed: true,
    onboarding_step: 9,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeCareer(overrides: Partial<CareerProfile> = {}): CareerProfile {
  return {
    id: "c1",
    user_id: "u1",
    education_level: "Undergraduate",
    degree: "B.Tech Computer Science",
    institution: "Test Institute",
    academic_year: "3rd Year",
    graduation_year: 2027,
    academic_score: "8.5 CGPA",
    professional_status: "Student",
    career_interests: ["Software Engineering"],
    existing_skills: [{ name: "TypeScript" }, { name: "Python" }],
    preferred_opportunities: ["Internship"],
    learning_goals: [],
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("Repair 2 — Mandatory Eligibility & Profile Matching", () => {
  it("1. distinguishes MS Excel / MS Office skills from Master's (M.S.) degree requirements", () => {
    const cand = makeCandidate({
      title: "Business Analyst Intern",
      eligibility: {
        education: [],
        degrees: ["Bachelor's"],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: ["MS Excel", "MS Office", "SQL"],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: ["Proficiency in MS Excel and MS PowerPoint required."],
      },
      detailedBrief: {
        overview: null,
        eligibilitySummary: "Bachelor's degree with strong MS Excel and MS Office skills.",
        requiredSkillsSummary: "MS Excel, MS Office",
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
    });

    const res = evaluateEligibilityAgainstProfile(cand, makeProfile(), makeCareer());
    expect(res.status).toBe("eligible");
    expect(res.reasons.some((r) => r.outcome === "mismatch")).toBe(false);
  });

  it("2. enforces conjunctive prerequisite: Bachelor's degree AND currently enrolled in PhD rejects undergrad", () => {
    const cand = makeCandidate({
      title: "Research Scientist Intern",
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
        additionalRequirements: [
          "Must have completed a Bachelor's degree and be currently enrolled in a PhD program.",
        ],
      },
      detailedBrief: {
        overview: null,
        eligibilitySummary:
          "Requires a Bachelor's degree and current enrollment in a PhD program.",
        requiredSkillsSummary: null,
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
    });

    const undergrad = evaluateEligibilityAgainstProfile(cand, makeProfile(), makeCareer());
    expect(undergrad.status).toBe("not_eligible");
    expect(undergrad.reasons.some((r) => r.criterion === "Degree & Education" && r.outcome === "mismatch")).toBe(true);

    const phd = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ education_level: "PhD", degree: "PhD Computer Science" })
    );
    expect(phd.status).toBe("eligible");
  });

  it("3. allows alternative degrees (Bachelor's or Master's / BS or MS) for eligible undergrad and grad", () => {
    const cand = makeCandidate({
      title: "Software Engineer Intern (BS or MS)",
      eligibility: {
        education: [],
        degrees: ["Bachelor's or Master's"],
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
        additionalRequirements: ["Currently pursuing a BS or MS in Computer Science."],
      },
    });

    const undergrad = evaluateEligibilityAgainstProfile(cand, makeProfile(), makeCareer());
    expect(undergrad.status).toBe("eligible");

    const masters = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ education_level: "Master's", degree: "M.Tech Computer Science" })
    );
    expect(masters.status).toBe("eligible");
  });

  it("4. treats preferred PhD as optional, not a mandatory disqualifier for undergrad", () => {
    const cand = makeCandidate({
      title: "Applied AI Intern",
      eligibility: {
        education: [],
        degrees: ["Bachelor's"],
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
        additionalRequirements: ["PhD preferred; Bachelor's degree required."],
      },
      detailedBrief: {
        overview: null,
        eligibilitySummary: "Bachelor's degree required. PhD preferred.",
        requiredSkillsSummary: null,
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
    });

    const undergrad = evaluateEligibilityAgainstProfile(cand, makeProfile(), makeCareer());
    expect(undergrad.status).not.toBe("not_eligible");
    expect(undergrad.status).toBe("eligible");
  });

  it("5. missing profile degree yields needs_confirmation / potentially_eligible, never mismatch or confirmed eligible", () => {
    const cand = makeCandidate({
      title: "PhD Research Intern",
      eligibility: {
        education: [],
        degrees: ["PhD"],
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
    });

    const missingDeg = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ degree: null, education_level: null, professional_status: null })
    );
    expect(missingDeg.status).toBe("potentially_eligible");
    expect(
      missingDeg.reasons.some(
        (r) => r.criterion === "Degree & Education" && r.outcome === "needs_confirmation"
      )
    ).toBe(true);
  });

  it("6. enforces explicit incompatible graduation year while NOT converting internship start dates into graduation constraints", () => {
    const explicitGrad = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [2026],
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
    });
    const mismatch = evaluateEligibilityAgainstProfile(
      explicitGrad,
      makeProfile(),
      makeCareer({ graduation_year: 2027 })
    );
    expect(mismatch.status).toBe("not_eligible");
    expect(mismatch.reasons.some((r) => r.criterion === "Graduation Year" && r.outcome === "mismatch")).toBe(true);

    // Direct extraction helper must NOT turn "Internship starts June 2027" into graduation year 2027
    const startDatesOnly = extractExplicitGraduationYears(
      "Internship starts June 2027. Application deadline March 2027. Academic session 2026-2027."
    );
    expect(startDatesOnly).toEqual([]);

    const actualGrad = extractExplicitGraduationYears(
      "Open to students graduating in 2027 or Class of 2028."
    );
    expect(actualGrad).toEqual([2027, 2028]);
  });

  it("7. normalizes third-year equivalent (3rd Year / Pre-final Year / Junior)", () => {
    const cand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: ["Pre-final Year"],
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
    });

    const match = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ academic_year: "3rd Year" })
    );
    expect(match.status).toBe("eligible");
    expect(match.reasons.some((r) => r.criterion === "Academic Year" && r.outcome === "matches")).toBe(true);

    const mismatch = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ academic_year: "1st Year" })
    );
    expect(mismatch.status).toBe("not_eligible");
  });

  it("8. handles degree without known major as needs_confirmation, avoids substring 'it' alias hits, and rejects incompatible branch", () => {
    const cand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: ["IT"],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });

    // "Digital Design" contains substring "it" in "Digital" -> must NOT match "IT"!
    const digitalDesign = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ degree: "B.Des Digital Design" })
    );
    expect(digitalDesign.status).toBe("not_eligible");

    // "B.Tech" without a stated major -> needs_confirmation (neither mismatch nor confirmed match)
    const noMajor = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ degree: "B.Tech" })
    );
    expect(noMajor.status).toBe("potentially_eligible");
    expect(
      noMajor.reasons.some((r) => r.criterion === "Branch / Major" && r.outcome === "needs_confirmation")
    ).toBe(true);

    // Incompatible branch
    const mech = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ degree: "B.Tech Mechanical Engineering" })
    );
    expect(mech.status).toBe("not_eligible");
  });

  it("9. evaluates academic score threshold with compatible, incompatible, and missing/different scale", () => {
    const cand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: "Minimum 8.0 CGPA",
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });

    const pass = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ academic_score: "8.5 CGPA" })
    );
    expect(pass.status).toBe("eligible");
    expect(pass.reasons.some((r) => r.criterion === "Academic Score" && r.outcome === "matches")).toBe(true);

    const fail = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ academic_score: "7.2 CGPA" })
    );
    expect(fail.status).toBe("not_eligible");
    expect(fail.reasons.some((r) => r.criterion === "Academic Score" && r.outcome === "mismatch")).toBe(true);

    const diffScale = evaluateEligibilityAgainstProfile(
      cand,
      makeProfile(),
      makeCareer({ academic_score: "85%" })
    );
    expect(diffScale.status).toBe("potentially_eligible");
    expect(
      diffScale.reasons.some(
        (r) => r.criterion === "Academic Score" && r.outcome === "needs_confirmation"
      )
    ).toBe(true);
  });

  it("10. emits needs_confirmation for unsupported/incomplete mandatory criteria (experience, age, work authorization)", () => {
    const cand = makeCandidate({
      eligibility: {
        education: [],
        degrees: ["Bachelor's"],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: "1+ years of production backend experience required",
        locationRestrictions: null,
        workAuthorization: "Must be authorized to work in India",
        ageRequirement: "18-25 years",
        additionalRequirements: ["Must be available full-time for 6 months."],
      },
    });

    const res = evaluateEligibilityAgainstProfile(cand, makeProfile(), makeCareer());
    expect(res.status).toBe("potentially_eligible");
    expect(res.reasons.some((r) => r.criterion === "Experience" && r.outcome === "needs_confirmation")).toBe(true);
    expect(res.reasons.some((r) => r.criterion === "Age Requirement" && r.outcome === "needs_confirmation")).toBe(true);
    expect(res.reasons.some((r) => r.criterion === "Work Authorization" && r.outcome === "needs_confirmation")).toBe(true);
  });

  it("11. keeps skill overlap separate from eligibility and excludes not_eligible from default eligible feed", () => {
    const cand = makeCandidate({
      title: "PhD ML Intern",
      eligibility: {
        education: [],
        degrees: ["PhD"],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: ["Python", "TypeScript"],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    const career = makeCareer();
    const skill = evaluateSkillMatch(cand, career);
    expect(skill.relevanceScore).toBe(100);
    expect(skill.calculationExplanation.toLowerCase()).not.toContain("hiring probability");

    const elig = evaluateEligibilityAgainstProfile(cand, makeProfile(), career);
    expect(elig.status).toBe("not_eligible");

    const feed = filterEligibleForDefaultFeed([
      { id: "1", eligibility_status: "eligible" },
      { id: "2", eligibility_status: "potentially_eligible" },
      { id: "3", eligibility_status: "not_eligible" },
      { id: "4", eligibility_status: "unclear" },
    ]);
    expect(feed.map((r) => r.id)).toEqual(["1", "2", "4"]);
  });
});

describe("Repair 2 Closure — Nexa Review Corrections", () => {
  it("Nexa-R2-1: prose 'be' does not match B.E., standalone BS/MS works, and PhD title + undergrad prereq rejects undergrad", () => {
    const mustBePhd = makeCandidate({
      title: "Research Intern",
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
        additionalRequirements: ["Must be a PhD student."],
      },
    });
    const undergradOnMustBePhd = evaluateEligibilityAgainstProfile(
      mustBePhd,
      makeProfile(),
      makeCareer({ education_level: "Undergraduate", degree: "B.Tech Computer Science" })
    );
    expect(undergradOnMustBePhd.status).toBe("not_eligible");

    // Standalone BS / MS at end of text & in profile
    const bsOrMs = makeCandidate({
      title: "Engineering Intern",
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
        additionalRequirements: ["Pursuing BS or MS"],
      },
    });
    expect(
      evaluateEligibilityAgainstProfile(
        bsOrMs,
        makeProfile(),
        makeCareer({ education_level: null, degree: "BS" })
      ).status
    ).toBe("eligible");
    expect(
      evaluateEligibilityAgainstProfile(
        bsOrMs,
        makeProfile(),
        makeCareer({ education_level: null, degree: "MS" })
      ).status
    ).toBe("eligible");

    // Standalone mandatory PhD title + Bachelor's prerequisite must still reject undergrad
    const phdTitlePlusPrereq = makeCandidate({
      title: "Software Engineering PhD Intern, Summer 2027",
      detailedBrief: {
        overview: null,
        eligibilitySummary: "Bachelor's degree required; PhD preferred in related research.",
        requiredSkillsSummary: null,
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
    });
    expect(
      evaluateEligibilityAgainstProfile(
        phdTitlePlusPrereq,
        makeProfile(),
        makeCareer({ education_level: "Undergraduate", degree: "B.Tech Computer Science" })
      ).status
    ).toBe("not_eligible");
  });

  it("Nexa-R2-2: graduation year extraction avoids nearby start dates/ranges and buildDirectSourceCandidate preserves structured criteria", () => {
    expect(
      extractExplicitGraduationYears("Graduating in 2028, internship begins June 2027.")
    ).toEqual([2028]);
    expect(
      extractExplicitGraduationYears("Graduating by 2028 or 2026-2028 batch.")
    ).toEqual([]);

    const direct = buildDirectSourceCandidate(
      {
        title: "PhD Research Intern",
        url: "https://careers.google.com/jobs/results/777",
        companyName: "Google",
        locationText: "Bengaluru, India",
        descriptionSnippet: "Internship starts June 2027. Must be enrolled in a PhD program.",
        rawMetadata: {
          requisitionId: "777",
          basicQualifications: "Graduating in 2028, internship begins June 2027.",
          preferredQualifications: "MS Office or Master's preferred.",
          eligibility: {
            degrees: ["PhD"],
            graduationYears: [2028],
            academicYears: ["3rd Year or 4th Year"],
            eligibleBranches: ["Computer Science or related field"],
            academicScoreRequirement: "8.0 CGPA",
          },
        },
      } as never,
      "Google",
      ["Internship"],
      "internship"
    );

    expect(direct.eligibility.degrees).toEqual(["PhD"]);
    expect(direct.eligibility.graduationYears).toEqual([2028]);
    expect(direct.eligibility.academicYears).toEqual(["3rd Year or 4th Year"]);
    expect(direct.eligibility.eligibleBranches).toEqual(["Computer Science or related field"]);
    expect(direct.eligibility.academicScoreRequirement).toBe("8.0 CGPA");
  });

  it("Nexa-R2-3: rejects ambiguous/contradictory/out-of-range score scales without mismatch and avoids hard mismatch on broad branches or multi-year alternatives", () => {
    // Contradictory/out-of-range score scale ("7 CGPA out of 4") -> needs_confirmation
    const scoreCand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: "Minimum 8.0 CGPA",
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    const weirdUserScore = evaluateEligibilityAgainstProfile(
      scoreCand,
      makeProfile(),
      makeCareer({ academic_score: "7 CGPA out of 4" })
    );
    expect(weirdUserScore.status).toBe("potentially_eligible");
    expect(
      weirdUserScore.reasons.some(
        (r) => r.criterion === "Academic Score" && r.outcome === "needs_confirmation"
      )
    ).toBe(true);

    // Bare number without scale -> unknown -> needs_confirmation
    const bareScore = evaluateEligibilityAgainstProfile(
      scoreCand,
      makeProfile(),
      makeCareer({ academic_score: "8.5" })
    );
    expect(bareScore.status).toBe("potentially_eligible");

    // Broad branch ("Computer Science or related field") for Mechanical student -> needs_confirmation, not hard mismatch
    const broadBranchCand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: ["Computer Science or related field"],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    const mechOnRelated = evaluateEligibilityAgainstProfile(
      broadBranchCand,
      makeProfile(),
      makeCareer({ degree: "B.Tech Mechanical Engineering" })
    );
    expect(mechOnRelated.status).toBe("potentially_eligible");

    // Multi-year alternative ("2nd or 3rd Year") matches 3rd Year
    const multiYearCand = makeCandidate({
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: ["2nd or 3rd Year"],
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
    });
    expect(
      evaluateEligibilityAgainstProfile(
        multiYearCand,
        makeProfile(),
        makeCareer({ academic_year: "3rd Year" })
      ).status
    ).toBe("eligible");
  });
});
