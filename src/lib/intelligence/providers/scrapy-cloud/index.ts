import {
  getMultiApiRuntimeConfig,
  getProviderCredentialStatus,
  getServerProviderSecret,
} from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type { NormalizedProviderResponse } from "@/lib/intelligence/types";

function buildScrapyAuthHeader(): string | null {
  const apiKey = getServerProviderSecret("scrapy_cloud");
  if (!apiKey) return null;
  return `Basic ${Buffer.from(`${apiKey}:`).toString("base64")}`;
}

export async function verifyScrapyCloudProject(): Promise<
  NormalizedProviderResponse<{ projectId: string; spiders: string[] }>
> {
  const started = Date.now();
  const cfg = getMultiApiRuntimeConfig().scrapyCloud;
  const cred = getProviderCredentialStatus("scrapy_cloud");
  const auth = buildScrapyAuthHeader();

  if (cred.keyRotationRequired || !auth) {
    return {
      provider: "scrapy_cloud",
      modelId: `project_${cfg.projectId}`,
      operation: "health_check",
      queryOrSource: `project:${cfg.projectId}`,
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
      errorMessage:
        "SCRAPY_CLOUD_API_KEY requires rotation/configuration in .env.local before live Scrapy Cloud verification or deployment.",
      httpStatus: 401,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch(
      `https://app.scrapinghub.com/api/spiders/list.json?project=${encodeURIComponent(cfg.projectId)}`,
      {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "scrapy_cloud",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "scrapy_cloud",
        modelId: `project_${cfg.projectId}`,
        operation: "health_check",
        queryOrSource: `project:${cfg.projectId}`,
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

    const json = (await res.json()) as { spiders?: string[] };
    return {
      provider: "scrapy_cloud",
      modelId: `project_${cfg.projectId}`,
      operation: "health_check",
      queryOrSource: `project:${cfg.projectId}`,
      status: "success",
      data: { projectId: cfg.projectId, spiders: json.spiders ?? [] },
      sourceUrls: [`https://app.scrapinghub.com/p/${cfg.projectId}`],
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
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "not_applicable",
    };
  } catch (err) {
    const norm = normalizeProviderHttpError({ provider: "scrapy_cloud", err });
    return {
      provider: "scrapy_cloud",
      modelId: `project_${cfg.projectId}`,
      operation: "health_check",
      queryOrSource: `project:${cfg.projectId}`,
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

export async function scheduleScrapyCloudSpider(params: {
  spiderName: string;
  targetUrl: string;
  domainType: string;
}): Promise<NormalizedProviderResponse<{ jobId: string }>> {
  const started = Date.now();
  const cfg = getMultiApiRuntimeConfig().scrapyCloud;
  const auth = buildScrapyAuthHeader();

  if (!auth) {
    return {
      provider: "scrapy_cloud",
      modelId: params.spiderName,
      operation: "website_crawl",
      queryOrSource: params.targetUrl,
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
      errorMessage:
        "SCRAPY_CLOUD_API_KEY requires rotation/configuration in .env.local before scheduling crawls.",
      httpStatus: 401,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const form = new URLSearchParams({
      project: cfg.projectId,
      spider: params.spiderName,
      start_url: params.targetUrl,
      domain_type: params.domainType,
      units: String(cfg.maxConcurrentJobs),
    });

    const res = await fetch("https://app.scrapinghub.com/api/run.json", {
      method: "POST",
      headers: {
        Authorization: auth,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "scrapy_cloud",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "scrapy_cloud",
        modelId: params.spiderName,
        operation: "website_crawl",
        queryOrSource: params.targetUrl,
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

    const json = (await res.json()) as { jobid?: string; status?: string };
    return {
      provider: "scrapy_cloud",
      modelId: params.spiderName,
      operation: "website_crawl",
      queryOrSource: params.targetUrl,
      status: "success",
      data: { jobId: json.jobid ?? "unknown" },
      sourceUrls: [params.targetUrl],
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
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "not_applicable",
    };
  } catch (err) {
    const norm = normalizeProviderHttpError({ provider: "scrapy_cloud", err });
    return {
      provider: "scrapy_cloud",
      modelId: params.spiderName,
      operation: "website_crawl",
      queryOrSource: params.targetUrl,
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

export async function fetchScrapyCloudJobItems(
  jobId: string
): Promise<NormalizedProviderResponse<Array<Record<string, unknown>>>> {
  const started = Date.now();
  const auth = buildScrapyAuthHeader();
  if (!auth) {
    return {
      provider: "scrapy_cloud",
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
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
      errorMessage: "SCRAPY_CLOUD_API_KEY is missing or pending rotation.",
      httpStatus: 401,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const res = await fetch(
      `https://storage.scrapinghub.com/items/${encodeURIComponent(jobId)}?format=json&meta=_key`,
      { headers: { Authorization: auth }, signal: AbortSignal.timeout(12_000) }
    );
    if (!res.ok) {
      const body = await res.text();
      const norm = normalizeProviderHttpError({
        provider: "scrapy_cloud",
        status: res.status,
        rawBody: body,
        headers: res.headers,
      });
      return {
        provider: "scrapy_cloud",
        modelId: jobId,
        operation: "website_crawl",
        queryOrSource: jobId,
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

    const items = (await res.json()) as Array<Record<string, unknown>>;
    return {
      provider: "scrapy_cloud",
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
      status: "success",
      data: items,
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
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "not_applicable",
    };
  } catch (err) {
    const norm = normalizeProviderHttpError({ provider: "scrapy_cloud", err });
    return {
      provider: "scrapy_cloud",
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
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
