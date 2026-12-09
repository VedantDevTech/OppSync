import { getServerProviderSecret } from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type {
  NormalizedExtractionData,
  NormalizedProviderResponse,
} from "@/lib/intelligence/types";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";

export async function scrapeUrlWithFirecrawl(
  targetUrl: string
): Promise<NormalizedProviderResponse<NormalizedExtractionData>> {
  const started = Date.now();
  const apiKey = getServerProviderSecret("firecrawl");

  try {
    validatePublicHttpUrlSyntax(targetUrl);
  } catch (err) {
    return {
      provider: "firecrawl",
      modelId: "firecrawl_v1_scrape",
      operation: "content_extraction",
      queryOrSource: targetUrl,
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
      errorCode: "SOURCE_ACCESS_RESTRICTED",
      errorMessage: err instanceof Error ? err.message : "URL blocked by SSRF policy.",
      httpStatus: 400,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  if (!apiKey) {
    return {
      provider: "firecrawl",
      modelId: "firecrawl_v1_scrape",
      operation: "content_extraction",
      queryOrSource: targetUrl,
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
      errorMessage: "FIRECRAWL_API_KEY is not configured.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        url: targetUrl,
        formats: ["markdown"],
        onlyMainContent: true,
        timeout: 15_000,
      }),
      signal: AbortSignal.timeout(18_000),
    });

    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "firecrawl",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "firecrawl",
        modelId: "firecrawl_v1_scrape",
        operation: "content_extraction",
        queryOrSource: targetUrl,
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
      success?: boolean;
      data?: {
        markdown?: string;
        metadata?: {
          title?: string;
          sourceURL?: string;
          statusCode?: number;
        };
      };
    };

    const markdown = json.data?.markdown ?? "";
    const finalUrl = json.data?.metadata?.sourceURL ?? targetUrl;
    const title = json.data?.metadata?.title ?? null;

    if (!markdown.trim()) {
      return {
        provider: "firecrawl",
        modelId: "firecrawl_v1_scrape",
        operation: "content_extraction",
        queryOrSource: targetUrl,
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
          creditsUsed: 1,
          estimatedCostUsd: 0,
          isEstimated: true,
        },
        errorCode: "SOURCE_UNAVAILABLE",
        errorMessage: "Firecrawl returned empty page content.",
        httpStatus: 502,
        retryable: false,
        retryAfterSeconds: null,
        cacheStatus: "miss",
        verificationStatus: "not_applicable",
      };
    }

    const nowIso = new Date().toISOString();
    return {
      provider: "firecrawl",
      modelId: "firecrawl_v1_scrape",
      operation: "content_extraction",
      queryOrSource: targetUrl,
      status: "success",
      data: {
        url: targetUrl,
        finalUrl,
        title,
        contentText: markdown.slice(0, 16_000),
        markdown: markdown.slice(0, 16_000),
        jsonLdCount: 0,
        method: "firecrawl_v1_scrape",
      },
      sourceUrls: [finalUrl],
      evidence: [
        {
          url: finalUrl,
          excerpt: markdown.slice(0, 260),
          retrievedAt: nowIso,
        },
      ],
      retrievedAt: nowIso,
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: 1,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "official_source",
    };
  } catch (err) {
    const norm = normalizeProviderHttpError({ provider: "firecrawl", err });
    return {
      provider: "firecrawl",
      modelId: "firecrawl_v1_scrape",
      operation: "content_extraction",
      queryOrSource: targetUrl,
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
