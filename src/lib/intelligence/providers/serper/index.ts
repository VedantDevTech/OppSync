import { getServerProviderSecret } from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type {
  NormalizedProviderResponse,
  NormalizedSearchResultItem,
} from "@/lib/intelligence/types";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

export interface SerperSearchOptions {
  query: string;
  num?: number;
  gl?: string;
  hl?: string;
}

export async function searchWithSerper(
  opts: SerperSearchOptions
): Promise<NormalizedProviderResponse<NormalizedSearchResultItem[]>> {
  const started = Date.now();
  const apiKey = getServerProviderSecret("serper");

  if (!apiKey) {
    return {
      provider: "serper",
      modelId: "google_serper",
      operation: "targeted_search",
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
      errorMessage: "SERPER_API_KEY is not configured.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: opts.query,
        num: Math.min(10, Math.max(1, opts.num ?? 6)),
        ...(opts.gl ? { gl: opts.gl } : {}),
        ...(opts.hl ? { hl: opts.hl } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "serper",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "serper",
        modelId: "google_serper",
        operation: "targeted_search",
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
      credits?: number;
      organic?: Array<{
        title?: string;
        link?: string;
        snippet?: string;
        date?: string;
        position?: number;
      }>;
    };

    const nowIso = new Date().toISOString();
    const items: NormalizedSearchResultItem[] = [];
    const sourceUrls: string[] = [];

    for (const r of json.organic ?? []) {
      const safeUrl = sanitizeExternalUrl(r.link);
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
        snippet: (r.snippet ?? "").slice(0, 800),
        publishedDate: r.date ?? null,
        score: typeof r.position === "number" ? Math.max(0.1, 1 - r.position * 0.05) : null,
        provider: "serper",
        sourceDomain: domain,
      });
    }

    const creditsUsed = typeof json.credits === "number" ? json.credits : 1;

    return {
      provider: "serper",
      modelId: "google_serper",
      operation: "targeted_search",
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
        creditsUsed,
        estimatedCostUsd: 0,
        isEstimated: typeof json.credits !== "number",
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
    const norm = normalizeProviderHttpError({ provider: "serper", err });
    return {
      provider: "serper",
      modelId: "google_serper",
      operation: "targeted_search",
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
