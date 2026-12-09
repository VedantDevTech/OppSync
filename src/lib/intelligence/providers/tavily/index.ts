import { getServerProviderSecret } from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type {
  NormalizedProviderResponse,
  NormalizedSearchResultItem,
} from "@/lib/intelligence/types";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

export interface TavilySearchOptions {
  query: string;
  searchDepth?: "basic" | "advanced";
  maxResults?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  days?: number;
}

export async function searchWithTavily(
  opts: TavilySearchOptions
): Promise<NormalizedProviderResponse<NormalizedSearchResultItem[]>> {
  const started = Date.now();
  const apiKey = getServerProviderSecret("tavily");
  const depth = opts.searchDepth ?? "basic"; // Basic default conserves monthly credits

  if (!apiKey) {
    return {
      provider: "tavily",
      modelId: depth,
      operation: "web_search",
      queryOrSource: opts.query,
      status: "error",
      data: null,
      sourceUrls: [],
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: 0,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: "API_KEY_MISSING",
      errorMessage: "TAVILY_API_KEY is not configured.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        api_key: apiKey,
        query: opts.query,
        search_depth: depth,
        max_results: Math.min(10, Math.max(1, opts.maxResults ?? 6)),
        include_answer: false,
        include_raw_content: false,
        ...(opts.includeDomains?.length ? { include_domains: opts.includeDomains } : {}),
        ...(opts.excludeDomains?.length ? { exclude_domains: opts.excludeDomains } : {}),
        ...(opts.days ? { days: opts.days } : {}),
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "tavily",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "tavily",
        modelId: depth,
        operation: "web_search",
        queryOrSource: opts.query,
        status: "error",
        data: null,
        sourceUrls: [],
        evidence: [],
        retrievedAt: new Date().toISOString(),
        durationMs: Date.now() - started,
        usage: {
          inputTokens: null,
          outputTokens: null,
          totalTokens: null,
          creditsUsed: 0,
          estimatedCostUsd: 0,
          isEstimated: true,
        },
        errorCode: norm.code,
        errorMessage: norm.message,
        httpStatus: res.status,
        retryable: norm.retryable,
        retryAfterSeconds: norm.retryAfterSeconds,
        cacheStatus: "bypassed",
        verificationStatus: "not_applicable",
      };
    }

    const json = (await res.json()) as {
      results?: Array<{
        title?: string;
        url?: string;
        content?: string;
        score?: number;
        published_date?: string;
      }>;
    };

    const nowIso = new Date().toISOString();
    const items: NormalizedSearchResultItem[] = [];
    const sourceUrls: string[] = [];

    for (const r of json.results ?? []) {
      const safeUrl = sanitizeExternalUrl(r.url);
      if (!safeUrl) continue;
      let domain: string | null = null;
      try {
        domain = new URL(safeUrl).hostname.toLowerCase().replace(/^www\./, "");
      } catch {
        domain = null;
      }
      sourceUrls.push(safeUrl);
      items.push({
        title: (r.title ?? domain ?? "Untitled").trim(),
        url: safeUrl,
        snippet: (r.content ?? "").slice(0, 800),
        publishedDate: r.published_date ?? null,
        score: typeof r.score === "number" ? r.score : null,
        provider: "tavily",
        sourceDomain: domain,
      });
    }

    return {
      provider: "tavily",
      modelId: depth,
      operation: "web_search",
      queryOrSource: opts.query,
      status: "success",
      data: items,
      sourceUrls: [...new Set(sourceUrls)],
      evidence: items.slice(0, 5).map((i) => ({
        url: i.url,
        excerpt: i.snippet.slice(0, 260),
        retrievedAt: nowIso,
      })),
      retrievedAt: nowIso,
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: depth === "advanced" ? 2 : 1,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "unverified_signal",
    };
  } catch (err) {
    const norm = normalizeProviderHttpError({ provider: "tavily", err });
    return {
      provider: "tavily",
      modelId: depth,
      operation: "web_search",
      queryOrSource: opts.query,
      status: "error",
      data: null,
      sourceUrls: [],
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: 0,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: norm.code,
      errorMessage: norm.message,
      httpStatus: null,
      retryable: norm.retryable,
      retryAfterSeconds: norm.retryAfterSeconds,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }
}
