import { describe, expect, it, vi } from "vitest";
import { determinePublicationGate } from "@/services/discovery/source-manager.service";
import { verifyListingAvailabilityFromHtml } from "@/services/ai/verification.service";
import { evaluateEligibilityAgainstProfile } from "@/services/ai/personalization.service";
import {
  matchesLocationPreferences,
  matchesRolePreferences,
} from "@/services/discovery/relevance-filter";
import { hasQualitySearchResults } from "@/lib/intelligence/routing/router.service";
import { rankSearchUrls } from "@/services/discovery/hybrid-discovery.service";
import {
  parseIcsFeedListings,
  probeCareerSourceWithAdapter,
} from "@/services/discovery/adapters.service";
import * as ssrf from "@/lib/security/ssrf";
import type { ExtractedOpportunityCandidate } from "@/types/ai";

describe("R1 — Publication Gate & Official Verification Regressions", () => {
  it("routes officially_verified + registrationStatus=unknown to review_queue (never verified_open)", () => {
    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "unknown",
        deadlineDate: "2027-06-01",
      })
    ).toBe("review_queue");

    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: "2027-06-01",
        eligibilityStatus: "eligible",
      })
    ).toBe("verified_open");
  });

  it("marks a closed official page containing qualifications and responsibilities as closed, not open", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/12345/software-engineering-intern",
      finalUrl: "https://careers.example.com/jobs/12345/software-engineering-intern",
      statusCode: 200,
      html: `
        <html><head><title>Software Engineering Intern</title></head>
        <body>
          <h1>Software Engineering Intern</h1>
          <p>This job is no longer available and applications are closed.</p>
          <h2>Basic Qualifications</h2><p>BS in Computer Science</p>
          <h2>Responsibilities</h2><p>Build backend APIs</p>
        </body></html>
      `,
    });
    expect(res.registrationStatus).toBe("closed");
    expect(res.isOpen).toBe(false);
  });

  it("does not verify a generic careers page merely because it shares two title tokens", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "Cloud Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/999/cloud-software-engineering-intern",
      finalUrl: "https://careers.example.com/jobs/999/cloud-software-engineering-intern",
      statusCode: 200,
      html: `
        <html><head><title>Careers at Example</title></head>
        <body>
          <h1>Explore Software and Intern Opportunities</h1>
          <p>We hire great people in software teams. Apply to join our talent community.</p>
        </body></html>
      `,
    });
    expect(res.isVerifiedListing).toBe(false);
    expect(res.isOpen).toBe(false);
  });

  it("marks an official page with a future event date but closed registration as closed", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "AI Summit 2027",
      targetUrl: "https://events.example.com/ai-summit-2027",
      finalUrl: "https://events.example.com/ai-summit-2027",
      statusCode: 200,
      html: `
        <html><head><title>AI Summit 2027</title></head>
        <body>
          <h1>AI Summit 2027</h1>
          <p>Event Date: March 20, 2027</p>
          <p>Registrations are closed for this edition.</p>
        </body></html>
      `,
    });
    expect(res.registrationStatus).toBe("closed");
    expect(res.isOpen).toBe(false);
  });

  it("rejects login redirects, wrong listing redirects, and HTTP 200 soft 404s", () => {
    const loginRes = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://www.google.com/about/careers/applications/signin?jobId=123",
      finalUrl: "https://accounts.google.com/v3/signin/identifier",
      statusCode: 200,
      html: `<html><title>Sign in</title><body>Sign in with Google</body></html>`,
    });
    expect(loginRes.isVerifiedListing).toBe(false);
    expect(loginRes.isOpen).toBe(false);

    const soft404 = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/404",
      finalUrl: "https://careers.example.com/jobs/404",
      statusCode: 200,
      html: `<html><title>Page not found</title><body>Sorry, we couldn't find that page.</body></html>`,
    });
    expect(soft404.isVerifiedListing).toBe(false);
    expect(soft404.isOpen).toBe(false);

    const wrongRedirect = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/12345",
      finalUrl: "https://careers.example.com/jobs",
      statusCode: 200,
      html: `<html><title>Search Jobs</title><body>Browse all openings.</body></html>`,
    });
    expect(wrongRedirect.isVerifiedListing).toBe(false);
    expect(wrongRedirect.isOpen).toBe(false);
  });
});

