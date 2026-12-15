import type { SupabaseClient } from "@supabase/supabase-js";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import {
  classifySourceUrlType,
  verifyExtractedOpportunity,
} from "@/services/ai/verification.service";
import {
  filterExtractedCandidateByPreferences,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
import type {
  EligibilityAnalysisPayload,
  ExtractedOpportunityCandidate,
  SkillMatchPayload,
  VerificationResultPayload,
} from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { DiscoveryDomainType, PublicationGate } from "@/types/internships";
import type { EligibilityStatus } from "@/types/opportunities";

export function determineUnifiedPublicationGate(params: {
  verificationStatus: VerificationResultPayload["status"];
  registrationStatus: VerificationResultPayload["registrationStatus"];
  deadlineDate: string | null;
  eligibilityStatus?: EligibilityStatus | string | null;
  needsReview?: boolean;
  prefRejected?: boolean;
}): PublicationGate {
  if (params.verificationStatus === "suspicious") return "suspicious";
  if (
    params.registrationStatus === "closed" ||
    params.registrationStatus === "cancelled" ||
    (params.deadlineDate &&
      params.deadlineDate < new Date().toISOString().slice(0, 10))
  ) {
    return "closed";
  }
  if (
    params.verificationStatus === "upcoming_announcement" ||
    params.registrationStatus === "upcoming"
  ) {
    return "upcoming";
  }
  if (
    params.verificationStatus === "officially_verified" &&
    params.registrationStatus === "open" &&
    params.eligibilityStatus === "eligible" &&
    !params.needsReview &&
    !params.prefRejected
  ) {
    return "verified_open";
  }
  return "review_queue";
}

export async function evaluateUnifiedCandidateDecision(params: {
  supabase: SupabaseClient;
  userId: string;
  domain: Extract<DiscoveryDomainType, "internship" | "hackathon" | "event">;
  candidate: ExtractedOpportunityCandidate;
  profile: UserProfile | null;
  career: CareerProfile | null;
  searchContext?: SourceSearchContext;
  submittedUrl?: string | null;
  enableGroundingSearch?: boolean;
  corroboratedDomains?: string[];
  corroboratedAtsTenants?: string[];
}): Promise<{
  primaryUrl: string | null;
  prefCheck: { accepted: boolean; needsReview?: boolean; reason: string | null } | null;
  verification: VerificationResultPayload;
  eligibility: EligibilityAnalysisPayload;
  skillMatch: SkillMatchPayload;
  publicationGate: PublicationGate;
  deadlineDate: string | null;
  persistedApplicationUrl: string | null;
}> {
  const primaryUrl =
    params.submittedUrl ??
    params.candidate.sourceUrls[0] ??
    params.candidate.officialWebsite ??
    params.candidate.applicationUrl ??
    null;

  const prefCheck = params.searchContext
    ? filterExtractedCandidateByPreferences(
        params.candidate,
        params.searchContext,
        params.domain
      )
    : null;

  const verification = await verifyExtractedOpportunity({
    supabase: params.supabase,
    userId: params.userId,
    candidate: params.candidate,
    submittedUrl: primaryUrl,
    enableGroundingSearch: params.enableGroundingSearch ?? false,
    corroboratedDomains: params.corroboratedDomains,
    corroboratedAtsTenants: params.corroboratedAtsTenants,
  });

  const eligibility = evaluateEligibilityAgainstProfile(
    params.candidate,
    params.profile,
    params.career
  );
  const skillMatch = evaluateSkillMatch(params.candidate, params.career);

  const deadlineItem = params.candidate.importantDates.find(
    (d) =>
      d.kind === "application_deadline" || d.kind === "submission_deadline"
  );
  const deadlineDate = deadlineItem?.date ?? null;

  const publicationGate = determineUnifiedPublicationGate({
    verificationStatus: verification.status,
    registrationStatus: verification.registrationStatus,
    deadlineDate,
    eligibilityStatus: eligibility.status,
    needsReview: prefCheck?.needsReview,
    prefRejected: prefCheck ? !prefCheck.accepted : false,
  });

  const persistedApplicationUrl =
    verification.verifiedApplicationUrl ??
    (verification.status === "officially_verified" ? primaryUrl : null);

  return {
    primaryUrl,
    prefCheck,
    verification,
    eligibility,
    skillMatch,
    publicationGate,
    deadlineDate,
    persistedApplicationUrl,
  };
}

export function extractCorroboratedTrustFromSources(
  sources: Array<{
    canonical_url?: string | null;
    organization_name?: string | null;
    status?: string | null;
    source_type?: string | null;
  }>,
  targetOrganization?: string | null
): { corroboratedDomains: string[]; corroboratedAtsTenants: string[] } {
  const domains = new Set<string>();
  const tenants = new Set<string>();
  const normTargetOrg = (targetOrganization ?? "").trim().toLowerCase();

  for (const s of sources) {
    if (!s.canonical_url) continue;
    if (s.status !== "healthy") continue;
    if (normTargetOrg && s.organization_name && s.organization_name.trim().toLowerCase() !== normTargetOrg) {
      continue;
    }
    const isExplicitOfficial =
      classifySourceUrlType(s.canonical_url, s.organization_name ?? null) ===
      "official";
    if (!isExplicitOfficial || s.source_type !== "official_verified") continue;

    try {
      const u = new URL(s.canonical_url);
      const host = u.hostname.toLowerCase().replace(/^www\./, "");
      domains.add(host);
      const firstSeg = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
      if (firstSeg && (host === "boards.greenhouse.io" || host === "jobs.lever.co")) {
        tenants.add(`${host}:${firstSeg}`);
      }
    } catch {
      // Ignore malformed source URL
    }
  }

  return {
    corroboratedDomains: [...domains],
    corroboratedAtsTenants: [...tenants],
  };
}

export function computeDiscoveryResultCounts(
  results: Array<{
    publication_gate?: string | null;
    eligibility_status?: string | null;
  }>
): {
  confirmedEligibleOpen: number;
  verifiedOpen: number;
  potentiallyEligible: number;
  needsReview: number;
} {
  return {
    confirmedEligibleOpen: results.filter(
      (r) =>
        r.publication_gate === "verified_open" &&
        r.eligibility_status === "eligible"
    ).length,
    verifiedOpen: results.filter(
      (r) =>
        r.publication_gate === "verified_open" &&
        r.eligibility_status !== "not_eligible"
    ).length,
    potentiallyEligible: results.filter(
      (r) =>
        r.publication_gate !== "closed" &&
        r.publication_gate !== "suspicious" &&
        r.eligibility_status === "potentially_eligible"
    ).length,
    needsReview: results.filter((r) => r.publication_gate === "review_queue")
      .length,
  };
}
