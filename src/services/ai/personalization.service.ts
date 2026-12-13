import type { SupabaseClient } from "@supabase/supabase-js";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { findPotentialDuplicates } from "@/services/opportunity.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type {
  EligibilityAnalysisPayload,
  ExtractedOpportunityCandidate,
  SkillMatchPayload,
} from "@/types/ai";
import type {
  ApplicationStatus,
  EligibilityStatus,
  OpportunityPriority,
} from "@/types/opportunities";

const MS_PRODUCT_REGEX =
  /\bms\s+(?:excel|office|word|powerpoint|outlook|teams|access|project|azure|sql|visio|sharepoint|dynamics|windows|365)\b/gi;

function stripMsProductTerms(text: string): string {
  return text.replace(MS_PRODUCT_REGEX, " ");
}

function extractMandatoryClauses(text: string): string {
  const cleaned = stripMsProductTerms(text);
  const clauses = cleaned.split(/[.;\n]+/).map((s) => s.trim()).filter(Boolean);
  const mandatory = clauses.filter((clause) => {
    const isPref =
      /\b(preferred|preference|nice\s+to\s+have|bonus|plus|desirable|advantageous|optional)\b/i.test(
        clause
      );
    if (!isPref) return true;
    // Keep clause only if it also states a separate required/mandatory condition
    return /\b(required|mandatory|must\s+(?:have|be))\b/i.test(clause);
  });
  return mandatory
    .map((c) => c.replace(/\b(?:phd|doctorate|master'?s|m\.?tech|m\.?s\.?)\s+(?:preferred|desirable|a\s+plus)\b/gi, " "))
    .join(" ");
}

function detectAllowedDegreeLevels(text: string): {
  undergrad: boolean;
  masters: boolean;
  phd: boolean;
  hasAnyConstraint: boolean;
} {
  const cleaned = stripMsProductTerms(text);
  const hasUndergrad =
    /\b(undergraduate|b\.?tech|btech|bachelor'?s?|b\.?sc|bsc|bca|b\.?des|b\.?com|bba)\b/i.test(
      cleaned
    ) ||
    /\bB\.?E\.?(?=\s|$|\/|,|\)|in\b|degree)/i.test(cleaned) ||
    /\bB\.?S\.?(?=\s*(?:\/|or|and|,|\)|in\b|degree))/i.test(cleaned);
  const hasMasters =
    /\b(master'?s?|m\.?tech|mtech|mca|mba|postgraduate)\b/i.test(cleaned) ||
    /\bM\.?S\.?(?=\s*(?:\/|or|and|,|\)|in\b|degree))/i.test(cleaned) ||
    /\bM\.?E\.?(?=\s*(?:\/|,|\)|in\b|degree))/i.test(cleaned);
  const hasPhd = /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(cleaned);

  // Conjunctive prerequisite: e.g. "Bachelor's degree and currently enrolled in a PhD program"
  const conjunctivePhd =
    hasPhd &&
    /\b(currently\s+enrolled\s+in\s+(?:a\s+)?(?:phd|doctoral)|pursuing\s+(?:a\s+)?(?:phd|doctoral)|enrolled\s+in\s+(?:a\s+)?(?:phd|doctoral))\b/i.test(
      cleaned
    ) &&
    !/\b(bachelor'?s?|bs|b\.?tech|undergraduate)\s+(?:or|\/)\s+(?:master'?s?|ms|phd|doctoral)\b/i.test(
      cleaned
    );
  const conjunctiveMasters =
    !conjunctivePhd &&
    hasMasters &&
    /\b(currently\s+enrolled\s+in\s+(?:a\s+)?(?:master'?s?|m\.?tech|ms|graduate)|pursuing\s+(?:a\s+)?(?:master'?s?|m\.?tech|ms))\b/i.test(
      cleaned
    ) &&
    !/\b(bachelor'?s?|bs|b\.?tech|undergraduate)\s+(?:or|\/)\s+(?:master'?s?|ms)\b/i.test(
      cleaned
    );

  if (conjunctivePhd) {
    return { undergrad: false, masters: false, phd: true, hasAnyConstraint: true };
  }
  if (conjunctiveMasters) {
    return { undergrad: false, masters: true, phd: hasPhd, hasAnyConstraint: true };
  }

  return {
    undergrad: hasUndergrad,
    masters: hasMasters,
    phd: hasPhd,
    hasAnyConstraint: hasUndergrad || hasMasters || hasPhd,
  };
}

