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
      finalUrl: "https://careers.google.com/jobs/results/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Intern</title><body><h1>Software Intern 123</h1><p>Applications are closed.</p></body></html>`,
    });

    try {
      const res = await verifyExtractedOpportunity({
        supabase: {} as never,
        userId: "u1",
        submittedUrl: "https://careers.google.com/jobs/results/123",
        enableGroundingSearch: true,
        candidate: {
          title: "Software Intern",
          organization: "Google",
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
          officialWebsite: "https://careers.google.com/jobs/results/123",
          applicationUrl: "https://careers.google.com/jobs/results/123",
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

describe("Repair 1.2 — Explicit Trust, Listing-Bound Controls & Scoped Grounding", () => {
  it("1.2-A: rejects unknown org brand-label/TLD/ATS-slug trust while supporting explicit & corroborated onboarding", () => {
    expect(classifySourceUrlType("https://randomstartup.com/jobs/123", "RandomStartup")).not.toBe("official");
    expect(classifySourceUrlType("https://careers.unknowncorp.io/jobs/123", "UnknownCorp")).not.toBe("official");
    expect(classifySourceUrlType("https://boards.greenhouse.io/randomstartup/jobs/123", "RandomStartup")).not.toBe("official");
    expect(classifySourceUrlType("https://randomstartup.edu/jobs/123", "RandomStartup")).not.toBe("official");

    // Positive controls: known supported employers & ATS tenants
    expect(classifySourceUrlType("https://boards.greenhouse.io/stripe/jobs/123", "Stripe")).toBe("official");
    expect(classifySourceUrlType("https://jobs.lever.co/openai/abc", "OpenAI")).toBe("official");
    expect(classifySourceUrlType("https://www.amazon.jobs/en/jobs/123", "Amazon")).toBe("official");

    // Evidence-backed onboarding of a newly corroborated domain
    expect(
      classifySourceUrlType("https://careers.newpartner.io/jobs/123", "NewPartner", {
        corroboratedDomains: ["careers.newpartner.io"],
      })
    ).toBe("official");
  });

  it("1.2-B: rejects generic /apply and protocol-relative //evil.com links when listing binding is required; preserves nonnumeric IDs", () => {
    const genericApply = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.google.com/jobs/results/123",
      finalUrl: "https://careers.google.com/jobs/results/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="/apply">Apply</a></body></html>`,
    });
    expect(genericApply.isOpen).toBe(false);

    const protocolRelativeExternal = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.google.com/jobs/results/123",
      finalUrl: "https://careers.google.com/jobs/results/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="//evil-tracker.com/apply/123">Apply</a></body></html>`,
    });
    expect(protocolRelativeExternal.isOpen).toBe(false);

    // Positive control: nonnumeric listing ID preserved
    const nonNumeric = verifyListingAvailabilityFromHtml({
      title: "Platform Engineering Intern",
      targetUrl: "https://careers.google.com/jobs/platform-eng-intern-2026",
      finalUrl: "https://careers.google.com/jobs/platform-eng-intern-2026",
      statusCode: 200,
      html: `<html><title>Platform Engineering Intern</title><body><h1>Platform Engineering Intern</h1><a href="/jobs/platform-eng-intern-2026/apply">Apply Now</a></body></html>`,
    });
    expect(nonNumeric.isVerifiedListing).toBe(true);
    expect(nonNumeric.isOpen).toBe(true);
    expect(nonNumeric.registrationStatus).toBe("open");
  });

  it("1.2-C: separate primary URL must not inherit trust from a different official grounding URL", async () => {
    const gSpy = vi.spyOn(groundingService, "runGoogleSearchGroundingCheck").mockResolvedValue({
      groundingQueries: ["Google Software Intern"],
      groundingUrls: ["https://careers.google.com/jobs/results/999"],
      result: {
        verificationStatus: "officially_verified",
        registrationStatus: "open",
        officialDomainVerified: true,
        summary: "Found official Google listing",
        evidence: [
          {
            field: "applicationLink",
            value: "https://careers.google.com/jobs/results/999",
            sourceUrl: "https://careers.google.com/jobs/results/999",
            sourceType: "official",
            evidenceExcerpt: "Official Google Careers",
            verificationStatus: "verified",
          },
        ],
        conflicts: [],
      },
    } as never);
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://untrusted-mirror.com/jobs/999",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Intern</title><body><h1>Software Intern 999</h1><a href="/jobs/999/apply">Apply</a></body></html>`,
    });

    try {
      const res = await verifyExtractedOpportunity({
        supabase: {} as never,
        userId: "u1",
        submittedUrl: "https://untrusted-mirror.com/jobs/999",
        enableGroundingSearch: true,
        candidate: {
          title: "Software Intern",
          organization: "Google",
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
          officialWebsite: "https://untrusted-mirror.com/jobs/999",
          applicationUrl: "https://untrusted-mirror.com/jobs/999",
          sourceUrls: ["https://untrusted-mirror.com/jobs/999"],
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
          tags: ["req:999"],
          missingFields: [],
          warnings: [],
          aiRecommendations: [],
        },
      });
      expect(res.officialDomainVerified).toBe(false);
      expect(res.status).not.toBe("officially_verified");
      expect(res.registrationStatus).not.toBe("open");
    } finally {
      gSpy.mockRestore();
      fSpy.mockRestore();
    }
  });
});

