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

function buildDeferredScrapyResponse<TData>(params: {
  modelId: string;
  operation: "health_check" | "website_crawl";
  queryOrSource: string;
  started: number;
}): NormalizedProviderResponse<TData> {
  return {
    provider: "scrapy_cloud",
    modelId: params.modelId,
    operation: params.operation,
    queryOrSource: params.queryOrSource,
    status: "error",
    data: null,
    sourceUrls: [],
    evidence: [],
    retrievedAt: new Date().toISOString(),
    durationMs: Date.now() - params.started,
    usage: {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      creditsUsed: 0,
      estimatedCostUsd: 0,
      isEstimated: true,
    },
    errorCode: "PROVIDER_DISABLED",
    errorMessage:
      "Zyte Scrapy Cloud integration is temporarily deferred until Phase 13 — Cloud Automation (ENABLE_SCRAPY_CLOUD=false).",
    httpStatus: 503,
    retryable: false,
    retryAfterSeconds: null,
    cacheStatus: "bypassed",
    verificationStatus: "not_applicable",
  };
}

export async function verifyScrapyCloudProject(): Promise<
  NormalizedProviderResponse<{ projectId: string; spiders: string[] }>
> {
  const started = Date.now();
  const runtime = getMultiApiRuntimeConfig();
  const cfg = runtime.scrapyCloud;
  if (!runtime.enabledProviders.scrapy_cloud) {
    return buildDeferredScrapyResponse({
      modelId: `project_${cfg.projectId}`,
      operation: "health_check",
      queryOrSource: `project:${cfg.projectId}`,
      started,
    });
  }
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
  const runtime = getMultiApiRuntimeConfig();
  const cfg = runtime.scrapyCloud;
  if (!runtime.enabledProviders.scrapy_cloud) {
    return buildDeferredScrapyResponse({
      modelId: params.spiderName,
      operation: "website_crawl",
      queryOrSource: params.targetUrl,
      started,
    });
  }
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

export interface ScrapyCloudJobSummary {
  jobId: string;
  state: string;
  closeReason: string | null;
  itemsScraped: number;
  errorsCount: number;
  responsesCount: number | null;
  exceptionCount: number | null;
  networkFailureCount: number | null;
  dnsFailureCount: number | null;
  robotsUnavailableCount: number | null;
}

export function evaluateCrawlJobOutcome(
  summary: ScrapyCloudJobSummary | null,
  extractedItemsCount: number
): { outcomeStatus: "pending" | "synced" | "failed"; reason: string | null } {
  if (!summary) {
    return extractedItemsCount > 0
      ? { outcomeStatus: "synced", reason: null }
      : {
          outcomeStatus: "failed",
          reason:
            "Scrapy Cloud job status/telemetry unavailable with 0 extracted items; refusing to mark run successful.",
        };
  }

  const normalizedState = summary.state.toLowerCase();
  if (normalizedState === "pending" || normalizedState === "running") {
    return {
      outcomeStatus: "pending",
      reason: `Scrapy Cloud job is currently ${normalizedState}.`,
    };
  }

  const closeReason = (summary.closeReason ?? "").toLowerCase();
  if (closeReason && closeReason !== "finished") {
    return {
      outcomeStatus: "failed",
      reason: `Crawl ended with non-success close reason: ${summary.closeReason}.`,
    };
  }

  const dnsOrNetFailures =
    (summary.networkFailureCount ?? 0) +
    (summary.dnsFailureCount ?? 0) +
    (summary.robotsUnavailableCount ?? 0);
  const hasNetworkOrHttpFailures =
    dnsOrNetFailures > 0 || (summary.exceptionCount ?? 0) > 0 || summary.errorsCount > 0;

  if ((summary.responsesCount ?? 0) === 0 && hasNetworkOrHttpFailures) {
    return {
      outcomeStatus: "failed",
      reason: `Crawl failed before receiving any HTTP response (errors=${summary.errorsCount}, network_failures=${dnsOrNetFailures}, exceptions=${summary.exceptionCount ?? 0}).`,
    };
  }

  if (extractedItemsCount === 0 && summary.errorsCount > 0) {
    return {
      outcomeStatus: "failed",
      reason: `Crawl extracted 0 items with ${summary.errorsCount} error(s).`,
    };
  }

  return { outcomeStatus: "synced", reason: null };
}

export async function fetchScrapyCloudJobSummary(
  jobId: string
): Promise<NormalizedProviderResponse<ScrapyCloudJobSummary>> {
  const started = Date.now();
  const runtime = getMultiApiRuntimeConfig();
  const cfg = runtime.scrapyCloud;
  if (!runtime.enabledProviders.scrapy_cloud) {
    return buildDeferredScrapyResponse({
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
      started,
    });
  }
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
      `https://app.scrapinghub.com/api/jobs/list.json?project=${encodeURIComponent(cfg.projectId)}&job=${encodeURIComponent(jobId)}`,
      { headers: { Authorization: auth }, signal: AbortSignal.timeout(10_000) }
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

    const payload = (await res.json()) as {
      jobs?: Array<{
        id?: string;
        state?: string;
        close_reason?: string;
        items?: number;
        errors?: number;
        scrapystats?: Record<string, number>;
      }>;
    };
    const job = payload.jobs?.[0];
    const stats = job?.scrapystats ?? {};
    const summary: ScrapyCloudJobSummary = {
      jobId: job?.id ?? jobId,
      state: String(job?.state ?? "unknown"),
      closeReason: job?.close_reason ? String(job.close_reason) : null,
      itemsScraped: Number(job?.items ?? 0),
      errorsCount: Number(job?.errors ?? 0),
      responsesCount:
        typeof stats["downloader/response_count"] === "number"
          ? stats["downloader/response_count"]
          : null,
      exceptionCount:
        typeof stats["downloader/exception_count"] === "number"
          ? stats["downloader/exception_count"]
          : null,
      networkFailureCount:
        typeof stats["oppsync/network_failure_count"] === "number"
          ? stats["oppsync/network_failure_count"]
          : null,
      dnsFailureCount:
        typeof stats["ssrf/dns_failure_count"] === "number"
          ? stats["ssrf/dns_failure_count"]
          : null,
      robotsUnavailableCount:
        typeof stats["oppsync/robotstxt_unavailable_count"] === "number"
          ? stats["oppsync/robotstxt_unavailable_count"]
          : null,
    };

    return {
      provider: "scrapy_cloud",
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
      status: "success",
      data: summary,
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

export async function fetchScrapyCloudJobItems(
  jobId: string
): Promise<NormalizedProviderResponse<Array<Record<string, unknown>>>> {
  const started = Date.now();
  const runtime = getMultiApiRuntimeConfig();
  if (!runtime.enabledProviders.scrapy_cloud) {
    return buildDeferredScrapyResponse({
      modelId: jobId,
      operation: "website_crawl",
      queryOrSource: jobId,
      started,
    });
  }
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
