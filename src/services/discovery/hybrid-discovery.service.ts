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
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { buildOpportunityExtractionPrompt } from "@/prompts/opportunity-prompts";
import { extractExplicitGraduationYears } from "@/services/ai/personalization.service";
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
  return [...new Set(urls)]
    .filter((u) => !isGenericLandingPageCandidate("", u))
    .sort((a, b) => scoreUrl(b) - scoreUrl(a));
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
    cachedQueries: string[];
    skippedQueries: string[];
    failedQueries: string[];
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
          const rawMeta = (item.rawMetadata ?? {}) as Record<string, unknown>;
          const reqId = typeof rawMeta.requisitionId === "string" ? rawMeta.requisitionId : item.externalId;
          const basicQuals = typeof rawMeta.basicQualifications === "string" ? rawMeta.basicQualifications : null;
          const prefQuals = typeof rawMeta.preferredQualifications === "string" ? rawMeta.preferredQualifications : null;

          const qualText = [item.title, item.descriptionSnippet, basicQuals]
            .filter(Boolean)
            .join(" ");
          const cleanDegreeText = qualText.replace(
            /\bms\s+(?:excel|office|word|powerpoint|outlook|teams|access|project|azure|sql|visio|sharepoint|dynamics|windows|365)\b/gi,
            " "
          );
          const inferredDegrees: string[] = [];
          if (/\b(bachelor|b\.?tech|b\.?e\.?|bs\/ms|b\.?sc|undergraduate)\b/i.test(cleanDegreeText)) {
            inferredDegrees.push("Bachelor's");
          }
          if (
            /\b(master'?s?|m\.?tech|bs\/ms|postgraduate)\b/i.test(cleanDegreeText) ||
            /\bM\.?S\.?(?=\s*(?:\/|or|and|,|\)|in\b|degree))/i.test(cleanDegreeText)
          ) {
            inferredDegrees.push("Master's");
          }
          if (/\b(phd|ph\.d\.|doctorate|doctoral)\b/i.test(cleanDegreeText)) {
            inferredDegrees.push("PhD");
          }
          const rawElig = (rawMeta.eligibility ?? {}) as Record<string, unknown>;
          const structuredGradYears = Array.isArray(rawElig.graduationYears)
            ? (rawElig.graduationYears as unknown[]).filter((y): y is number => typeof y === "number")
            : Array.isArray(rawMeta.graduationYears)
            ? (rawMeta.graduationYears as unknown[]).filter((y): y is number => typeof y === "number")
            : [];
          const inferredGradYears =
            structuredGradYears.length > 0
              ? structuredGradYears
              : extractExplicitGraduationYears(
                  [basicQuals, item.descriptionSnippet].filter(Boolean).join(" ")
                );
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

          directCandidates.push({
            title: item.title,
            organization: item.companyName || orgName,
            category: params.availableCategories[0] ?? "Opportunity",
            subcategory:
              typeof rawMeta.jobCategory === "string" && rawMeta.jobCategory
                ? rawMeta.jobCategory
                : params.availableCategories[0] ?? "Opportunity",
            shortDescription: `${item.title} at ${item.companyName || orgName}${item.locationText ? ` (${item.locationText})` : ""}.`,
            detailedBrief: {
              overview: item.descriptionSnippet,
              eligibilitySummary: basicQuals,
              requiredSkillsSummary: prefQuals ?? basicQuals,
              benefitsSummary: null,
              importantDatesSummary: item.deadlineDate ?? (item.postingDate ? `Posted ${item.postingDate}` : "Rolling / Open"),
              applicationProcessSummary: null,
              importantInstructions: reqId ? [`Requisition ID: ${reqId}`] : [],
              recommendedNextAction: "Review official qualification requirements and apply on the official career portal.",
            },
            detailedDescription: [item.descriptionSnippet, basicQuals, prefQuals].filter(Boolean).join("\n\n") || null,
            officialWebsite: item.url,
            applicationUrl: item.applicationUrl ?? item.url,
            sourceUrls: [item.url],
            eligibility: {
              education: [],
              degrees: inferredDegrees,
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
            tags: [params.domain, orgName, ...(reqId ? [`req:${reqId}`] : [])],
            missingFields: item.deadlineDate ? [] : ["deadline"],
            warnings: [],
            aiRecommendations: [],
          });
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
  const cachedQueries: string[] = [];
  const skippedQueries: string[] = [];
  const failedQueries: string[] = [];

  const routedSearch: Awaited<ReturnType<typeof executeRoutedSearch>> = {
    providerUsed: "cache",
    cacheHit: false,
    items: [],
    sourceUrls: [],
    errors: [],
  };

  if (runAutonomous) {
    const queryBudget = Math.min(3, Math.max(1, params.queries.length));
    const seenSearchUrls = new Set<string>();
    const allSearchErrors: typeof routedSearch.errors = [];
    let primaryProvider: typeof routedSearch.providerUsed = "cache";

    for (let qi = 0; qi < params.queries.length; qi += 1) {
      const q = params.queries[qi]!;
      if (qi >= queryBudget || (qi > 0 && seenSearchUrls.size >= 8)) {
        skippedQueries.push(q);
        continue;
      }
      const qRes = await executeRoutedSearch({
        supabase: params.supabase,
        userId: params.userId,
        query: q,
        intent: params.domain === "internship" ? "general" : params.domain === "hackathon" ? "targeted" : "semantic",
        module: searchModuleMap,
        maxResults: Math.min(6, Math.max(4, params.maxResults)),
        freshnessDays: 45,
      });
      executedQueries.push(q);
      if (qRes.cacheHit) cachedQueries.push(q);
      if (qRes.items.length === 0 && qRes.errors.length > 0) failedQueries.push(q);
      allSearchErrors.push(...qRes.errors);
      if (primaryProvider === "cache" && qRes.providerUsed !== "cache") {
        primaryProvider = qRes.providerUsed;
      }
      for (const item of qRes.items) {
        if (!seenSearchUrls.has(item.url)) {
          seenSearchUrls.add(item.url);
          routedSearch.items.push(item);
          routedSearch.sourceUrls.push(item.url);
        }
      }
    }
    routedSearch.providerUsed = primaryProvider;
    routedSearch.cacheHit = cachedQueries.length > 0 && cachedQueries.length === executedQueries.length;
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

  // Fetch up to 6 ranked candidate official URLs using Cache -> HTTP+Cheerio -> Firecrawl ladder
  const pageContents: string[] = [];
  for (const url of candidateUrls.slice(0, 6)) {
    try {
      const extPage = await executeRoutedPageExtraction({
        supabase: params.supabase,
        userId: params.userId,
        url,
        moduleName: params.domain,
      });
      if (extPage.ok && extPage.data && extPage.data.contentText.length >= 80) {
        if (extPage.providerUsed === "cache") cacheHits += 1;
        providersTried.push(extPage.providerUsed);
        pageContents.push(
          `Official URL: ${extPage.data.finalUrl}\nTitle: ${extPage.data.title ?? ""}\n${extPage.data.contentText.slice(0, 3000)}`
        );
      }
    } catch {
      // Ignore unreachable candidate page
    }
  }

  const stage2Content =
    pageContents.length > 0
      ? wrapUntrustedSource("retrieved_official_pages", pageContents.join("\n\n---\n\n"), 12000)
      : retrievedSnippets
      ? wrapUntrustedSource("grounded_search_notes", retrievedSnippets, 9000)
      : "";

  if (!stage2Content || stage2Content.trim().length < 40) {
    if (directCandidates.length === 0 && routedSearch.errors.length > 0 && sourcesChecked === sourcesFailed) {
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
        ? skippedDuplicates > 0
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
      queries_executed: params.queries,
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
        cachedQueries,
        skippedQueries,
        failedQueries,
      },
    };
  }

  // Stage 2: Routed structured extraction ONCE (Groq primary -> Gemini fallback; no duplicate second Gemini call)
  let aiCandidates: ExtractedOpportunityCandidate[] = [];
  const extractionPrompt = buildOpportunityExtractionPrompt({
    sourceLabel: `stage2_${params.domain}_analysis`,
    content: stage2Content,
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
    aiCandidates = routedAi.data.opportunities;
  } else if (directCandidates.length > 0) {
    limitationNote = `Direct official sources returned ${directCandidates.length} listings; AI enrichment skipped (${routedAi.errorMessage ?? "AI provider temporarily unavailable"}).`;
  } else {
    throw new AiError(
      "AI_TEMPORARY_UNAVAILABLE",
      routedAi.errorMessage ?? "Structured AI extraction failed across configured providers.",
      routedAi.httpStatus && routedAi.httpStatus >= 400 ? routedAi.httpStatus : 503,
      routedAi.retryable
    );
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
      cachedQueries,
      skippedQueries,
      failedQueries,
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
