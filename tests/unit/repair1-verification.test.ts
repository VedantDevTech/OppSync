import { describe, expect, it } from "vitest";
import {
  classifySourceUrlType,
  verifyListingAvailabilityFromHtml,
} from "@/services/ai/verification.service";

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
