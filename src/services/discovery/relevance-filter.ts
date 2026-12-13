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

const ISO_ALPHA2_TO_ALPHA3: Record<string, string> = {
  AF: "AFG", AL: "ALB", DZ: "DZA", AD: "AND", AO: "AGO", AR: "ARG", AM: "ARM", AU: "AUS",
  AT: "AUT", AZ: "AZE", BH: "BHR", BD: "BGD", BY: "BLR", BE: "BEL", BO: "BOL", BA: "BIH",
  BW: "BWA", BR: "BRA", BG: "BGR", KH: "KHM", CM: "CMR", CA: "CAN", CL: "CHL", CN: "CHN",
  CO: "COL", CR: "CRI", HR: "HRV", CU: "CUB", CY: "CYP", CZ: "CZE", DK: "DNK", DO: "DOM",
  EC: "ECU", EG: "EGY", SV: "SLV", EE: "EST", ET: "ETH", FI: "FIN", FR: "FRA", GE: "GEO",
  DE: "DEU", GH: "GHA", GR: "GRC", GT: "GTM", HN: "HND", HK: "HKG", HU: "HUN", IS: "ISL",
  IN: "IND", ID: "IDN", IR: "IRN", IQ: "IRQ", IE: "IRL", IL: "ISR", IT: "ITA", JM: "JAM",
  JP: "JPN", JO: "JOR", KZ: "KAZ", KE: "KEN", KW: "KWT", KG: "KGZ", LV: "LVA", LB: "LBN",
  LT: "LTU", LU: "LUX", MY: "MYS", MV: "MDV", MT: "MLT", MX: "MEX", MD: "MDA", MN: "MNG",
  MA: "MAR", MM: "MMR", NP: "NPL", NL: "NLD", NZ: "NZL", NG: "NGA", MK: "MKD", NO: "NOR",
  OM: "OMN", PK: "PAK", PA: "PAN", PY: "PRY", PE: "PER", PH: "PHL", PL: "POL", PT: "PRT",
  QA: "QAT", RO: "ROU", RU: "RUS", SA: "SAU", RS: "SRB", SG: "SGP", SK: "SVK", SI: "SVN",
  ZA: "ZAF", KR: "KOR", ES: "ESP", LK: "LKA", SE: "SWE", CH: "CHE", TW: "TWN", TZ: "TZA",
  TH: "THA", TN: "TUN", TR: "TUR", UG: "UGA", UA: "UKR", AE: "ARE", GB: "GBR", US: "USA",
  UY: "URY", UZ: "UZB", VE: "VEN", VN: "VNM", ZM: "ZMB", ZW: "ZWE",
};

const REGION_DISPLAY_NAMES =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

const EXTRA_COUNTRY_NAMES_AND_CITIES: Record<
  string,
  { names?: string[]; upperCodes?: string[]; cities?: string[] }
> = {
  IND: {
    names: ["india", "indian"],
    cities: [
      "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "chennai",
      "gurugram", "gurgaon", "noida", "delhi", "new delhi", "kolkata",
      "ahmedabad", "karnataka", "maharashtra", "telangana", "tamil nadu", "haryana",
    ],
  },
  USA: {
    names: ["united states", "united states of america"],
    upperCodes: ["U.S.", "U.S.A."],
    cities: [
      "california", "seattle", "new york", "san francisco", "austin", "boston",
      "texas", "washington", "redmond", "mountain view", "chicago", "atlanta",
      "san jose", "menlo park", "palo alto",
    ],
  },
  GBR: {
    names: ["united kingdom", "great britain", "england", "scotland", "wales"],
    upperCodes: ["UK", "U.K."],
    cities: ["london", "manchester", "rugby", "cambridge", "edinburgh", "birmingham"],
  },
  DEU: {
    cities: ["berlin", "munich", "frankfurt", "hamburg", "rhineland", "stuttgart", "cologne"],
  },
  CAN: { cities: ["toronto", "vancouver", "montreal", "ottawa", "waterloo", "calgary"] },
  POL: { cities: ["warsaw", "krakow", "wroclaw", "gdansk", "poznan"] },
  JPN: { cities: ["tokyo", "osaka", "kyoto", "yokohama", "fukuoka"] },
  AUS: { cities: ["sydney", "melbourne", "brisbane", "perth", "canberra"] },
  IRL: { cities: ["dublin", "cork", "galway", "limerick"] },
  ISR: { cities: ["tel aviv", "jerusalem", "haifa", "herzliya"] },
  SGP: { cities: ["singapore"] },
  FRA: { cities: ["paris", "lyon", "marseille", "toulouse"] },
  NLD: { names: ["holland", "netherlands"], cities: ["amsterdam", "rotterdam", "eindhoven", "utrecht"] },
  ESP: { cities: ["madrid", "barcelona"] },
  MEX: { cities: ["mexico city", "guadalajara", "monterrey"] },
  CHE: { cities: ["zurich", "geneva", "basel", "lausanne"] },
  SWE: { cities: ["stockholm", "gothenburg"] },
  BRA: { cities: ["sao paulo", "rio de janeiro"] },
  KOR: { names: ["south korea", "republic of korea"], cities: ["seoul", "busan"] },
  ARE: { names: ["united arab emirates"], upperCodes: ["UAE"], cities: ["dubai", "abu dhabi"] },
  ITA: { cities: ["milan", "rome"] },
  NZL: { cities: ["auckland", "wellington"] },
  PRT: { cities: ["lisbon", "porto"] },
  PAK: { cities: ["karachi", "lahore", "islamabad"] },
  CZE: { names: ["czechia", "czech republic"], cities: ["prague"] },
  VNM: { names: ["vietnam", "viet nam"], cities: ["ho chi minh city", "hanoi"] },
};