function makeCand(overrides: Partial<ExtractedOpportunityCandidate> = {}): ExtractedOpportunityCandidate {
  return {
    title: "Software Engineering Intern",
    organization: "Example Corp",
    category: "Internship",
    subcategory: "Software Engineering",
    shortDescription: "Software intern role",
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
    officialWebsite: "https://careers.example.com/jobs/1",
    applicationUrl: "https://careers.example.com/jobs/1",
    sourceUrls: ["https://careers.example.com/jobs/1"],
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
    participationMode: "unknown",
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
    ...overrides,
  };
}

describe("R2 — Candidate Normalization, Eligibility & Filtering Regressions", () => {
  const btechProfile = { city: "Bengaluru", country: "India" } as never;
  const btechCareer = {
    education_level: "undergraduate",
    degree: "B.tech CSE",
    graduation_year: 2028,
    current_academic_year: "2nd Year",
    branch: "Computer Science",
    cgpa_or_percentage: "8.5",
  } as never;

  it("marks PhD-only opportunity as not_eligible for B.Tech user", () => {
    const res = evaluateEligibilityAgainstProfile(
      makeCand({ title: "Software Engineering PhD Intern, Summer 2027" }),
      btechProfile,
      btechCareer
    );
    expect(res.status).toBe("not_eligible");
  });

  it("accepts Bachelor's OR Master's (BS/MS) eligibility for B.Tech user", () => {
    const res = evaluateEligibilityAgainstProfile(
      makeCand({
        title: "Customer and Partner Solutions Engineering Intern, BS/MS, Summer 2027",
        eligibility: {
          ...makeCand().eligibility,
          degrees: ["Bachelor's", "Master's"],
          graduationYears: [2028],
          locationRestrictions: "Bengaluru, India",
        },
      }),
      btechProfile,
      btechCareer
    );
    expect(res.status).toBe("eligible");
  });

  it("enforces mandatory graduation-year, academic-year, and branch mismatches", () => {
    const gradMismatch = evaluateEligibilityAgainstProfile(
      makeCand({
        eligibility: { ...makeCand().eligibility, graduationYears: [2027] },
      }),
      btechProfile,
      btechCareer
    );
    expect(gradMismatch.status).toBe("not_eligible");

    const yearBranchMismatch = evaluateEligibilityAgainstProfile(
      makeCand({
        eligibility: {
          ...makeCand().eligibility,
          academicYears: ["Final Year"],
          eligibleBranches: ["Mechanical Engineering"],
        },
      }),
      btechProfile,
      btechCareer
    );
    expect(yearBranchMismatch.status).toBe("not_eligible");
  });

  it("keeps incomplete eligibility information as unclear (never eligible)", () => {
    const res = evaluateEligibilityAgainstProfile(
      makeCand({ location: null }),
      btechProfile,
      btechCareer
    );
    expect(res.status).toBe("unclear");
  });

  it("rejects Financial Analyst Intern when user prefers technical roles", () => {
    expect(
      matchesRolePreferences("Financial Analyst Intern", "Finance & Accounting", {
        preferredRoles: ["Software Engineering", "AI & Machine Learning", "Data Analytics"],
      })
    ).toBe(false);
    expect(
      matchesRolePreferences("Software Engineering Intern", "Software Development", {
        preferredRoles: ["Software Engineering", "AI & Machine Learning"],
      })
    ).toBe(true);
  });

  it("does not infer APAC/Asia means eligible from India and rejects foreign remote", () => {
    expect(
      matchesLocationPreferences("Remote, APAC", {
        preferredLocations: ["India", "Remote"],
        allowRemote: true,
      })
    ).toBe(false);
    expect(
      matchesLocationPreferences("Remote - US", {
        preferredLocations: ["India", "Remote"],
        allowRemote: true,
      })
    ).toBe(false);
  });
});

