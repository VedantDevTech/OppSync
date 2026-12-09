import { describe, expect, it } from "vitest";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import { validateMultimodalUpload } from "@/services/ai/document-analysis.service";
import { mapExtractedCategoryToSlug } from "@/services/ai/extraction.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import { buildScheduleSuggestions } from "@/services/ai/scheduling.service";
import {
  classifySourceUrlType,
  verifyExtractedOpportunity,
} from "@/services/ai/verification.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { ExtractedOpportunityCandidate } from "@/types/ai";

function makeCandidate(
  overrides: Partial<ExtractedOpportunityCandidate> = {}
): ExtractedOpportunityCandidate {
  return {
    title: "Google STEP Internship 2027",
    organization: "Google",
    category: "Internship",
    subcategory: "Software Engineering",
    shortDescription: "Undergraduate software engineering internship program.",
    detailedBrief: {
      overview: "Summer internship.",
      eligibilitySummary: "B.Tech 2028 graduates.",
      requiredSkillsSummary: "Python, DSA",
      benefitsSummary: "Paid stipend",
      importantDatesSummary: "2026-12-20",
      applicationProcessSummary: "Online portal",
      importantInstructions: [],
      recommendedNextAction: "Apply before closing.",
    },
    detailedDescription: "Full SWE internship description.",
    officialWebsite: "https://buildyourfuture.withgoogle.com/",
    applicationUrl: "https://careers.google.com/jobs/123",
    sourceUrls: ["https://careers.google.com/jobs/123"],
    eligibility: {
      education: ["Undergraduate"],
      degrees: ["B.Tech"],
      graduationYears: [2028],
      academicYears: ["2nd Year"],
      eligibleBranches: ["CSE"],
      academicScoreRequirement: null,
      requiredSkills: ["Python", "DSA"],
      preferredSkills: ["TypeScript"],
      experience: null,
      locationRestrictions: "India",
      workAuthorization: null,
      ageRequirement: null,
      additionalRequirements: [],
    },
    importantDates: [
      {
        kind: "application_deadline",
        label: "Application Deadline",
        date: "2027-02-15",
        dateTimeIso: null,
        precision: "date",
        timezone: "UTC",
        confidence: "high",
        evidenceExcerpt: "Closes February 15, 2027.",
      },
    ],
    location: "Bengaluru, India",
    participationMode: "offline",
    stipend: null,
    salary: null,
    prize: null,
    registrationFee: null,
    isFree: true,
    currency: null,
    travelSupport: null,
    accommodationSupport: null,
    duration: "12 weeks",
    teamSize: null,
    rounds: ["Online Coding Assessment", "Technical Interviews"],
    applicationInstructions: [],
    submissionRequirements: [],
    contactInfo: null,
    tags: ["Python", "Internship"],
    missingFields: ["stipend"],
    warnings: [],
    aiRecommendations: ["Practice medium Graph and DP problems"],
    ...overrides,
  };
}

describe("Phase 5 Extraction, Verification, Eligibility, Skill Match & Scheduling", () => {
  it("parses multi-opportunity responses while preserving null missing fields and date-only fidelity", () => {
    const parsed = multiOpportunityExtractionSchema.safeParse({
      opportunities: [
        makeCandidate({ title: "Program One" }),
        makeCandidate({
          title: "Hackathon Two",
          category: "Hackathon",
          stipend: null,
        }),
      ],
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.opportunities).toHaveLength(2);
    expect(parsed.data?.opportunities[1]?.stipend).toBeNull();
    expect(mapExtractedCategoryToSlug("Certification Voucher")).toBe(
      "certification-vouchers"
    );
  });

  it("classifies third-party aggregators differently from official domains and catches shorteners", async () => {
    expect(classifySourceUrlType("https://unstop.com/hackathons/123", "Google")).toBe(
      "third_party"
    );
    expect(
      classifySourceUrlType("https://careers.google.com/jobs/1", "Google")
    ).toBe("official");

    const ver = await verifyExtractedOpportunity({
      supabase: {} as never,
      userId: "u1",
      candidate: makeCandidate({
        officialWebsite: null,
        applicationUrl: "https://bit.ly/suspicious-link",
      }),
      submittedUrl: "https://bit.ly/suspicious-link",
      enableGroundingSearch: false,
    });
    expect(ver.status).toBe("suspicious");
  });

  it("validates image and PDF upload MIME types and rejects >10MB payloads", () => {
    expect(() =>
      validateMultimodalUpload({
        inputType: "image",
        mimeType: "application/x-msdownload",
        fileBase64: "AAAA",
      })
    ).toThrowError();

    const oversized = "A".repeat(15_000_000);
    expect(() =>
      validateMultimodalUpload({
        inputType: "pdf",
        mimeType: "application/pdf",
        fileBase64: oversized,
      })
    ).toThrowError();

    const ok = validateMultimodalUpload({
      inputType: "pdf",
      mimeType: "application/pdf",
      fileBase64: "JVBERi0xLjQK",
    });
    expect(ok.mimeType).toBe("application/pdf");
  });

  it("evaluates eligibility and explainable skill overlap strictly against stored user profile", () => {
    const profile: Partial<UserProfile> = {
      country: "India",
      city: "Pune",
    };
    const career: Partial<CareerProfile> = {
      degree: "B.Tech",
      education_level: "Undergraduate",
      graduation_year: 2028,
      existing_skills: [
        { name: "Python", proficiency: "Intermediate" },
        { name: "SQL", proficiency: "Intermediate" },
      ],
    };

    const candidate = makeCandidate();
    const elig = evaluateEligibilityAgainstProfile(
      candidate,
      profile as UserProfile,
      career as CareerProfile
    );
    expect(elig.status).toBe("eligible");

    const mismatchElig = evaluateEligibilityAgainstProfile(
      candidate,
      profile as UserProfile,
      { ...career, graduation_year: 2025 } as CareerProfile
    );
    expect(mismatchElig.status).toBe("not_eligible");

    const sm = evaluateSkillMatch(candidate, career as CareerProfile);
    expect(sm.matchingRequired).toContain("Python");
    expect(sm.missingRequired).toContain("DSA");
    expect(sm.calculationExplanation).toContain("Not a hiring or selection prediction");
  });

  it("preserves date-only calendar suggestions and skips already-passed reminder offsets", async () => {
    const candidate = makeCandidate({
      importantDates: [
        {
          kind: "application_deadline",
          label: "Application Deadline",
          date: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
          dateTimeIso: null,
          precision: "date",
          timezone: "UTC",
          confidence: "high",
          evidenceExcerpt: null,
        },
      ],
    });

    const ver = await verifyExtractedOpportunity({
      supabase: {} as never,
      userId: "u1",
      candidate,
      submittedUrl: "https://careers.google.com/jobs/123",
      enableGroundingSearch: false,
    });

    const sched = buildScheduleSuggestions({
      candidate,
      verification: ver,
      priority: "high",
      dateOnlyReminderTime: "09:00",
    });

    expect(sched.calendarEvents[0]?.datePrecision).toBe("date");
    expect(sched.calendarEvents[0]?.startAt).toBeNull();
    // 14d, 7d, 3d offsets exceed 2 days remaining -> must be skipped!
    expect(
      sched.reminders[0]?.offsetsMinutes.every((m) => m <= 1440)
    ).toBe(true);
  });
});
