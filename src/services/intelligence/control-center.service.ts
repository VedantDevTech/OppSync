import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { computeContentFingerprint } from "@/lib/ai/security";
import {
  getMultiApiRuntimeConfig,
  getProviderCredentialStatus,
} from "@/lib/intelligence/configuration/env-config";
import { searchWithExa } from "@/lib/intelligence/providers/exa";
import { scrapeUrlWithFirecrawl } from "@/lib/intelligence/providers/firecrawl";
import {
  invokeGeminiStructured,
  listGeminiCapabilities,
} from "@/lib/intelligence/providers/gemini";
import {
  invokeGroqStructured,
  listAvailableGroqModels,
} from "@/lib/intelligence/providers/groq";
import {
  evaluateCrawlJobOutcome,
  fetchScrapyCloudJobItems,
  fetchScrapyCloudJobSummary,
  scheduleScrapyCloudSpider,
  verifyScrapyCloudProject,
} from "@/lib/intelligence/providers/scrapy-cloud";
import { searchWithSerper } from "@/lib/intelligence/providers/serper";
import { searchWithTavily } from "@/lib/intelligence/providers/tavily";
import { checkYouTubeChannelDiagnostic } from "@/lib/intelligence/providers/youtube";
import {
  getCurrentPeriodKeys,
  getProviderCooldownIso,
  recordMultiProviderTelemetry,
} from "@/lib/intelligence/quotas/universal-quota";
import type {
  MultiApiAnalyticsBundle,
  NormalizedProviderResponse,
  ProviderCapability,
  ProviderName,
  ProviderStatusSummary,
} from "@/lib/intelligence/types";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

const diagSchema = z.object({ ok: z.boolean() });

const ALL_PROVIDERS: ProviderName[] = [
  "gemini",
  "groq",
  "tavily",
  "exa",
  "serper",
  "firecrawl",
  "youtube",
  "scrapy_cloud",
];

const PROVIDER_CAPABILITY_MAP: Record<ProviderName, ProviderCapability[]> = {
  gemini: [
    "structured_ai",
    "summarization",
    "advanced_reasoning",
    "multimodal",
  ],
  groq: ["structured_ai", "summarization"],
  tavily: ["web_search", "targeted_search", "page_extraction"],
  exa: ["web_search", "semantic_search", "page_extraction"],
  serper: ["web_search", "targeted_search"],
  firecrawl: ["page_extraction", "website_crawl"],
  youtube: ["web_search", "targeted_search", "page_extraction"],
  scrapy_cloud: ["page_extraction", "website_crawl"],
};

const PROVIDER_RESPONSIBILITIES: Record<ProviderName, string[]> = {
  gemini: [
    "Complex eligibility",
    "Poster & PDF multimodal",
    "Fallback structured extraction",
  ],
  groq: [
    "Routine text summarization",
    "Fast JSON extraction",
    "Skill keyword parsing",
  ],
  tavily: [
    "Primary web discovery",
    "Official announcements",
    "Deadline updates",
  ],
  exa: [
    "Semantic opportunity search",
    "Research internships",
    "Skill-matched discovery",
  ],
  serper: [
    "Exact company searches",
    "Indexed social announcements",
    "Targeted title checks",
  ],
  firecrawl: [
    "Difficult SPA extraction",
    "Markdown page conversion",
  ],
  youtube: [
    "RSS-first channel monitoring",
    "1-unit metadata batches",
    "Bounded video/channel search",
  ],
  scrapy_cloud: [
    "Scheduled source crawling",
    "Project 888116 spiders",
  ],
};

