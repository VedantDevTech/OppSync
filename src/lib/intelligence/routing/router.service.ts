import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { getMultiApiRuntimeConfig } from "@/lib/intelligence/configuration/env-config";
import {
  getCachedExtraction,
  getCachedSearchResults,
  saveExtractionCache,
  saveSearchCache,
  type SearchCacheKeyOptions,
} from "@/lib/intelligence/caching/multi-cache";
import { canonicalizeOpportunityUrl } from "@/lib/utils/dedupe";
import { searchWithExa } from "@/lib/intelligence/providers/exa";
import { scrapeUrlWithFirecrawl } from "@/lib/intelligence/providers/firecrawl";
import { invokeGeminiStructured } from "@/lib/intelligence/providers/gemini";
import { invokeGroqStructured } from "@/lib/intelligence/providers/groq";
import { searchWithSerper } from "@/lib/intelligence/providers/serper";
import { searchWithTavily } from "@/lib/intelligence/providers/tavily";
import { isGenericLandingPageCandidate } from "@/services/discovery/relevance-filter";
import {
  checkProviderAvailabilityAndQuota,
  recordMultiProviderTelemetry,
  type ExternalSearchModule,
} from "@/lib/intelligence/quotas/universal-quota";
import type {
  NormalizedExtractionData,
  NormalizedProviderResponse,
  NormalizedSearchResultItem,
  OperationType,
  ProviderName,
} from "@/lib/intelligence/types";
import { fetchAndExtractWithCheerio } from "@/services/extraction/cheerio-extractor";
import type { AiModelTier } from "@/types/ai";

export type SearchRoutingIntent = "general" | "semantic" | "targeted" | "social_indexed";

async function logRoutingDecision(params: {
  supabase: SupabaseClient;
  userId: string;
  operation: OperationType;
  moduleName: string;
  selectedProvider: string;
  fallbackProviders: string[];
  aiNecessary: boolean;
  cacheHit: boolean;
  reason: string;
}) {
  await params.supabase.from("provider_routing_logs").insert({
    user_id: params.userId,
    operation_type: params.operation,
    module_name: params.moduleName,
    selected_provider: params.selectedProvider,
    fallback_providers: params.fallbackProviders,
    ai_necessary: params.aiNecessary,
    cache_hit: params.cacheHit,
    decision_reason: params.reason,
  });
}

export function buildSearchProviderOrder(intent: SearchRoutingIntent): ProviderName[] {
  const cfg = getMultiApiRuntimeConfig().defaults;
  const toSearchProvider = (s: string, fallback: ProviderName): ProviderName =>
    s === "tavily" || s === "exa" || s === "serper" ? s : fallback;

  const primaryWeb = toSearchProvider(cfg.primaryWebSearch, "tavily");
  const semantic = toSearchProvider(cfg.semanticSearch, "exa");
  const targeted = toSearchProvider(cfg.targetedSearch, "serper");

  if (intent === "semantic") {
    return [...new Set([semantic, primaryWeb])];
  }
  if (intent === "targeted" || intent === "social_indexed") {
    return [...new Set([targeted, primaryWeb, semantic])];
  }
  return [...new Set([primaryWeb, semantic, targeted])];
}

const AGGREGATOR_DIRECTORY_HOSTS = new Set([
  "internshala.com",
  "naukri.com",
  "indeed.com",
  "glassdoor.com",
  "glassdoor.co.in",
  "simplyhired.com",
  "foundit.in",
  "shine.com",
  "freshersworld.com",
  "linkedin.com",
]);

const BLOG_OR_CONTENT_HOSTS = new Set([
  "medium.com",
  "dev.to",
  "towardsdatascience.com",
  "geeksforgeeks.org",
  "reddit.com",
  "quora.com",
  "youtube.com",
  "youtu.be",
  "substack.com",
  "wordpress.com",
  "blogspot.com",
  "hashnode.dev",
]);

