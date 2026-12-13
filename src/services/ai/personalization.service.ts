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

  // 2. Degree / Education (mandatory PhD/Postgraduate-only enforcement)
  const inferredReqText = [
    ...elig.degrees,
    ...elig.education,
    ...elig.additionalRequirements,
    candidate.detailedBrief.eligibilitySummary ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  const titleLower = (candidate.title ?? "").toLowerCase();
  const titleRequiresPhdOnly =
    /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(titleLower) &&
    !/\b(b\.?tech|b\.?e\.?|bachelor|bs\/ms|b\.?sc|undergraduate|bca)\b/i.test(titleLower);
  const titleRequiresMastersOnly =
    !titleRequiresPhdOnly &&
    /\b(m\.?tech|m\.?s\.?|master'?s|postgraduate|mba)\b/i.test(titleLower) &&
    !/\b(b\.?tech|b\.?e\.?|bachelor|bs\/ms|b\.?sc|undergraduate|bca)\b/i.test(titleLower);

  const titleAndReq = `${titleLower} ${inferredReqText}`.toLowerCase();
  const requiresPhdOnly =
    titleRequiresPhdOnly ||
    ((/\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(titleAndReq) ||
      elig.degrees.some((d) => /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(d))) &&
      !/\b(b\.?tech|b\.?e\.?|bachelor|bs\/ms|b\.?sc|undergraduate|bca)\b/i.test(titleAndReq));
  const requiresMastersOnly =
    !requiresPhdOnly &&
    (titleRequiresMastersOnly ||
      (/\b(m\.?tech|m\.?s\.?|master'?s|postgraduate|mba)\b/i.test(titleAndReq) &&
        !/\b(b\.?tech|b\.?e\.?|bachelor|bs\/ms|b\.?sc|undergraduate|bca|any degree)\b/i.test(
          titleAndReq
        )));

  const degreeReqs =
    elig.degrees.length > 0 || elig.education.length > 0
      ? [...elig.degrees, ...elig.education]
      : requiresPhdOnly
      ? ["PhD / Doctorate"]
      : requiresMastersOnly
      ? ["Master's / Postgraduate"]
      : [];

  if (degreeReqs.length > 0) {
    const reqText = degreeReqs.join(" / ");
    const userDeg = [
      career?.degree,
      career?.education_level,
      career?.professional_status,
    ]
      .filter(Boolean)
      .join(" ");
    if (userDeg.trim()) {
      const normUser = userDeg.toLowerCase();
      const userIsUndergrad = /\b(undergraduate|b\.?tech|b\.?e\.?|bachelor|b\.?sc|bca|bs)\b/i.test(
        normUser
      );
      const userIsPhd = /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(normUser);
      const userIsMasters = /\b(master|m\.?tech|m\.?s\.?|mca|mba|postgraduate)\b/i.test(normUser);

      if ((requiresPhdOnly && !userIsPhd) || (requiresMastersOnly && userIsUndergrad && !userIsMasters)) {
        hasHardMismatch = true;
        reasons.push({
          criterion: "Degree & Education",
          requirement: reqText,
          userValue: userDeg,
          outcome: "mismatch",
          explanation: `Mandatory degree mismatch: opportunity requires ${reqText}, whereas your profile lists ${userDeg}.`,
        });
      } else {
      const hit = degreeReqs.some((d) => {
        const dl = d.toLowerCase();
        if (normUser.includes(dl) || dl.includes(career?.degree?.toLowerCase() ?? "__none__")) {
          return true;
        }
        if (userIsUndergrad && /\b(bachelor|b\.?tech|b\.?e\.?|b\.?sc|bs|bca|undergraduate)\b/i.test(dl)) {
          return true;
        }
        if (userIsMasters && /\b(master|m\.?tech|m\.?s\.?|ms|mca|mba|postgraduate)\b/i.test(dl)) {
          return true;
        }
        if (userIsPhd && /\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(dl)) {
          return true;
        }
        return false;
      });
        if (!hit) hasUnclearOrMissing = true;
        reasons.push({
          criterion: "Degree & Education",
          requirement: reqText,
          userValue: userDeg,
          outcome: hit ? "matches" : "needs_confirmation",
          explanation: hit
            ? `Profile education (${userDeg}) aligns with ${reqText}.`
            : `Review degree alignment: requires ${reqText}; profile lists ${userDeg}.`,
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

  // 4. Academic year, branch, and academic score mandatory checks
  if (elig.academicYears.length > 0) {
    const reqYears = elig.academicYears.join(", ");
    const careerExtra = career as unknown as Record<string, unknown> | null;
    const userYear = String(
      careerExtra?.current_academic_year ?? careerExtra?.year_of_study ?? ""
    ).trim();
    if (userYear) {
      const normUserYear = userYear.toLowerCase();
      const hit = elig.academicYears.some(
        (y) => normUserYear.includes(y.toLowerCase()) || y.toLowerCase().includes(normUserYear)
      );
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

  if (elig.eligibleBranches.length > 0) {
    const reqBranches = elig.eligibleBranches.join(", ");
    const careerExtraBr = career as unknown as Record<string, unknown> | null;
    const userBranch = [
      typeof careerExtraBr?.branch === "string" ? careerExtraBr.branch : null,
      typeof careerExtraBr?.field_of_study === "string" ? careerExtraBr.field_of_study : null,
      career?.degree,
    ]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (userBranch) {
      const normUserBr = userBranch.toLowerCase();
      const cseAliases = ["computer science", "cse", "cs", "it", "information technology", "software"];
      const userIsCse = cseAliases.some((a) => normUserBr.includes(a));
      const hit = elig.eligibleBranches.some((b) => {
        const bl = b.toLowerCase();
        if (normUserBr.includes(bl) || bl.includes(normUserBr)) return true;
        if (userIsCse && cseAliases.some((a) => bl.includes(a))) return true;
        return false;
      });
      if (!hit) hasHardMismatch = true;
      reasons.push({
        criterion: "Branch / Major",
        requirement: reqBranches,
        userValue: userBranch,
        outcome: hit ? "matches" : "mismatch",
        explanation: hit
          ? `Your branch (${userBranch}) matches ${reqBranches}.`
          : `Mandatory branch mismatch: requires ${reqBranches}, profile lists ${userBranch}.`,
      });
    } else {
      hasUnclearOrMissing = true;
      reasons.push({
        criterion: "Branch / Major",
        requirement: reqBranches,
        userValue: null,
        outcome: "needs_confirmation",
        explanation: `Requires branch (${reqBranches}). Update your branch in Profile.`,
      });
    }
  }

  // 5. Work authorization (always needs confirmation unless explicit)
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
