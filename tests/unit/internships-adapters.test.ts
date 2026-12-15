import { describe, expect, it } from "vitest";
import {
  detectPortalAdapter,
  extractJsonLdJobPostings,
  isInternshipCandidateTitle,
  parseRssFeedListings,
} from "@/services/discovery/adapters.service";
import {
  computeExplainableInternshipRelevance,
  computeNextScheduledScanAt,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import {
  filterExtractedCandidateByPreferences,
  mapPreferencesToCountryCodes,
  matchesLocationPreferences,
} from "@/services/discovery/relevance-filter";
import type { InternshipSearchPreferencesRecord } from "@/types/internships";

describe("Phase 6 Source Adapters & Normalization", () => {
  it("detects Greenhouse, Lever, Workday, RSS, university, and generic HTML portals", () => {
    expect(detectPortalAdapter("https://boards.greenhouse.io/stripe")).toMatchObject({
      adapterName: "greenhouse_public_api",
      sourceType: "ats_board",
      preferredMethod: "public_ats_api",
    });

    expect(detectPortalAdapter("https://jobs.lever.co/openai")).toMatchObject({
      adapterName: "lever_public_api",
      sourceType: "ats_board",
    });

    expect(detectPortalAdapter("https://company.myworkdayjobs.com/en-US/Careers")).toMatchObject({
      adapterName: "workday_portal",
      preferredMethod: "google_search",
    });

    expect(detectPortalAdapter("https://careers.example.com/jobs/feed.xml")).toMatchObject({
      adapterName: "rss_atom_feed",
      sourceType: "rss_feed",
    });

    expect(detectPortalAdapter("https://placements.iitb.ac.in/internships")).toMatchObject({
      adapterName: "university_portal",
      sourceType: "university_portal",
    });

    expect(detectPortalAdapter("https://careers.acme.com/students")).toMatchObject({
      adapterName: "generic_html_jsonld",
      sourceType: "company_careers",
    });

    expect(detectPortalAdapter("https://www.amazon.jobs/")).toMatchObject({
      adapterName: "amazon_jobs_public",
      sourceType: "company_careers",
      preferredMethod: "public_ats_api",
    });

    expect(
      detectPortalAdapter("https://www.google.com/about/careers/applications/jobs/results")
    ).toMatchObject({
      adapterName: "google_careers_public",
      sourceType: "company_careers",
      preferredMethod: "public_html",
    });

    expect(
      matchesLocationPreferences(
        "Remote",
        { preferredLocations: ["India", "Remote"], allowRemote: true },
        "2026 U.S. Summer Internship"
      )
    ).toBe(false);
    expect(
      matchesLocationPreferences(
        "Remote",
        { preferredLocations: ["India", "Remote"], allowRemote: true },
        "Software Intern"
      )
    ).toBe(false);
    expect(
      matchesLocationPreferences(
        "Remote, Worldwide",
        { preferredLocations: ["India", "Remote"], allowRemote: true },
        "Software Intern"
      )
    ).toBe(true);

    expect(
      mapPreferencesToCountryCodes({
        preferredLocations: ["India", "Bengaluru", "Remote"],
      })
    ).toEqual(["IND"]);
    expect(mapPreferencesToCountryCodes({})).toEqual([]);

    const baseCand = {
      organization: "Amazon",
      category: "Internship",
      subcategory: "Software Development",
      shortDescription: "Software internship",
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
      officialWebsite: "https://www.amazon.jobs/en/jobs/10498382/sde-intern",
      applicationUrl: "https://www.amazon.jobs/en/jobs/10498382/sde-intern",
      sourceUrls: ["https://www.amazon.jobs/en/jobs/10498382/sde-intern"],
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
      participationMode: "unknown" as const,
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
    const indiaTechCtx = {
      preferredLocations: ["India", "Bengaluru", "Remote"],
      preferredRoles: ["Software Engineering", "AI & Machine Learning"],
      allowRemote: true,
    };

    expect(
      filterExtractedCandidateByPreferences(
        { ...baseCand, title: "Operations Intern", location: "Frankenthal, DEU" },
        indiaTechCtx
      ).accepted
    ).toBe(false);
    expect(
      filterExtractedCandidateByPreferences(
        { ...baseCand, title: "WHS Intern", location: "Rugby, GBR" },
        indiaTechCtx
      ).accepted
    ).toBe(false);
    expect(
      filterExtractedCandidateByPreferences(
        {
          ...baseCand,
          title: "Students - Google Careers",
          officialWebsite: "https://careers.google.com/students/",
          applicationUrl: "https://careers.google.com/students/",
          sourceUrls: ["https://careers.google.com/students/"],
          location: "India",
        },
        indiaTechCtx
      ).accepted
    ).toBe(false);
    expect(
      filterExtractedCandidateByPreferences(
        {
          ...baseCand,
          title: "Software Engineering Intern",
          location: "Bengaluru, Karnataka, IND",
        },
        indiaTechCtx
      ).accepted
    ).toBe(true);
  });

  it("extracts Schema.org JobPosting JSON-LD records cleanly", () => {
    const html = `
      <html><head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "JobPosting",
            "title": "Software Engineering Intern 2027",
            "hiringOrganization": { "@type": "Organization", "name": "Acme Corp" },
            "url": "/jobs/swe-intern",
            "datePosted": "2026-12-01",
            "validThrough": "2027-01-15",
            "jobLocation": { "address": { "addressLocality": "Bengaluru" } }
          }
        </script>
      </head><body></body></html>
    `;
    const jobs = extractJsonLdJobPostings(html, "Fallback Org", "https://careers.acme.com");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      title: "Software Engineering Intern 2027",
      companyName: "Acme Corp",
      url: "https://careers.acme.com/jobs/swe-intern",
      postingDate: "2026-12-01",
      deadlineDate: "2027-01-15",
      locationText: "Bengaluru",
    });
  });

  it("parses Atom/RSS feeds safely", () => {
    const xml = `
      <rss><channel>
        <item>
          <title><![CDATA[Data Science Summer Intern]]></title>
          <link>https://jobs.example.com/ds-intern</link>
          <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;
    const listings = parseRssFeedListings(xml, "Example");
    expect(listings).toHaveLength(1);
    expect(listings[0]?.title).toBe("Data Science Summer Intern");
    expect(listings[0]?.postingDate).toBe("2026-12-01");
  });

  it("filters student/internship candidate titles from senior full-time noise", () => {
    expect(isInternshipCandidateTitle("Software Engineering Intern - Summer 2027")).toBe(true);
    expect(isInternshipCandidateTitle("STEP Apprenticeship Program")).toBe(true);
    expect(isInternshipCandidateTitle("Principal Staff Software Engineer")).toBe(false);
  });
});

describe("Phase 6 Publication Gate, Schedule & Explainable Relevance", () => {
  it("computes next scheduled scan timestamps accurately", () => {
    const base = new Date("2026-12-06T08:00:00.000Z");
    expect(computeNextScheduledScanAt("manual", null, base)).toBeNull();
    expect(computeNextScheduledScanAt("6h", null, base)).toBe("2026-12-06T14:00:00.000Z");
    expect(computeNextScheduledScanAt("daily", null, base)).toBe("2026-12-07T08:00:00.000Z");
    expect(computeNextScheduledScanAt("custom", 2, base)).toBe("2026-12-06T14:00:00.000Z");
  });

  it("separates verified_open, upcoming, review_queue, closed, and suspicious strictly", () => {
    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        deadlineDate: "2028-01-01",
        eligibilityStatus: "eligible",
      })
    ).toBe("verified_open");

    expect(
      determinePublicationGate({
        verificationStatus: "partially_verified",
        registrationStatus: "open",
        deadlineDate: "2028-01-01",
      })
    ).toBe("review_queue");

    expect(
      determinePublicationGate({
        verificationStatus: "upcoming_announcement",
        registrationStatus: "upcoming",
        deadlineDate: null,
      })
    ).toBe("upcoming");

    expect(
      determinePublicationGate({
        verificationStatus: "suspicious",
        registrationStatus: "open",
        deadlineDate: null,
      })
    ).toBe("suspicious");

    expect(
      determinePublicationGate({
        verificationStatus: "officially_verified",
        registrationStatus: "closed",
        deadlineDate: null,
      })
    ).toBe("closed");
  });

  it("produces transparent weighted relevance score without claiming hiring probability", () => {
    const searchPrefs: InternshipSearchPreferencesRecord = {
      user_id: "u1",
      preferred_roles: ["Software Engineering"],
      preferred_locations: ["Bengaluru"],
      preferred_cities: [],
      preferred_countries: [],
      allow_remote: true,
      allow_hybrid: true,
      allow_onsite: true,
      willing_to_relocate: false,
      work_authorization: null,
      paid_only: false,
      min_stipend_numeric: null,
      preferred_duration: null,
      availability_start: null,
      availability_end: null,
      full_time_available: true,
      part_time_available: false,
      notify_mode: "daily_digest",
      notify_eligible_only: true,
      min_relevance_threshold: 40,
    };

    const res = computeExplainableInternshipRelevance({
      title: "Software Engineering Intern",
      companyName: "Stripe",
      locationText: "Bengaluru, India",
      workMode: "onsite",
      skillMatch: {
        matchingRequired: ["TypeScript", "SQL"],
        matchingPreferred: ["React"],
        missingRequired: [],
        missingPreferred: [],
      },
      searchPrefs,
      followedCompanies: ["Stripe"],
    });

    expect(res.score).toBe(100);
    expect(res.explanation).toContain("Required skills 2/2");
    expect(res.explanation).toContain("Target company");
    expect(res.explanation.toLowerCase()).not.toContain("hiring probability");
  });
});
