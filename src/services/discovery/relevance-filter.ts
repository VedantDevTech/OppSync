import type { ExtractedOpportunityCandidate } from "@/types/ai";

export interface SourceSearchContext {
  preferredLocations?: string[];
  preferredCountries?: string[];
  preferredRoles?: string[];
  excludedKeywords?: string[];
  monitoringInstructions?: string | null;
  allowRemote?: boolean;
  allowApprenticeships?: boolean;
}

interface CountryDatasetEntry {
  code: string;
  names: string[];
  upperCodes: string[];
  cities: string[];
}

const COUNTRY_DATASET: CountryDatasetEntry[] = [
  {
    code: "IND",
    names: ["india", "indian"],
    upperCodes: ["IND", "IN"],
    cities: [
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
      "karnataka",
      "maharashtra",
      "telangana",
      "tamil nadu",
      "haryana",
    ],
  },
  {
    code: "USA",
    names: ["united states", "united states of america"],
    upperCodes: ["USA", "US", "U.S.", "U.S.A."],
    cities: [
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
      "chicago",
      "atlanta",
      "san jose",
      "menlo park",
      "palo alto",
    ],
  },
  {
    code: "GBR",
    names: ["united kingdom", "great britain", "england", "scotland", "wales"],
    upperCodes: ["GBR", "UK", "U.K."],
    cities: ["london", "manchester", "rugby", "cambridge", "edinburgh", "birmingham"],
  },
  {
    code: "DEU",
    names: ["germany"],
    upperCodes: ["DEU", "DE"],
    cities: ["berlin", "munich", "frankfurt", "hamburg", "rhineland", "stuttgart", "cologne"],
  },
  {
    code: "CAN",
    names: ["canada"],
    upperCodes: ["CAN", "CA"],
    cities: ["toronto", "vancouver", "montreal", "ottawa", "waterloo", "calgary"],
  },
  {
    code: "POL",
    names: ["poland"],
    upperCodes: ["POL", "PL"],
    cities: ["warsaw", "krakow", "wroclaw", "gdansk", "poznan"],
  },
  {
    code: "JPN",
    names: ["japan"],
    upperCodes: ["JPN", "JP"],
    cities: ["tokyo", "osaka", "kyoto", "yokohama", "fukuoka"],
  },
  {
    code: "AUS",
    names: ["australia"],
    upperCodes: ["AUS", "AU"],
    cities: ["sydney", "melbourne", "brisbane", "perth", "canberra"],
  },
  {
    code: "IRL",
    names: ["ireland"],
    upperCodes: ["IRL", "IE"],
    cities: ["dublin", "cork", "galway", "limerick"],
  },
  {
    code: "ISR",
    names: ["israel"],
    upperCodes: ["ISR", "IL"],
    cities: ["tel aviv", "jerusalem", "haifa", "herzliya"],
  },
  {
    code: "SGP",
    names: ["singapore"],
    upperCodes: ["SGP", "SG"],
    cities: ["singapore"],
  },
  {
    code: "FRA",
    names: ["france"],
    upperCodes: ["FRA", "FR"],
    cities: ["paris", "lyon", "marseille", "toulouse"],
  },
  {
    code: "NLD",
    names: ["netherlands", "holland"],
    upperCodes: ["NLD", "NL"],
    cities: ["amsterdam", "rotterdam", "eindhoven", "utrecht"],
  },
  {
    code: "ESP",
    names: ["spain"],
    upperCodes: ["ESP", "ES"],
    cities: ["madrid", "barcelona"],
  },
  {
    code: "MEX",
    names: ["mexico"],
    upperCodes: ["MEX", "MX"],
    cities: ["mexico city", "guadalajara", "monterrey"],
  },
  {
    code: "CHE",
    names: ["switzerland"],
    upperCodes: ["CHE", "CH"],
    cities: ["zurich", "geneva", "basel", "lausanne"],
  },
  {
    code: "SWE",
    names: ["sweden"],
    upperCodes: ["SWE", "SE"],
    cities: ["stockholm", "gothenburg"],
  },
  {
    code: "BRA",
    names: ["brazil"],
    upperCodes: ["BRA", "BR"],
    cities: ["sao paulo", "rio de janeiro"],
  },
  {
    code: "KOR",
    names: ["south korea", "republic of korea"],
    upperCodes: ["KOR", "KR"],
    cities: ["seoul", "busan"],
  },
  {
    code: "ARE",
    names: ["united arab emirates"],
    upperCodes: ["ARE", "UAE"],
    cities: ["dubai", "abu dhabi"],
  },
  {
    code: "ITA",
    names: ["italy"],
    upperCodes: ["ITA", "IT"],
    cities: ["milan", "rome"],
  },
  {
    code: "NZL",
    names: ["new zealand"],
    upperCodes: ["NZL", "NZ"],
    cities: ["auckland", "wellington"],
  },
];

