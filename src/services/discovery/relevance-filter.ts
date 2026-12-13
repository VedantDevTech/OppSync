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
      "us",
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
  /\bfinancial analyst\b/i,
  /\bfinance\s*&\s*accounting\b/i,
  /\baccounting intern\b/i,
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
  ctx?: SourceSearchContext,
  extraContextText?: string | null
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
  const normalizedLoc = loc
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/\bgurgaon\b/g, "gurugram");
  const normalizedExtra = (extraContextText ?? "")
    .toLowerCase()
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/\bgurgaon\b/g, "gurugram");

  const preferredCodes = mapPreferencesToCountryCodes(ctx);

  // Detect any explicit country mentions in locationText or title/extraContextText
  const detectCountryCodes = (text: string): string[] => {
    if (!text.trim()) return [];
    return COUNTRY_ALIASES.filter((entry) =>
      entry.tokens.some((tok) =>
        new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)
      )
    ).map((e) => e.code);
  };

  const locCountries = detectCountryCodes(normalizedLoc);
  const extraCountries = detectCountryCodes(normalizedExtra);
  const allExplicitCountries = [...new Set([...locCountries, ...extraCountries])];

  // If explicit countries appear (e.g. "Remote, US", "2026 U.S. Summer Internship", "DEU"),
  // at least one MUST match the user's preferred country codes.
  if (preferredCodes.length > 0 && allExplicitCountries.length > 0) {
    if (!allExplicitCountries.some((c) => preferredCodes.includes(c))) {
      return false;
    }
  }

  if (!loc) {
    // Reject if extraContextText mentions a foreign country and not user's country
    return true;
  }

  // Only treat "Remote" as matching when it is not tied to a foreign country and either global/anywhere or remote allowed
  if (loc.includes("remote")) {
    if (ctx.allowRemote === false) return false;
    if (!preferredLocs.some((p) => p.includes("remote"))) return false;
    if (preferredCodes.length > 0 && allExplicitCountries.length === 0) {
      // Bare "Remote" or "Remote, APAC" without user's country: only allow if global/worldwide/anywhere is stated
      return /\b(global|worldwide|anywhere)\b/i.test(`${normalizedLoc} ${normalizedExtra}`);
    }
    return true;
  }

  for (const pref of preferredLocs) {
    const normPref = pref
      .replace(/\bbangalore\b/g, "bengaluru")
      .replace(/\bgurgaon\b/g, "gurugram");
    if (normPref !== "remote" && normalizedLoc.includes(normPref)) {
      return true;
    }
  }

  if (preferredCodes.length > 0 && locCountries.length > 0) {
    return locCountries.some((c) => preferredCodes.includes(c));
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
    if (prefRoles.length > 0) {
      const roleTokens = prefRoles
        .flatMap((r) => r.split(/[\s/&,-]+/))
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);
      const hasPositiveAlignment =
        roleTokens.some((t) => combined.includes(t)) ||
        TECH_ROLE_HINTS.some((h) => combined.includes(h));
      if (!hasPositiveAlignment) {
        return false;
      }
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

  if (
    !matchesLocationPreferences(
      candidate.location,
      ctx,
      `${candidate.title ?? ""} ${candidate.shortDescription ?? ""} ${candidate.officialWebsite ?? ""}`
    )
  ) {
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
