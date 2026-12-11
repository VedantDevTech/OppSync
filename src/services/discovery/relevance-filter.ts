import type { ExtractedOpportunityCandidate } from "@/types/ai";

export interface SourceSearchContext {
  preferredLocations?: string[];
  preferredCountries?: string[];
  preferredRoles?: string[];
  excludedKeywords?: string[];
  monitoringInstructions?: string | null;
  allowRemote?: boolean;
}

const COUNTRY_ALIASES: Array<{ code: string; tokens: string[] }> = [
  {
    code: "IND",
    tokens: [
      "india",
      "ind",
      "bengaluru",
      "bangalore",
      "hyderabad",
      "pune",
      "mumbai",
      "chennai",
      "gurugram",
      "gurgaon",
      "noida",
      "delhi",
      "new delhi",
      "kolkata",
      "ahmedabad",
    ],
  },
  {
    code: "USA",
    tokens: [
      "united states",
      "usa",
      "u.s.",
      "california",
      "seattle",
      "new york",
      "san francisco",
      "austin",
      "boston",
      "texas",
      "washington",
      "redmond",
      "mountain view",
    ],
  },
  {
    code: "GBR",
    tokens: ["united kingdom", "uk", "gbr", "england", "london", "manchester", "rugby"],
  },
  {
    code: "DEU",
    tokens: ["germany", "deu", "berlin", "munich", "frankfurt", "hamburg", "rhineland"],
  },
  {
    code: "CAN",
    tokens: ["canada", "can", "toronto", "vancouver", "montreal", "ottawa"],
  },
  {
    code: "SGP",
    tokens: ["singapore", "sgp"],
  },
  {
    code: "ESP",
    tokens: ["spain", "esp", "madrid", "barcelona"],
  },
  {
    code: "MEX",
    tokens: ["mexico", "mex", "mexico city"],
  },
];

const TECH_ROLE_HINTS = [
  "software",
  "engineer",
  "developer",
  "ai",
  "machine learning",
  "ml",
  "data",
  "analytics",
  "cloud",
  "devops",
  "cybersecurity",
  "full stack",
  "frontend",
  "backend",
  "research",
  "programmer",
  "tech",
  "product management",
];

const NON_TECH_OPS_EXCLUSIONS = [
  /\bwhs\b/i,
  /\bworkplace health/i,
  /\bwarehouse\b/i,
  /\bfulfillment\b/i,
  /\boperations intern\b/i,
  /\barea manager\b/i,
  /\blogistics\b/i,
  /\bfacilities\b/i,
  /\bsupply chain\b/i,
  /\bdelivery\b/i,
  /\bsafety intern\b/i,
  /\bmarketing intern\b/i,
  /\bsales intern\b/i,
  /\bhr intern\b/i,
  /\brecruiter\b/i,
  /\bconstruction\b/i,
];

export function mapPreferencesToCountryCodes(ctx?: SourceSearchContext): string[] {
  if (!ctx) return [];
  const combined = [
    ...(ctx.preferredCountries ?? []),
    ...(ctx.preferredLocations ?? []),
    ctx.monitoringInstructions ?? "",
  ]
    .join(" ")
    .toLowerCase();

  if (!combined.trim()) return [];
  const codes: string[] = [];
  for (const entry of COUNTRY_ALIASES) {
    if (entry.tokens.some((tok) => new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(combined))) {
      codes.push(entry.code);
    }
  }
  return [...new Set(codes)];
}

export function isStrictInternshipTitleOrTag(text: string): boolean {
  return /\b(intern|internship|interns|co-op|coop|apprentice|apprenticeship)\b/i.test(
    text
  );
}

