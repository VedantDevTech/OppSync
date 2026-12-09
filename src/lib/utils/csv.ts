import type { OpportunityRecord } from "@/types/opportunities";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Neutralize spreadsheet formula injection (CWE-1236)
  if (FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(",") || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const CSV_EXPORT_HEADERS = [
  "title",
  "organization",
  "category",
  "priority",
  "application_status",
  "verification_status",
  "registration_status",
  "deadline_date",
  "deadline_precision",
  "participation_mode",
  "location_text",
  "application_url",
  "source_url",
  "stipend_text",
  "prize_text",
  "required_skills",
  "short_description",
] as const;

export function opportunitiesToCsv(records: OpportunityRecord[]): string {
  const rows = [
    CSV_EXPORT_HEADERS.join(","),
    ...records.map((r) =>
      [
        r.title,
        r.organization ?? "",
        r.category?.name ?? "",
        r.priority,
        r.application_status,
        r.verification_status,
        r.registration_status,
        r.deadline_date ?? "",
        r.deadline_precision,
        r.participation_mode,
        r.location_text ?? "",
        r.application_url ?? "",
        r.source_url ?? "",
        r.stipend_text ?? "",
        r.prize_text ?? "",
        (r.required_skills ?? []).join("; "),
        r.short_description ?? "",
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];
  return rows.join("\r\n");
}

export function getSampleOpportunityCsvTemplate(): string {
  return [
    CSV_EXPORT_HEADERS.join(","),
    [
      "Software Engineering Intern (Sample Template)",
      "Example Cloud Corp",
      "Internships",
      "high",
      "interested",
      "user_provided",
      "open",
      "2027-01-15",
      "date",
      "hybrid",
      "Bengaluru",
      "https://careers.example.com/swe-intern",
      "https://careers.example.com/swe-intern",
      "45000 INR/month",
      "",
      "TypeScript; SQL; React",
      "12-week summer engineering internship.",
    ]
      .map(escapeCsvCell)
      .join(","),
  ].join("\r\n");
}

export function parseCsvMatrix(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}