describe("Repair 1.2 Closure — Nexa Review Corrections", () => {
  it("Nexa-1: enforces exact ATS host+tenant pairs, exact listing ID binding, complete event path segments, and ATS cross-tenant rejection", () => {
    // Reject tenant-name prefix and cross-provider tenant slug transfer
    expect(classifySourceUrlType("https://boards.greenhouse.io/stripe-fake/jobs/123", "Stripe")).not.toBe("official");
    expect(classifySourceUrlType("https://jobs.lever.co/stripe/jobs/123", "Stripe")).not.toBe("official");

    // Reject arbitrary substring (?ref=123) or two-word aria-label binding on generic /apply
    const substringRef = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.google.com/jobs/results/123",
      finalUrl: "https://careers.google.com/jobs/results/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="/apply?ref=123" aria-label="Backend Intern">Apply</a></body></html>`,
    });
    expect(substringRef.isOpen).toBe(false);

    // Reject raw event path prefix collision (/events/summit vs /events/summit-fake/register)
    const prefixCollision = verifyListingAvailabilityFromHtml({
      title: "AWS Summit",
      targetUrl: "https://aws.amazon.com/events/summit",
      finalUrl: "https://aws.amazon.com/events/summit",
      statusCode: 200,
      html: `<html><title>AWS Summit</title><body><h1>AWS Summit</h1><a href="/events/summit-fake/register">Register</a></body></html>`,
    });
    expect(prefixCollision.isOpen).toBe(false);

    // Reject cross-tenant ATS apply link sharing greenhouse.io apex
    const crossTenantAts = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://boards.greenhouse.io/stripe/jobs/123",
      finalUrl: "https://boards.greenhouse.io/stripe/jobs/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><a href="https://boards.greenhouse.io/othercompany/jobs/123/apply">Apply</a></body></html>`,
    });
    expect(crossTenantAts.isOpen).toBe(false);

    // Positive control: documented hidden input form binding + complete event segment
    const formHiddenBinding = verifyListingAvailabilityFromHtml({
      title: "Backend Intern",
      targetUrl: "https://careers.google.com/jobs/results/123",
      finalUrl: "https://careers.google.com/jobs/results/123",
      statusCode: 200,
      requisitionId: "123",
      html: `<html><title>Backend Intern</title><body><h1>Backend Intern 123</h1><form action="/apply"><input type="hidden" name="jobId" value="123" /><button type="submit">Apply</button></form></body></html>`,
    });
    expect(formHiddenBinding.isOpen).toBe(true);
    expect(formHiddenBinding.registrationStatus).toBe("open");
  });

  it("Nexa-2: valid official posting must not lend verified status to an unrelated candidate applicationUrl", async () => {
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.google.com/jobs/results/123",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Software Intern</title><body><h1>Software Intern 123</h1><a href="https://careers.google.com/jobs/results/123/apply">Apply Now</a></body></html>`,
    });

    try {
      const res = await verifyExtractedOpportunity({
        supabase: {} as never,
        userId: "u1",
        submittedUrl: "https://careers.google.com/jobs/results/123",
        enableGroundingSearch: false,
        candidate: {
          title: "Software Intern",
          organization: "Google",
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
          officialWebsite: "https://careers.google.com/jobs/results/123",
          applicationUrl: "https://unrelated-apply.com/steal-apply",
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
          tags: ["req:123"],
          missingFields: [],
          warnings: [],
          aiRecommendations: [],
        },
      });

      expect(res.status).toBe("officially_verified");
      expect(res.registrationStatus).toBe("open");
      expect(res.verifiedApplicationUrl).toBe("https://careers.google.com/jobs/results/123/apply");
      const unverifiedAppEv = res.evidence.find(
        (e) => e.field === "applicationLink" && e.value === "https://unrelated-apply.com/steal-apply"
      );
      expect(unverifiedAppEv?.verificationStatus).not.toBe("verified");
    } finally {
      fSpy.mockRestore();
    }
  });

  it("Nexa-3: passes corroboratedDomains consistently to initial classifier", async () => {
    const fSpy = vi.spyOn(ssrf, "safeFetchPublicWebPage").mockResolvedValue({
      statusCode: 200,
      finalUrl: "https://careers.newpartner.io/jobs/555",
      redirectCount: 0,
      contentType: "text/html",
      bodyText: `<html><title>Cloud Intern</title><body><h1>Cloud Intern 555</h1><a href="/jobs/555/apply">Apply</a></body></html>`,
    });

    try {
      const res = await verifyExtractedOpportunity({
        supabase: {} as never,
        userId: "u1",
        submittedUrl: "https://careers.newpartner.io/jobs/555",
        enableGroundingSearch: false,
        corroboratedDomains: ["careers.newpartner.io"],
        candidate: {
          title: "Cloud Intern",
          organization: "NewPartner",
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
          officialWebsite: "https://careers.newpartner.io/jobs/555",
          applicationUrl: "https://careers.newpartner.io/jobs/555",
          sourceUrls: ["https://careers.newpartner.io/jobs/555"],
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
          location: "Remote",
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
          tags: ["req:555"],
          missingFields: [],
          warnings: [],
          aiRecommendations: [],
        },
      });
      expect(res.officialDomainVerified).toBe(true);
      expect(res.status).toBe("officially_verified");
      expect(res.verifiedApplicationUrl).toBe("https://careers.newpartner.io/jobs/555/apply");
    } finally {
      fSpy.mockRestore();
    }
  });
});