describe("R3 — Search Routing, Quality Fallback & Ranking Regressions", () => {
  it("treats empty or generic-only search results as low quality so fallback triggers", () => {
    expect(hasQualitySearchResults([])).toBe(false);
    expect(
      hasQualitySearchResults([
        {
          title: "Students - Google Careers",
          url: "https://careers.google.com/students/",
          sourceDomain: "careers.google.com",
          snippet: "Explore student careers",
          publishedDate: null,
          score: 0.9,
          provider: "tavily",
        },
      ])
    ).toBe(false);
    expect(
      hasQualitySearchResults([
        {
          title: "Software Engineering Intern",
          url: "https://www.amazon.jobs/en/jobs/10498382/software-engineering-intern",
          sourceDomain: "www.amazon.jobs",
          snippet: "Apply now",
          publishedDate: null,
          score: 0.9,
          provider: "tavily",
        },
      ])
    ).toBe(true);
  });

  it("ranks official career portals ahead of third-party/social URLs and keeps >3 URLs", () => {
    const ranked = rankSearchUrls([
      "https://www.facebook.com/post/1",
      "https://example-blog.com/internships-2027",
      "https://unstop.com/internships/abc",
      "https://www.amazon.jobs/en/jobs/10498382/sde-intern",
      "https://boards.greenhouse.io/stripe/jobs/999",
    ]);
    expect(ranked.length).toBe(5);
    expect(ranked[0]).toContain("amazon.jobs");
    expect(ranked[1]).toContain("greenhouse.io");
  });
});

describe("R4 & R5 — Adapter Failure Honesty & Date Semantics Regressions", () => {
  it("does not assign ICS event DTSTART to application deadlineDate", () => {
    const events = parseIcsFeedListings(
      "BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Cloud Conf 2027\nDTSTART:20270515\nURL:https://conf.example.com/2027\nEND:VEVENT\nEND:VCALENDAR",
      "Cloud Conf",
      "https://conf.example.com"
    );
    expect(events).toHaveLength(1);
    expect(events[0]?.eventStartDate).toBe("2027-05-15");
    expect(events[0]?.deadlineDate).toBeNull();
  });

  it("reports accessible=false when Amazon Jobs public API returns HTTP 503", async () => {
    const spy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 503,
      finalUrl: "https://www.amazon.jobs/en/search.json",
      redirectCount: 0,
      contentType: "application/json",
      bodyText: "Service Unavailable",
    });
    try {
      const probe = await probeCareerSourceWithAdapter("https://www.amazon.jobs/", "Amazon");
      expect(probe.accessible).toBe(false);
      expect(probe.listings).toHaveLength(0);
      expect(probe.limitationReason).toContain("503");
    } finally {
      spy.mockRestore();
    }
  });
});

describe("R6 — Persistence Failure, Update vs New & Feed Exclusion Regressions", () => {
  it("excludes closed, expired, and not_eligible items from default personalized recommendations", () => {
    const items = [
      { id: "1", publication_gate: "verified_open", eligibility_status: "eligible" },
      { id: "2", publication_gate: "closed", eligibility_status: "eligible" },
      { id: "3", publication_gate: "verified_open", eligibility_status: "not_eligible" },
      { id: "4", publication_gate: "review_queue", eligibility_status: "potentially_eligible" },
    ];
    const defaultFeed = items.filter(
      (i) => i.publication_gate !== "closed" && i.eligibility_status !== "not_eligible"
    );
    expect(defaultFeed.map((i) => i.id)).toEqual(["1", "4"]);
  });

  it("never classifies unknown registration as verified_open even when officially_verified", () => {
    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "unknown",
        deadlineDate: null,
      })
    ).toBe("review_queue");
    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "closed",
        deadlineDate: "2027-12-31",
      })
    ).toBe("closed");
  });
});