function normalizeAcademicYear(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (/\b(1st|first|freshman|year\s*1)\b|^1$/.test(s)) return 1;
  if (/\b(2nd|second|sophomore|year\s*2)\b|^2$/.test(s)) return 2;
  if (/\b(3rd|third|junior|pre-?final|penultimate|year\s*3)\b|^3$/.test(s)) return 3;
  if (/\b(4th|fourth|senior|final\s+year|year\s*4)\b|^4$/.test(s)) return 4;
  return null;
}

const BRANCH_GROUPS: Array<{ group: string; patterns: RegExp[] }> = [
  {
    group: "cse_it",
    patterns: [
      /\bcomputer\s+science(?:\s+and\s+engineering)?\b/i,
      /\bcse\b/i,
      /\bcs\b/i,
      /\binformation\s+technology\b/i,
      /\bit\b/i,
      /\bsoftware\s+engineering\b/i,
      /\bcomputing\b/i,
    ],
  },
  {
    group: "ece",
    patterns: [
      /\belectronics(?:\s+and\s+communication)?\b/i,
      /\bece\b/i,
      /\btelecommunication\b/i,
    ],
  },
  {
    group: "eee",
    patterns: [/\belectrical(?:\s+and\s+electronics)?\b/i, /\beee\b/i],
  },
  {
    group: "mech",
    patterns: [/\bmechanical(?:\s+engineering)?\b/i, /\bme\b/i],
  },
  {
    group: "civil",
    patterns: [/\bcivil(?:\s+engineering)?\b/i],
  },
  {
    group: "ai_ds",
    patterns: [/\bartificial\s+intelligence\b/i, /\bdata\s+science\b/i, /\bmachine\s+learning\b/i],
  },
  {
    group: "design",
    patterns: [/\bdesign\b/i, /\bdigital\s+design\b/i, /\bb\.?des\b/i],
  },
];

function classifyBranchGroups(text: string): string[] {
  const groups: string[] = [];
  for (const bg of BRANCH_GROUPS) {
    if (bg.patterns.some((p) => p.test(text))) {
      groups.push(bg.group);
    }
  }
  return groups;
}

function parseAcademicScore(
  raw: string
): { value: number; scale: "cgpa10" | "gpa4" | "percent" | "unknown" } | null {
  const s = raw.trim().toLowerCase();
  const numMatch = s.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return null;
  const value = Number(numMatch[1]);
  if (Number.isNaN(value)) return null;

  if (s.includes("%") || s.includes("percent") || value > 10) {
    return { value, scale: "percent" };
  }
  if (s.includes("/4") || s.includes("4.0") || (s.includes("gpa") && !s.includes("cgpa") && value <= 4.0)) {
    return { value, scale: "gpa4" };
  }
  if (s.includes("cgpa") || s.includes("/10") || s.includes("10.0") || value <= 10) {
    return { value, scale: "cgpa10" };
  }
  return { value, scale: "unknown" };
}

/**
 * Extract graduation years ONLY when evidence explicitly references graduation/batch eligibility.
 * Never converts internship start dates, academic sessions, or deadlines into graduation years.
 */