const PLANNING_ALLOWANCE_LABEL: Record<ProviderName, string> = {
  gemini: "500 RPD (Flash Lite) · 20 RPD (Reasoning)",
  groq: "~30 RPM / 1,000 RPD assumption (model-specific)",
  tavily: "~1,000 credits/mo assumption (verify in plan)",
  exa: "~$10/mo credit assumption (verify in plan)",
  serper: "~2,500 lifetime intro searches (non-renewable assumption)",
  firecrawl: "~1,000 credits/mo assumption (verify in plan)",
  youtube: "10,000 units/day default (RSS/oEmbed 0 · list 1 · search 100)",
  scrapy_cloud: "1 free unit pending Student Pack & rotated key",
};

const DISPLAY_NAMES: Record<ProviderName, string> = {
  gemini: "Google Gemini",
  groq: "Groq Cloud AI",
  tavily: "Tavily Search",
  exa: "Exa Semantic Search",
  serper: "Serper Google Search",
  firecrawl: "Firecrawl",
  youtube: "YouTube Data API v3",
  scrapy_cloud: "Zyte Scrapy Cloud",
};

export async function getMultiApiControlCenterBundle(
  supabase: SupabaseClient,
  userId: string
): Promise<MultiApiAnalyticsBundle> {
  const runtime = getMultiApiRuntimeConfig();
  const keys = getCurrentPeriodKeys();
  const thirtyDaysAgoIso = new Date(Date.now() - 30 * 86400_000).toISOString();
  const startOfDayIso = `${keys.daily}T00:00:00.000Z`;

  const [
    cfgRes,
    countersRes,
    usageRes,
    healthRes,
    errorsRes,
    routingRes,
    benchRes,
    verifiedCountRes,
    groqCatalog,
  ] = await Promise.all([
    supabase.from("provider_configurations").select("*").eq("user_id", userId),
    supabase
      .from("provider_quota_counters")
      .select("*")
      .eq("user_id", userId)
      .in("period_key", [keys.daily, keys.monthly, "lifetime"]),
    supabase
      .from("provider_usage_records")
      .select("*")
      .eq("user_id", userId)
      .gte("created_at", thirtyDaysAgoIso)
      .order("created_at", { ascending: false })
      .limit(400),
    supabase.from("provider_health_checks").select("*").eq("user_id", userId),
    supabase
      .from("provider_error_logs")
      .select("id, provider_name, operation_type, error_code, safe_message, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("provider_routing_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("provider_benchmarks")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("discovery_results")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("publication_gate", "verified_open"),
    listAvailableGroqModels().catch(() => ({
      ok: false,
      models: [] as string[],
      errorCode: null,
      errorMessage: null,
      httpStatus: null,
    })),
  ]);

  const userConfigs = new Map(
    (cfgRes.data ?? []).map((r) => [String(r.provider_name), r])
  );
  const healthMap = new Map(
    (healthRes.data ?? []).map((r) => [String(r.provider_name), r])
  );
  const counters = (countersRes.data ?? []) as Array<{
    provider_name: string;
    period_scope: string;
    requests_count: number;
    credits_used: number;
  }>;
  const usageRows = (usageRes.data ?? []) as Array<{
    provider_name: string;
    operation_type: string;
    module_name: string;
    status: string;
    cache_hit: boolean;
    fallback_from: string | null;
    latency_ms: number | null;
    total_tokens: number | null;
    credits_consumed: number;
    estimated_cost_usd: number;
    created_at: string;
  }>;

  const providers: ProviderStatusSummary[] = ALL_PROVIDERS.map((p) => {
    const cred = getProviderCredentialStatus(p);
    const uCfg = userConfigs.get(p) as { is_enabled?: boolean } | undefined;
    const enabled =
      runtime.enabledProviders[p] && (uCfg ? uCfg.is_enabled !== false : true);
    const health = healthMap.get(p) as
      | {
          connection_status?: ProviderStatusSummary["connectionStatus"];
          latency_ms?: number | null;
          checked_at?: string | null;
          message?: string | null;
        }
      | undefined;

    const dailyReqs = counters
      .filter((c) => c.provider_name === p && c.period_scope === "daily")
      .reduce(
        (s, c) =>
          s + Number(p === "youtube" ? c.credits_used || 0 : c.requests_count || 0),
        0
      );
    const periodCredits = counters
      .filter(
        (c) =>
          c.provider_name === p &&
          c.period_scope === (p === "serper" ? "lifetime" : "monthly")
      )
      .reduce((s, c) => s + Number(c.credits_used || 0), 0);

    const cooldown = getProviderCooldownIso(p);
    const lastSuccessRow = usageRows.find(
      (u) =>
        u.provider_name === p &&
        (u.status === "success" || u.status === "fallback_success")
    );

    const isScrapyDeferred =
      p === "scrapy_cloud" && !runtime.enabledProviders.scrapy_cloud;

    const status: ProviderStatusSummary["connectionStatus"] = isScrapyDeferred
      ? "deferred"
      : cred.keyRotationRequired
      ? "key_rotation_required"
      : !cred.configured
      ? "unconfigured"
      : cooldown
      ? "quota_exhausted"
      : health?.connection_status ?? "degraded";

    return {
      provider: p,
      displayName: DISPLAY_NAMES[p],
      configured: cred.configured,
      enabled,
      keyRotationRequired: isScrapyDeferred ? false : cred.keyRotationRequired,
      connectionStatus: status,
      capabilities: PROVIDER_CAPABILITY_MAP[p],
      billingModel:
        p === "serper"
          ? "lifetime_intro_credits"
          : p === "gemini" || p === "groq"
          ? "model_rpm_rpd"
          : p === "youtube"
          ? "daily_quota_units"
          : p === "scrapy_cloud"
          ? "compute_units"
          : "monthly_credits",
      planningAllowanceLabel: isScrapyDeferred
        ? "Deferred until Phase 13 — Cloud Automation (cloud DNS compatibility unresolved)"
        : PLANNING_ALLOWANCE_LABEL[p],
      localUsageToday: dailyReqs,
      localUsageMonthOrLifetime: Number(periodCredits.toFixed(2)),
      remainingLabel: isScrapyDeferred
        ? "Deferred to Phase 13 (official APIs, RSS, Cheerio & search active)"
        : p === "scrapy_cloud" && cred.keyRotationRequired
        ? "Rotate API key required"
        : p === "youtube"
        ? `Estimated units today: ${dailyReqs} / ${runtime.youtubeDailyQuotaUnits} (RSS & oEmbed = 0 units)`
        : `Locally tracked: ${dailyReqs} today / ${periodCredits.toFixed(2)} period credits`,
      isUsageEstimated: true,
      lastSuccessAt: lastSuccessRow?.created_at ?? null,
      lastLatencyMs: health?.latency_ms ?? lastSuccessRow?.latency_ms ?? null,
      lastError:
        health?.connection_status === "error" || health?.connection_status === "quota_exhausted"
          ? health?.message ?? null
          : null,
      cooldownUntil: cooldown,
      primaryResponsibilities: PROVIDER_RESPONSIBILITIES[p],
      supportedModels:
        p === "gemini"
          ? listGeminiCapabilities()
          : p === "groq"
          ? groqCatalog.models.slice(0, 8)
          : [],
    };
  });

  const todaySearch = usageRows.filter(
    (u) =>
      u.created_at >= startOfDayIso &&
      !u.cache_hit &&
      ["web_search", "semantic_search", "targeted_search"].includes(u.operation_type)
  );

  const countMod = (m: string) =>
    todaySearch.filter((r) => r.module_name === m).length;

  const totalRequests30d = usageRows.length;
  const cacheHits30d = usageRows.filter((u) => u.cache_hit).length;
  const fallbackCount30d = usageRows.filter((u) => Boolean(u.fallback_from)).length;
  const latencies = usageRows
    .map((u) => u.latency_ms)
    .filter((v): v is number => typeof v === "number");

  const requestsByProvider = ALL_PROVIDERS.map((p) => {
    const rows = usageRows.filter((u) => u.provider_name === p);
    const pLat = rows
      .map((r) => r.latency_ms)
      .filter((v): v is number => typeof v === "number");
    return {
      provider: p,
      requests: rows.length,
      failures: rows.filter((r) => r.status === "failed").length,
      cacheHits: rows.filter((r) => r.cache_hit).length,
      credits: Number(
        rows.reduce((s, r) => s + Number(r.credits_consumed || 0), 0).toFixed(2)
      ),
      tokens: rows.reduce((s, r) => s + Number(r.total_tokens || 0), 0),
      avgLatencyMs:
        pLat.length > 0
          ? Math.round(pLat.reduce((a, b) => a + b, 0) / pLat.length)
          : null,
    };
  });

  return {
    providers,
    externalSearchBudget: {
      dailyTotalLimit: runtime.searchBudgets.dailyExternalSearchLimit,
      usedToday: todaySearch.length,
      modules: {
        internship: {
          limit: runtime.searchBudgets.internshipLimit,
          used: countMod("internship"),
        },
        hackathon: {
          limit: runtime.searchBudgets.hackathonLimit,
          used: countMod("hackathon"),
        },
        event: {
          limit: runtime.searchBudgets.eventLimit,
          used: countMod("event"),
        },
        social: {
          limit: runtime.searchBudgets.socialLimit,
          used: countMod("social"),
        },
        manual: {
          limit: runtime.searchBudgets.manualLimit,
          used: countMod("manual"),
        },
      },
    },
    totals: {
      totalRequests30d,
      cacheHits30d,
      cacheHitRatePct:
        totalRequests30d > 0
          ? Math.round((cacheHits30d / totalRequests30d) * 100)
          : 0,
      fallbackCount30d,
      totalCreditsUsed30d: Number(
        usageRows
          .reduce((s, r) => s + Number(r.credits_consumed || 0), 0)
          .toFixed(2)
      ),
      estimatedCostUsd: Number(
        usageRows
          .reduce((s, r) => s + Number(r.estimated_cost_usd || 0), 0)
          .toFixed(4)
      ),
      avgLatencyMs:
        latencies.length > 0
          ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
          : null,
      verifiedResultsCount: verifiedCountRes.count ?? 0,
    },
    requestsByProvider,
    recentRoutingLogs: (routingRes.data ?? []) as MultiApiAnalyticsBundle["recentRoutingLogs"],
    recentErrors: (errorsRes.data ?? []) as MultiApiAnalyticsBundle["recentErrors"],
    recentBenchmarks: (benchRes.data ?? []) as MultiApiAnalyticsBundle["recentBenchmarks"],
    billingMode: runtime.billingMode === "paid" ? "paid_allowed" : "free",
    dopplerEnabled: runtime.enableDoppler,
    scrapyCloudDeferred: runtime.scrapyCloud.deferredToPhase13,
    scrapyProjectId: runtime.scrapyCloud.projectId,
  };
}

export async function runProviderDiagnosticCheck(
  supabase: SupabaseClient,
  userId: string,
  provider: ProviderName
): Promise<NormalizedProviderResponse<unknown>> {
  let res: NormalizedProviderResponse<unknown>;

  if (provider === "gemini") {
    res = await invokeGeminiStructured({
      supabase,
      userId,
      feature: "multi_api_diagnostics_ping",
      operation: "health_check",
      prompt: 'Return JSON {"ok": true}',
      schema: diagSchema,
      preferredTier: "balanced",
    });
  } else if (provider === "groq") {
    res = await invokeGroqStructured({
      operation: "health_check",
      prompt: 'Return JSON {"ok": true}',
      schema: diagSchema,
      maxTokens: 256,
    });
  } else if (provider === "tavily") {
    res = await searchWithTavily({
      query: "Google Summer of Code official website",
      searchDepth: "basic",
      maxResults: 2,
    });
  } else if (provider === "exa") {
    res = await searchWithExa({
      query: "student software engineering internship official careers",
      searchType: "auto",
      numResults: 2,
    });
  } else if (provider === "serper") {
    res = await searchWithSerper({
      query: "Google Summer of Code official site",
      num: 2,
    });
  } else if (provider === "firecrawl") {
    res = await scrapeUrlWithFirecrawl("https://example.com");
  } else if (provider === "youtube") {
    res = await checkYouTubeChannelDiagnostic();
  } else {
    res = await verifyScrapyCloudProject();
  }

  await recordMultiProviderTelemetry({
    supabase,
    userId,
    response: res,
    moduleName: "diagnostics",
    resultsCount: res.sourceUrls.length,
  });

  return res;
}

export async function runControlledSearchBenchmark(params: {
  supabase: SupabaseClient;
  userId: string;
  category: string;
  query: string;
  providers?: Array<"tavily" | "exa" | "serper">;
}): Promise<{
  id: string;
  results: Array<{
    provider: ProviderName;
    status: string;
    durationMs: number;
    resultCount: number;
    officialCount: number;
    creditsUsed: number;
    errorCode: string | null;
  }>;
  winnerProvider: ProviderName | null;
}> {
  const targets = params.providers?.length
    ? params.providers
    : (["tavily", "exa", "serper"] as const);
  const measured: Array<{
    provider: ProviderName;
    status: string;
    durationMs: number;
    resultCount: number;
    officialCount: number;
    creditsUsed: number;
    errorCode: string | null;
  }> = [];

  for (const p of targets) {
    const res =
      p === "tavily"
        ? await searchWithTavily({ query: params.query, maxResults: 4, searchDepth: "basic" })
        : p === "exa"
        ? await searchWithExa({ query: params.query, numResults: 4, searchType: "auto" })
        : await searchWithSerper({ query: params.query, num: 4 });

    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: res,
      moduleName: "benchmark",
      resultsCount: res.data?.length ?? 0,
    });

    const items = res.data ?? [];
    const officialCount = items.filter((i) =>
      /\.(edu|gov|org|io|com|dev)$/i.test(i.sourceDomain ?? "") &&
      !/(reddit|quora|linkedin|instagram|youtube|pinterest)/i.test(i.sourceDomain ?? "")
    ).length;

    measured.push({
      provider: p,
      status: res.status,
      durationMs: res.durationMs,
      resultCount: items.length,
      officialCount,
      creditsUsed: res.usage.creditsUsed,
      errorCode: res.errorCode,
    });
  }

  const successful = measured.filter((m) => m.status === "success");
  const sorted = [...successful].sort(
    (a, b) =>
      b.officialCount - a.officialCount ||
      b.resultCount - a.resultCount ||
      a.durationMs - b.durationMs
  );
  const winnerProvider = sorted[0]?.provider ?? null;

  const { data: saved } = await params.supabase
    .from("provider_benchmarks")
    .insert({
      user_id: params.userId,
      benchmark_category: params.category,
      query_text: params.query,
      provider_results: measured,
      winner_provider: winnerProvider,
      notes: "Measured on live request (zero fabricated data).",
    })
    .select("id")
    .single();

  return {
    id: (saved as { id: string } | null)?.id ?? "unsaved",
    results: measured,
    winnerProvider,
  };
}

