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
import { extractOpportunitiesFromTextOrUrl } from "@/services/ai/extraction.service";
import { probeCareerSourceWithAdapter } from "@/services/discovery/adapters.service";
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

export interface TwoStageDiscoveryOutput {
  discoveryMode: "search_grounded" | "official_sources_fallback";
  groundingModelUsed: string | null;
  analysisModelUsed: string | null;
  groundingUrls: string[];
  limitationNote: string | null;
  candidates: ExtractedOpportunityCandidate[];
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

  const routedSearch = await executeRoutedSearch({
    supabase: params.supabase,
    userId: params.userId,
    query: params.queries[0] ?? `${params.domain} official opportunities`,
    intent: params.domain === "internship" ? "general" : params.domain === "hackathon" ? "targeted" : "semantic",
    module: searchModuleMap,
    maxResults: Math.min(8, Math.max(4, params.maxResults)),
  });

  if (routedSearch.items.length > 0) {
    groundingModelUsed = String(routedSearch.providerUsed);
    providersTried.push(String(routedSearch.providerUsed));
    if (routedSearch.cacheHit) cacheHits += 1;
    candidateUrls = routedSearch.sourceUrls.filter((u) => !knownUrls.has(u));
    retrievedSnippets = routedSearch.items
      .map((item) => `Title: ${item.title}\nURL: ${item.url}\nDate: ${item.publishedDate ?? "Unknown"}\nSnippet: ${item.snippet}`)
      .join("\n\n---\n\n")
      .slice(0, 9000);
  } else if (runtimeCfg.enableGeminiSearchGrounding) {
    // Optional Stage 1A-bis: Gemini Search Grounding ONLY when explicitly enabled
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
      discoveryMode = "official_sources_fallback";
      limitationNote = isQuotaExhaustionCode(safeErr.code) || safeErr.code === "SEARCH_GROUNDING_UNAVAILABLE"
        ? `${safeErr.message} Using configured official sources instead.`
        : safeErr.message;
    }
  } else {
    discoveryMode = "official_sources_fallback";
    limitationNote =
      routedSearch.errors.length > 0
        ? `External search providers unavailable (${routedSearch.errors.map((e) => `${e.provider}: ${e.code}`).join(", ")}). Using configured official sources instead.`
        : "No external search hits returned; checking configured official sources.";
  }

  // Stage 1B: Permitted Official Source Retrieval Alternative (if grounding had 0 URLs or failed)
  if (candidateUrls.length === 0) {
    const { data: userSources } = await params.supabase
      .from("discovery_sources")
      .select("canonical_url, organization_name, status")
      .eq("user_id", params.userId)
      .eq("domain_type", params.domain)
      .in("status", ["active", "healthy", "limited_access"])
      .limit(5);

    const directCandidates: ExtractedOpportunityCandidate[] = [];
    const fallbackTexts: string[] = [];

    for (const src of userSources ?? []) {
      const srcUrl = src.canonical_url as string;
      const orgName = src.organization_name as string;
      try {
        validatePublicHttpUrlSyntax(srcUrl);
        const probe = await probeCareerSourceWithAdapter(srcUrl, orgName);
        for (const item of probe.listings.slice(0, 6)) {
          if (knownUrls.has(item.url)) continue;
          candidateUrls.push(item.url);
          directCandidates.push({
            title: item.title,
            organization: item.companyName || orgName,
            category: params.availableCategories[0] ?? "Opportunity",
            subcategory: params.availableCategories[0] ?? "Opportunity",
            shortDescription: `${item.title} at ${item.companyName || orgName}.`,
            detailedBrief: {
              overview: item.descriptionSnippet,
              eligibilitySummary: null,
              requiredSkillsSummary: null,
              benefitsSummary: null,
              importantDatesSummary: item.deadlineDate,
              applicationProcessSummary: null,
              importantInstructions: [],
              recommendedNextAction: "Verify official portal registration status.",
            },
            detailedDescription: item.descriptionSnippet,
            officialWebsite: srcUrl,
            applicationUrl: item.applicationUrl ?? item.url,
            sourceUrls: [item.url],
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
              locationRestrictions: item.locationText,
              workAuthorization: null,
              ageRequirement: null,
              additionalRequirements: [],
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
            tags: [params.domain, orgName],
            missingFields: item.deadlineDate ? [] : ["deadline"],
            warnings: [],
            aiRecommendations: [],
          });
        }
        if (probe.listings.length === 0 && probe.pageTextForAi.length >= 160) {
          fallbackTexts.push(`Source ${orgName} (${srcUrl}):\n${probe.pageTextForAi.slice(0, 3500)}`);
        }
      } catch {
        // Skip inaccessible source safely
      }
    }

    if (directCandidates.length > 0) {
      return {
        discoveryMode,
        groundingModelUsed,
        analysisModelUsed: null,
        groundingUrls: [...new Set(candidateUrls)],
        limitationNote,
        candidates: directCandidates.slice(0, params.maxResults),
      };
    }

    if (fallbackTexts.length === 0 && !retrievedSnippets) {
      return {
        discoveryMode,
        groundingModelUsed,
        analysisModelUsed: null,
        groundingUrls: [],
        limitationNote:
          limitationNote ??
          "Search grounding is unavailable on the current API tier and no accessible official sources yielded new listings yet. Add official sources or import a URL directly via Smart Import.",
        candidates: [],
      };
    }

    if (fallbackTexts.length > 0) {
      retrievedSnippets = fallbackTexts.join("\n\n");
    }
  }

  // Fetch up to 4 candidate official URLs using Cache -> HTTP+Cheerio -> Firecrawl ladder
  const pageContents: string[] = [];
  for (const url of candidateUrls.slice(0, 4)) {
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
      ? wrapUntrustedSource("retrieved_official_pages", pageContents.join("\n\n---\n\n"), 14000)
      : wrapUntrustedSource("grounded_search_notes", retrievedSnippets, 10000);

  if (!stage2Content || stage2Content.trim().length < 40) {
    return {
      discoveryMode,
      groundingModelUsed,
      analysisModelUsed: null,
      groundingUrls: candidateUrls,
      limitationNote,
      candidates: [],
    };
  }

  // Stage 2: Routed structured extraction (Groq primary routine text -> Gemini Flash Lite fallback)
  let extractedOpportunities: ExtractedOpportunityCandidate[] = [];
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
    extractedOpportunities = routedAi.data.opportunities;
  } else {
    const extRes = await extractOpportunitiesFromTextOrUrl({
      supabase: params.supabase,
      userId: params.userId,
      sourceLabel: `stage2_${params.domain}_analysis`,
      content: stage2Content,
      sourceUrl: candidateUrls[0] ?? null,
      availableCategories: params.availableCategories,
      allowUrlContextTool: false,
    });
    analysisModelUsed = extRes.modelId;
    providersTried.push("gemini");
    extractedOpportunities = extRes.opportunities;
  }

  await params.supabase.from("discovery_runs").insert({
    user_id: params.userId,
    domain_type: params.domain,
    provider_sequence: [...new Set(providersTried)],
    queries_executed: params.queries,
    candidates_found: extractedOpportunities.length,
    cache_hits: cacheHits,
    duration_ms: Date.now() - startedAt,
    status: extractedOpportunities.length > 0 ? "completed" : "partial",
    notes: limitationNote,
  });

  return {
    discoveryMode,
    groundingModelUsed,
    analysisModelUsed,
    groundingUrls: candidateUrls,
    limitationNote,
    candidates: extractedOpportunities.slice(0, params.maxResults),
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