export function extractExplicitGraduationYears(text: string): number[] {
  if (!text) return [];
  const years = new Set<number>();
  const patterns = [
    /\b(?:graduat(?:e|ing|ion)\s+(?:in|by|between|class\s+of|year\s*:?\s*)?|class\s+of\s+|batch\s+(?:of\s+)?|expected\s+(?:graduation|completion)\s+(?:in|by)\s+)(202[0-9]|203[0-5])\b/gi,
    /\b(202[0-9]|203[0-5])\s*(?:batch|pass-?out|graduates?|graduating)\b/gi,
  ];
  for (const pat of patterns) {
    for (const m of text.matchAll(pat)) {
      const yr = Number(m[1]);
      if (yr >= 2020 && yr <= 2035) years.add(yr);
    }
  }
  // Handle "graduating in 2027 or Class of 2028" / "2027/2028 batch"
  for (const m of text.matchAll(/\b(?:graduat(?:e|ing|ion)|class\s+of|batch)\b[^.;\n]{0,40}/gi)) {
    for (const ym of m[0].matchAll(/\b(202[0-9]|203[0-5])\b/g)) {
      years.add(Number(ym[1]));
    }
  }
  return [...years].sort((a, b) => a - b);
}

/**
 * Filter out confirmed ineligible records from default eligible opportunity feeds
 * while preserving eligible, potentially_eligible, and unclear records.
 */
export function filterEligibleForDefaultFeed<
  T extends { eligibility_status?: string | null },
>(records: T[]): T[] {
  return records.filter((r) => r.eligibility_status !== "not_eligible");
}

/**
 * Deterministic eligibility evaluation against stored user & career profiles.
 * Never infers unrecorded user facts and never treats preferred skills as mandatory.
 */