export async function triggerOrSyncCrawlJob(params: {
  supabase: SupabaseClient;
  userId: string;
  action: "schedule" | "sync";
  spiderName?: string;
  targetUrl?: string;
  domainType?: "internship" | "hackathon" | "event";
  crawlJobId?: string;
}) {
  const runtime = getMultiApiRuntimeConfig();
  const cfg = runtime.scrapyCloud;
  if (params.action === "schedule") {
    if (!runtime.enabledProviders.scrapy_cloud || cfg.deferredToPhase13) {
      throw new Error(
        "Zyte Scrapy Cloud job scheduling is temporarily deferred until Phase 13 — Cloud Automation (ENABLE_SCRAPY_CLOUD=false)."
      );
    }
    if (!params.targetUrl || !params.spiderName) {
      throw new Error("spiderName and targetUrl are required.");
    }
    const schedRes = await scheduleScrapyCloudSpider({
      spiderName: params.spiderName,
      targetUrl: params.targetUrl,
      domainType: params.domainType ?? "internship",
    });

    const { data: jobRow } = await params.supabase
      .from("crawl_jobs")
      .insert({
        user_id: params.userId,
        scrapy_project_id: cfg.projectId,
        external_job_id: schedRes.data?.jobId ?? null,
        spider_name: params.spiderName,
        target_url: params.targetUrl,
        status:
          schedRes.errorCode === "API_KEY_MISSING"
            ? "blocked_key_rotation"
            : schedRes.status === "success"
            ? "pending"
            : "failed",
        error_detail: schedRes.errorMessage,
      })
      .select("*")
      .single();

    return { job: jobRow, providerResponse: schedRes };
  }

  if (!params.crawlJobId) throw new Error("crawlJobId is required for sync.");
  const { data: jobRow } = await params.supabase
    .from("crawl_jobs")
    .select("*")
    .eq("id", params.crawlJobId)
    .eq("user_id", params.userId)
    .single();
  if (!jobRow || !jobRow.external_job_id) {
    throw new Error("Crawl job or external Scrapy Cloud job ID not found.");
  }

  const [summaryRes, itemsRes] = await Promise.all([
    fetchScrapyCloudJobSummary(jobRow.external_job_id as string),
    fetchScrapyCloudJobItems(jobRow.external_job_id as string),
  ]);

  if (itemsRes.status !== "success" || !itemsRes.data) {
    await params.supabase
      .from("crawl_jobs")
      .update({
        status: "failed",
        error_detail: itemsRes.errorMessage ?? "Failed to retrieve Scrapy Cloud items.",
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobRow.id);
    return { synced: 0, status: "failed", error: itemsRes.errorMessage };
  }

  const outcome = evaluateCrawlJobOutcome(
    summaryRes.status === "success" ? summaryRes.data : null,
    itemsRes.data.length
  );

  if (outcome.outcomeStatus === "pending") {
    return { synced: 0, status: "pending", message: outcome.reason };
  }

  if (outcome.outcomeStatus === "failed") {
    await params.supabase
      .from("crawl_jobs")
      .update({
        status: "failed",
        items_extracted: 0,
        items_synced: 0,
        error_detail: outcome.reason,
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobRow.id);
    return { synced: 0, totalExtracted: 0, status: "failed", error: outcome.reason };
  }

  let synced = 0;
  for (const raw of itemsRes.data) {
    const rawUrl = sanitizeExternalUrl(String(raw.canonical_url ?? raw.url ?? ""));
    const rawTitle = String(raw.title ?? "").trim();
    if (!rawUrl || !rawTitle) continue;
    const fp = computeContentFingerprint(`${rawUrl}:${rawTitle}`);
    const { error } = await params.supabase.from("crawl_results").upsert(
      {
        user_id: params.userId,
        crawl_job_id: jobRow.id,
        canonical_url: rawUrl,
        title: rawTitle.slice(0, 240),
        organization: raw.organization ? String(raw.organization) : null,
        category: raw.category ? String(raw.category) : null,
        raw_payload: raw,
        content_fingerprint: fp,
        sync_status: "pending",
      },
      { onConflict: "user_id,crawl_job_id,canonical_url" }
    );
    if (!error) synced += 1;
  }

  await params.supabase
    .from("crawl_jobs")
    .update({
      status: "synced",
      items_extracted: itemsRes.data.length,
      items_synced: synced,
      completed_at: new Date().toISOString(),
    })
    .eq("id", jobRow.id);

  return { synced, totalExtracted: itemsRes.data.length };
}