function isOfficialOrAtsHost(host: string, path: string): boolean {
  return (
    host === "amazon.jobs" ||
    host.endsWith(".amazon.jobs") ||
    host.startsWith("careers.") ||
    host.startsWith("jobs.") ||
    (host === "google.com" && path.includes("/careers")) ||
    host.endsWith(".myworkdayjobs.com") ||
    host.endsWith(".ocs.oraclecloud.com") ||
    host === "boards.greenhouse.io" ||
    host === "jobs.lever.co" ||
    host === "jobs.ashbyhq.com" ||
    host === "jobs.smartrecruiters.com"
  );
}

export function evaluateSearchResultQuality(
  items: NormalizedSearchResultItem[],
  options?: { query?: string; seenCanonicalUrls?: Set<string> }
): {
  sufficient: boolean;
  uniqueUsableCount: number;
  officialOrAtsCount: number;
  reason: string;
} {
  if (!items || items.length === 0) {
    return {
      sufficient: false,
      uniqueUsableCount: 0,
      officialOrAtsCount: 0,
      reason: "Provider returned 0 search results.",
    };
  }

  const queryTokens = (options?.query ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !["intern", "internship", "careers", "official", "apply"].includes(t));

  const seenCanonical = new Set<string>(options?.seenCanonicalUrls ?? []);
  let uniqueUsableCount = 0;
  let officialOrAtsCount = 0;
  let plausibleDetailCount = 0;

  for (const item of items) {
    if (isGenericLandingPageCandidate(item.title, item.url)) continue;
    const canon = canonicalizeOpportunityUrl(item.url) ?? item.url.toLowerCase();
    if (seenCanonical.has(canon)) continue;
    seenCanonical.add(canon);

    try {
      const parsed = new URL(item.url);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      const path = parsed.pathname.toLowerCase();

      if (BLOG_OR_CONTENT_HOSTS.has(host)) continue;

      const isAggregatorDir =
        AGGREGATOR_DIRECTORY_HOSTS.has(host) &&
        !/\/(job|jobs\/view|internship\/detail)\//i.test(path);
      if (isAggregatorDir) continue;

      const isOfficial = isOfficialOrAtsHost(host, path);
      const textLower = `${item.title} ${item.snippet}`.toLowerCase();
      const isQueryRelevant =
        isOfficial ||
        queryTokens.length === 0 ||
        queryTokens.some((tok) => textLower.includes(tok));
      if (!isQueryRelevant) continue;

      uniqueUsableCount += 1;
      if (isOfficial) {
        officialOrAtsCount += 1;
      } else if (!AGGREGATOR_DIRECTORY_HOSTS.has(host)) {
        plausibleDetailCount += 1;
      }
    } catch {
      // Ignore malformed URL
    }
  }

  const sufficient = officialOrAtsCount >= 1 || plausibleDetailCount >= 2;
  return {
    sufficient,
    uniqueUsableCount,
    officialOrAtsCount,
    reason: sufficient
      ? `Found ${uniqueUsableCount} novel relevant result(s) (${officialOrAtsCount} official/ATS, ${plausibleDetailCount} plausible detail).`
      : "Only generic landing pages, duplicates, unrelated blogs, or low-signal aggregator directories were returned.",
  };
}

export function hasQualitySearchResults(items: NormalizedSearchResultItem[]): boolean {
  return evaluateSearchResultQuality(items).sufficient;
}