const COUNTRY_DATASET: CountryDatasetEntry[] = Object.entries(ISO_ALPHA2_TO_ALPHA3).map(
  ([alpha2, alpha3]) => {
    const displayName = REGION_DISPLAY_NAMES?.of(alpha2)?.toLowerCase();
    const extra = EXTRA_COUNTRY_NAMES_AND_CITIES[alpha3] ?? {};
    const names = [
      ...new Set([
        ...(displayName && displayName !== alpha2.toLowerCase() ? [displayName] : []),
        ...(extra.names ?? []),
      ]),
    ];
    const upperCodes = [...new Set([alpha3, alpha2, ...(extra.upperCodes ?? [])])];
    return {
      code: alpha3,
      names,
      upperCodes,
      cities: extra.cities ?? [],
    };
  }
);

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
  allowShortUpperCodes: boolean,
  includeCities = true
): string[] {
  const text = rawText.trim();
  if (!text) return [];
  const normLower = normalizeLocationAliases(text).toLowerCase();

  // Handle US state ", CA" before ISO code "CA" (Canada)
  const usStateCaMask =
    /\b(?:san\s+francisco|los\s+angeles|san\s+jose|mountain\s+view|palo\s+alto|menlo\s+park|sunnyvale|santa\s+clara|cupertino|san\s+diego|irvine|sacramento|california),\s*CA\b|\bCA,\s*(?:US|USA|United\s+States)\b/i.test(
      text
    );
  const sanitizedForCodes = usStateCaMask
    ? text.replace(/,\s*CA\b/g, ", California").replace(/\bCA,/g, "California,")
    : text;

  const explicitCodes: string[] = [];
  const cityCodes: string[] = [];

  for (const entry of COUNTRY_DATASET) {
    const matchedName = entry.names.some((tok) =>
      new RegExp(`\\b${escapeRx(tok)}\\b`, "i").test(normLower)
    );
    const codeCandidates = allowShortUpperCodes
      ? entry.upperCodes
      : entry.upperCodes.filter((c) => c.length >= 3 || c.includes("."));
    const matchedCode = codeCandidates.some((code) => {
      if (code.includes(".")) {
        return new RegExp(`(?:^|[^A-Za-z])${escapeRx(code)}(?=$|[^A-Za-z])`, "i").test(
          sanitizedForCodes
        );
      }
      return new RegExp(`\\b${escapeRx(code)}\\b`).test(sanitizedForCodes);
    });

    if (matchedName || matchedCode) {
      explicitCodes.push(entry.code);
    } else if (
      includeCities &&
      entry.cities.some((tok) =>
        new RegExp(`\\b${escapeRx(tok)}\\b`, "i").test(normLower)
      )
    ) {
      cityCodes.push(entry.code);
    }
  }

  // When explicit countries are stated (e.g. "Hyderabad, Pakistan"), explicit country takes precedence over ambiguous city tokens
  if (explicitCodes.length > 0) {
    return [...new Set(explicitCodes)];
  }
  return [...new Set(cityCodes)];
}

