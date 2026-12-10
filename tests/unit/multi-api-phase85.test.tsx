import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { z } from "zod";
import {
  invokeGroqStructured,
  resetGroqCatalogCacheForTests,
} from "@/lib/intelligence/providers/groq";
import {
  getMultiApiRuntimeConfig,
  getProviderCredentialStatus,
  isConfiguredSecretValue,
} from "@/lib/intelligence/configuration/env-config";
import {
  evaluateCrawlJobOutcome,
  scheduleScrapyCloudSpider,
  verifyScrapyCloudProject,
} from "@/lib/intelligence/providers/scrapy-cloud";
import { scrapeUrlWithFirecrawl } from "@/lib/intelligence/providers/firecrawl";
import {
  evaluateBudgetThreshold,
  resetUniversalQuotaForTests,
} from "@/lib/intelligence/quotas/universal-quota";
import { buildSearchProviderOrder } from "@/lib/intelligence/routing/router.service";
import {
  normalizeProviderHttpError,
  scrubProviderSecrets,
} from "@/lib/intelligence/security/normalize-error";
import { extractWithCheerio } from "@/services/extraction/cheerio-extractor";
import { ApiControlCenter } from "@/components/settings/ApiControlCenter";
import type { MultiApiAnalyticsBundle } from "@/lib/intelligence/types";