export async function executeRoutedSearch(params: {
  supabase: SupabaseClient;
  userId: string;
  query: string;
  intent: SearchRoutingIntent;
  module: ExternalSearchModule;
  includeDomains?: string[];
  maxResults?: number;
  bypassCache?: boolean;
  freshnessDays?: number;
  seenCanonicalUrls?: Set<string>;
}): Promise<{
  providerUsed: ProviderName | "cache";
  cacheHit: boolean;
  items: NormalizedSearchResultItem[];
  sourceUrls: string[];
  errors: Array<{ provider: ProviderName; code: string; message: string }>;
  providerAttempts?: Array<{
    provider: ProviderName;
    status: string;
    resultsCount: number;
    cacheHit: boolean;
    errorCode?: string;
    unsupportedOptions?: string[];
  }>;
}> {
  const operation: OperationType =
    params.intent === "semantic"
      ? "semantic_search"
      : params.intent === "targeted" || params.intent === "social_indexed"
      ? "targeted_search"
      : "web_search";

  const order = buildSearchProviderOrder(params.intent);
  const cacheOptions: SearchCacheKeyOptions = {
    includeDomains: params.includeDomains,
    maxResults: params.maxResults,
    freshnessDays: params.freshnessDays,
  };

  if (!params.bypassCache) {
    for (const candidateProvider of order) {
      const cached = await getCachedSearchResults({
        supabase: params.supabase,
        userId: params.userId,
        provider: candidateProvider,
        operation,
        query: params.query,
        options: cacheOptions,
      });
      if (cached) {
        await logRoutingDecision({
          supabase: params.supabase,
          userId: params.userId,
          operation,
          moduleName: params.module,
          selectedProvider: cached.providerName,
          fallbackProviders: [],
          aiNecessary: false,
          cacheHit: true,
          reason: "Served normalized search results from search_cache (zero external credits).",
        });
        return {
          providerUsed: cached.providerName,
          cacheHit: true,
          items: cached.items,
          sourceUrls: cached.sourceUrls,
          errors: [],
          providerAttempts: [
            {
              provider: cached.providerName,
              status: "cache_hit",
              resultsCount: cached.items.length,
              cacheHit: true,
            },
          ],
        };
      }
    }
  }

  const errors: Array<{ provider: ProviderName; code: string; message: string }> = [];
  const providerAttempts: Array<{
    provider: ProviderName;
    status: string;
    resultsCount: number;
    cacheHit: boolean;
    errorCode?: string;
    unsupportedOptions?: string[];
  }> = [];
  let failedPrimary: ProviderName | null = null;
  const mergedPartialMap = new Map<string, NormalizedSearchResultItem>();
  let firstPartialProvider: ProviderName | null = null;

  for (let i = 0; i < order.length; i += 1) {
    const provider = order[i]!;
    const avail = await checkProviderAvailabilityAndQuota({
      supabase: params.supabase,
      userId: params.userId,
      provider,
      isHighPriorityOrManual: params.module === "manual",
      externalSearchModule: params.module,
    });

    if (!avail.allowed) {
      const code = avail.status.toUpperCase();
      errors.push({
        provider,
        code,
        message: avail.reason ?? `${provider} unavailable`,
      });
      providerAttempts.push({
        provider,
        status: "blocked",
        resultsCount: 0,
        cacheHit: false,
        errorCode: code,
      });
      failedPrimary = failedPrimary ?? provider;
      continue;
    }

    let res: NormalizedProviderResponse<NormalizedSearchResultItem[]>;
    let unsupportedOptions: string[] | undefined;
    if (provider === "tavily") {
      res = await searchWithTavily({
        query: params.query,
        searchDepth: "basic",
        maxResults: params.maxResults ?? 6,
        includeDomains: params.includeDomains,
        days: params.freshnessDays ?? 45,
      });
    } else if (provider === "exa") {
      res = await searchWithExa({
        query: params.query,
        searchType: "auto",
        numResults: params.maxResults ?? 5,
        includeDomains: params.includeDomains,
      });
      if (params.freshnessDays) unsupportedOptions = ["freshnessDays_server_filter"];
    } else {
      const domainClause =
        params.includeDomains && params.includeDomains.length > 0
          ? ` (${params.includeDomains.map((d) => `site:${d}`).join(" OR ")})`
          : "";
      res = await searchWithSerper({
        query: `${params.query}${domainClause}`,
        num: params.maxResults ?? 6,
      });
      if (params.freshnessDays) unsupportedOptions = ["freshnessDays_server_filter"];
      // Enforce result-side includeDomains & publishedDate freshness filtering for Serper
      if (res.status === "success" && res.data) {
        const cutoffMs =
          params.freshnessDays && params.freshnessDays > 0
            ? Date.now() - params.freshnessDays * 86_400_000
            : null;
        const filtered = res.data.filter((item) => {
          if (params.includeDomains && params.includeDomains.length > 0) {
            try {
              const h = new URL(item.url).hostname.toLowerCase().replace(/^www\./, "");
              const okDom = params.includeDomains.some((d) => {
                const nd = d.toLowerCase().replace(/^www\./, "");
                return h === nd || h.endsWith(`.${nd}`);
              });
              if (!okDom) return false;
            } catch {
              return false;
            }
          }
          if (cutoffMs && item.publishedDate) {
            const pMs = Date.parse(item.publishedDate);
            if (!Number.isNaN(pMs) && pMs < cutoffMs) return false;
          }
          return true;
        });
        res = {
          ...res,
          data: filtered,
          sourceUrls: filtered.map((f) => f.url),
        };
      }
    }

    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: res,
      moduleName: params.module,
      fallbackFrom: res.status === "success" ? failedPrimary : null,
      resultsCount: res.data?.length ?? 0,
    });

    const quality =
      res.status === "success" && res.data
        ? evaluateSearchResultQuality(res.data, {
            query: params.query,
            seenCanonicalUrls: params.seenCanonicalUrls,
          })
        : { sufficient: false, uniqueUsableCount: 0, officialOrAtsCount: 0, reason: "" };

    if (res.status === "success" && res.data && quality.sufficient) {
      for (const item of res.data) {
        const canon = canonicalizeOpportunityUrl(item.url) ?? item.url.toLowerCase();
        if (!mergedPartialMap.has(canon)) mergedPartialMap.set(canon, item);
      }
      const combinedItems = [...mergedPartialMap.values()];
      const combinedUrls = combinedItems.map((it) => it.url);
      providerAttempts.push({
        provider,
        status: "success",
        resultsCount: res.data.length,
        cacheHit: false,
        unsupportedOptions,
      });
      await logRoutingDecision({
        supabase: params.supabase,
        userId: params.userId,
        operation,
        moduleName: params.module,
        selectedProvider: provider,
        fallbackProviders: order.slice(i + 1),
        aiNecessary: false,
        cacheHit: false,
        reason: failedPrimary
          ? `Fell back from ${failedPrimary} to ${provider} for ${params.intent} search.`
          : `Selected ${provider} as optimal provider for ${params.intent} search.`,
      });

      await saveSearchCache({
        supabase: params.supabase,
        userId: params.userId,
        provider,
        operation,
        query: params.query,
        moduleName: params.module,
        items: combinedItems,
        sourceUrls: combinedUrls,
        ttlHours: 8,
        options: cacheOptions,
      });

      return {
        providerUsed: provider,
        cacheHit: false,
        items: combinedItems,
        sourceUrls: combinedUrls,
        errors,
        providerAttempts,
      };
    }

    if (res.status === "success" && res.data && res.data.length > 0) {
      if (!firstPartialProvider) firstPartialProvider = provider;
      for (const item of res.data) {
        const canon = canonicalizeOpportunityUrl(item.url) ?? item.url.toLowerCase();
        if (!mergedPartialMap.has(canon)) mergedPartialMap.set(canon, item);
      }
    }

    const errCode =
      res.status === "success"
        ? "LOW_QUALITY_OR_EMPTY_RESULTS"
        : res.errorCode ?? "PROVIDER_UNAVAILABLE";
    providerAttempts.push({
      provider,
      status: res.status === "success" ? "low_quality" : "error",
      resultsCount: res.data?.length ?? 0,
      cacheHit: false,
      errorCode: errCode,
      unsupportedOptions,
    });
    failedPrimary = failedPrimary ?? provider;
    errors.push({
      provider,
      code: errCode,
      message:
        res.status === "success"
          ? `${provider}: ${quality.reason}`
          : res.errorMessage ?? `${provider} failed.`,
    });
  }

  if (mergedPartialMap.size > 0 && firstPartialProvider) {
    const partialItems = [...mergedPartialMap.values()];
    return {
      providerUsed: firstPartialProvider,
      cacheHit: false,
      items: partialItems,
      sourceUrls: partialItems.map((it) => it.url),
      errors,
      providerAttempts,
    };
  }

  return {
    providerUsed: order[0] ?? "tavily",
    cacheHit: false,
    items: [],
    sourceUrls: [],
    errors,
    providerAttempts,
  };
}

