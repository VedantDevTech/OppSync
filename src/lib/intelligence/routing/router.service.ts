import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { getMultiApiRuntimeConfig } from "@/lib/intelligence/configuration/env-config";
import {
  getCachedExtraction,
  getCachedSearchResults,
  saveExtractionCache,
  saveSearchCache,
} from "@/lib/intelligence/caching/multi-cache";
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

export function hasQualitySearchResults(items: NormalizedSearchResultItem[]): boolean {
  if (!items || items.length === 0) return false;
  return items.some((item) => !isGenericLandingPageCandidate(item.title, item.url));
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
}): Promise<{
  providerUsed: ProviderName | "cache";
  cacheHit: boolean;
  items: NormalizedSearchResultItem[];
  sourceUrls: string[];
  errors: Array<{ provider: ProviderName; code: string; message: string }>;
}> {
  const operation: OperationType =
    params.intent === "semantic"
      ? "semantic_search"
      : params.intent === "targeted" || params.intent === "social_indexed"
      ? "targeted_search"
      : "web_search";

  if (!params.bypassCache) {
    const cached = await getCachedSearchResults({
      supabase: params.supabase,
      userId: params.userId,
      provider: params.intent,
      operation,
      query: params.query,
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
      };
    }
  }

  const order = buildSearchProviderOrder(params.intent);
  const errors: Array<{ provider: ProviderName; code: string; message: string }> = [];
  let failedPrimary: ProviderName | null = null;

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
      errors.push({
        provider,
        code: avail.status.toUpperCase(),
        message: avail.reason ?? `${provider} unavailable`,
      });
      failedPrimary = failedPrimary ?? provider;
      continue;
    }

    let res: NormalizedProviderResponse<NormalizedSearchResultItem[]>;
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
    } else {
      res = await searchWithSerper({
        query: params.query,
        num: params.maxResults ?? 6,
      });
    }

    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: res,
      moduleName: params.module,
      fallbackFrom: res.status === "success" ? failedPrimary : null,
      resultsCount: res.data?.length ?? 0,
    });

    if (res.status === "success" && res.data && hasQualitySearchResults(res.data)) {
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
        items: res.data,
        sourceUrls: res.sourceUrls,
        ttlHours: 8,
      });

      return {
        providerUsed: provider,
        cacheHit: false,
        items: res.data,
        sourceUrls: res.sourceUrls,
        errors,
      };
    }

    failedPrimary = failedPrimary ?? provider;
    errors.push({
      provider,
      code:
        res.status === "success"
          ? "LOW_QUALITY_OR_EMPTY_RESULTS"
          : res.errorCode ?? "PROVIDER_UNAVAILABLE",
      message:
        res.status === "success"
          ? `${provider} returned 0 usable non-landing results; falling back.`
          : res.errorMessage ?? `${provider} failed.`,
    });
  }

  return {
    providerUsed: order[0] ?? "tavily",
    cacheHit: false,
    items: [],
    sourceUrls: [],
    errors,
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