export function isGenericLandingPageCandidate(title: string | null | undefined, url: string | null): boolean {
  const t = (title ?? "").trim().toLowerCase();
  if (
    /^(students|careers|explore careers|build for everyone|internships for students|student careers|job search|search jobs)\b/i.test(
      t
    ) &&
    !/\bintern\b.*\b(engineer|developer|analyst|scientist|research|product|program|associate)\b/i.test(t)
  ) {
    return true;
  }
  if (!url) return true;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    // Root or generic landing paths without a specific requisition/job slug
    if (
      path === "" ||
      path === "/en" ||
      path === "/students" ||
      path === "/en/teams/internships-for-students" ||
      path === "/careers" ||
      path === "/jobs" ||
      path === "/about/careers/students" ||
      path === "/us/en/students" ||
      path === "/en-us/jobs"
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

export function isExpiredOrClosedCandidate(candidate: {
  title: string | null | undefined;
  shortDescription?: string | null;
  detailedDescription?: string | null;
  deadlineDate?: string | null;
}): boolean {
  const titleStr = candidate.title ?? "";
  const todayIso = new Date().toISOString().slice(0, 10);
  if (candidate.deadlineDate && /^\d{4}-\d{2}-\d{2}$/.test(candidate.deadlineDate)) {
    if (candidate.deadlineDate < todayIso) return true;
  }
  const combined = `${titleStr} ${candidate.shortDescription ?? ""} ${candidate.detailedDescription ?? ""}`;
  if (
    /\b(applications?\s+(are\s+)?closed|no longer accepting|position has been filled|job is closed|expired|registration closed)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  const currentYear = new Date().getUTCFullYear();
  if (
    new RegExp(`\\b(2022|2023|2024|${currentYear - 1})\\b`).test(titleStr) &&
    !new RegExp(`\\b(${currentYear}|${currentYear + 1}|${currentYear + 2})\\b`).test(titleStr)
  ) {
    return true;
  }
  return false;
}

export function matchesLocationPreferences(
  locationText: string | null | undefined,
  ctx?: SourceSearchContext
): boolean {
  if (!ctx) return true;
  const preferredLocs = [
    ...(ctx.preferredLocations ?? []),
    ...(ctx.preferredCountries ?? []),
  ]
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);

  if (preferredLocs.length === 0) return true;

  const loc = (locationText ?? "").trim().toLowerCase();
  if (!loc) return true;

  if (loc.includes("remote") && ctx.allowRemote !== false && preferredLocs.some((p) => p.includes("remote"))) {
    return true;
  }

  // Direct substring match (also handle Bangalore <-> Bengaluru, Gurgaon <-> Gurugram)
  const normalizedLoc = loc
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/\bgurgaon\b/g, "gurugram");

  for (const pref of preferredLocs) {
    const normPref = pref
      .replace(/\bbangalore\b/g, "bengaluru")
      .replace(/\bgurgaon\b/g, "gurugram");
    if (normPref !== "remote" && normalizedLoc.includes(normPref)) {
      return true;
    }
  }

  const preferredCodes = mapPreferencesToCountryCodes(ctx);
  if (preferredCodes.length > 0) {
    // Check if the candidate's location explicitly belongs to a country
    const matchedCodes = COUNTRY_ALIASES.filter((entry) =>
      entry.tokens.some((tok) =>
        new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(normalizedLoc)
      )
    ).map((e) => e.code);

    if (matchedCodes.length > 0) {
      return matchedCodes.some((c) => preferredCodes.includes(c));
    }
  }

  return true;
}

export function matchesRolePreferences(
  title: string | null | undefined,
  extraText: string | null | undefined,
  ctx?: SourceSearchContext
): boolean {
  const lowerTitle = (title ?? "").toLowerCase();
  const combined = `${title ?? ""} ${extraText ?? ""}`.toLowerCase();

  // Check explicit excluded keywords
  for (const ex of ctx?.excludedKeywords ?? []) {
    const clean = ex.trim().toLowerCase();
    if (clean && new RegExp(`\\b${clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerTitle)) {
      return false;
    }
  }

  // Exclude senior/full-time non-intern roles unless title explicitly says intern/student/apprentice
  if (
    /\b(sr\.?|senior|staff|principal|director|lead|sde[-\s]?ii|sde[-\s]?2|sde[-\s]?3|manager)\b/i.test(lowerTitle) &&
    !isStrictInternshipTitleOrTag(lowerTitle)
  ) {
    return false;
  }

  const prefRoles = (ctx?.preferredRoles ?? []).map((r) => r.toLowerCase());
  const instr = (ctx?.monitoringInstructions ?? "").toLowerCase();
  const wantsTech =
    prefRoles.length === 0 ||
    prefRoles.some((r) => TECH_ROLE_HINTS.some((h) => r.includes(h)));
  const explicitlyWantsOps =
    prefRoles.some((r) => /\b(operations|warehouse|safety|whs|logistics|marketing|hr|finance)\b/i.test(r)) ||
    /\b(operations|warehouse|safety|whs|logistics|marketing|hr|finance)\b/i.test(instr);

  if (wantsTech && !explicitlyWantsOps) {
    if (NON_TECH_OPS_EXCLUSIONS.some((rx) => rx.test(combined))) {
      return false;
    }
  }

  return true;
}

export function filterExtractedCandidateByPreferences(
  candidate: ExtractedOpportunityCandidate,
  ctx?: SourceSearchContext,
  domain: "internship" | "hackathon" | "event" = "internship"
): { accepted: boolean; reason: string | null } {
  const primaryUrl = candidate.sourceUrls[0] ?? candidate.officialWebsite ?? candidate.applicationUrl;
  if (isGenericLandingPageCandidate(candidate.title, primaryUrl)) {
    return { accepted: false, reason: "Generic career landing page (not an individual opportunity posting)." };
  }

  const deadlineDate =
    candidate.importantDates.find(
      (d) => d.kind === "application_deadline" || d.kind === "submission_deadline"
    )?.date ?? null;

  if (
    isExpiredOrClosedCandidate({
      title: candidate.title,
      shortDescription: candidate.shortDescription,
      detailedDescription: candidate.detailedDescription,
      deadlineDate,
    })
  ) {
    return { accepted: false, reason: "Expired or closed opportunity listing." };
  }

  if (!matchesLocationPreferences(candidate.location, ctx)) {
    return {
      accepted: false,
      reason: `Location "${candidate.location ?? "unknown"}" does not match preferred locations.`,
    };
  }

  if (
    domain === "internship" &&
    !matchesRolePreferences(
      candidate.title,
      `${candidate.subcategory ?? ""} ${candidate.shortDescription ?? ""}`,
      ctx
    )
  ) {
    return {
      accepted: false,
      reason: `Role "${candidate.title}" does not match preferred technical/role focus.`,
    };
  }

  return { accepted: true, reason: null };
}
