import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getCachedAiPayload, setCachedAiPayload } from "@/lib/ai/cache";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { computeContentFingerprint, wrapUntrustedSource } from "@/lib/ai/security";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { EVENT_RELEVANCE_WEIGHTS } from "@/lib/constants/events";
import { HACKATHON_RELEVANCE_WEIGHTS } from "@/lib/constants/hackathons";
import { RELEVANCE_SCORING_WEIGHTS } from "@/lib/constants/internships";
import { extractOpportunitiesFromTextOrUrl } from "@/services/ai/extraction.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import { verifyExtractedOpportunity } from "@/services/ai/verification.service";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import {
  isEventCandidateTitle,
  isHackathonCandidateTitle,
  isInternshipCandidateTitle,
  probeCareerSourceWithAdapter,
} from "@/services/discovery/adapters.service";
import {
  filterExtractedCandidateByPreferences,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { EligibilityStatus } from "@/types/opportunities";
import type { EventPreferencesRecord } from "@/types/events";
import type { HackathonPreferencesRecord } from "@/types/hackathons";
import type {
  DiscoveryDomainType,
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  InternshipSearchPreferencesRecord,
  PublicationGate,
  ScanFrequency,
} from "@/types/internships";

const generatedSourceConfigSchema = z.object({
  organizationName: z.string().min(1).max(120),
  relevantListingUrls: z.array(z.string().max(1000)).catch([]),
  roleKeywords: z.array(z.string().max(60)).catch(["intern", "internship"]),
  excludedKeywords: z
    .array(z.string().max(60))
    .catch(["senior", "staff", "principal", "director"]),
  preferredLocations: z.array(z.string().max(80)).catch([]),
  recommendedFrequency: z
    .enum(["6h", "12h", "daily", "2d", "weekly", "manual"])
    .catch("daily"),
  summary: z.string().max(500).catch("Validated monitoring configuration."),
});

export function computeNextScheduledScanAt(
  frequency: ScanFrequency,
  customIntervalHours?: number | null,
  fromDate = new Date()
): string | null {
  if (frequency === "manual") return null;
  const hoursMap: Record<Exclude<ScanFrequency, "manual">, number> = {
    "6h": 6,
    "12h": 12,
    daily: 24,
    "2d": 48,
    weekly: 168,
    custom: Math.max(6, customIntervalHours ?? 24),
  };
  const addHours = hoursMap[frequency] ?? 24;
  return new Date(fromDate.getTime() + addHours * 3600_000).toISOString();
}

export function determinePublicationGate(params: {
  verificationStatus: DiscoveryResultRecord["verification_status"];
  registrationStatus: DiscoveryResultRecord["registration_status"];
  deadlineDate: string | null;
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
    params.registrationStatus === "open"
  ) {
    return "verified_open";
  }
  return "review_queue";
}

/**
 * Transparent, documented 0-100 relevance scoring combining skill overlap,
 * role preference match, location alignment, and followed company boost.
 */
export function computeExplainableInternshipRelevance(params: {
  title: string;
  companyName: string;
  locationText: string | null;
  workMode: string;
  skillMatch: {
    matchingRequired: string[];
    matchingPreferred: string[];
    missingRequired: string[];
    missingPreferred: string[];
  };
  searchPrefs: InternshipSearchPreferencesRecord | null;
  followedCompanies: string[];
  eligibilityStatus?: EligibilityStatus;
}): { score: number | null; explanation: string } {
  if (params.eligibilityStatus === "not_eligible") {
    return {
      score: 0,
      explanation:
        "0/100 match (Ineligible: mandatory degree, graduation year, or location requirement conflict).",
    };
  }
  const parts: string[] = [];
  let earned = 0;
  let possible = 0;

  const reqTotal =
    params.skillMatch.matchingRequired.length +
    params.skillMatch.missingRequired.length;
  if (reqTotal > 0) {
    possible += RELEVANCE_SCORING_WEIGHTS.requiredSkillWeight;
    const pts = Math.round(
      (params.skillMatch.matchingRequired.length / reqTotal) *
        RELEVANCE_SCORING_WEIGHTS.requiredSkillWeight
    );
    earned += pts;
    parts.push(
      `Required skills ${params.skillMatch.matchingRequired.length}/${reqTotal} (+${pts})`
    );
  }

  const prefTotal =
    params.skillMatch.matchingPreferred.length +
    params.skillMatch.missingPreferred.length;
  if (prefTotal > 0) {
    possible += RELEVANCE_SCORING_WEIGHTS.preferredSkillWeight;
    const pts = Math.round(
      (params.skillMatch.matchingPreferred.length / prefTotal) *
        RELEVANCE_SCORING_WEIGHTS.preferredSkillWeight
    );
    earned += pts;
    parts.push(
      `Preferred skills ${params.skillMatch.matchingPreferred.length}/${prefTotal} (+${pts})`
    );
  }

  const roles = params.searchPrefs?.preferred_roles ?? [];
  if (roles.length > 0) {
    possible += RELEVANCE_SCORING_WEIGHTS.roleMatchWeight;
    const lowerTitle = params.title.toLowerCase();
    const matchedRole = roles.some((r) =>
      lowerTitle.includes(r.toLowerCase().split(" ")[0] ?? "")
    );
    if (matchedRole) {
      earned += RELEVANCE_SCORING_WEIGHTS.roleMatchWeight;
      parts.push(`Role alignment (+${RELEVANCE_SCORING_WEIGHTS.roleMatchWeight})`);
    }
  }

  const locs = params.searchPrefs?.preferred_locations ?? [];
  if (locs.length > 0 || params.searchPrefs?.allow_remote) {
    possible += RELEVANCE_SCORING_WEIGHTS.locationMatchWeight;
    const locLower = (params.locationText ?? "").toLowerCase();
    const matchedLoc =
      (params.searchPrefs?.allow_remote &&
        (params.workMode === "online" || locLower.includes("remote"))) ||
      locs.some((l) => locLower.includes(l.toLowerCase()));
    if (matchedLoc) {
      earned += RELEVANCE_SCORING_WEIGHTS.locationMatchWeight;
      parts.push(
        `Location/remote match (+${RELEVANCE_SCORING_WEIGHTS.locationMatchWeight})`
      );
    }
  }

  if (params.followedCompanies.length > 0) {
    possible += RELEVANCE_SCORING_WEIGHTS.targetCompanyWeight;
    if (
      params.followedCompanies.some(
        (c) => c.toLowerCase() === params.companyName.toLowerCase()
      )
    ) {
      earned += RELEVANCE_SCORING_WEIGHTS.targetCompanyWeight;
      parts.push(`Target company (+${RELEVANCE_SCORING_WEIGHTS.targetCompanyWeight})`);
    }
  }

  if (possible === 0) {
    return {
      score: null,
      explanation:
        "Insufficient profile preferences or extracted requirements to score relevance.",
    };
  }

  const score = Math.min(100, Math.round((earned / possible) * 100));
  return {
    score,
    explanation: `${score}/100 weighted fit (${parts.join("; ")}). Not a selection probability.`,
  };
}

/**
 * Transparent, documented 0-100 hackathon relevance score combining themes/skills,
 * team & eligibility readiness, location/mode fit, flagship watchlist, and fee/timing.
 * Never claims or estimates probability of winning.
 */
export function computeExplainableHackathonRelevance(params: {
  title: string;
  organizerName: string;
  themes: string[];
  locationText: string | null;
  workMode: string;
  isFree: boolean | null;
  deadlineDate: string | null;
  eligibilityStatus: string;
  skillMatch: {
    matchingRequired: string[];
    matchingPreferred: string[];
    missingRequired: string[];
    missingPreferred: string[];
  };
  prefs: HackathonPreferencesRecord | null;
  flagshipNames: string[];
}): { score: number | null; explanation: string } {
  if (params.eligibilityStatus === "not_eligible") {
    return {
      score: 0,
      explanation:
        "0/100 match (Ineligible: mandatory eligibility conflict overrides weighted fit).",
    };
  }
  const parts: string[] = [];
  let earned = 0;
  let possible = 0;

  // 1. Themes & Skill overlap
  const prefThemes = params.prefs?.preferred_themes ?? [];
  const totalReq =
    params.skillMatch.matchingRequired.length +
    params.skillMatch.missingRequired.length;
  if (prefThemes.length > 0 || totalReq > 0) {
    possible += HACKATHON_RELEVANCE_WEIGHTS.themeAndSkillWeight;
    const text = `${params.title} ${params.themes.join(" ")}`.toLowerCase();
    const themeHits = prefThemes.filter((t) =>
      text.includes(t.toLowerCase())
    ).length;
    const themeRatio = prefThemes.length > 0 ? Math.min(1, themeHits / Math.min(2, prefThemes.length)) : 0.5;
    const skillRatio =
      totalReq > 0
        ? params.skillMatch.matchingRequired.length / totalReq
        : 0.6;
    const pts = Math.round(
      ((themeRatio + skillRatio) / 2) *
        HACKATHON_RELEVANCE_WEIGHTS.themeAndSkillWeight
    );
    earned += pts;
    parts.push(`Theme/skill match (+${pts})`);
  }

  // 2. Eligibility & Team feasibility (kept distinct from hard conflicts)
  possible += HACKATHON_RELEVANCE_WEIGHTS.eligibilityAndTeamWeight;
  const eligPts =
    params.eligibilityStatus === "eligible"
      ? HACKATHON_RELEVANCE_WEIGHTS.eligibilityAndTeamWeight
      : params.eligibilityStatus === "potentially_eligible"
      ? Math.round(HACKATHON_RELEVANCE_WEIGHTS.eligibilityAndTeamWeight * 0.65)
      : Math.round(HACKATHON_RELEVANCE_WEIGHTS.eligibilityAndTeamWeight * 0.3);
  earned += eligPts;
  parts.push(`Eligibility readiness (+${eligPts})`);

  // 3. Location & Mode fit
  if (params.prefs) {
    possible += HACKATHON_RELEVANCE_WEIGHTS.locationAndModeWeight;
    const locLower = (params.locationText ?? "").toLowerCase();
    const cities = [
      params.prefs.current_city,
      ...params.prefs.preferred_cities,
      ...params.prefs.preferred_states,
      ...params.prefs.preferred_countries,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase());
    const modeAllowed =
      (params.workMode === "online" && params.prefs.allow_online) ||
      (params.workMode === "offline" && params.prefs.allow_offline) ||
      (params.workMode === "hybrid" && params.prefs.allow_hybrid) ||
      params.workMode === "unknown";
    const cityMatched = cities.some((c) => locLower.includes(c));
    const pts =
      params.workMode === "online" && params.prefs.allow_online
        ? HACKATHON_RELEVANCE_WEIGHTS.locationAndModeWeight
        : cityMatched && modeAllowed
        ? HACKATHON_RELEVANCE_WEIGHTS.locationAndModeWeight
        : modeAllowed
        ? Math.round(HACKATHON_RELEVANCE_WEIGHTS.locationAndModeWeight * 0.5)
        : 0;
    earned += pts;
    parts.push(`Location/mode fit (+${pts})`);
  }

  // 4. Flagship / Watchlist priority
  if (params.flagshipNames.length > 0) {
    possible += HACKATHON_RELEVANCE_WEIGHTS.organizerAndFlagshipWeight;
    const lowerAll = `${params.title} ${params.organizerName}`.toLowerCase();
    const matchedFlagship = params.flagshipNames.some((f) =>
      lowerAll.includes(f.toLowerCase())
    );
    if (matchedFlagship) {
      earned += HACKATHON_RELEVANCE_WEIGHTS.organizerAndFlagshipWeight;
      parts.push(`Flagship watchlist (+${HACKATHON_RELEVANCE_WEIGHTS.organizerAndFlagshipWeight})`);
    }
  }

  // 5. Fee & timing
  possible += HACKATHON_RELEVANCE_WEIGHTS.feeAndTimingWeight;
  const freeOk = !params.prefs?.free_only || params.isFree !== false;
  const timingPts = freeOk ? HACKATHON_RELEVANCE_WEIGHTS.feeAndTimingWeight : 0;
  earned += timingPts;
  if (timingPts > 0) parts.push(`Fee/timing (+${timingPts})`);

  if (possible === 0) {
    return {
      score: null,
      explanation: "Insufficient profile or competition metadata to score relevance.",
    };
  }

  const score = Math.min(100, Math.round((earned / possible) * 100));
  return {
    score,
    explanation: `${score}/100 weighted fit (${parts.join("; ")}). Not a winning probability.`,
  };
}

/**
 * Transparent 0-100 technology event relevance score combining topic/career alignment,
 * skill & learning goal relevance, location/priority fit, followed organizers/series,
 * and fee/schedule fit. Keeps mandatory eligibility separate; never guarantees admission.
 */
export function computeExplainableEventRelevance(params: {
  title: string;
  organizerName: string;
  topics: string[];
  locationText: string | null;
  workMode: string;
  isFree: boolean | null;
  hasCalendarConflict?: boolean;
  skillMatch: {
    matchingRequired: string[];
    matchingPreferred: string[];
    missingRequired: string[];
    missingPreferred: string[];
  };
  prefs: EventPreferencesRecord | null;
  followedOrganizers: string[];
  eligibilityStatus?: EligibilityStatus;
}): { score: number | null; explanation: string } {
  if (params.eligibilityStatus === "not_eligible") {
    return {
      score: 0,
      explanation:
        "0/100 match (Ineligible: mandatory eligibility conflict overrides weighted fit).",
    };
  }
  const parts: string[] = [];
  let earned = 0;
  let possible = 0;

  const prefTopics = params.prefs?.preferred_topics ?? [];
  if (prefTopics.length > 0) {
    possible += EVENT_RELEVANCE_WEIGHTS.topicAndCareerWeight;
    const text = `${params.title} ${params.topics.join(" ")}`.toLowerCase();
    const hits = prefTopics.filter((t) => text.includes(t.toLowerCase())).length;
    const pts = Math.round(
      Math.min(1, hits / Math.min(2, prefTopics.length)) *
        EVENT_RELEVANCE_WEIGHTS.topicAndCareerWeight
    );
    earned += pts;
    parts.push(`Topic match (+${pts})`);
  }

  const totalSkills =
    params.skillMatch.matchingRequired.length +
    params.skillMatch.matchingPreferred.length +
    params.skillMatch.missingRequired.length;
  if (totalSkills > 0) {
    possible += EVENT_RELEVANCE_WEIGHTS.learningAndSkillWeight;
    const ratio =
      (params.skillMatch.matchingRequired.length +
        params.skillMatch.matchingPreferred.length) /
      totalSkills;
    const pts = Math.round(ratio * EVENT_RELEVANCE_WEIGHTS.learningAndSkillWeight);
    earned += pts;
    parts.push(`Skill/learning value (+${pts})`);
  }

  if (params.prefs) {
    possible += EVENT_RELEVANCE_WEIGHTS.locationAndFormatWeight;
    const locLower = (params.locationText ?? "").toLowerCase();
    const cities = [
      params.prefs.current_city,
      ...params.prefs.preferred_cities,
      ...params.prefs.regional_cities,
      ...params.prefs.national_cities,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase());
    const modeOk =
      (params.workMode === "online" && params.prefs.allow_online) ||
      (params.workMode === "offline" && params.prefs.allow_offline) ||
      (params.workMode === "hybrid" && params.prefs.allow_hybrid) ||
      params.workMode === "unknown";
    const cityHit = cities.some((c) => locLower.includes(c));
    const pts =
      params.workMode === "online" && params.prefs.allow_online
        ? EVENT_RELEVANCE_WEIGHTS.locationAndFormatWeight
        : cityHit && modeOk
        ? EVENT_RELEVANCE_WEIGHTS.locationAndFormatWeight
        : modeOk
        ? Math.round(EVENT_RELEVANCE_WEIGHTS.locationAndFormatWeight * 0.5)
        : 0;
    earned += pts;
    parts.push(`Location/format (+${pts})`);
  }

  if (params.followedOrganizers.length > 0) {
    possible += EVENT_RELEVANCE_WEIGHTS.organizerAndSeriesWeight;
    const orgLower = `${params.organizerName} ${params.title}`.toLowerCase();
    if (params.followedOrganizers.some((o) => orgLower.includes(o.toLowerCase()))) {
      earned += EVENT_RELEVANCE_WEIGHTS.organizerAndSeriesWeight;
      parts.push(`Followed organizer/series (+${EVENT_RELEVANCE_WEIGHTS.organizerAndSeriesWeight})`);
    }
  }

  possible += EVENT_RELEVANCE_WEIGHTS.feeAndScheduleWeight;
  const freeOk = !params.prefs?.free_only || params.isFree !== false;
  const schedOk = !params.hasCalendarConflict;
  const fsPts =
    freeOk && schedOk
      ? EVENT_RELEVANCE_WEIGHTS.feeAndScheduleWeight
      : freeOk || schedOk
      ? Math.round(EVENT_RELEVANCE_WEIGHTS.feeAndScheduleWeight * 0.5)
      : 0;
  earned += fsPts;
  parts.push(`Fee/schedule (+${fsPts})`);

  if (possible === 0) {
    return {
      score: null,
      explanation: "Insufficient profile preferences or event details to score relevance.",
    };
  }
  const score = Math.min(100, Math.round((earned / possible) * 100));
  return {
    score,
    explanation: `${score}/100 weighted fit (${parts.join("; ")}). Not an admission guarantee.`,
  };
}

export async function createDynamicCareerSource(
  supabase: SupabaseClient,
  userId: string,
  input: {
    domainType?: DiscoveryDomainType;
    organizationName?: string;
    url: string;
    customInstructions?: string | null;
    scanFrequency?: ScanFrequency;
    customIntervalHours?: number | null;
    preferredScanTime?: string;
    timezone?: string;
    roleKeywords?: string[];
    excludedKeywords?: string[];
    preferredLocations?: string[];
    graduationYears?: number[];
    runTestScan?: boolean;
    activateImmediately?: boolean;
  }
): Promise<{
  source: DiscoverySourceRecord;
  testScan: {
    accessible: boolean;
    candidatesFound: number;
    internshipCandidates: number;
    limitationReason: string | null;
  } | null;
}> {
  const parsedUrl = validatePublicHttpUrlSyntax(input.url);
  if (parsedUrl.pathname === "/") {
    parsedUrl.pathname = "";
  }
  const canonicalUrl = parsedUrl.toString().replace(/\/$/, "");
  const domain = parsedUrl.hostname.toLowerCase();

  const fallbackOrg =
    input.organizationName?.trim() ||
    domain
      .replace(/^www\.|^careers\.|^jobs\./i, "")
      .split(".")[0]
      ?.replace(/^./, (c) => c.toUpperCase()) ||
    domain;

  const probe = await probeCareerSourceWithAdapter(canonicalUrl, fallbackOrg);

  const isHackathon = (input.domainType ?? "internship") === "hackathon";
  const isEvent = (input.domainType ?? "internship") === "event";
  let orgName = fallbackOrg;
  let roleKeywords =
    input.roleKeywords ??
    (isEvent
      ? ["conference", "meetup", "workshop", "summit", "webinar", "devfest"]
      : isHackathon
      ? ["hackathon", "challenge", "innovation", "coding"]
      : ["intern", "internship"]);
  let excludedKeywords =
    input.excludedKeywords ??
    (isEvent
      ? []
      : isHackathon
      ? ["webinar only"]
      : ["senior", "staff", "director", "principal"]);
  let preferredLocations = input.preferredLocations ?? [];
  let relevantListingUrls: string[] = [canonicalUrl];
  let aiConfigNote = "Configured dynamically via OppSync adapter & rules.";

  // Convert NL instructions / portal info using cached Gemini config when needed
  if (input.customInstructions || probe.pageTextForAi) {
    try {
      const cfgCacheKey = `source_cfg:${input.domainType ?? "internship"}:${canonicalUrl}:${input.customInstructions ?? ""}`;
      const cachedCfg = await getCachedAiPayload<{
        organizationName: string;
        relevantListingUrls: string[];
        roleKeywords: string[];
        excludedKeywords: string[];
        preferredLocations: string[];
        summary: string;
      }>(supabase, userId, cfgCacheKey);

      const aiData =
        cachedCfg ??
        (
          await (async () => {
            const prompt = `Configure ${
              isEvent
                ? "technology event & conference"
                : isHackathon
                ? "hackathon & competition"
                : "career"
            } monitoring parameters from this source URL and optional natural-language instructions.
URL: ${canonicalUrl}
Default Organization: ${fallbackOrg}
Instructions: ${wrapUntrustedSource(
              "user_instructions",
              input.customInstructions ??
                (isEvent
                  ? "Find genuine technology conferences, workshops, community meetups, and webinars"
                  : isHackathon
                  ? "Find active student and developer hackathons and innovation competitions"
                  : "Find active student/graduate internships"),
              1200
            )}
Accessible Portal Content: ${wrapUntrustedSource("portal_preview", probe.pageTextForAi.slice(0, 6000), 6000)}

Return validated JSON config filters ONLY. Never include code or scripts.`;

            const aiCfg = await generateStructuredWithGemini({
              supabase,
              userId,
              feature: "career_source_configuration",
              contents: prompt,
              schema: generatedSourceConfigSchema,
              preferredTier: "fast",
              dedupeKey: cfgCacheKey,
            });
            await setCachedAiPayload(
              supabase,
              userId,
              cfgCacheKey,
              "career_source_configuration",
              aiCfg.modelId,
              aiCfg.data,
              1440
            );
            return aiCfg.data;
          })()
        );

      orgName = input.organizationName?.trim() || aiData.organizationName;
      if (!input.roleKeywords && aiData.roleKeywords.length > 0) {
        roleKeywords = aiData.roleKeywords;
      }
      if (!input.excludedKeywords && aiData.excludedKeywords.length > 0) {
        excludedKeywords = aiData.excludedKeywords;
      }
      if (!input.preferredLocations && input.customInstructions && aiData.preferredLocations.length > 0) {
        preferredLocations = aiData.preferredLocations;
      }
      if (aiData.relevantListingUrls.length > 0) {
        relevantListingUrls = aiData.relevantListingUrls.slice(0, 5);
      }
      aiConfigNote = aiData.summary;
    } catch {
      // Non-blocking fallback when Gemini key missing or rate limited
    }
  }

  const freq: ScanFrequency = input.scanFrequency ?? "daily";
  const nextScanAt = input.activateImmediately
    ? computeNextScheduledScanAt(freq, input.customIntervalHours)
    : null;

  const { data: sourceRow, error } = await supabase
    .from("discovery_sources")
    .upsert(
      {
        user_id: userId,
        domain_type: input.domainType ?? "internship",
        organization_name: orgName,
        original_url: input.url,
        canonical_url: canonicalUrl,
        official_domain: domain,
        source_type: probe.sourceType,
        retrieval_method: probe.retrievalMethod,
        adapter_name: probe.adapterName,
        relevant_listing_urls: relevantListingUrls,
        supported_categories: [
          isEvent ? "Tech Event" : isHackathon ? "Hackathon" : "Internship",
        ],
        role_keywords: roleKeywords,
        excluded_keywords: excludedKeywords,
        preferred_locations: preferredLocations,
        graduation_years: input.graduationYears ?? [],
        custom_instructions: input.customInstructions ?? null,
        scan_frequency: freq,
        custom_interval_hours: input.customIntervalHours ?? null,
        preferred_scan_time: input.preferredScanTime ?? "08:00",
        timezone: input.timezone ?? "UTC",
        status: !input.activateImmediately
          ? "paused"
          : probe.accessible
          ? "healthy"
          : "limited_access",
        last_error: probe.limitationReason,
        next_scheduled_scan_at: nextScanAt,
        active_version: 1,
      },
      { onConflict: "user_id,domain_type,canonical_url" }
    )
    .select("*")
    .single();

  if (error || !sourceRow) {
    throw new Error(error?.message ?? "Failed to save career source.");
  }

  const source = sourceRow as DiscoverySourceRecord;

  await supabase.from("source_configuration_versions").upsert(
    {
      user_id: userId,
      source_id: source.id,
      version_number: source.active_version,
      config_snapshot: {
        organization_name: source.organization_name,
        retrieval_method: source.retrieval_method,
        role_keywords: source.role_keywords,
        excluded_keywords: source.excluded_keywords,
        preferred_locations: source.preferred_locations,
        custom_instructions: source.custom_instructions,
        scan_frequency: source.scan_frequency,
        note: aiConfigNote,
      },
      change_reason: "Initial configuration",
    },
    { onConflict: "source_id,version_number" }
  );

  let testScanSummary: {
    accessible: boolean;
    candidatesFound: number;
    internshipCandidates: number;
    limitationReason: string | null;
  } | null = null;

  if (input.runTestScan !== false) {
    const scanRes = await runCareerSourceScan(supabase, userId, source.id, {
      isTestScan: true,
    });
    testScanSummary = {
      accessible: probe.accessible,
      candidatesFound: scanRes.candidatesFound,
      internshipCandidates: scanRes.newCount + scanRes.updatedCount,
      limitationReason: probe.limitationReason,
    };
  }

  const { data: refreshed } = await supabase
    .from("discovery_sources")
    .select("*")
    .eq("id", source.id)
    .single();

  return {
    source: (refreshed ?? source) as DiscoverySourceRecord,
    testScan: testScanSummary,
  };
}

export async function runCareerSourceScan(
  supabase: SupabaseClient,
  userId: string,
  sourceId: string,
  opts: { isTestScan?: boolean; forceRescan?: boolean } = {}
): Promise<{
  candidatesFound: number;
  newCount: number;
  updatedCount: number;
  verifiedCount: number;
  reviewCount: number;
  skippedUnchanged?: boolean;
}> {
  const { data: sourceRow } = await supabase
    .from("discovery_sources")
    .select("*")
    .eq("id", sourceId)
    .eq("user_id", userId)
    .single();

  if (!sourceRow) throw new Error("Career source not found.");
  const source = sourceRow as DiscoverySourceRecord;

  const isBaseline = source.last_successful_scan_at === null;
  const { data: runRow } = await supabase
    .from("source_scan_runs")
    .insert({
      user_id: userId,
      source_id: source.id,
      domain_type: source.domain_type,
      status: "running",
      is_baseline: isBaseline,
      is_test_scan: Boolean(opts.isTestScan),
    })
    .select("id")
    .single();

  const [
    profileRes,
    careerRes,
    searchPrefsRes,
    followedRes,
    hackathonPrefsRes,
    flagshipRes,
    eventPrefsRes,
  ] = await Promise.all([
    supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
    supabase
      .from("career_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("internship_search_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("followed_organizations")
      .select("organization_name")
      .eq("user_id", userId),
    supabase
      .from("hackathon_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("flagship_competitions")
      .select("competition_name")
      .eq("user_id", userId),
    supabase
      .from("event_preferences")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const profile = (profileRes.data as UserProfile | null) ?? null;
  const career = (careerRes.data as CareerProfile | null) ?? null;
  const searchPrefs =
    (searchPrefsRes.data as InternshipSearchPreferencesRecord | null) ?? null;
  const followedNames = (followedRes.data ?? []).map(
    (r) => r.organization_name as string
  );
  const hackathonPrefs =
    (hackathonPrefsRes.data as HackathonPreferencesRecord | null) ?? null;
  const eventPrefs =
    (eventPrefsRes.data as EventPreferencesRecord | null) ?? null;
  const flagshipNames = (flagshipRes.data ?? []).map(
    (r) => r.competition_name as string
  );
  const isHackathonDomain = source.domain_type === "hackathon";
  const isEventDomain = source.domain_type === "event";

  try {
    const scanSearchContext: SourceSearchContext = {
      preferredLocations:
        source.preferred_locations && source.preferred_locations.length > 0
          ? source.preferred_locations
          : searchPrefs?.preferred_locations && searchPrefs.preferred_locations.length > 0
          ? searchPrefs.preferred_locations
          : [profile?.city, profile?.country].filter((v): v is string => Boolean(v)),
      preferredCountries: searchPrefs?.preferred_countries ?? [],
      preferredRoles:
        searchPrefs?.preferred_roles && searchPrefs.preferred_roles.length > 0
          ? searchPrefs.preferred_roles
          : source.role_keywords ?? [],
      excludedKeywords: source.excluded_keywords ?? [],
      monitoringInstructions: source.custom_instructions ?? null,
      allowRemote: searchPrefs?.allow_remote ?? true,
    };

    const probe = await probeCareerSourceWithAdapter(
      source.canonical_url,
      source.organization_name,
      scanSearchContext
    );

    const probeFingerprint = computeContentFingerprint(
      JSON.stringify({
        listings: probe.listings.map((l) => [l.title, l.url, l.deadlineDate]),
        textHash: computeContentFingerprint(probe.pageTextForAi.slice(0, 8000)),
      })
    );

    if (
      !opts.isTestScan &&
      !opts.forceRescan &&
      !isBaseline &&
      source.last_content_fingerprint &&
      source.last_content_fingerprint === probeFingerprint
    ) {
      const nowIso = new Date().toISOString();
      await supabase
        .from("discovery_sources")
        .update({
          last_attempted_scan_at: nowIso,
          last_successful_scan_at: nowIso,
          next_scheduled_scan_at: computeNextScheduledScanAt(
            source.scan_frequency,
            source.custom_interval_hours
          ),
          consecutive_failures: 0,
        })
        .eq("id", source.id);

      if (runRow) {
        await supabase
          .from("source_scan_runs")
          .update({
            status: "completed",
            skipped_unchanged: true,
            completed_at: nowIso,
          })
          .eq("id", runRow.id);
      }

      return {
        candidatesFound: 0,
        newCount: 0,
        updatedCount: 0,
        verifiedCount: 0,
        reviewCount: 0,
        skippedUnchanged: true,
      };
    }

    const candidates: ExtractedOpportunityCandidate[] = [];

    // Structured adapter listings first (avoid burning Gemini tokens on unrelated noise)
    const matchedRaw = probe.listings.filter((l) =>
      isEventDomain
        ? isEventCandidateTitle(
            l.title,
            source.role_keywords,
            source.excluded_keywords
          )
        : isHackathonDomain
        ? isHackathonCandidateTitle(
            l.title,
            source.role_keywords,
            source.excluded_keywords
          )
        : isInternshipCandidateTitle(
            l.title,
            source.role_keywords,
            source.excluded_keywords
          )
    );

    for (const raw of matchedRaw.slice(0, 10)) {
      candidates.push({
        title: raw.title,
        organization: raw.companyName || source.organization_name,
        category: isEventDomain
          ? "Tech Event"
          : isHackathonDomain
          ? "Hackathon"
          : "Internship",
        subcategory: isEventDomain
          ? "Tech Event"
          : isHackathonDomain
          ? "Hackathon"
          : "Internship",
        shortDescription: `${raw.title} at ${raw.companyName || source.organization_name}${
          raw.locationText ? ` (${raw.locationText})` : ""
        }. Discovered from official career portal.`,
        detailedBrief: {
          overview: raw.descriptionSnippet,
          eligibilitySummary: null,
          requiredSkillsSummary: null,
          benefitsSummary: null,
          importantDatesSummary: raw.deadlineDate,
          applicationProcessSummary: null,
          importantInstructions: [],
          recommendedNextAction: "Inspect official listing and confirm eligibility.",
        },
        detailedDescription: raw.descriptionSnippet,
        officialWebsite: raw.url || source.canonical_url,
        applicationUrl: raw.applicationUrl ?? raw.url,
        sourceUrls: [raw.url],
        eligibility: {
          education: [],
          degrees: [],
          graduationYears: [],
          academicYears: [],
          eligibleBranches: [],
          academicScoreRequirement: null,
          requiredSkills: [],
          preferredSkills: [],
          experience: null,
          locationRestrictions: raw.locationText,
          workAuthorization: null,
          ageRequirement: null,
          additionalRequirements: [],
        },
        importantDates: raw.deadlineDate
          ? [
              {
                kind: "application_deadline",
                label: "Application Deadline",
                date: raw.deadlineDate,
                dateTimeIso: null,
                precision: "date",
                timezone: source.timezone,
                confidence: "high",
                evidenceExcerpt: "Structured posting deadline.",
              },
            ]
          : [],
        location: raw.locationText,
        participationMode: raw.locationText?.toLowerCase().includes("remote")
          ? "online"
          : "unknown",
        stipend: null,
        salary: null,
        prize: null,
        registrationFee: null,
        isFree: true,
        currency: null,
        travelSupport: null,
        accommodationSupport: null,
        duration: null,
        teamSize: null,
        rounds: [],
        applicationInstructions: [],
        submissionRequirements: [],
        contactInfo: null,
        tags: ["Internship", source.organization_name],
        missingFields: raw.deadlineDate ? [] : ["deadline"],
        warnings: [],
        aiRecommendations: [],
      });
    }

    // Fallback to Gemini extraction over readable HTML or Google Search Grounding when structured feeds had 0 matches
    if (candidates.length === 0 && probe.pageTextForAi.length >= 120) {
      try {
        const aiExtracted = await extractOpportunitiesFromTextOrUrl({
          supabase,
          userId,
          sourceLabel: `career_source:${source.organization_name}`,
          content: probe.pageTextForAi,
          sourceUrl: source.canonical_url,
          availableCategories: [
            isEventDomain
              ? "Tech Event"
              : isHackathonDomain
              ? "Hackathon"
              : "Internship",
          ],
          allowUrlContextTool: false,
        });
        for (const c of aiExtracted.opportunities) {
          if (
            c.title &&
            (isEventDomain
              ? isEventCandidateTitle(
                  c.title,
                  source.role_keywords,
                  source.excluded_keywords
                )
              : isHackathonDomain
              ? isHackathonCandidateTitle(
                  c.title,
                  source.role_keywords,
                  source.excluded_keywords
                )
              : isInternshipCandidateTitle(
                  c.title,
                  source.role_keywords,
                  source.excluded_keywords
                ))
          ) {
            candidates.push(c);
          }
        }
      } catch {
        // Non-fatal fallback
      }
    }

    let newCount = 0;
    let updatedCount = 0;
    let verifiedCount = 0;
    let reviewCount = 0;

    for (const c of candidates) {
      if (!isEventDomain && !isHackathonDomain) {
        const check = filterExtractedCandidateByPreferences(c, scanSearchContext);
        if (!check.accepted) continue;
      }
      const listingUrl = c.sourceUrls[0] ?? c.officialWebsite ?? c.applicationUrl ?? source.canonical_url;
      const verification = await verifyExtractedOpportunity({
        supabase,
        userId,
        candidate: c,
        submittedUrl: listingUrl,
        enableGroundingSearch: false,
      });

      const eligibility = evaluateEligibilityAgainstProfile(c, profile, career);
      const skillMatch = evaluateSkillMatch(c, career);
      const relevance = isEventDomain
        ? computeExplainableEventRelevance({
            title: c.title ?? "Tech Event",
            organizerName: c.organization ?? source.organization_name,
            topics: c.tags ?? [],
            locationText: c.location,
            workMode: c.participationMode ?? "unknown",
            isFree: c.isFree,
            skillMatch,
            prefs: eventPrefs,
            followedOrganizers: [...followedNames, ...flagshipNames],
          })
        : isHackathonDomain
        ? computeExplainableHackathonRelevance({
            title: c.title ?? "Hackathon",
            organizerName: c.organization ?? source.organization_name,
            themes: c.tags ?? [],
            locationText: c.location,
            workMode: c.participationMode ?? "unknown",
            isFree: c.isFree,
            deadlineDate:
              c.importantDates.find(
                (d) =>
                  d.kind === "application_deadline" ||
                  d.kind === "submission_deadline"
              )?.date ?? null,
            eligibilityStatus: eligibility.status,
            skillMatch,
            prefs: hackathonPrefs,
            flagshipNames,
          })
        : computeExplainableInternshipRelevance({
            title: c.title ?? "Internship",
            companyName: c.organization ?? source.organization_name,
            locationText: c.location,
            workMode: c.participationMode ?? "unknown",
            skillMatch,
            searchPrefs,
            followedCompanies: followedNames,
          });

      const deadlineItem = c.importantDates.find(
        (d) =>
          d.kind === "application_deadline" || d.kind === "submission_deadline"
      );
      const deadlineDate = deadlineItem?.date ?? null;
      const gate = determinePublicationGate({
        verificationStatus: verification.status,
        registrationStatus: verification.registrationStatus,
        deadlineDate,
      });

      if (gate === "verified_open") verifiedCount += 1;
      if (gate === "review_queue") reviewCount += 1;

      const fp = computeContentFingerprint(
        JSON.stringify({
          title: c.title,
          deadlineDate,
          location: c.location,
          status: verification.registrationStatus,
        })
      );

      const { data: existingResult } = await supabase
        .from("discovery_results")
        .select(
          "id, saved_opportunity_id, content_fingerprint, deadline_date, registration_status"
        )
        .eq("user_id", userId)
        .eq("domain_type", source.domain_type)
        .eq("canonical_url", listingUrl)
        .maybeSingle();

      const changeClass = !existingResult
        ? "newly_discovered"
        : existingResult.content_fingerprint !== fp
        ? existingResult.registration_status === "closed" &&
          verification.registrationStatus === "open"
          ? "reopened"
          : "updated"
        : "unchanged";

      if (!existingResult) newCount += 1;
      else if (changeClass !== "unchanged") updatedCount += 1;

      const { data: savedRes } = await supabase
        .from("discovery_results")
        .upsert(
          {
            user_id: userId,
            domain_type: source.domain_type,
            source_id: source.id,
            canonical_url: listingUrl,
            application_url:
              verification.verifiedApplicationUrl ??
              (verification.status === "officially_verified"
                ? listingUrl
                : c.applicationUrl ?? listingUrl),
            title: c.title ?? "Internship Listing",
            company_name: c.organization ?? source.organization_name,
            role_category: c.subcategory,
            short_summary: c.shortDescription,
            detailed_brief: c.detailedBrief,
            location_text: c.location,
            work_mode: c.participationMode ?? "unknown",
            duration_text: c.duration,
            stipend_text: c.stipend,
            is_paid: c.isFree === false ? true : c.stipend ? true : null,
            deadline_date: deadlineDate,
            deadline_precision:
              deadlineItem?.precision === "datetime" ? "datetime" : deadlineDate ? "date" : "unknown",
            verification_status: verification.status,
            registration_status: verification.registrationStatus,
            publication_gate: gate,
            eligibility_status: eligibility.status,
            eligibility_reasons: eligibility.reasons,
            skill_match: skillMatch,
            relevance_score: relevance.score,
            relevance_explanation: relevance.explanation,
            extracted_details: c,
            verification_evidence: verification.evidence,
            content_fingerprint: fp,
            change_classification: changeClass,
            last_verified_at: verification.lastVerifiedAt,
          },
          { onConflict: "user_id,domain_type,canonical_url" }
        )
        .select("id")
        .single();

      if (savedRes && existingResult && changeClass !== "unchanged") {
        if (existingResult.deadline_date !== deadlineDate) {
          await supabase.from("discovery_change_history").insert({
            user_id: userId,
            result_id: savedRes.id as string,
            change_type:
              deadlineDate &&
              existingResult.deadline_date &&
              deadlineDate > (existingResult.deadline_date as string)
                ? "deadline_extended"
                : "deadline_changed",
            field_name: "deadline_date",
            previous_value: existingResult.deadline_date as string | null,
            new_value: deadlineDate,
            evidence_excerpt: "Detected during source scan.",
          });

          // Workflow E: Update linked canonical opportunity, calendar, and reminders
          if (existingResult.saved_opportunity_id && deadlineDate) {
            const linkedOppId = existingResult.saved_opportunity_id as string;
            await supabase
              .from("opportunities")
              .update({ deadline_date: deadlineDate })
              .eq("id", linkedOppId)
              .eq("user_id", userId);

            await syncOpportunityToCalendar(supabase, userId, linkedOppId).catch(
              () => null
            );

            await supabase
              .from("notification_jobs")
              .update({ status: "cancelled" })
              .eq("user_id", userId)
              .eq("opportunity_id", linkedOppId)
              .eq("status", "queued");
          }
        }
      }
    }

    const nowIso = new Date().toISOString();
    await supabase
      .from("discovery_sources")
      .update({
        status: probe.accessible ? "healthy" : "limited_access",
        last_successful_scan_at: nowIso,
        last_attempted_scan_at: nowIso,
        next_scheduled_scan_at: computeNextScheduledScanAt(
          source.scan_frequency,
          source.custom_interval_hours
        ),
        total_discoveries: source.total_discoveries + newCount,
        new_discoveries: newCount,
        consecutive_failures: 0,
        last_error: probe.limitationReason,
        last_content_fingerprint: probeFingerprint,
      })
      .eq("id", source.id);

    if (runRow) {
      await supabase
        .from("source_scan_runs")
        .update({
          status: probe.accessible ? "completed" : "limited",
          candidates_found: candidates.length,
          new_count: newCount,
          updated_count: updatedCount,
          verified_count: verifiedCount,
          review_count: reviewCount,
          error_detail: probe.limitationReason,
          completed_at: nowIso,
        })
        .eq("id", runRow.id);
    }

    // Keep deadline helper referenced
    void analyzeDeadline;

    return {
      candidatesFound: candidates.length,
      newCount,
      updatedCount,
      verifiedCount,
      reviewCount,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message : "Source scan encountered an error.";
    await supabase
      .from("discovery_sources")
      .update({
        status: "failed",
        last_attempted_scan_at: new Date().toISOString(),
        consecutive_failures: source.consecutive_failures + 1,
        last_error: errMsg,
      })
      .eq("id", source.id);

    if (runRow) {
      await supabase
        .from("source_scan_runs")
        .update({
          status: "failed",
          error_detail: errMsg,
          completed_at: new Date().toISOString(),
        })
        .eq("id", runRow.id);
    }
    throw err;
  }
}

export async function repairCareerSourceWithGemini(
  supabase: SupabaseClient,
  userId: string,
  sourceId: string
): Promise<{
  repaired: boolean;
  newVersion: number;
  note: string;
}> {
  const { data: sourceRow } = await supabase
    .from("discovery_sources")
    .select("*")
    .eq("id", sourceId)
    .eq("user_id", userId)
    .single();
  if (!sourceRow) throw new Error("Source not found.");
  const source = sourceRow as DiscoverySourceRecord;

  const probe = await probeCareerSourceWithAdapter(
    source.canonical_url,
    source.organization_name
  );

  const nextVer = source.active_version + 1;
  await supabase.from("source_configuration_versions").insert({
    user_id: userId,
    source_id: source.id,
    version_number: nextVer,
    config_snapshot: {
      organization_name: source.organization_name,
      retrieval_method: probe.retrievalMethod,
      adapter_name: probe.adapterName,
      role_keywords: source.role_keywords,
      excluded_keywords: source.excluded_keywords,
    },
    change_reason: "AI-assisted source adapter health check & repair",
    is_ai_repair: true,
  });

  await supabase
    .from("discovery_sources")
    .update({
      retrieval_method: probe.retrievalMethod,
      adapter_name: probe.adapterName,
      active_version: nextVer,
      status: probe.accessible ? "healthy" : "limited_access",
      last_error: probe.limitationReason,
    })
    .eq("id", source.id);

  return {
    repaired: true,
    newVersion: nextVer,
    note: probe.accessible
      ? `Updated to ${probe.adapterName} (v${nextVer}). Source accessible.`
      : `Updated fallback strategy to Search Grounding (v${nextVer}): ${probe.limitationReason ?? "Limited direct HTML access."}`,
  };
}

export async function rollbackSourceVersion(
  supabase: SupabaseClient,
  userId: string,
  sourceId: string,
  targetVersion: number
): Promise<void> {
  const { data: verRow } = await supabase
    .from("source_configuration_versions")
    .select("*")
    .eq("source_id", sourceId)
    .eq("user_id", userId)
    .eq("version_number", targetVersion)
    .single();

  if (!verRow) throw new Error("Configuration version not found.");
  const snap = verRow.config_snapshot as Record<string, unknown>;

  await supabase
    .from("discovery_sources")
    .update({
      retrieval_method:
        (snap.retrieval_method as DiscoverySourceRecord["retrieval_method"]) ??
        "public_html",
      role_keywords: Array.isArray(snap.role_keywords)
        ? (snap.role_keywords as string[])
        : undefined,
      excluded_keywords: Array.isArray(snap.excluded_keywords)
        ? (snap.excluded_keywords as string[])
        : undefined,
      active_version: targetVersion,
      status: "active",
    })
    .eq("id", sourceId)
    .eq("user_id", userId);
}
