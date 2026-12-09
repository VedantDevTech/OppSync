import { describe, expect, it } from "vitest";
import {
  escapeCsvCell,
  getSampleOpportunityCsvTemplate,
  opportunitiesToCsv,
  parseCsvMatrix,
} from "@/lib/utils/csv";
import {
  buildDedupeFingerprint,
  normalizeUrlForDedupe,
  sanitizeExternalUrl,
} from "@/lib/utils/dedupe";
import type { OpportunityRecord } from "@/types/opportunities";

describe("Duplicate Detection & URL Sanitization", () => {
  it("normalizes URLs by stripping tracking query params and trailing slashes", () => {
    const a = normalizeUrlForDedupe(
      "https://www.Careers.Example.com/jobs/123/?utm_source=linkedin&ref=abc"
    );
    const b = normalizeUrlForDedupe("https://careers.example.com/jobs/123");
    expect(a).toBe("careers.example.com/jobs/123");
    expect(a).toBe(b);
  });

  it("rejects unsafe protocols in sanitizeExternalUrl", () => {
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeExternalUrl("data:text/html,hi")).toBeNull();
    expect(sanitizeExternalUrl("file:///etc/passwd")).toBeNull();
    expect(sanitizeExternalUrl("https://oppsync.app/apply")).toBe(
      "https://oppsync.app/apply"
    );
  });

  it("builds deterministic dedupe fingerprints", () => {
    const f1 = buildDedupeFingerprint({
      title: "Software Engineering Intern!",
      organization: "Atlassian Inc.",
      edition: "2027",
    });
    const f2 = buildDedupeFingerprint({
      title: "software engineering intern",
      organization: "Atlassian Inc",
      edition: "2027",
    });
    expect(f1).toBe(f2);
  });
});

describe("CSV Formula Injection Protection & Parsing", () => {
  it("prefixes spreadsheet formula characters with a single quote", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(escapeCsvCell("=SUM(A1,B1)")).toBe('"\'=SUM(A1,B1)"');
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
  });

  it("generates and parses sample CSV template cleanly", () => {
    const template = getSampleOpportunityCsvTemplate();
    const matrix = parseCsvMatrix(template);
    expect(matrix.length).toBe(2);
    expect(matrix[0]?.[0]).toBe("title");
    expect(matrix[1]?.[0]).toContain("Software Engineering Intern");
  });

  it("exports opportunities to formula-safe CSV", () => {
    const fakeOpp = {
      title: "=HYPERLINK(\"http://evil\")",
      organization: "TestOrg",
      priority: "high",
      application_status: "saved",
      verification_status: "user_provided",
      registration_status: "open",
      deadline_date: "2027-01-10",
      deadline_precision: "date",
      participation_mode: "online",
      required_skills: ["TypeScript"],
    } as unknown as OpportunityRecord;

    const csv = opportunitiesToCsv([fakeOpp]);
    expect(csv).toContain("'=HYPERLINK");
  });
});