export async function executeRoutedStructuredAi<T>(params: {
  supabase: SupabaseClient;
  userId: string;
  feature: string;
  operation: OperationType;
  moduleName: string;
  prompt: string;
  schema: z.ZodType<T>;
  complexity?: "routine" | "advanced";
  requiresMultimodal?: boolean;
  inlineMedia?: { data: string; mimeType: string } | null;
  preferredGeminiTier?: AiModelTier;
}): Promise<NormalizedProviderResponse<T>> {
  const cfg = getMultiApiRuntimeConfig().defaults;
  const requiresGeminiOnly =
    Boolean(params.requiresMultimodal) || Boolean(params.inlineMedia);

  const candidates: ProviderName[] = requiresGeminiOnly
    ? ["gemini"]
    : params.complexity === "advanced"
    ? [cfg.primaryAdvancedAi === "groq" ? "groq" : "gemini", "groq"]
    : [cfg.primaryRoutineAi === "gemini" ? "gemini" : "groq", "gemini"];

  const deduped = [...new Set(candidates)];
  let failedPrimary: ProviderName | null = null;
  let lastError: NormalizedProviderResponse<T> | null = null;

  for (let i = 0; i < deduped.length; i += 1) {
    const provider = deduped[i]!;
    // Never downgrade multimodal work to text-only Groq
    if (provider === "groq" && requiresGeminiOnly) continue;

    const avail = await checkProviderAvailabilityAndQuota({
      supabase: params.supabase,
      userId: params.userId,
      provider,
    });
    if (!avail.allowed) {
      failedPrimary = failedPrimary ?? provider;
      lastError = {
        provider,
        modelId: null,
        operation: params.operation,
        queryOrSource: params.feature,
        status: "error",
        data: null,
        sourceUrls: [],
        evidence: [],
        retrievedAt: new Date().toISOString(),
        durationMs: 0,
        usage: {
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          creditsUsed: 0,
          estimatedCostUsd: 0,
          isEstimated: true,
        },
        errorCode:
          avail.status === "unconfigured"
            ? "API_KEY_MISSING"
            : avail.status === "disabled"
            ? "PROVIDER_DISABLED"
            : "DAILY_QUOTA_EXHAUSTED",
        errorMessage: avail.reason ?? `${provider} unavailable.`,
        httpStatus: 429,
        retryable: false,
        retryAfterSeconds: null,
        cacheStatus: "bypassed",
        verificationStatus: "not_applicable",
      };
      continue;
    }

    const res =
      provider === "groq"
        ? await invokeGroqStructured({
            operation: params.operation,
            prompt: params.prompt,
            schema: params.schema,
          })
        : await invokeGeminiStructured({
            supabase: params.supabase,
            userId: params.userId,
            feature: params.feature,
            operation: params.operation,
            prompt: params.prompt,
            schema: params.schema,
            preferredTier:
              params.preferredGeminiTier ??
              (params.complexity === "advanced" ? "reasoning" : "balanced"),
            inlineMedia: params.inlineMedia,
          });

    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: res,
      moduleName: params.moduleName,
      fallbackFrom: res.status === "success" ? failedPrimary : null,
      resultsCount: res.status === "success" ? 1 : 0,
    });

    if (res.status === "success" && res.data) {
      await logRoutingDecision({
        supabase: params.supabase,
        userId: params.userId,
        operation: params.operation,
        moduleName: params.moduleName,
        selectedProvider: provider,
        fallbackProviders: deduped.slice(i + 1),
        aiNecessary: true,
        cacheHit: false,
        reason: requiresGeminiOnly
          ? "Selected Gemini strictly for multimodal/reasoning capability."
          : failedPrimary
          ? `Fell back from ${failedPrimary} to ${provider} cleanly.`
          : `Selected ${provider} for ${params.complexity ?? "routine"} structured AI.`,
      });
      return res;
    }

    failedPrimary = failedPrimary ?? provider;
    lastError = res;
  }

  return (
    lastError ?? {
      provider: deduped[0] ?? "groq",
      modelId: null,
      operation: params.operation,
      queryOrSource: params.feature,
      status: "error",
      data: null,
      sourceUrls: [],
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: 0,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: 0,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: "PROVIDER_UNAVAILABLE",
      errorMessage: "No eligible AI provider is currently available.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    }
  );
}

