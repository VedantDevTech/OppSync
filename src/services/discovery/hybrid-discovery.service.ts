import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { generateSearchGroundedTextWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import { getMultiApiRuntimeConfig } from "@/lib/intelligence/configuration/env-config";
import {
  executeRoutedPageExtraction,
  executeRoutedSearch,
  executeRoutedStructuredAi,
} from "@/lib/intelligence/routing/router.service";
import {
  validatePublicHttpUrlSyntax,
} from "@/lib/security/ssrf";
import { canonicalizeOpportunityUrl, sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { buildOpportunityExtractionPrompt } from "@/prompts/opportunity-prompts";
import {
  detectAllowedDegreeLevels,
  extractExplicitGraduationYears,
} from "@/services/ai/personalization.service";
import { classifySourceUrlType } from "@/services/ai/verification.service";
import { probeCareerSourceWithAdapter } from "@/services/discovery/adapters.service";
import {
  filterExtractedCandidateByPreferences,
  isGenericLandingPageCandidate,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
import type { ExtractedOpportunityCandidate, SearchBudgetModule } from "@/types/ai";
import type { DiscoveryDomainType } from "@/types/internships";

function extractUrlsFromPlainText(text: string): string[] {
  const matches = text.match(/https:\/\/[^\s"'<>)\]]+/gi) ?? [];
  const out: string[] = [];
  for (const raw of matches) {
    const clean = sanitizeExternalUrl(raw.replace(/[.,;]+$/, ""));
    if (clean) out.push(clean);
  }
  return out;
}

export function rankSearchUrls(urls: string[]): string[] {
  const scoreUrl = (u: string): number => {
    try {
      const parsed = new URL(u);
      const host = parsed.hostname.toLowerCase();
      if (
        host.includes("amazon.jobs") ||
        host.includes("careers.google.com") ||
        (host.includes("google.com") && parsed.pathname.includes("/careers")) ||
        host.includes("boards.greenhouse.io") ||
        host.includes("jobs.lever.co") ||
        host.includes("jobs.ashbyhq.com") ||
        host.includes("jobs.smartrecruiters.com") ||
        host.endsWith(".myworkdayjobs.com") ||
        host.endsWith(".ocs.oraclecloud.com") ||
        host.startsWith("careers.") ||
        host.startsWith("jobs.")
      ) {
        return 30;
      }
      if (
        host.includes("unstop.com") ||
        host.includes("devfolio.co") ||
        host.includes("hack2skill.com") ||
        host.includes("devpost.com") ||
        host.includes("lu.ma")
      ) {
        return 20;
      }
      if (host.includes("facebook.com") || host.includes("instagram.com")) {
        return 5;
      }
      return 10;
    } catch {
      return 0;
    }
  };

  const dedupedByCanonical = new Map<string, string>();
  for (const u of urls) {
    if (isGenericLandingPageCandidate("", u)) continue;
    const canon = canonicalizeOpportunityUrl(u) ?? u.toLowerCase();
    if (!dedupedByCanonical.has(canon)) {
      dedupedByCanonical.set(canon, u);
    }
  }

  return [...dedupedByCanonical.values()].sort((a, b) => scoreUrl(b) - scoreUrl(a));
}

export interface TwoStageDiscoveryOutput {
  discoveryMode: "search_grounded" | "official_sources_fallback";
  groundingModelUsed: string | null;
  analysisModelUsed: string | null;
  groundingUrls: string[];
  limitationNote: string | null;
  candidates: ExtractedOpportunityCandidate[];
  diagnostics?: {
    mode: "my_sources" | "autonomous" | "all";
    sourcesScanned: number;
    rawListingsRetrieved: number;
    skippedDuplicates: number;
    filteredOutByPreferences: number;
    rejectedDetails: Array<{ title: string; reason: string }>;
    searchProviderUsed: string | null;
    searchUrlsFound: number;
    executedQueries: string[];
    externallyExecutedQueries?: string[];
    cachedQueries: string[];
    skippedQueries: string[];
    failedQueries: string[];
    quotaBlockedQueries?: string[];
    uniqueDetailLeads?: number;
    officialResolutionSuccessCount?: number;
    officialResolutionFailureCount?: number;
    extractionSuccessCount?: number;
    extractionFailureCount?: number;
    failedBatches?: number;
    deferredLeads?: Array<{ url: string; reason: string }>;
    durationMs?: number;
    limitingReason?: string | null;
  };
}

type DirectProbedListingItem = Awaited<
  ReturnType<typeof probeCareerSourceWithAdapter>
>["listings"][number];

export function buildDirectSourceCandidate(
  item: DirectProbedListingItem,
  orgName: string,
  availableCategories: string[],
  domain: DiscoveryDomainType
): ExtractedOpportunityCandidate {
  const rawMeta = (item.rawMetadata ?? {}) as Record<string, unknown>;
  const reqId =
    typeof rawMeta.requisitionId === "string" ? rawMeta.requisitionId : item.externalId;
  const basicQuals =
    typeof rawMeta.basicQualifications === "string" ? rawMeta.basicQualifications : null;
  const prefQuals =
    typeof rawMeta.preferredQualifications === "string"
      ? rawMeta.preferredQualifications
      : null;

  const rawElig = (rawMeta.eligibility ?? {}) as Record<string, unknown>;
  const structuredDegrees = Array.isArray(rawElig.degrees)
    ? (rawElig.degrees as unknown[]).filter((d): d is string => typeof d === "string")
    : [];
  const structuredEducation = Array.isArray(rawElig.education)
    ? (rawElig.education as unknown[]).filter((e): e is string => typeof e === "string")
    : [];

  let resolvedDegrees = structuredDegrees;
  if (resolvedDegrees.length === 0 && structuredEducation.length === 0) {
    const mandatoryQualText = [item.title, basicQuals].filter(Boolean).join(" ");
    const levels = detectAllowedDegreeLevels(mandatoryQualText, item.title);
    if (levels.hasAnyConstraint) {
      resolvedDegrees = [
        [
          levels.undergrad ? "Bachelor's" : null,
          levels.masters ? "Master's" : null,
          levels.phd ? "PhD" : null,
        ]
          .filter(Boolean)
          .join(" or "),
      ];
    }
  }

  const structuredGradYears = Array.isArray(rawElig.graduationYears)
    ? (rawElig.graduationYears as unknown[]).filter((y): y is number => typeof y === "number")
    : Array.isArray(rawMeta.graduationYears)
    ? (rawMeta.graduationYears as unknown[]).filter((y): y is number => typeof y === "number")
    : [];
  const inferredGradYears =
    structuredGradYears.length > 0
      ? structuredGradYears
      : extractExplicitGraduationYears(basicQuals ?? "");

  const structuredAcademicYears = Array.isArray(rawElig.academicYears)
    ? (rawElig.academicYears as unknown[]).filter((y): y is string => typeof y === "string")
    : [];
  const structuredBranches = Array.isArray(rawElig.eligibleBranches)
    ? (rawElig.eligibleBranches as unknown[]).filter((b): b is string => typeof b === "string")
    : [];
  const structuredScore =
    typeof rawElig.academicScoreRequirement === "string"
      ? rawElig.academicScoreRequirement
      : null;
  const structuredExp =
    typeof rawElig.experience === "string" ? rawElig.experience : null;
  const structuredWorkAuth =
    typeof rawElig.workAuthorization === "string" ? rawElig.workAuthorization : null;
  const structuredAge =
    typeof rawElig.ageRequirement === "string" ? rawElig.ageRequirement : null;

  return {
    title: item.title,
    organization: item.companyName || orgName,
    category: availableCategories[0] ?? "Opportunity",
    subcategory:
      typeof rawMeta.jobCategory === "string" && rawMeta.jobCategory
        ? rawMeta.jobCategory
        : availableCategories[0] ?? "Opportunity",
    shortDescription: `${item.title} at ${item.companyName || orgName}${
      item.locationText ? ` (${item.locationText})` : ""
    }.`,
    detailedBrief: {
      overview: item.descriptionSnippet,
      eligibilitySummary: basicQuals,
      requiredSkillsSummary: prefQuals ?? basicQuals,
      benefitsSummary: null,
      importantDatesSummary:
        item.deadlineDate ??
        (item.postingDate ? `Posted ${item.postingDate}` : "Rolling / Open"),
      applicationProcessSummary: null,
      importantInstructions: reqId ? [`Requisition ID: ${reqId}`] : [],
      recommendedNextAction:
        "Review official qualification requirements and apply on the official career portal.",
    },
    detailedDescription:
      [item.descriptionSnippet, basicQuals, prefQuals].filter(Boolean).join("\n\n") || null,
    officialWebsite: item.url,
    applicationUrl: item.applicationUrl ?? item.url,
    sourceUrls: [item.url],
    eligibility: {
      education: structuredEducation,
      degrees: resolvedDegrees,
      graduationYears: [...new Set(inferredGradYears)],
      academicYears: structuredAcademicYears,
      eligibleBranches: structuredBranches,
      academicScoreRequirement: structuredScore,
      requiredSkills: [],
      preferredSkills: [],
      experience: structuredExp,
      locationRestrictions: item.locationText,
      workAuthorization: structuredWorkAuth,
      ageRequirement: structuredAge,
      additionalRequirements: basicQuals ? [basicQuals.slice(0, 300)] : [],
    },
    importantDates: item.deadlineDate
      ? [
          {
            kind: "application_deadline",
            label: "Deadline",
            date: item.deadlineDate,
            dateTimeIso: null,
            precision: "date",
            timezone: "UTC",
            confidence: "high",
            evidenceExcerpt: "Structured source listing",
          },
        ]
      : [],
    location: item.locationText,
    participationMode: "unknown",
    stipend: null,
    salary: null,
    prize: null,
    registrationFee: null,
    isFree: null,
    currency: null,
    travelSupport: null,
    accommodationSupport: null,
    duration: null,
    teamSize: null,
    rounds: [],
    applicationInstructions: [],
    submissionRequirements: [],
    contactInfo: null,
    tags: [domain, orgName, ...(reqId ? [`req:${reqId}`] : [])],
    missingFields: item.deadlineDate ? [] : ["deadline"],
    warnings: [],
    aiRecommendations: [],
  };
}

/**
 * Separates Stage 1 (Search Grounding or permitted official source retrieval + dedupe)
 * from Stage 2 (structured extraction via Primary `gemini-3.5-flash-lite`), ensuring
 * search grounding and structured output never need to run in the same request.
 */
export async function executeTwoStageDiscovery(params: {
  supabase: SupabaseClient;
  userId: string;
  domain: Exclude<DiscoveryDomainType, "social">;
  searchModule: SearchBudgetModule;
  queries: string[];
  profileSummary: string;
  availableCategories: string[];
  maxResults: number;
  searchContext?: SourceSearchContext;
  mode?: "my_sources" | "autonomous" | "all";
}): Promise<TwoStageDiscoveryOutput> {
  const stage1Prompt = `Search Google for real, currently open official ${params.domain} opportunities matching:
${params.queries.map((q) => `- ${q}`).join("\n")}

User Context:
${params.profileSummary}

List ONLY genuine opportunity titles and exact official website/application URLs found in search results.`;

  let discoveryMode: TwoStageDiscoveryOutput["discoveryMode"] = "search_grounded";
  let groundingModelUsed: string | null = null;
  let analysisModelUsed: string | null = null;
  let limitationNote: string | null = null;
  let candidateUrls: string[] = [];
  let retrievedSnippets = "";
  const providersTried: string[] = [];
  let cacheHits = 0;
  const startedAt = Date.now();
  const runtimeCfg = getMultiApiRuntimeConfig();

  const [existingOppsRes, existingDiscRes] = await Promise.all([
    params.supabase
      .from("opportunities")
      .select("official_website_url, application_url, source_url")
      .eq("user_id", params.userId)
      .is("deleted_at", null)
      .limit(400),
    params.supabase
      .from("discovery_results")
      .select("canonical_url")
      .eq("user_id", params.userId)
      .eq("domain_type", params.domain)
      .limit(400),
  ]);

  const knownUrls = new Set<string>();
  for (const r of existingOppsRes.data ?? []) {
    for (const u of [r.official_website_url, r.application_url, r.source_url]) {
      if (typeof u === "string" && u) knownUrls.add(u);
    }
  }
  for (const r of existingDiscRes.data ?? []) {
    if (typeof r.canonical_url === "string" && r.canonical_url) {
      knownUrls.add(r.canonical_url);
    }
  }

  // Stage 1A (Primary External Web / Semantic / Targeted Search via Tavily / Exa / Serper)
  const searchModuleMap: "internship" | "hackathon" | "event" | "manual" =
    params.domain === "internship"
      ? "internship"
      : params.domain === "hackathon"
      ? "hackathon"
      : params.domain === "event"
      ? "event"
      : "manual";

  const runMySources = params.mode !== "autonomous";
  const runAutonomous = params.mode !== "my_sources";

  // Stage 1A: Scan user's active official discovery_sources (My Sources mode or combined)
  const directCandidates: ExtractedOpportunityCandidate[] = [];
  const fallbackTexts: string[] = [];
  let sourcesChecked = 0;
  let sourcesFailed = 0;
  let rawListingsRetrieved = 0;
  let skippedDuplicates = 0;
  let filteredOutByPreferences = 0;
  const rejectedDetails: Array<{ title: string; reason: string }> = [];

  if (runMySources) {
    const { data: userSources } = await params.supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", params.userId)
      .eq("domain_type", params.domain)
      .in("status", ["active", "healthy", "limited_access"])
      .limit(8);

    const seenCanonicalPortals = new Set<string>();
    for (const src of userSources ?? []) {
      const srcUrl = src.canonical_url as string;
      const orgName = src.organization_name as string;
      const portalKey = (() => {
        try {
          const u = new URL(srcUrl);
          if (u.hostname.includes("amazon.jobs") || u.hostname.includes("atoz.amazon")) {
            return "portal:amazon_jobs";
          }
          if (u.hostname.includes("careers.google.com") || (u.hostname.includes("google.com") && u.pathname.includes("/careers"))) {
            return "portal:google_careers";
          }
          return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}`;
        } catch {
          return srcUrl;
        }
      })();
      if (seenCanonicalPortals.has(portalKey)) continue;
      seenCanonicalPortals.add(portalKey);
      const srcPrefs: SourceSearchContext = {
        preferredLocations:
          params.searchContext?.preferredLocations && params.searchContext.preferredLocations.length > 0
            ? params.searchContext.preferredLocations
            : Array.isArray(src.preferred_locations)
            ? (src.preferred_locations as string[])
            : undefined,
        preferredCountries: params.searchContext?.preferredCountries,
        preferredRoles:
          Array.isArray(src.role_keywords) && src.role_keywords.length > 0 && params.searchContext?.preferredRoles?.length
            ? params.searchContext.preferredRoles
            : params.searchContext?.preferredRoles ?? (Array.isArray(src.role_keywords) ? (src.role_keywords as string[]) : undefined),
        excludedKeywords:
          params.searchContext?.excludedKeywords ??
          (Array.isArray(src.excluded_keywords) ? (src.excluded_keywords as string[]) : undefined),
        monitoringInstructions:
          typeof src.custom_instructions === "string"
            ? src.custom_instructions
            : typeof src.monitoring_instructions === "string"
            ? src.monitoring_instructions
            : params.searchContext?.monitoringInstructions ?? null,
        allowRemote: params.searchContext?.allowRemote,
      };

      sourcesChecked += 1;
      try {
        validatePublicHttpUrlSyntax(srcUrl);
        const probe = await probeCareerSourceWithAdapter(srcUrl, orgName, srcPrefs);
        if (!probe.accessible && probe.listings.length === 0 && probe.pageTextForAi.length < 160) {
          sourcesFailed += 1;
        }
        for (const item of probe.listings.slice(0, 12)) {
          rawListingsRetrieved += 1;
          if (knownUrls.has(item.url)) {
            skippedDuplicates += 1;
            continue;
          }
          knownUrls.add(item.url);
          directCandidates.push(
            buildDirectSourceCandidate(item, orgName, params.availableCategories, params.domain)
          );
        }
        if (probe.listings.length === 0 && probe.pageTextForAi.length >= 160) {
          fallbackTexts.push(`Source ${orgName} (${srcUrl}):\n${probe.pageTextForAi.slice(0, 3500)}`);
        }
      } catch {
        sourcesFailed += 1;
      }
    }
  }

  // Stage 1B: Multi-provider search (Autonomous mode ONLY — never silently substitutes for failed My Sources)
  const executedQueries: string[] = [];
  const externallyExecutedQueries: string[] = [];
  const cachedQueries: string[] = [];
  const skippedQueries: string[] = [];
  const failedQueries: string[] = [];
  const quotaBlockedQueries: string[] = [];

  const routedSearch: Awaited<ReturnType<typeof executeRoutedSearch>> = {
    providerUsed: "cache",
    cacheHit: false,
    items: [],
    sourceUrls: [],
    errors: [],
  };

  if (runAutonomous) {
    const queryBudget = Math.min(5, Math.max(1, params.queries.length));
    const seenSearchCanonicals = new Set<string>();
    const allSearchErrors: typeof routedSearch.errors = [];
    let primaryProvider: typeof routedSearch.providerUsed = "cache";

    for (let qi = 0; qi < params.queries.length; qi += 1) {
      const q = params.queries[qi]!;
      if (qi >= queryBudget || (qi > 0 && seenSearchCanonicals.size >= 15)) {
        skippedQueries.push(q);
        continue;
      }
      const qRes = await executeRoutedSearch({
        supabase: params.supabase,
        userId: params.userId,
        query: q,
        intent: params.domain === "internship" ? "general" : params.domain === "hackathon" ? "targeted" : "semantic",
        module: searchModuleMap,
        maxResults: Math.min(8, Math.max(5, params.maxResults)),
        freshnessDays: 45,
        seenCanonicalUrls: seenSearchCanonicals,
      });
      executedQueries.push(q);
      const attempts = qRes.providerAttempts ?? [];
      const anyNonBlockedNonCache = attempts.some(
        (a) => a.status !== "blocked" && a.status !== "cache_hit"
      );
      const allBlocked =
        attempts.length > 0 && attempts.every((a) => a.status === "blocked");

      if (qRes.cacheHit) {
        cachedQueries.push(q);
      } else if (allBlocked) {
        quotaBlockedQueries.push(q);
      } else if (anyNonBlockedNonCache || attempts.length === 0) {
        externallyExecutedQueries.push(q);
      }
      if (qRes.items.length === 0 && qRes.errors.length > 0) {
        failedQueries.push(q);
        if (
          !allBlocked &&
          qRes.errors.every((e) => e.code.includes("QUOTA") || e.code.includes("RATE_LIMITED"))
        ) {
          quotaBlockedQueries.push(q);
        }
      }
      allSearchErrors.push(...qRes.errors);
      if (primaryProvider === "cache" && qRes.providerUsed !== "cache") {
        primaryProvider = qRes.providerUsed;
      }
      for (const item of qRes.items) {
        const canon = canonicalizeOpportunityUrl(item.url) ?? item.url.toLowerCase();
        if (!seenSearchCanonicals.has(canon)) {
          seenSearchCanonicals.add(canon);
          routedSearch.items.push(item);
          routedSearch.sourceUrls.push(item.url);
        }
      }
    }
    routedSearch.providerUsed = primaryProvider;
    routedSearch.cacheHit = cachedQueries.length > 0 && externallyExecutedQueries.length === 0;
    routedSearch.errors = allSearchErrors;
  } else {
    skippedQueries.push(...params.queries);
    discoveryMode = "official_sources_fallback";
    if (sourcesChecked === 0) {
      limitationNote = "No active sources configured in My Sources.";
    } else if (sourcesFailed === sourcesChecked && directCandidates.length === 0) {
      throw new AiError(
        "URL_INACCESSIBLE",
        "All selected user career sources failed to load or returned no accessible data.",
        502,
        true
      );
    } else if (sourcesFailed > 0) {
      limitationNote = `${sourcesFailed} of ${sourcesChecked} selected career source(s) could not be reached; showing only verified results from accessible sources.`;
    }
  }

  if (routedSearch.items.length > 0) {
    groundingModelUsed = String(routedSearch.providerUsed);
    providersTried.push(String(routedSearch.providerUsed));
    if (routedSearch.cacheHit) cacheHits += 1;
    candidateUrls = rankSearchUrls(routedSearch.sourceUrls).filter((u) => !knownUrls.has(u));
    retrievedSnippets = routedSearch.items
      .map((item) => `Title: ${item.title}\nURL: ${item.url}\nDate: ${item.publishedDate ?? "Unknown"}\nSnippet: ${item.snippet}`)
      .join("\n\n---\n\n")
      .slice(0, 9000);
  } else if (runAutonomous && runtimeCfg.enableGeminiSearchGrounding) {
    // Optional Stage 1B-bis: Gemini Search Grounding ONLY when explicitly enabled
    try {
      const grounded = await generateSearchGroundedTextWithGemini({
        supabase: params.supabase,
        userId: params.userId,
        feature: `stage1_grounded_${params.domain}_discovery`,
        prompt: stage1Prompt,
        searchModule: params.searchModule,
      });
      groundingModelUsed = grounded.modelId;
      providersTried.push(grounded.modelId);
      candidateUrls = [
        ...new Set([
          ...grounded.groundingUrls,
          ...extractUrlsFromPlainText(grounded.text),
        ]),
      ].filter((u) => !knownUrls.has(u));
      retrievedSnippets = grounded.text.slice(0, 8000);
    } catch (err) {
      const safeErr = err instanceof AiError ? err : toSafeAiError(err);
      if (directCandidates.length === 0) discoveryMode = "official_sources_fallback";
      limitationNote = isQuotaExhaustionCode(safeErr.code) || safeErr.code === "SEARCH_GROUNDING_UNAVAILABLE"
        ? `${safeErr.message} Using configured official sources instead.`
        : safeErr.message;
    }
  } else if (directCandidates.length === 0) {
    discoveryMode = "official_sources_fallback";
    limitationNote =
      routedSearch.errors.length > 0
        ? `External search providers unavailable (${routedSearch.errors.map((e) => `${e.provider}: ${e.code}`).join(", ")}). Checked configured official sources.`
        : null;
  }

  if (!retrievedSnippets && fallbackTexts.length > 0) {
    retrievedSnippets = fallbackTexts.join("\n\n");
  }

  // Fetch up to 10 ranked unique candidate URLs, resolve third-party leads to official URLs where possible, and batch extraction
  const pageBlocks: string[] = [];
  let extractionSuccessCount = 0;
  let extractionFailureCount = 0;
  let officialResolutionSuccessCount = 0;
  let officialResolutionFailureCount = 0;
  const deferredLeads: Array<{ url: string; reason: string }> = [];
  const extractedUrlSet = new Set<string>();
  let resolutionAttempts = 0;

  const isOfficialCandidateUrl = (u: string): boolean => {
    try {
      const h = new URL(u).hostname.toLowerCase().replace(/^www\./, "");
      const p = new URL(u).pathname.toLowerCase();
      return (
        h === "amazon.jobs" ||
        h.startsWith("careers.") ||
        h.startsWith("jobs.") ||
        (h === "google.com" && p.includes("/careers")) ||
        h.endsWith(".myworkdayjobs.com") ||
        h.endsWith(".ocs.oraclecloud.com") ||
        h === "boards.greenhouse.io" ||
        h === "jobs.lever.co" ||
        h === "jobs.ashbyhq.com" ||
        h === "jobs.smartrecruiters.com"
      );
    } catch {
      return false;
    }
  };

  for (const url of candidateUrls.slice(10)) {
    deferredLeads.push({ url, reason: "Deferred by per-run 10-URL extraction budget." });
  }

  for (const url of candidateUrls.slice(0, 10)) {
    try {
      const extPage = await executeRoutedPageExtraction({
        supabase: params.supabase,
        userId: params.userId,
        url,
        moduleName: params.domain,
      });
      if (extPage.ok && extPage.data && extPage.data.contentText.length >= 80) {
        extractionSuccessCount += 1;
        extractedUrlSet.add(url);
        if (extPage.providerUsed === "cache") cacheHits += 1;
        providersTried.push(extPage.providerUsed);

        let effectiveUrl = extPage.data.finalUrl;
        let effectiveTitle = extPage.data.title ?? "";
        let effectiveText = extPage.data.contentText;
        let provenance = isOfficialCandidateUrl(effectiveUrl)
          ? "official_or_ats_direct"
          : "third_party_lead";

        // Bounded official-detail resolution for non-official/third-party leads
        if (!isOfficialCandidateUrl(effectiveUrl) && resolutionAttempts < 3) {
          const matchingSnippet =
            routedSearch.items.find((it) => it.url === url)?.snippet ?? "";
          const outboundUrls = extractUrlsFromPlainText(
            `${matchingSnippet} ${effectiveText}`
          ).filter((candUrl) => candUrl !== effectiveUrl && isOfficialCandidateUrl(candUrl));

          if (outboundUrls[0]) {
            resolutionAttempts += 1;
            try {
              validatePublicHttpUrlSyntax(outboundUrls[0]);
              const resolvedPage = await executeRoutedPageExtraction({
                supabase: params.supabase,
                userId: params.userId,
                url: outboundUrls[0],
                moduleName: params.domain,
              });
              if (resolvedPage.ok && resolvedPage.data && resolvedPage.data.contentText.length >= 80) {
                officialResolutionSuccessCount += 1;
                effectiveUrl = resolvedPage.data.finalUrl;
                effectiveTitle = resolvedPage.data.title ?? effectiveTitle;
                effectiveText = resolvedPage.data.contentText;
                provenance = "resolved_from_third_party";
              } else {
                officialResolutionFailureCount += 1;
                provenance = "unresolved_third_party";
              }
            } catch {
              officialResolutionFailureCount += 1;
              provenance = "unresolved_third_party";
            }
          } else {
            officialResolutionFailureCount += 1;
            provenance = "unresolved_third_party";
          }
        }

        const sourceTrust = classifySourceUrlType(effectiveUrl, null);
        pageBlocks.push(
          `Source URL: ${effectiveUrl}\nSource Classification: ${sourceTrust}\nLead Provenance: ${provenance}\nTitle: ${effectiveTitle}\n${effectiveText.slice(0, 1500)}`
        );
      } else {
        extractionFailureCount += 1;
        deferredLeads.push({ url, reason: "Page extraction returned insufficient content." });
      }
    } catch {
      extractionFailureCount += 1;
      deferredLeads.push({ url, reason: "Page extraction failed." });
    }
  }

  const unextractedSnippets = routedSearch.items
    .filter((item) => !extractedUrlSet.has(item.url))
    .map((item) => `Lead Title: ${item.title}\nSource URL: ${item.url}\nLead Provenance: unextracted_snippet\nSnippet: ${item.snippet}`)
    .join("\n---\n")
    .slice(0, 3500);

  const stage2Content =
    pageBlocks.length > 0
      ? wrapUntrustedSource(
          "retrieved_source_pages",
          [pageBlocks.join("\n\n---\n\n"), unextractedSnippets].filter(Boolean).join("\n\n=== ADDITIONAL SEARCH LEADS ===\n"),
          16000
        )
      : retrievedSnippets
      ? wrapUntrustedSource("grounded_search_notes", retrievedSnippets, 9000)
      : "";

  if (!stage2Content || stage2Content.trim().length < 40) {
    if (
      directCandidates.length === 0 &&
      routedSearch.errors.length > 0 &&
      sourcesChecked > 0 &&
      sourcesChecked === sourcesFailed
    ) {
      throw new AiError(
        "AI_TEMPORARY_UNAVAILABLE",
        `Discovery failed: ${routedSearch.errors.map((e) => `${e.provider} (${e.code})`).join(", ")}.`,
        503,
        true
      );
    }
    const directUrls = directCandidates
      .map((c) => c.sourceUrls[0] ?? c.officialWebsite ?? c.applicationUrl ?? "")
      .filter(Boolean);
    const diagNote =
      directCandidates.length === 0 && !limitationNote
        ? quotaBlockedQueries.length > 0
          ? `${quotaBlockedQueries.length} query/queries blocked by provider quota or disabled status.`
          : skippedDuplicates > 0
          ? `All ${skippedDuplicates} retrieved listing(s) were already in your workspace (duplicates skipped).`
          : filteredOutByPreferences > 0
          ? `${filteredOutByPreferences} listing(s) were filtered out by location, role, or deadline rules.`
          : runAutonomous
          ? `Search returned ${routedSearch.sourceUrls.length} URL(s) via ${routedSearch.providerUsed}, but none yielded active matching listings.`
          : `Checked ${sourcesChecked} source(s); 0 new matching listings found.`
        : limitationNote;
    await params.supabase.from("discovery_runs").insert({
      user_id: params.userId,
      domain_type: params.domain,
      provider_sequence: [...new Set(providersTried)],
      queries_executed: externallyExecutedQueries,
      candidates_found: directCandidates.length,
      cache_hits: cacheHits,
      duration_ms: Date.now() - startedAt,
      status: directCandidates.length > 0 ? "completed" : "partial",
      notes: diagNote,
    });
    return {
      discoveryMode,
      groundingModelUsed,
      analysisModelUsed: null,
      groundingUrls: [...new Set([...directUrls, ...candidateUrls])],
      limitationNote: diagNote,
      candidates: directCandidates.slice(0, params.maxResults),
      diagnostics: {
        mode: params.mode ?? "all",
        sourcesScanned: sourcesChecked,
        rawListingsRetrieved,
        skippedDuplicates,
        filteredOutByPreferences,
        rejectedDetails: rejectedDetails.slice(0, 10),
        searchProviderUsed: runAutonomous ? String(routedSearch.providerUsed) : null,
        searchUrlsFound: routedSearch.sourceUrls.length,
        executedQueries,
        externallyExecutedQueries,
        cachedQueries,
        skippedQueries,
        failedQueries,
        quotaBlockedQueries,
        uniqueDetailLeads: candidateUrls.length,
        officialResolutionSuccessCount,
        officialResolutionFailureCount,
        extractionSuccessCount,
        extractionFailureCount,
        deferredLeads: deferredLeads.slice(0, 10),
        durationMs: Date.now() - startedAt,
        limitingReason: diagNote,
      },
    };
  }

  // Stage 2: Batched structured extraction (4 pages per batch so later leads are never silently truncated)
  const aiCandidates: ExtractedOpportunityCandidate[] = [];
  const batches: string[] = [];
  if (pageBlocks.length > 0) {
    for (let b = 0; b < pageBlocks.length; b += 4) {
      const slice = pageBlocks.slice(b, b + 4);
      if (b + 4 >= pageBlocks.length && unextractedSnippets) {
        slice.push(unextractedSnippets);
      }
      batches.push(
        wrapUntrustedSource("retrieved_source_pages", slice.join("\n\n---\n\n"), 9500)
      );
    }
  } else {
    batches.push(stage2Content);
  }

  let failedBatches = 0;
  let lastAiError: { errorMessage?: string | null; httpStatus?: number | null; retryable: boolean } | null = null;
  for (const batchContent of batches.slice(0, 3)) {
    const extractionPrompt = buildOpportunityExtractionPrompt({
      sourceLabel: `stage2_${params.domain}_analysis`,
      content: batchContent,
      sourceUrl: candidateUrls[0] ?? null,
      availableCategories: params.availableCategories,
    });

    const routedAi = await executeRoutedStructuredAi({
      supabase: params.supabase,
      userId: params.userId,
      feature: `stage2_${params.domain}_analysis`,
      operation: "structured_ai",
      moduleName: params.domain,
      prompt: extractionPrompt,
      schema: multiOpportunityExtractionSchema,
      complexity: "routine",
    });

    if (routedAi.status === "success" && routedAi.data) {
      analysisModelUsed = `${routedAi.provider}:${routedAi.modelId ?? "default"}`;
      providersTried.push(routedAi.provider);
      aiCandidates.push(...routedAi.data.opportunities);
    } else {
      failedBatches += 1;
      lastAiError = routedAi;
    }
  }

  if (aiCandidates.length === 0 && lastAiError && directCandidates.length === 0) {
    throw new AiError(
      "AI_TEMPORARY_UNAVAILABLE",
      lastAiError.errorMessage ?? "Structured AI extraction failed across configured providers.",
      lastAiError.httpStatus && lastAiError.httpStatus >= 400 ? lastAiError.httpStatus : 503,
      lastAiError.retryable
    );
  } else if (failedBatches > 0 && aiCandidates.length > 0 && !limitationNote) {
    limitationNote = `${failedBatches} Stage 2 extraction batch(es) failed (${lastAiError?.errorMessage ?? "provider error"}); partial extracted candidates retained.`;
  } else if (aiCandidates.length === 0 && lastAiError && directCandidates.length > 0) {
    limitationNote = `Direct official sources returned ${directCandidates.length} listings; AI enrichment skipped (${lastAiError.errorMessage ?? "AI provider temporarily unavailable"}).`;
  }

  const mergedCandidates: ExtractedOpportunityCandidate[] = [];
  const seenKeys = new Set<string>();
  for (const c of [...directCandidates, ...aiCandidates]) {
    const check = filterExtractedCandidateByPreferences(c, params.searchContext, params.domain);
    if (!check.accepted) {
      filteredOutByPreferences += 1;
      rejectedDetails.push({
        title: c.title ?? "Untitled",
        reason: check.reason ?? "Filtered by preferences or quality rules",
      });
      continue;
    }
    const key = (c.sourceUrls[0] ?? c.officialWebsite ?? c.applicationUrl ?? c.title ?? "").toLowerCase();
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      mergedCandidates.push(c);
    }
  }

  const directUrls = mergedCandidates.map((c) => c.sourceUrls[0] ?? c.officialWebsite ?? c.applicationUrl ?? "").filter(Boolean);
  const finalNote =
    mergedCandidates.length === 0 && !limitationNote
      ? skippedDuplicates > 0
        ? `Skipped ${skippedDuplicates} already-discovered duplicate(s); 0 new listings.`
        : filteredOutByPreferences > 0
        ? `Evaluated ${filteredOutByPreferences} candidate(s), all excluded by location, role, or expiration filters.`
        : `No open matching opportunities found from ${routedSearch.sourceUrls.length} retrieved URL(s).`
      : limitationNote;

  await params.supabase.from("discovery_runs").insert({
    user_id: params.userId,
    domain_type: params.domain,
    provider_sequence: [...new Set(providersTried)],
    queries_executed: params.queries,
    candidates_found: mergedCandidates.length,
    cache_hits: cacheHits,
    duration_ms: Date.now() - startedAt,
    status: mergedCandidates.length > 0 ? "completed" : "partial",
    notes: finalNote,
  });

  return {
    discoveryMode,
    groundingModelUsed,
    analysisModelUsed,
    groundingUrls: [...new Set([...directUrls, ...candidateUrls])],
    limitationNote: finalNote,
    candidates: mergedCandidates.slice(0, params.maxResults),
    diagnostics: {
      mode: params.mode ?? "all",
      sourcesScanned: sourcesChecked,
      rawListingsRetrieved,
      skippedDuplicates,
      filteredOutByPreferences,
      rejectedDetails: rejectedDetails.slice(0, 10),
      searchProviderUsed: runAutonomous ? String(routedSearch.providerUsed) : null,
      searchUrlsFound: routedSearch.sourceUrls.length,
      executedQueries,
      externallyExecutedQueries,
      cachedQueries,
      skippedQueries,
      failedQueries,
      quotaBlockedQueries,
      uniqueDetailLeads: candidateUrls.length,
      officialResolutionSuccessCount,
      officialResolutionFailureCount,
      extractionSuccessCount,
      extractionFailureCount,
      failedBatches,
      deferredLeads: deferredLeads.slice(0, 10),
      durationMs: Date.now() - startedAt,
      limitingReason: finalNote,
    },
  };
}

/**
 * Shared Stage 1 helper for recurring flagship competitions and event series:
 * tries plain-text Google Search Grounding first, then fetches verified official
 * websites and known source pages cleanly before Stage 2 structured parsing.
 */
export async function collectFlagshipOfficialEvidence(params: {
  supabase: SupabaseClient;
  userId: string;
  feature: string;
  searchModule: SearchBudgetModule;
  name: string;
  organizerName: string;
  officialWebsite: string | null;
  knownSources: string[];
  stage1Prompt: string;
}): Promise<{
  evidenceText: string;
  evidenceUrls: string[];
  discoveryMode: "search_grounded" | "official_sources_fallback";
  limitationNote: string | null;
}> {
  let discoveryMode: "search_grounded" | "official_sources_fallback" = "search_grounded";
  let limitationNote: string | null = null;
  const urlSet = new Set<string>();
  const textParts: string[] = [];

  const searchModMap: "internship" | "hackathon" | "event" | "manual" =
    params.searchModule === "internship"
      ? "internship"
      : params.searchModule === "hackathon"
      ? "hackathon"
      : params.searchModule === "event"
      ? "event"
      : "manual";

  const routed = await executeRoutedSearch({
    supabase: params.supabase,
    userId: params.userId,
    query: `${params.name} ${params.organizerName} official announcement registration`,
    intent: "targeted",
    module: searchModMap,
    maxResults: 4,
  });

  if (routed.items.length > 0) {
    for (const item of routed.items) {
      urlSet.add(item.url);
      textParts.push(`Search Result (${item.url}):\n${item.title}\n${item.snippet}`);
    }
  } else if (getMultiApiRuntimeConfig().enableGeminiSearchGrounding) {
    try {
      const grounded = await generateSearchGroundedTextWithGemini({
        supabase: params.supabase,
        userId: params.userId,
        feature: `${params.feature}_stage1_grounding`,
        prompt: params.stage1Prompt,
        searchModule: params.searchModule,
      });
      for (const u of [...grounded.groundingUrls, ...extractUrlsFromPlainText(grounded.text)]) {
        urlSet.add(u);
      }
      if (grounded.text.trim()) {
        textParts.push(grounded.text.slice(0, 6000));
      }
    } catch (err) {
      const safeErr = err instanceof AiError ? err : toSafeAiError(err);
      discoveryMode = "official_sources_fallback";
      limitationNote = safeErr.message;
    }
  } else {
    discoveryMode = "official_sources_fallback";
    limitationNote = "Using verified official URLs & website retrieval.";
  }

  const candidateOfficialUrls = [
    ...(params.officialWebsite ? [params.officialWebsite] : []),
    ...params.knownSources,
    ...urlSet,
  ]
    .map((u) => sanitizeExternalUrl(u))
    .filter((u): u is string => Boolean(u));

  for (const url of [...new Set(candidateOfficialUrls)].slice(0, 4)) {
    try {
      const page = await executeRoutedPageExtraction({
        supabase: params.supabase,
        userId: params.userId,
        url,
        moduleName: searchModMap,
      });
      if (page.ok && page.data && page.data.contentText) {
        urlSet.add(page.data.finalUrl);
        textParts.push(`Official Source (${page.data.finalUrl}):\n${page.data.contentText.slice(0, 4500)}`);
      }
    } catch {
      // Ignore unreachable official source page
    }
  }

  const combined = textParts.join("\n\n---\n\n");
  return {
    evidenceText: combined
      ? wrapUntrustedSource("flagship_official_evidence", combined, 12000)
      : "",
    evidenceUrls: [...urlSet].slice(0, 10),
    discoveryMode,
    limitationNote,
  };
}