function escapeRx(token: string): string {
  return token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeLocationAliases(text: string): string {
  return text
    .replace(/\bbangalore\b/gi, "bengaluru")
    .replace(/\bgurgaon\b/gi, "gurugram");
}

export function detectCountryCodesInText(
  rawText: string,
  allowShortUpperCodes: boolean
): string[] {
  const text = rawText.trim();
  if (!text) return [];
  const normLower = normalizeLocationAliases(text).toLowerCase();
  const codes: string[] = [];

  for (const entry of COUNTRY_DATASET) {
    const matchedNameOrCity = [...entry.names, ...entry.cities].some((tok) =>
      new RegExp(`\\b${escapeRx(tok)}\\b`, "i").test(normLower)
    );
    if (matchedNameOrCity) {
      codes.push(entry.code);
      continue;
    }

    // Match 2/3-letter codes case-sensitively in uppercase (never lowercase prose words like "us", "can", "in")
    const codeCandidates = allowShortUpperCodes
      ? entry.upperCodes
      : entry.upperCodes.filter((c) => c.length >= 3 || c.includes("."));
    const matchedCode = codeCandidates.some((code) => {
      if (code.includes(".")) {
        return new RegExp(`(?:^|[^A-Za-z])${escapeRx(code)}(?=$|[^A-Za-z])`, "i").test(text);
      }
      return new RegExp(`\\b${escapeRx(code)}\\b`).test(text);
    });
    if (matchedCode) {
      codes.push(entry.code);
    }
  }
  return [...new Set(codes)];
}

export function mapPreferencesToCountryCodes(ctx?: SourceSearchContext): string[] {
  if (!ctx) return [];
  const structured = [...(ctx.preferredCountries ?? []), ...(ctx.preferredLocations ?? [])].join(" ");
  const instr = ctx.monitoringInstructions ?? "";
  return [
    ...new Set([
      ...detectCountryCodesInText(structured, true),
      ...detectCountryCodesInText(instr, false),
    ]),
  ];
}

export interface LocationMatchResult {
  decision: "match" | "mismatch" | "unknown";
  reason: string;
  detectedCountries: string[];
  isRemote: boolean;
}

export function evaluateLocationMatch(
  locationText: string | null | undefined,
  ctx?: SourceSearchContext,
  extraContextText?: string | null
): LocationMatchResult {
  if (!ctx) {
    return {
      decision: "match",
      reason: "No location preferences configured.",
      detectedCountries: [],
      isRemote: false,
    };
  }

  const preferredLocs = [
    ...(ctx.preferredLocations ?? []),
    ...(ctx.preferredCountries ?? []),
  ]
    .map((l) => normalizeLocationAliases(l).trim().toLowerCase())
    .filter(Boolean);

  if (preferredLocs.length === 0) {
    return {
      decision: "match",
      reason: "No location restrictions configured.",
      detectedCountries: [],
      isRemote: false,
    };
  }

  const rawLoc = (locationText ?? "").trim();
  const normalizedLoc = normalizeLocationAliases(rawLoc).toLowerCase();
  const preferredCodes = mapPreferencesToCountryCodes(ctx);

  const locCountries = detectCountryCodesInText(rawLoc, true);
  const extraCountries = detectCountryCodesInText(extraContextText ?? "", false);
  const isRemote = /\bremote\b/i.test(normalizedLoc);

  if (isRemote) {
    if (ctx.allowRemote === false) {
      return {
        decision: "mismatch",
        reason: "Remote-only listing excluded because remote opportunities are disabled.",
        detectedCountries: locCountries,
        isRemote: true,
      };
    }
    const userAllowsRemote =
      preferredLocs.some((p) => p.includes("remote")) || ctx.allowRemote === true;
    if (!userAllowsRemote) {
      return {
        decision: "mismatch",
        reason: "Remote-only listing does not match onsite/local preferences.",
        detectedCountries: locCountries,
        isRemote: true,
      };
    }
    if (locCountries.length > 0 && preferredCodes.length > 0) {
      const matchesCountry = locCountries.some((c) => preferredCodes.includes(c));
      return {
        decision: matchesCountry ? "match" : "mismatch",
        reason: matchesCountry
          ? `Remote listing matches preferred country (${locCountries.join(", ")}).`
          : `Remote listing is restricted to ${locCountries.join(", ")}.`,
        detectedCountries: locCountries,
        isRemote: true,
      };
    }
    if (/\b(global|worldwide|anywhere)\b/i.test(normalizedLoc)) {
      return {
        decision: "match",
        reason: "Explicitly global/worldwide remote listing.",
        detectedCountries: locCountries,
        isRemote: true,
      };
    }
    return {
      decision: "unknown",
      reason: `Remote scope ("${rawLoc}") is regional or unspecified; confirm country eligibility.`,
      detectedCountries: locCountries,
      isRemote: true,
    };
  }

  // Non-remote structured location
  if (rawLoc) {
    if (locCountries.length > 0 && preferredCodes.length > 0) {
      const matchesCountry = locCountries.some((c) => preferredCodes.includes(c));
      return {
        decision: matchesCountry ? "match" : "mismatch",
        reason: matchesCountry
          ? `Location "${rawLoc}" matches preferred country.`
          : `Foreign location "${rawLoc}" (${locCountries.join(", ")}) does not match preferred countries.`,
        detectedCountries: locCountries,
        isRemote: false,
      };
    }

    for (const pref of preferredLocs) {
      if (pref !== "remote" && normalizedLoc.includes(pref)) {
        return {
          decision: "match",
          reason: `Location "${rawLoc}" matches preferred location "${pref}".`,
          detectedCountries: locCountries,
          isRemote: false,
        };
      }
    }

    return {
      decision: "unknown",
      reason: `Location "${rawLoc}" could not be confirmed against preferred countries/cities.`,
      detectedCountries: locCountries,
      isRemote: false,
    };
  }

  // Missing structured locationText
  if (extraCountries.length > 0 && preferredCodes.length > 0) {
    if (!extraCountries.some((c) => preferredCodes.includes(c))) {
      return {
        decision: "mismatch",
        reason: `Foreign location (${extraCountries.join(", ")}) detected in listing details.`,
        detectedCountries: extraCountries,
        isRemote: false,
      };
    }
  }

  return {
    decision: "unknown",
    reason: "Location is missing or unspecified; requires review.",
    detectedCountries: extraCountries,
    isRemote: false,
  };
}

export function matchesLocationPreferences(
  locationText: string | null | undefined,
  ctx?: SourceSearchContext,
  extraContextText?: string | null
): boolean {
  return evaluateLocationMatch(locationText, ctx, extraContextText).decision === "match";
}

export function isStrictInternshipTitleOrTag(text: string): boolean {
  return /\b(intern|internship|interns|co-op|coop|apprentice|apprenticeship|industrial\s+trainee|summer\s+analyst)\b/i.test(
    text
  );
}

export function evaluateInternshipEmploymentType(
  candidate: Pick<ExtractedOpportunityCandidate, "title" | "category" | "subcategory" | "tags" | "shortDescription">,
  ctx?: Pick<SourceSearchContext, "allowApprenticeships">
): {
  status: "internship" | "non_internship" | "unknown" | "contradictory";
  reason: string;
} {
  const title = (candidate.title ?? "").trim();
  const titleLower = title.toLowerCase();
  const metaText = `${candidate.subcategory ?? ""} ${(candidate.tags ?? []).join(" ")}`.toLowerCase();

  const titleHasIntern = isStrictInternshipTitleOrTag(titleLower);
  const titleHasApprentice = /\b(apprentice|apprenticeship)\b/i.test(titleLower);
  const metaHasIntern = isStrictInternshipTitleOrTag(metaText);

  const explicitSeniorOrFullTimeTitle =
    /\b(sr\.?|senior|staff|principal|director|lead|sde[-\s]?[23]|sde[-\s]?ii+|manager|architect|vp|head\s+of)\b/i.test(
      titleLower
    ) ||
    (!titleHasIntern &&
      /\b(software\s+engineer|backend\s+engineer|frontend\s+engineer|full[-\s]?stack\s+engineer|data\s+engineer|ml\s+engineer|devops\s+engineer|systems\s+engineer|product\s+manager|full[-\s]?time\s+\w+\s+engineer)\b/i.test(
        titleLower
      ));

  if (explicitSeniorOrFullTimeTitle && !titleHasIntern) {
    if (metaHasIntern) {
      return {
        status: "contradictory",
        reason: `Contradictory employment type: title "${title}" indicates non-internship while tags/category claim internship.`,
      };
    }
    return {
      status: "non_internship",
      reason: `Title "${title}" indicates a non-internship / experienced role.`,
    };
  }

  if (titleHasApprentice && ctx?.allowApprenticeships === false) {
    return {
      status: "non_internship",
      reason: "Apprenticeship excluded by user preference.",
    };
  }

  if (titleHasIntern || (metaHasIntern && !/\bfull[-\s]?time\b/i.test(metaText))) {
    return {
      status: "internship",
      reason: "Explicit internship / co-op / student-program evidence found.",
    };
  }

  return {
    status: "unknown",
    reason: `Employment type for "${title}" is not explicitly confirmed as an internship.`,
  };
}

interface RoleFamilySpec {
  id: string;
  isTech: boolean;
  patterns: RegExp[];
}

const ROLE_FAMILIES: RoleFamilySpec[] = [
  {
    id: "software",
    isTech: true,
    patterns: [
      /\bsoftware\s+engineer(?:ing)?\b/i,
      /\bswe\b/i,
      /\bsde\b/i,
      /\bbackend\b/i,
      /\bfrontend\b/i,
      /\bfull[-\s]?stack\b/i,
      /\bweb\s+developer\b/i,
      /\bmobile\s+developer\b/i,
      /\bsystems\s+engineer\b/i,
      /\bplatform\s+engineer\b/i,
      /\bapplication\s+engineer\b/i,
      /\bprogrammer\b/i,
      /\bdeveloper\b/i,
    ],
  },
  {
    id: "ai_ml",
    isTech: true,
    patterns: [
      /\bartificial\s+intelligence\b/i,
      /\bmachine\s+learning\b/i,
      /\bdeep\s+learning\b/i,
      /\bcomputer\s+vision\b/i,
      /\bnlp\b/i,
      /\bllm\b/i,
      /\bai\b/i,
      /\bml\b/i,
    ],
  },
  {
    id: "data",
    isTech: true,
    patterns: [
      /\bdata\s+scien(?:ce|tist)\b/i,
      /\bdata\s+analy(?:st|tics)\b/i,
      /\bdata\s+engineer(?:ing)?\b/i,
      /\bbusiness\s+intelligence\b/i,
    ],
  },
  {
    id: "cloud_devops",
    isTech: true,
    patterns: [
      /\bcloud\s+(?:computing|engineer(?:ing)?)\b/i,
      /\bdevops\b/i,
      /\bsite\s+reliability\b/i,
      /\bsre\b/i,
    ],
  },
  {
    id: "security",
    isTech: true,
    patterns: [/\bcybersecurity\b/i, /\bsecurity\s+engineer(?:ing)?\b/i, /\binfosec\b/i],
  },
  {
    id: "product",
    isTech: true,
    patterns: [/\bproduct\s+manage(?:r|ment)\b/i, /\bapm\b/i],
  },
  {
    id: "finance",
    isTech: false,
    patterns: [
      /\bfinance\b/i,
      /\bfinancial\s+analyst\b/i,
      /\baccounting\b/i,
      /\baccounts\s+payable\b/i,
      /\baudit\b/i,
      /\btax\b/i,
      /\binvestment\s+banking\b/i,
    ],
  },
  {
    id: "legal",
    isTech: false,
    patterns: [/\blegal\b/i, /\blegal\s+counsel\b/i, /\bparalegal\b/i, /\battorney\b/i],
  },
  {
    id: "ops_hr_sales",
    isTech: false,
    patterns: [
      /\bwarehouse\b/i,
      /\bfulfillment\b/i,
      /\bwhs\b/i,
      /\bworkplace\s+health\b/i,
      /\blogistics\b/i,
      /\bsupply\s+chain\b/i,
      /\barea\s+manager\b/i,
      /\boperations\b/i,
      /\bhr\b/i,
      /\bhuman\s+resources\b/i,
      /\brecruiter\b/i,
      /\bsales\b/i,
      /\bmarketing\b/i,
      /\bsafety\b/i,
    ],
  },
];

function detectRoleFamilies(text: string): string[] {
  return ROLE_FAMILIES.filter((f) => f.patterns.some((p) => p.test(text))).map((f) => f.id);
}

export function isGenericLandingPageCandidate(
  title: string | null | undefined,
  url: string | null
): boolean {
  const t = (title ?? "").trim().toLowerCase();
  if (
    /^(students|careers|explore careers|build for everyone|internships for students|student careers|job search|search jobs)\b/i.test(
      t
    ) &&
    !/\bintern\b.*\b(engineer|developer|analyst|scientist|research|product|program|associate)\b/i.test(
      t
    )
  ) {
    return true;
  }
  if (!url) return true;
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, "").toLowerCase();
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

export function matchesRolePreferences(
  title: string | null | undefined,
  extraText: string | null | undefined,
  ctx?: SourceSearchContext
): boolean {
  const titleStr = title ?? "";
  const lowerTitle = titleStr.toLowerCase();

  // Check explicit excluded keywords against title
  for (const ex of ctx?.excludedKeywords ?? []) {
    const clean = ex.trim().toLowerCase();
    if (clean && new RegExp(`\\b${escapeRx(clean)}\\b`, "i").test(lowerTitle)) {
      return false;
    }
  }

  // Reject explicit senior/non-intern titles
  const emp = evaluateInternshipEmploymentType(
    {
      title: titleStr,
      category: "",
      subcategory: "",
      tags: [],
      shortDescription: extraText ?? null,
    },
    ctx
  );
  if (emp.status === "non_internship" || emp.status === "contradictory") {
    return false;
  }

  const prefText = [...(ctx?.preferredRoles ?? []), ctx?.monitoringInstructions ?? ""].join(" ");
  const requestedFamilies = detectRoleFamilies(prefText);
  const titleFamilies = detectRoleFamilies(titleStr);
  const titleAndSubFamilies = detectRoleFamilies(`${titleStr} ${extraText ?? ""}`);

  // If title explicitly belongs to a non-tech family (legal, finance, ops/hr/sales) and user did NOT request it, reject!
  const nonTechTitleFamilies = titleFamilies.filter(
    (f) => f === "legal" || f === "finance" || f === "ops_hr_sales"
  );
  if (nonTechTitleFamilies.length > 0) {
    const userRequestedIt = nonTechTitleFamilies.some((f) => requestedFamilies.includes(f));
    if (!userRequestedIt) {
      return false;
    }
  }

  // Positive role alignment using meaningful role families on title (+ structured subcategory)
  if ((ctx?.preferredRoles ?? []).length > 0) {
    if (requestedFamilies.length > 0) {
      const targetFamilies = titleFamilies.length > 0 ? titleFamilies : titleAndSubFamilies;
      const hasFamilyMatch = targetFamilies.some((f) => requestedFamilies.includes(f));
      if (hasFamilyMatch) return true;
      // If user wants tech roles, allow other tech families only when title itself is clearly tech
      const userWantsTech = requestedFamilies.some(
        (f) => ROLE_FAMILIES.find((rf) => rf.id === f)?.isTech
      );
      if (userWantsTech) {
        return titleFamilies.some((f) => ROLE_FAMILIES.find((rf) => rf.id === f)?.isTech);
      }
      return false;
    }

    // Custom role phrases not in predefined families: require word-boundary phrase match
    return (ctx?.preferredRoles ?? []).some((role) => {
      const r = role.trim();
      return r.length >= 3 && new RegExp(`\\b${escapeRx(r)}\\b`, "i").test(`${titleStr} ${extraText ?? ""}`);
    });
  }

  return true;
}

export function filterExtractedCandidateByPreferences(
  candidate: ExtractedOpportunityCandidate,
  ctx?: SourceSearchContext,
  domain: "internship" | "hackathon" | "event" = "internship"
): { accepted: boolean; needsReview?: boolean; reason: string | null } {
  const primaryUrl = candidate.sourceUrls[0] ?? candidate.officialWebsite ?? candidate.applicationUrl;
  if (isGenericLandingPageCandidate(candidate.title, primaryUrl)) {
    return {
      accepted: false,
      reason: "Generic career landing page (not an individual opportunity posting).",
    };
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

  const locEval = evaluateLocationMatch(
    candidate.location,
    ctx,
    `${candidate.title ?? ""} ${candidate.shortDescription ?? ""} ${candidate.officialWebsite ?? ""}`
  );
  if (locEval.decision === "mismatch") {
    return {
      accepted: false,
      reason: locEval.reason,
    };
  }

  let needsReview = locEval.decision === "unknown";

  if (domain === "internship") {
    const empEval = evaluateInternshipEmploymentType(candidate, ctx);
    if (empEval.status === "non_internship" || empEval.status === "contradictory") {
      return {
        accepted: false,
        reason: empEval.reason,
      };
    }
    if (empEval.status === "unknown") {
      needsReview = true;
    }

    if (!matchesRolePreferences(candidate.title, candidate.subcategory ?? "", ctx)) {
      return {
        accepted: false,
        reason: `Role "${candidate.title}" does not match preferred role focus.`,
      };
    }
  }

  return {
    accepted: true,
    needsReview,
    reason: needsReview ? locEval.reason : null,
  };
}