export function evaluateEligibilityAgainstProfile(
  candidate: ExtractedOpportunityCandidate,
  profile: UserProfile | null,
  career: CareerProfile | null
): EligibilityAnalysisPayload {
  const reasons: EligibilityAnalysisPayload["reasons"] = [];
  const elig = candidate.eligibility;

  let hasHardMismatch = false;
  let hasUnclearOrMissing = false;

  // 1. Graduation year
  if (elig.graduationYears.length > 0) {
    const reqStr = elig.graduationYears.join(", ");
    if (career?.graduation_year) {
      const matches = elig.graduationYears.includes(career.graduation_year);
      if (!matches) hasHardMismatch = true;
      reasons.push({
        criterion: "Graduation Year",
        requirement: reqStr,
        userValue: String(career.graduation_year),
        outcome: matches ? "matches" : "mismatch",
        explanation: matches
          ? `Your graduation year (${career.graduation_year}) matches eligible years (${reqStr}).`
          : `Opportunity specifies ${reqStr}, whereas your profile specifies ${career.graduation_year}.`,
      });
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Graduation Year",
        requirement: reqStr,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Requires graduation year (${reqStr}). Add your graduation year in Profile to confirm.`,
      });
    }
  }

  // 2. Degree / Education (mandatory vs preferred, alternatives vs conjunctive prerequisites)
  const mandatoryExtraText = extractMandatoryClauses(
    [
      ...elig.additionalRequirements,
      candidate.detailedBrief.eligibilitySummary ?? "",
    ]
      .filter(Boolean)
      .join(". ")
  );
  const structuredDegreeText = stripMsProductTerms(
    [...elig.degrees, ...elig.education].filter(Boolean).join(" ")
  );
  const titleMandatory = stripMsProductTerms(candidate.title ?? "");
  const combinedDegreeContext = [
    titleMandatory,
    structuredDegreeText,
    mandatoryExtraText,
  ]
    .filter(Boolean)
    .join(" ");

  const allowedLevels = detectAllowedDegreeLevels(combinedDegreeContext);

  const degreeReqs =
    elig.degrees.length > 0 || elig.education.length > 0
      ? [...elig.degrees, ...elig.education]
      : allowedLevels.hasAnyConstraint
      ? [
          [
            allowedLevels.undergrad ? "Bachelor's" : null,
            allowedLevels.masters ? "Master's" : null,
            allowedLevels.phd ? "PhD" : null,
          ]
            .filter(Boolean)
            .join(" / "),
        ]
      : [];

  if (degreeReqs.length > 0 && allowedLevels.hasAnyConstraint) {
    const reqText = degreeReqs.join(" / ");
    const userDeg = [
      career?.degree,
      career?.education_level,
      career?.professional_status,
    ]
      .filter(Boolean)
      .join(" ");
    if (userDeg.trim()) {
      const normUser = stripMsProductTerms(userDeg).toLowerCase();
      const userIsUndergrad =
        /\b(undergraduate|b\.?tech|btech|bachelor|b\.?sc|bsc|bca|b\.?des|b\.?com|bba)\b/i.test(
          normUser
        ) || /\bB\.?E\.?(?=\s|$|\/|,)/i.test(userDeg);
      const userIsPhd = /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(normUser);
      const userIsMasters =
        /\b(master|m\.?tech|mtech|mca|mba|postgraduate)\b/i.test(normUser) ||
        /\bM\.?S\.?(?=\s|$|\/|,)/i.test(userDeg);

      const userHasKnownLevel = userIsUndergrad || userIsMasters || userIsPhd;
      const matchesAllowed =
        (userIsUndergrad && allowedLevels.undergrad) ||
        (userIsMasters && allowedLevels.masters) ||
        (userIsPhd && allowedLevels.phd);

      if (userHasKnownLevel && !matchesAllowed) {
        hasHardMismatch = true;
        reasons.push({
          criterion: "Degree & Education",
          requirement: reqText,
          userValue: userDeg,
          outcome: "mismatch",
          explanation: `Mandatory degree mismatch: opportunity requires ${reqText}, whereas your profile lists ${userDeg}.`,
        });
      } else if (userHasKnownLevel && matchesAllowed) {
        reasons.push({
          criterion: "Degree & Education",
          requirement: reqText,
          userValue: userDeg,
          outcome: "matches",
          explanation: `Profile education (${userDeg}) aligns with ${reqText}.`,
        });
      } else {
        hasUnclearOrMissing = true;
        reasons.push({
          criterion: "Degree & Education",
          requirement: reqText,
          userValue: userDeg,
          outcome: "needs_confirmation",
          explanation: `Review degree alignment: requires ${reqText}; profile lists ${userDeg}.`,
        });
      }
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Degree & Education",
        requirement: reqText,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Requires ${reqText}. Update your education details in Profile.`,
      });
    }
  }

  // 3. Location restrictions
  if (elig.locationRestrictions) {
    const userLoc = [profile?.city, profile?.country]
      .filter(Boolean)
      .join(", ");
    if (userLoc) {
      const normLoc = elig.locationRestrictions.toLowerCase();
      const countryMatch =
        profile?.country && normLoc.includes(profile.country.toLowerCase());
      const remoteMatch =
        normLoc.includes("remote") ||
        normLoc.includes("global") ||
        normLoc.includes("worldwide");
      const matched = Boolean(countryMatch || remoteMatch);
      if (!matched) hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Location Eligibility",
        requirement: elig.locationRestrictions,
        userValue: userLoc,
        outcome: matched ? "matches" : "needs_confirmation",
        explanation: matched
          ? `Your location (${userLoc}) aligns with ${elig.locationRestrictions}.`
          : `Check location rules (${elig.locationRestrictions}) against ${userLoc}.`,
      });
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Location Eligibility",
        requirement: elig.locationRestrictions,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Location restriction stated: ${elig.locationRestrictions}. Location not set in Profile.`,
      });
    }
  }

  // 4. Academic year (normalized equivalents)
  if (elig.academicYears.length > 0) {
    const reqYears = elig.academicYears.join(", ");
    const careerExtra = career as unknown as Record<string, unknown> | null;
    const userYear = String(
      career?.academic_year ??
        careerExtra?.current_academic_year ??
        careerExtra?.year_of_study ??
        ""
    ).trim();
    if (userYear) {
      const normUserNum = normalizeAcademicYear(userYear);
      const normUserYear = userYear.toLowerCase();
      const hit = elig.academicYears.some((y) => {
        const reqNum = normalizeAcademicYear(y);
        if (normUserNum !== null && reqNum !== null) {
          return normUserNum === reqNum;
        }
        return normUserYear === y.toLowerCase();
      });
      if (!hit) hasHardMismatch = true;
      reasons.push({
        criterion: "Academic Year",
        requirement: reqYears,
        userValue: userYear,
        outcome: hit ? "matches" : "mismatch",
        explanation: hit
          ? `Your academic year (${userYear}) matches ${reqYears}.`
          : `Mandatory academic year mismatch: requires ${reqYears}, profile lists ${userYear}.`,
      });
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Academic Year",
        requirement: reqYears,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Requires academic year (${reqYears}). Add your current academic year in Profile.`,
      });
    }
  }

  // 5. Branch / Major (word-boundary group matching; missing major -> needs_confirmation)
  if (elig.eligibleBranches.length > 0) {
    const reqBranches = elig.eligibleBranches.join(", ");
    const careerExtraBr = career as unknown as Record<string, unknown> | null;
    const explicitBranch = [
      typeof careerExtraBr?.branch === "string" ? careerExtraBr.branch : null,
      typeof careerExtraBr?.field_of_study === "string" ? careerExtraBr.field_of_study : null,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    const userBranchSource = explicitBranch || (career?.degree ?? "").trim();
    const userBranchGroups = classifyBranchGroups(userBranchSource);

    if (userBranchSource && userBranchGroups.length > 0) {
      const reqGroups = classifyBranchGroups(elig.eligibleBranches.join(" "));
      const hit =
        reqGroups.length > 0
          ? userBranchGroups.some((g) => reqGroups.includes(g))
          : elig.eligibleBranches.some(
              (b) => b.trim().toLowerCase() === userBranchSource.toLowerCase()
            );
      if (!hit) hasHardMismatch = true;
      reasons.push({
        criterion: "Branch / Major",
        requirement: reqBranches,
        userValue: userBranchSource,
        outcome: hit ? "matches" : "mismatch",
        explanation: hit
          ? `Your branch (${userBranchSource}) matches ${reqBranches}.`
          : `Mandatory branch mismatch: requires ${reqBranches}, profile lists ${userBranchSource}.`,
      });
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Branch / Major",
        requirement: reqBranches,
        userValue: userBranchSource || null,
        outcome: "needs_confirmation",
        explanation: `Requires branch (${reqBranches}). Specify your major/branch in Profile to confirm.`,
      });
    }
  }

  // 6. Academic score threshold with scale verification
  if (elig.academicScoreRequirement) {
    const reqScore = parseAcademicScore(elig.academicScoreRequirement);
    const userScoreRaw = career?.academic_score?.trim() ?? "";
    if (!userScoreRaw) {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Academic Score",
        requirement: elig.academicScoreRequirement,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Requires ${elig.academicScoreRequirement}. Add your academic score in Profile to confirm.`,
      });
    } else {
      const userScore = parseAcademicScore(userScoreRaw);
      if (
        !reqScore ||
        !userScore ||
        reqScore.scale === "unknown" ||
        userScore.scale === "unknown" ||
        reqScore.scale !== userScore.scale
      ) {
        hasUnclearOrMissing = true;
        reasons.push({
          criterion: "Academic Score",
          requirement: elig.academicScoreRequirement,
          userValue: userScoreRaw,
          outcome: "needs_confirmation",
          explanation: `Academic score scale differs or could not be compared (${userScoreRaw} vs ${elig.academicScoreRequirement}).`,
        });
      } else {
        const meets = userScore.value >= reqScore.value;
        if (!meets) hasHardMismatch = true;
        reasons.push({
          criterion: "Academic Score",
          requirement: elig.academicScoreRequirement,
          userValue: userScoreRaw,
          outcome: meets ? "matches" : "mismatch",
          explanation: meets
            ? `Your academic score (${userScoreRaw}) meets ${elig.academicScoreRequirement}.`
            : `Academic score (${userScoreRaw}) is below the required ${elig.academicScoreRequirement}.`,
        });
      }
    }
  }

  // 7. Experience, Age, Work Authorization (unsupported in profile schema -> never infer, always needs_confirmation)
  if (elig.experience && !/\b(no\s+(?:prior\s+)?experience|0\s*years?|freshers?\s+welcome)\b/i.test(elig.experience)) {
    hasUnclearOrMissing = true;
    reasons.push({
      criterion: "Experience",
      requirement: elig.experience,
      userValue: null,
      outcome: "needs_confirmation",
      explanation: `Opportunity specifies experience requirement ("${elig.experience}"). Confirm manually.`,
    });
  }

  if (elig.ageRequirement) {
    hasUnclearOrMissing = true;
    reasons.push({
      criterion: "Age Requirement",
      requirement: elig.ageRequirement,
      userValue: null,
      outcome: "needs_confirmation",
      explanation: `Opportunity specifies age requirement ("${elig.ageRequirement}"). Confirm manually.`,
    });
  }

  if (elig.workAuthorization) {
    hasUnclearOrMissing = true;
    reasons.push({
      criterion: "Work Authorization",
      requirement: elig.workAuthorization,
      userValue: null,
      outcome: "needs_confirmation",
      explanation: `Source specifies work authorization rule ("${elig.workAuthorization}"). Confirm manually.`,
    });
  }

  let status: EligibilityStatus = "unclear";
  if (hasHardMismatch) {
    status = "not_eligible";
  } else if (reasons.length === 0) {
    status = "unclear";
    reasons.push({
      criterion: "Confirmed Requirements",
      requirement: null,
      userValue: null,
      outcome: "not_specified",
      explanation:
        "No strict mandatory degree, year, or location restrictions were published in the source.",
    });
  } else if (hasUnclearOrMissing) {
    status = "potentially_eligible";
  } else {
    status = "eligible";
  }

  const summary =
    status === "eligible"
      ? "Confirmed profile criteria satisfy all published mandatory requirements."
      : status === "not_eligible"
      ? "One or more published mandatory criteria do not match your stored profile."
      : status === "potentially_eligible"
      ? "Matches known criteria; confirm remaining conditions before applying."
      : "Eligibility details are missing or incomplete; verify on official site.";

  return { status, reasons, summary };
}

/**
 * Explainable Skill Matching against CareerProfile skills.
 * Explicitly documents formula and never frames output as hiring probability.
 */
export function evaluateSkillMatch(
  candidate: ExtractedOpportunityCandidate,
  career: CareerProfile | null
): SkillMatchPayload {
  const userSkills = new Set<string>(
    (career?.existing_skills ?? []).map((s) => s.name.trim().toLowerCase())
  );

  const req = candidate.eligibility.requiredSkills;
  const pref = candidate.eligibility.preferredSkills;

  const matchingRequired: string[] = [];
  const missingRequired: string[] = [];
  const matchingPreferred: string[] = [];
  const missingPreferred: string[] = [];
  const unconfirmedSkills: string[] = [];

  for (const s of req) {
    const norm = s.trim().toLowerCase();
    if (userSkills.size === 0) {
      unconfirmedSkills.push(s);
    } else if (
      userSkills.has(norm) ||
      [...userSkills].some((u) => u.includes(norm) || norm.includes(u))
    ) {
      matchingRequired.push(s);
    } else {
      missingRequired.push(s);
    }
  }

  for (const s of pref) {
    const norm = s.trim().toLowerCase();
    if (userSkills.size === 0) {
      unconfirmedSkills.push(s);
    } else if (
      userSkills.has(norm) ||
      [...userSkills].some((u) => u.includes(norm) || norm.includes(u))
    ) {
      matchingPreferred.push(s);
    } else {
      missingPreferred.push(s);
    }
  }

  let relevanceScore: number | null = null;
  let calculationExplanation =
    "No technical skills extracted or stored in user profile yet.";

  if (req.length + pref.length > 0 && userSkills.size > 0) {
    const reqScore =
      req.length > 0 ? (matchingRequired.length / req.length) * 75 : 50;
    const prefScore =
      pref.length > 0 ? (matchingPreferred.length / pref.length) * 25 : 25;
    relevanceScore = Math.min(100, Math.round(reqScore + prefScore));
    calculationExplanation = `Calculated strictly from skill overlap (${matchingRequired.length}/${req.length} required skills matched, ${matchingPreferred.length}/${pref.length} preferred matched). Not a hiring or selection prediction.`;
  }

  return {
    matchingRequired,
    matchingPreferred,
    missingRequired,
    missingPreferred,
    unconfirmedSkills,
    relevanceScore,
    calculationExplanation,
  };
}

export function recommendOpportunityPriority(params: {
  candidate: ExtractedOpportunityCandidate;
  eligibility: EligibilityAnalysisPayload;
  skillMatch: SkillMatchPayload;
  userTimezone: string;
}): {
  priority: OpportunityPriority;
  reason: string;
  suggestedStatus: ApplicationStatus;
} {
  const deadlineItem = params.candidate.importantDates.find(
    (d) =>
      d.kind === "application_deadline" || d.kind === "submission_deadline"
  );
  const analysis = analyzeDeadline(
    {
      deadline_date: deadlineItem?.date ?? null,
      deadline_at: deadlineItem?.dateTimeIso ?? null,
      deadline_precision: deadlineItem?.precision ?? "unknown",
    },
    params.userTimezone
  );

  if (analysis.isPassed) {
    return {
      priority: "low",
      reason: "Deadline appears to have already passed.",
      suggestedStatus: "expired",
    };
  }

  if (params.eligibility.status === "not_eligible") {
    return {
      priority: "low",
      reason: "Confirmed profile mismatch with mandatory eligibility requirement.",
      suggestedStatus: "saved",
    };
  }

  const days = analysis.daysRemaining;
  const highSkillFit = (params.skillMatch.relevanceScore ?? 0) >= 70;

  if (days !== null && days <= 3 && params.eligibility.status !== "unclear") {
    return {
      priority: "critical",
      reason: `Closing within ${days} day(s) with confirmed or potential eligibility fit.`,
      suggestedStatus: "preparing",
    };
  }

  if ((days !== null && days <= 10) || highSkillFit) {
    return {
      priority: "high",
      reason: highSkillFit
        ? `Strong skill overlap (${params.skillMatch.relevanceScore}%) with active deadline window.`
        : `Deadline is within ${days} days.`,
      suggestedStatus: "interested",
    };
  }

  return {
    priority: "medium",
    reason: "Standard active opportunity matching tracked discovery inputs.",
    suggestedStatus: "saved",
  };
}

export async function findDuplicateCandidatesForImport(
  supabase: SupabaseClient,
  userId: string,
  candidate: ExtractedOpportunityCandidate
): Promise<
  Array<{
    opportunityId: string;
    title: string;
    organization: string | null;
    reason: string;
    score: number;
  }>
> {
  if (!candidate.title) return [];
  const matches = await findPotentialDuplicates(supabase, userId, {
    title: candidate.title,
    organization: candidate.organization,
    application_url: candidate.applicationUrl,
    source_url: candidate.sourceUrls[0] ?? candidate.officialWebsite,
  });

  return matches.map((m) => ({
    opportunityId: m.opportunity.id,
    title: m.opportunity.title,
    organization: m.opportunity.organization,
    reason: `${m.matchReason} (${m.confidenceLabel} match)`,
    score: m.confidenceLabel === "High" ? 0.95 : 0.75,
  }));
}