export function mapPreferencesToCountryCodes(ctx?: SourceSearchContext): string[] {
  if (!ctx) return [];
  const explicitCountries = (ctx.preferredCountries ?? []).join(" ");
  const preferredLocCountries = (ctx.preferredLocations ?? []).join(" ");
  // Strip negated clauses from monitoringInstructions (e.g. "exclude US and UK")
  const positiveInstr = (ctx.monitoringInstructions ?? "").replace(
    /\b(?:exclude|excluding|not|no|avoid|except|outside)\s+[^.;\n]+/gi,
    " "
  );
  return [
    ...new Set([
      ...detectCountryCodesInText(explicitCountries, true, true),
      // In preferredLocations, match explicit country names/codes only (not city-only "Pune" -> whole India)
      ...detectCountryCodesInText(preferredLocCountries, true, false),
      ...detectCountryCodesInText(positiveInstr, false, false),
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

  const rawLoc = (locationText ?? "").trim();
  const normalizedLoc = normalizeLocationAliases(rawLoc).toLowerCase();
  const isRemote = /\bremote\b/i.test(normalizedLoc);

  if (ctx.allowRemote === false && isRemote) {
    return {
      decision: "mismatch",
      reason: "Remote-only listing excluded because remote opportunities are disabled.",
      detectedCountries: detectCountryCodesInText(rawLoc, true),
      isRemote: true,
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
      reason: "No location preferences configured.",
      detectedCountries: [],
      isRemote,
    };
  }

  const preferredCodes = mapPreferencesToCountryCodes(ctx);

  // Split multi-location strings (e.g. "Tokyo, Japan; Bengaluru, India") so explicit countries in each segment are preserved
  const locSegments = rawLoc
    .split(/[;|]+|\s+\/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const locCountries =
    locSegments.length > 1
      ? [...new Set(locSegments.flatMap((seg) => detectCountryCodesInText(seg, true)))]
      : detectCountryCodesInText(rawLoc, true);
  const extraCountries = detectCountryCodesInText(extraContextText ?? "", false);

  if (isRemote) {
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

    // City-only preference (no preferredCountries): if locationText has a recognizable country/city that didn't match, it's a mismatch
    if (preferredCodes.length === 0 && locCountries.length > 0) {
      return {
        decision: "mismatch",
        reason: `Location "${rawLoc}" does not match city-specific preferences (${preferredLocs.join(", ")}).`,
        detectedCountries: locCountries,
        isRemote: false,
      };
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
  const metaHasApprentice = /\b(apprentice|apprenticeship)\b/i.test(metaText);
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

  if ((titleHasApprentice || metaHasApprentice) && ctx?.allowApprenticeships === false) {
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
      /\bsoftware\s+development\s+engineer\b/i,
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
      /\bdata\s+analy(?:sis|st|tics)\b/i,
      /\bdata\s+engineer(?:ing)?\b/i,
      /\bbusiness\s+intelligence\b/i,
    ],
  },
  {
    id: "cloud_devops",
    isTech: true,
    patterns: [
      /\bcloud\s+(?:computing|engineer(?:ing)?|intern)\b/i,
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

  // Preserve cross-functional technical roles in finance/ops teams when actual title function is technical
  const titleHasCoreTechRole =
    /\b(software|engineer(?:ing)?|developer|programmer|scientist|architect|devops|sre|data\s+analy(?:st|sis|tics)|cloud\s+intern|ai|ml|cybersecurity)\b/i.test(
      titleStr
    );

  // If title explicitly belongs to a non-tech family (legal, finance, ops/hr/sales) without a core technical function and user did NOT request it, reject!
  const nonTechTitleFamilies = titleFamilies.filter(
    (f) => f === "legal" || f === "finance" || f === "ops_hr_sales"
  );
  if (nonTechTitleFamilies.length > 0 && !titleHasCoreTechRole) {
    const userRequestedIt = nonTechTitleFamilies.some((f) => requestedFamilies.includes(f));
    if (!userRequestedIt) {
      return false;
    }
  }

  // Positive role alignment using meaningful role families on title (+ structured subcategory)
  if ((ctx?.preferredRoles ?? []).length > 0) {
    if (requestedFamilies.length > 0) {
      const targetFamilies = titleFamilies.length > 0 ? titleFamilies : titleAndSubFamilies;
      return targetFamilies.some((f) => requestedFamilies.includes(f));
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

  const reviewReasons: string[] = [];
  let needsReview = false;
  if (locEval.decision === "unknown") {
    needsReview = true;
    reviewReasons.push(locEval.reason);
  }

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
      reviewReasons.push(empEval.reason);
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
    reason: reviewReasons.length > 0 ? reviewReasons.join(" ") : null,
  };
}
