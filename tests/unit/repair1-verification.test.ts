import { describe, expect, it, vi } from "vitest";
import {
  classifySourceUrlType,
  verifyExtractedOpportunity,
  verifyListingAvailabilityFromHtml,
} from "@/services/ai/verification.service";
import * as groundingService from "@/services/ai/grounding.service";
import * as ssrf from "@/lib/security/ssrf";

describe("Repair 1 — Verification Engine Defect Reproduction & Positive Control", () => {
  it("1. rejects expired JobPosting JSON-LD containing validThrough: 2020-01-01", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.google.com/jobs/results/12345-software-engineering-intern",
      finalUrl: "https://careers.google.com/jobs/results/12345-software-engineering-intern",
      statusCode: 200,
      requisitionId: "12345",
      html: `
        <html>
          <head>
            <title>Software Engineering Intern</title>
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@type": "JobPosting",
                "title": "Software Engineering Intern",
                "validThrough": "2020-01-01"
              }
            </script>
          </head>
          <body><h1>Software Engineering Intern</h1></body>
        </html>
      `,
    });
    expect(res.isOpen).toBe(false);
    expect(res.registrationStatus).toBe("closed");
  });

  it("2. rejects disabled Apply buttons and aria-disabled apply links", () => {
    const disabledBtn = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://boards.greenhouse.io/acme/jobs/123",
      finalUrl: "https://boards.greenhouse.io/acme/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `
        <html><head><title>Software Engineering Intern</title></head>
        <body>
          <h1>Software Engineering Intern (Req 123)</h1>
          <button disabled type="button">Apply Now</button>
          <button aria-disabled="true" type="button">Apply</button>
          <a href="/acme/jobs/123/apply" aria-disabled="true" class="btn disabled">Apply</a>
        </body></html>
      `,
    });
    expect(disabledBtn.isOpen).toBe(false);
    expect(disabledBtn.registrationStatus).toBe("unknown");
  });

  it("3. rejects application links belonging to unrelated vacancies", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/123/software-engineering-intern",
      finalUrl: "https://careers.example.com/jobs/123/software-engineering-intern",
      statusCode: 200,
      requisitionId: "123",
      html: `
        <html><head><title>Software Engineering Intern</title></head>
        <body>
          <h1>Software Engineering Intern (123)</h1>
          <a href="https://careers.example.com/jobs/999/apply">Apply Now</a>
        </body></html>
      `,
    });
    expect(res.isOpen).toBe(false);
    expect(res.registrationStatus).toBe("unknown");
  });

  it("4. rejects redirects from requisition 123 to requisition 456 even when titles match", () => {
    const res = verifyListingAvailabilityFromHtml({
      title: "Software Engineering Intern",
      targetUrl: "https://careers.example.com/jobs/123/software-engineering-intern",
      finalUrl: "https://careers.example.com/jobs/456/software-engineering-intern",
      statusCode: 200,
      requisitionId: "123",
      html: `
        <html><head><title>Software Engineering Intern</title></head>
        <body>
          <h1>Software Engineering Intern (456)</h1>
          <a href="https://careers.example.com/jobs/456/apply">Apply Now</a>
        </body></html>
      `,
    });
    expect(res.isVerifiedListing).toBe(false);
    expect(res.isOpen).toBe(false);
  });

  it("5. does not classify unrelated .org websites as official sources", () => {
    expect(classifySourceUrlType("https://random-blog.org/google-intern", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://opensource-aggregator.org/jobs/123", "Acme")).not.toBe("official");
  });

  it("6. does not classify lookalike domains containing the organization name as official sources", () => {
    expect(classifySourceUrlType("https://google-careers-apply.com/intern", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://amazonjobs-india.net/jobs/123", "Amazon")).not.toBe("official");
    expect(classifySourceUrlType("https://fake-microsoft-hiring.info/apply", "Microsoft")).not.toBe("official");
  });

  it("7. positive control: verifies a genuine open listing on an official domain with corroborated apply evidence", () => {
    expect(
      classifySourceUrlType(
        "https://www.google.com/about/careers/applications/jobs/results/139460656104383174-solutions-intern",
        "Google"
      )
    ).toBe("official");
    expect(classifySourceUrlType("https://boards.greenhouse.io/stripe/jobs/7654321", "Stripe")).toBe("official");

    const openRes = verifyListingAvailabilityFromHtml({
      title: "Customer and Partner Solutions Engineering Intern",
      targetUrl: "https://www.google.com/about/careers/applications/jobs/results/139460656104383174-customer-and-partner-solutions-engineering-intern",
      finalUrl: "https://www.google.com/about/careers/applications/jobs/results/139460656104383174-customer-and-partner-solutions-engineering-intern",
      statusCode: 200,
      requisitionId: "139460656104383174",
      html: `
        <html>
          <head>
            <title>Customer and Partner Solutions Engineering Intern - Google Careers</title>
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@type": "JobPosting",
                "title": "Customer and Partner Solutions Engineering Intern",
                "validThrough": "2027-06-30"
              }
            </script>
          </head>
          <body>
            <h1>Customer and Partner Solutions Engineering Intern</h1>
            <p>Job ID: 139460656104383174</p>
            <a href="https://www.google.com/about/careers/applications/signin?jobId=139460656104383174">Apply</a>
          </body>
        </html>
      `,
    });
    expect(openRes.isVerifiedListing).toBe(true);
    expect(openRes.isOpen).toBe(true);
    expect(openRes.registrationStatus).toBe("open");
  });
});

describe("Repair 1.1 — Source Authenticity, Listing-Bound Availability & Grounding Bypass", () => {
  it("A1-A5: rejects non-official TLDs, unrelated .edu, cross-org official hosts, and wrong ATS tenants", () => {
    expect(classifySourceUrlType("https://google.xyz/intern", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://careers.google.example/intern", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://unrelated.edu/google-intern", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://www.amazon.jobs/en/jobs/123", "Google")).not.toBe("official");
    expect(classifySourceUrlType("https://boards.greenhouse.io/othercompany/jobs/123", "Stripe")).not.toBe("official");
    expect(classifySourceUrlType("https://jobs.lever.co/othercompany/abc", "Stripe")).not.toBe("official");

    // Positive controls
    expect(classifySourceUrlType("https://boards.greenhouse.io/stripe/jobs/123", "Stripe")).toBe("official");
    expect(classifySourceUrlType("https://jobs.lever.co/openai/abc", "OpenAI")).toBe("official");
    expect(classifySourceUrlType("https://careers.google.com/jobs/results/123", "Google")).toBe("official");
  });

  it("B1-B5: rejects placeholder #, external apply links, unbound buttons, how-to-apply, and disabled fieldsets", () => {
    const hashHref = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="#">Apply</a></body></html>`,
    });
    expect(hashHref.isOpen).toBe(false);

    const externalApply = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="https://unrelated-tracker.com/apply/123">Apply</a></body></html>`,
    });
    expect(externalApply.isOpen).toBe(false);

    const unboundButton = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><button type="button">Apply</button></body></html>`,
    });
    expect(unboundButton.isOpen).toBe(false);

    const howToApply = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="/how-to-apply">How to apply</a></body></html>`,
    });
    expect(howToApply.isOpen).toBe(false);

    const disabledFieldset = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><form action="/jobs/123/apply"><fieldset disabled><button type="submit">Apply Now</button></fieldset></form></body></html>`,
    });
    expect(disabledFieldset.isOpen).toBe(false);
  });

  it("B6-B9: rejects bare JobPosting without availability, mismatched JobPosting, cross-domain redirect, and req-losing redirect", () => {
    const bareJobPosting = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><head><title>Backend Intern</title><script type="application/ld+json">{"@type":"JobPosting","title":"Backend Intern"}</script></head><body><h1>Backend Intern 123</h1></body></html>`,
    });
    expect(bareJobPosting.isOpen).toBe(false);

    const otherJobPosting = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><head><title>Backend Intern</title><script type="application/ld+json">{"@type":"JobPosting","title":"Senior Sales Director","validThrough":"2020-01-01"}</script></head><body><h1>Backend Intern 123</h1><a href="/jobs/123/apply">Apply</a></body></html>`,
    });
    // Unrelated expired JobPosting must NOT close the target Backend Intern listing!
    expect(otherJobPosting.registrationStatus).toBe("open");
    expect(otherJobPosting.isOpen).toBe(true);

    const unrelatedDomainRedirect = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://other-unrelated.com/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="https://other-unrelated.com/jobs/123/apply">Apply</a></body></html>`,
    });
    expect(unrelatedDomainRedirect.isVerifiedListing).toBe(false);
    expect(unrelatedDomainRedirect.isOpen).toBe(false);

    const reqLostRedirect = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.acme.com/jobs/123",
      finalUrl: "https://careers.acme.com/talent-network",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern</h1><a href="/apply">Apply</a></body></html>`,
    });
    expect(reqLostRedirect.isVerifiedListing).toBe(false);
    expect(reqLostRedirect.isOpen).toBe(false);
  });

  it("B-positive: supports legitimate open hackathon/event or listing without numeric requisition ID", () => {
    const hackathonRes = verifyListingAvailabilityFromHtml({
      title: "AWS Summit Bengaluru 2026",
      targetUrl: "https://aws.amazon.com/events/summits/bengaluru/",
      finalUrl: "https://aws.amazon.com/events/summits/bengaluru/",
      statusCode: 200,
      html: `
        <html><head><title>AWS Summit Bengaluru 2026</title></head>
        <body>
          <h1>AWS Summit Bengaluru 2026</h1>
          <a href="https://aws.amazon.com/events/summits/bengaluru/register">Register now</a>
        </body></html>
      `,
    });
    expect(hackathonRes.isVerifiedListing).toBe(true);
    expect(hackathonRes.isOpen).toBe(true);
    expect(hackathonRes.registrationStatus).toBe("open");
  });

  it("C: grounding cannot bypass deterministic availability verification to mark open", async () => {
    const gSpy = vi.spyOn(groundingService, "runGoogleSearchGroundingCheck").mockResolvedValue({
      groundingQueries: ["Acme Software Intern"],
      groundingUrls: ["https://careers.acme.com/jobs/123"],
      result: {
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        officialDomainVerified: true,
        summary: "Grounding claims open",
        evidence: [
          {
            field: "applicationLink",
            value: "https://careers.acme.com/jobs/123",
            sourceUrl: "https://careers.acme.com/jobs/123",
            sourceType: "official",
            evidenceExcerpt: "Found via grounding",
            verificationStatus: "verified",
          },
        ],
        conflicts: [],
      },
    } as never);
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.acme.com/jobs/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Intern</title><body><h1>Software Intern 123</h1><p>Applications are closed.</p></body></html>`,
    });

    try {
      const res = await verifyExtractedOpportunity({
        supabase: {} as never,
        userId: "u1",
        submittedUrl: "https://careers.acme.com/jobs/123",
        enableGroundingSearch: true,
        candidate: {
          title: "Software Intern",
          organization: "Acme",
          category: "Internship",
          subcategory: null,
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
          officialWebsite: "https://careers.acme.com/jobs/123",
          applicationUrl: "https://careers.acme.com/jobs/123",
          sourceUrls: ["https://careers.acme.com/jobs/123"],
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
          tags: ["req:123"],
          missingFields: [],
          warnings: [],
          aiRecommendations: [],
        },
      });
      expect(res.registrationStatus).toBe("closed");
    } finally {
      gSpy.mockRestore();
      fSpy.mockRestore();
    }
  });
});
