import { getServerProviderSecret } from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type {
  NormalizedProviderResponse,
  NormalizedSearchResultItem,
} from "@/lib/intelligence/types";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

export interface ExaSearchOptions {
  query: string;
  searchType?: "auto" | "neural" | "fast";
  numResults?: number;
  includeDomains?: string[];
  startPublishedDate?: string;
}

export async function searchWithExa(
  opts: ExaSearchOptions
): Promise<NormalizedProviderResponse<NormalizedSearchResultItem[]>> {
  const started = Date.now();
  const apiKey = getServerProviderSecret("exa");
  const mode = opts.searchType ?? "auto";

  if (!apiKey) {
    return {
      provider: "exa",
      modelId: mode,
      operation: "semantic_search",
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
      errorMessage: "EXA_API_KEY is not configured.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch("https://api.exa.ai/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        query: opts.query,
        type: mode,
        numResults: Math.min(10, Math.max(1, opts.numResults ?? 5)),
        contents: { text: { maxCharacters: 900 } },
        ...(opts.includeDomains?.length ? { includeDomains: opts.includeDomains } : {}),
        ...(opts.startPublishedDate
          ? { startPublishedDate: opts.startPublishedDate }
          : {}),
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "exa",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "exa",
        modelId: mode,
        operation: "semantic_search",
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
      costDollars?: { total?: number };
      results?: Array<{
        title?: string;
        url?: string;
        text?: string;
        publishedDate?: string;
        score?: number;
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
        snippet: (r.text ?? "").slice(0, 800),
        publishedDate: r.publishedDate ?? null,
        score: typeof r.score === "number" ? r.score : null,
        provider: "exa",
        sourceDomain: domain,
      });
    }

    const reportedCost =
      typeof json.costDollars?.total === "number" ? json.costDollars.total : 0.005;

    return {
      provider: "exa",
      modelId: mode,
      operation: "semantic_search",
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
        creditsUsed: reportedCost,
        estimatedCostUsd: reportedCost,
        isEstimated: typeof json.costDollars?.total !== "number",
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
    const norm = normalizeProviderHttpError({ provider: "exa", err });
    return {
      provider: "exa",
      modelId: mode,
      operation: "semantic_search",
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