/**
 * Capability-based page extraction ladder:
 * 1. extraction_cache -> 2. Direct HTTP + Cheerio -> 3. Firecrawl (ONLY when JS/SPA sparse).
 */
export async function executeRoutedPageExtraction(params: {
  supabase: SupabaseClient;
  userId: string;
  url: string;
  moduleName: string;
  bypassCache?: boolean;
}): Promise<{
  ok: boolean;
  providerUsed: "cache" | "http_cheerio" | "firecrawl" | "none";
  data: NormalizedExtractionData | null;
  errorCode: string | null;
  errorMessage: string | null;
}> {
  if (!params.bypassCache) {
    const cached = await getCachedExtraction({
      supabase: params.supabase,
      userId: params.userId,
      url: params.url,
    });
    if (cached) {
      await logRoutingDecision({
        supabase: params.supabase,
        userId: params.userId,
        operation: "content_extraction",
        moduleName: params.moduleName,
        selectedProvider: "cache",
        fallbackProviders: [],
        aiNecessary: false,
        cacheHit: true,
        reason: "Served unchanged page extraction from extraction_cache.",
      });
      return {
        ok: true,
        providerUsed: "cache",
        data: cached,
        errorCode: null,
        errorMessage: null,
      };
    }
  }

  // Step 1: Zero-credit HTTP + Cheerio HTML extraction
  const cheerioRes = await fetchAndExtractWithCheerio(params.url);
  if (cheerioRes.ok && cheerioRes.data && !cheerioRes.needsAdvancedExtraction) {
    await saveExtractionCache({
      supabase: params.supabase,
      userId: params.userId,
      url: params.url,
      provider: "http_cheerio",
      payload: cheerioRes.data,
    });
    await logRoutingDecision({
      supabase: params.supabase,
      userId: params.userId,
      operation: "content_extraction",
      moduleName: params.moduleName,
      selectedProvider: "http_cheerio",
      fallbackProviders: ["firecrawl"],
      aiNecessary: false,
      cacheHit: false,
      reason: "Extracted structured page text directly via HTTP + Cheerio without burning Firecrawl credits.",
    });
    return {
      ok: true,
      providerUsed: "http_cheerio",
      data: cheerioRes.data,
      errorCode: null,
      errorMessage: null,
    };
  }

  // Step 2: Controlled Firecrawl escalation ONLY if sparse SPA / complex HTML
  const fcAvail = await checkProviderAvailabilityAndQuota({
    supabase: params.supabase,
    userId: params.userId,
    provider: "firecrawl",
  });
  if (fcAvail.allowed && cheerioRes.needsAdvancedExtraction) {
    const fcRes = await scrapeUrlWithFirecrawl(params.url);
    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: fcRes,
      moduleName: params.moduleName,
      fallbackFrom: null,
      resultsCount: fcRes.status === "success" ? 1 : 0,
    });

    if (fcRes.status === "success" && fcRes.data) {
      await saveExtractionCache({
        supabase: params.supabase,
        userId: params.userId,
        url: params.url,
        provider: "firecrawl",
        payload: fcRes.data,
      });
      await logRoutingDecision({
        supabase: params.supabase,
        userId: params.userId,
        operation: "content_extraction",
        moduleName: params.moduleName,
        selectedProvider: "firecrawl",
        fallbackProviders: [],
        aiNecessary: false,
        cacheHit: false,
        reason: "Escalated sparse/JS-rendered public page to Firecrawl cleanly.",
      });
      return {
        ok: true,
        providerUsed: "firecrawl",
        data: fcRes.data,
        errorCode: null,
        errorMessage: null,
      };
    }
  }

  if (cheerioRes.ok && cheerioRes.data) {
    return {
      ok: true,
      providerUsed: "http_cheerio",
      data: cheerioRes.data,
      errorCode: null,
      errorMessage: null,
    };
  }

  return {
    ok: false,
    providerUsed: "none",
    data: null,
    errorCode: "SOURCE_UNAVAILABLE",
    errorMessage: cheerioRes.errorMessage ?? "Unable to extract public page content cleanly.",
  };
}