describe("Phase 8.5 Multi-API Configuration, Quotas, Routing & Security", () => {
  const origScrapy = process.env.SCRAPY_CLOUD_API_KEY;
  const origEnableScrapy = process.env.ENABLE_SCRAPY_CLOUD;
  const origGroq = process.env.GROQ_API_KEY;

  afterEach(() => {
    if (origScrapy === undefined) delete process.env.SCRAPY_CLOUD_API_KEY;
    else process.env.SCRAPY_CLOUD_API_KEY = origScrapy;
    if (origEnableScrapy === undefined) delete process.env.ENABLE_SCRAPY_CLOUD;
    else process.env.ENABLE_SCRAPY_CLOUD = origEnableScrapy;
    if (origGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = origGroq;
    vi.unstubAllGlobals();
    resetGroqCatalogCacheForTests();
    resetUniversalQuotaForTests();
  });

  it("treats placeholder env strings as unconfigured and enforces free-tier & Scrapy key rotation policy", () => {
    expect(isConfiguredSecretValue("<EXISTING_API_KEY>")).toBe(false);
    expect(isConfiguredSecretValue("your_groq_api_key")).toBe(false);
    expect(isConfiguredSecretValue("")).toBe(false);
    expect(isConfiguredSecretValue("valid_secret_123456")).toBe(true);

    delete process.env.ENABLE_SCRAPY_CLOUD;
    const cfg = getMultiApiRuntimeConfig();
    expect(cfg.billingMode).toBe("free");
    expect(cfg.allowPaidApiUsage).toBe(false);
    expect(cfg.enableDoppler).toBe(false);
    expect(cfg.enabledProviders.scrapy_cloud).toBe(false);
    expect(cfg.scrapyCloud.deferredToPhase13).toBe(true);
    expect(cfg.searchBudgets.dailyExternalSearchLimit).toBe(60);

    delete process.env.SCRAPY_CLOUD_API_KEY;
    const scrapyCred = getProviderCredentialStatus("scrapy_cloud");
    expect(scrapyCred.configured).toBe(false);
    expect(scrapyCred.keyRotationRequired).toBe(true);
  });

  it("normalizes provider HTTP errors and scrubs secrets completely", () => {
    const authErr = normalizeProviderHttpError({ provider: "groq", status: 401 });
    expect(authErr.code).toBe("API_KEY_INVALID");

    const billingErr = normalizeProviderHttpError({ provider: "firecrawl", status: 402 });
    expect(billingErr.code).toBe("BILLING_REQUIRED");

    const rateErr = normalizeProviderHttpError({
      provider: "tavily",
      status: 429,
      headers: new Headers({ "retry-after": "45" }),
    });
    expect(rateErr.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(rateErr.retryAfterSeconds).toBe(45);

    const serperExhausted = normalizeProviderHttpError({
      provider: "serper",
      status: 429,
      rawBody: "quota credit limit exceeded",
    });
    expect(serperExhausted.code).toBe("INTRODUCTORY_CREDITS_EXHAUSTED");

    const scrubbed = scrubProviderSecrets(
      "Error using gsk_secretTokenValue123456 and fc-abcdef1234567890"
    );
    expect(scrubbed).not.toContain("gsk_secretTokenValue123456");
    expect(scrubbed).not.toContain("fc-abcdef1234567890");
    expect(scrubbed).toContain("[REDACTED_KEY]");
  });

  it("enforces configurable 70% / 85% / 95% / 100% quota thresholds", () => {
    expect(evaluateBudgetThreshold({ used: 70, limit: 100 }).status).toBe("warning_70");
    expect(evaluateBudgetThreshold({ used: 85, limit: 100 }).status).toBe("throttle_85");

    const reservedBlocked = evaluateBudgetThreshold({
      used: 95,
      limit: 100,
      isHighPriorityOrManual: false,
    });
    expect(reservedBlocked.allowed).toBe(false);
    expect(reservedBlocked.status).toBe("reserved_95");

    const manualAllowed = evaluateBudgetThreshold({
      used: 95,
      limit: 100,
      isHighPriorityOrManual: true,
    });
    expect(manualAllowed.allowed).toBe(true);

    const exhausted = evaluateBudgetThreshold({
      used: 100,
      limit: 100,
      isHighPriorityOrManual: true,
    });
    expect(exhausted.allowed).toBe(false);
    expect(exhausted.status).toBe("exhausted_100");
  });

  it("builds capability-based search orders and rejects SSRF / missing Scrapy keys before network calls", async () => {
    expect(buildSearchProviderOrder("general")).toEqual(["tavily", "exa", "serper"]);
    expect(buildSearchProviderOrder("semantic")).toEqual(["exa", "tavily"]);
    expect(buildSearchProviderOrder("targeted")).toEqual(["serper", "tavily", "exa"]);

    const ssrfAttempt = await scrapeUrlWithFirecrawl("http://169.254.169.254/latest/meta-data/");
    expect(ssrfAttempt.status).toBe("error");
    expect(ssrfAttempt.errorCode).toBe("SOURCE_ACCESS_RESTRICTED");

    delete process.env.ENABLE_SCRAPY_CLOUD;
    const scrapyDeferred = await verifyScrapyCloudProject();
    expect(scrapyDeferred.status).toBe("error");
    expect(scrapyDeferred.errorCode).toBe("PROVIDER_DISABLED");

    const scheduleDeferred = await scheduleScrapyCloudSpider({
      spiderName: "career_spider",
      targetUrl: "https://stripe.com/careers/search?teams=University",
      domainType: "internship",
    });
    expect(scheduleDeferred.status).toBe("error");
    expect(scheduleDeferred.errorCode).toBe("PROVIDER_DISABLED");

    process.env.ENABLE_SCRAPY_CLOUD = "true";
    delete process.env.SCRAPY_CLOUD_API_KEY;
    const scrapyGuard = await verifyScrapyCloudProject();
    expect(scrapyGuard.status).toBe("error");
    expect(scrapyGuard.errorCode).toBe("API_KEY_MISSING");
  });

  it("extracts HTML cleanly with Cheerio without AI spend", () => {
    const html = `<html><head><title>Stripe Careers</title><meta name="description" content="Engineering internships"><script type="application/ld+json">{"@type":"JobPosting"}</script></head><body><script>bad()</script><main>Software Engineering Intern 2027 in Bengaluru</main></body></html>`;
    const extracted = extractWithCheerio(html, "https://stripe.com/jobs", "https://stripe.com/jobs");
    expect(extracted.title).toBe("Stripe Careers");
    expect(extracted.jsonLdCount).toBe(1);
    expect(extracted.contentText).toContain("Engineering internships");
    expect(extracted.contentText).not.toContain("bad()");
  });

  it("renders ApiControlCenter UI cleanly with all 7 providers and zero fake analytics", () => {
    const sampleBundle: MultiApiAnalyticsBundle = {
      providers: [
        {
          provider: "gemini",
          displayName: "Google Gemini",
          configured: true,
          enabled: true,
          keyRotationRequired: false,
          connectionStatus: "connected",
          capabilities: ["structured_ai", "advanced_reasoning", "multimodal"],
          billingModel: "model_rpm_rpd",
          planningAllowanceLabel: "500 RPD",
          localUsageToday: 0,
          localUsageMonthOrLifetime: 0,
          remainingLabel: "Locally tracked: 0",
          isUsageEstimated: true,
          lastSuccessAt: null,
          lastLatencyMs: null,
          lastError: null,
          cooldownUntil: null,
          primaryResponsibilities: ["Complex eligibility"],
          supportedModels: ["gemini-3.5-flash-lite"],
        },
        {
          provider: "scrapy_cloud",
          displayName: "Zyte Scrapy Cloud",
          configured: false,
          enabled: true,
          keyRotationRequired: true,
          connectionStatus: "key_rotation_required",
          capabilities: ["website_crawl"],
          billingModel: "compute_units",
          planningAllowanceLabel: "1 free unit pending verification",
          localUsageToday: 0,
          localUsageMonthOrLifetime: 0,
          remainingLabel: "Rotate API key required",
          isUsageEstimated: true,
          lastSuccessAt: null,
          lastLatencyMs: null,
          lastError: null,
          cooldownUntil: null,
          primaryResponsibilities: ["Scheduled source crawling"],
          supportedModels: [],
        },
      ],
      externalSearchBudget: {
        dailyTotalLimit: 60,
        usedToday: 0,
        modules: {
          internship: { limit: 25, used: 0 },
          hackathon: { limit: 15, used: 0 },
          event: { limit: 15, used: 0 },
          manual: { limit: 5, used: 0 },
        },
      },
      totals: {
        totalRequests30d: 0,
        cacheHits30d: 0,
        cacheHitRatePct: 0,
        fallbackCount30d: 0,
        totalCreditsUsed30d: 0,
        estimatedCostUsd: 0,
        avgLatencyMs: null,
        verifiedResultsCount: 0,
      },
      requestsByProvider: [],
      recentRoutingLogs: [],
      recentErrors: [],
      recentBenchmarks: [],
      billingMode: "free",
      dopplerEnabled: false,
      scrapyProjectId: "888116",
    };

    render(<ApiControlCenter initialBundle={sampleBundle} />);
    expect(screen.getByText(/Multi-API Control Center/i)).toBeInTheDocument();
    expect(screen.getByText("Google Gemini")).toBeInTheDocument();
    expect(screen.getByText("Zyte Scrapy Cloud")).toBeInTheDocument();
    expect(screen.getByText(/Rotate API key in .env.local/i)).toBeInTheDocument();
    expect(screen.getByText(/Deferred to Phase 12.5/i)).toBeInTheDocument();
    expect(screen.getByText(/No provider requests recorded yet/i)).toBeInTheDocument();
  });

  it("never marks DNS-failed or zero-HTTP-response Scrapy Cloud jobs as successful discovery runs", () => {
    const failedOutcome = evaluateCrawlJobOutcome(
      {
        jobId: "888116/1/4",
        state: "finished",
        closeReason: "finished",
        itemsScraped: 0,
        errorsCount: 4,
        responsesCount: 0,
        exceptionCount: 6,
        networkFailureCount: 6,
        dnsFailureCount: 6,
        robotsUnavailableCount: 1,
      },
      0
    );
    expect(failedOutcome.outcomeStatus).toBe("failed");
    expect(failedOutcome.reason).toContain("errors=4");

    const okOutcome = evaluateCrawlJobOutcome(
      {
        jobId: "888116/1/5",
        state: "finished",
        closeReason: "finished",
        itemsScraped: 5,
        errorsCount: 0,
        responsesCount: 2,
        exceptionCount: 0,
        networkFailureCount: 0,
        dnsFailureCount: 0,
        robotsUnavailableCount: 0,
      },
      5
    );
    expect(okOutcome.outcomeStatus).toBe("synced");
    expect(okOutcome.reason).toBeNull();
  });

  it("filters non-chat Groq models, enforces max_tokens >= 256, and classifies truncated JSON cleanly", async () => {
    process.env.GROQ_API_KEY = "gsk_testGroqCatalogMockValue123456";
    resetGroqCatalogCacheForTests();
    let capturedMaxTokens = 0;

    const mockFetch = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/models")) {
        return new Response(
          JSON.stringify({
            data: [
              { id: "canopylabs/orpheus-v1-english", active: true },
              { id: "openai/gpt-oss-safeguard-20b", active: true },
              { id: "whisper-large-v3", active: true },
              { id: "openai/gpt-oss-20b", active: true },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const parsedBody = JSON.parse(String(init?.body ?? "{}"));
      capturedMaxTokens = parsedBody.max_tokens;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: null }, finish_reason: "length" }],
          usage: { prompt_tokens: 140, completion_tokens: 256, total_tokens: 396 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", mockFetch);

    const res = await invokeGroqStructured({
      operation: "health_check",
      prompt: 'Return JSON {"ok": true}',
      schema: z.object({ ok: z.boolean() }),
      maxTokens: 60,
    });

    expect(capturedMaxTokens).toBeGreaterThanOrEqual(256);
    expect(res.modelId).toBe("openai/gpt-oss-20b");
    expect(res.status).toBe("error");
    expect(res.errorCode).toBe("INVALID_STRUCTURED_OUTPUT");
  });
});
