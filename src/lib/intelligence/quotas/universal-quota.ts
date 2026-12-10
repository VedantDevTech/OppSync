import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getMultiApiRuntimeConfig,
  getProviderCredentialStatus,
} from "@/lib/intelligence/configuration/env-config";
import type {
  NormalizedProviderResponse,
  ProviderName,
} from "@/lib/intelligence/types";

export type ExternalSearchModule = "internship" | "hackathon" | "event" | "social" | "manual";

export interface QuotaThresholdState {
  allowed: boolean;
  pctUsed: number;
  status: "ok" | "warning_70" | "throttle_85" | "reserved_95" | "exhausted_100" | "cooldown" | "disabled" | "unconfigured";
  reason?: string;
}

const providerCooldownMap = new Map<ProviderName, number>();

export function resetUniversalQuotaForTests(): void {
  providerCooldownMap.clear();
}

export function markProviderOnCooldown(
  provider: ProviderName,
  seconds = 300
): string {
  const until = Date.now() + Math.max(15, seconds) * 1000;
  providerCooldownMap.set(provider, until);
  return new Date(until).toISOString();
}

export function clearProviderCooldown(provider: ProviderName): void {
  providerCooldownMap.delete(provider);
}

export function getProviderCooldownIso(provider: ProviderName): string | null {
  const until = providerCooldownMap.get(provider);
  if (!until) return null;
  if (Date.now() >= until) {
    providerCooldownMap.delete(provider);
    return null;
  }
  return new Date(until).toISOString();
}

export function evaluateBudgetThreshold(params: {
  used: number;
  limit: number | null | undefined;
  isHighPriorityOrManual?: boolean;
}): QuotaThresholdState {
  if (!params.limit || params.limit <= 0) {
    return { allowed: true, pctUsed: 0, status: "ok" };
  }
  const pct = (params.used / params.limit) * 100;
  if (pct >= 100) {
    return {
      allowed: false,
      pctUsed: 100,
      status: "exhausted_100",
      reason: `Quota limit exhausted (${params.used}/${params.limit}).`,
    };
  }
  if (pct >= 95 && !params.isHighPriorityOrManual) {
    return {
      allowed: false,
      pctUsed: Math.round(pct),
      status: "reserved_95",
      reason: `95% threshold reached — reserving final capacity for manual/high-priority requests.`,
    };
  }
  if (pct >= 85) {
    return {
      allowed: true,
      pctUsed: Math.round(pct),
      status: "throttle_85",
      reason: `85% quota warning (${params.used}/${params.limit}). Optional searches throttled.`,
    };
  }
  if (pct >= 70) {
    return {
      allowed: true,
      pctUsed: Math.round(pct),
      status: "warning_70",
      reason: `70% informational usage threshold (${params.used}/${params.limit}).`,
    };
  }
  return { allowed: true, pctUsed: Math.round(pct), status: "ok" };
}

export function getCurrentPeriodKeys(now = new Date()) {
  const iso = now.toISOString();
  return {
    daily: iso.slice(0, 10),
    monthly: iso.slice(0, 7),
    lifetime: "lifetime",
  };
}

export async function checkProviderAvailabilityAndQuota(params: {
  supabase: SupabaseClient;
  userId: string;
  provider: ProviderName;
  isHighPriorityOrManual?: boolean;
  externalSearchModule?: ExternalSearchModule;
}): Promise<QuotaThresholdState> {
  const runtime = getMultiApiRuntimeConfig();
  if (!runtime.enabledProviders[params.provider]) {
    return {
      allowed: false,
      pctUsed: 0,
      status: "disabled",
      reason: `${params.provider} is disabled in server configuration.`,
    };
  }

  const cred = getProviderCredentialStatus(params.provider);
  if (!cred.configured) {
    return {
      allowed: false,
      pctUsed: 0,
      status: "unconfigured",
      reason: cred.keyRotationRequired
        ? `${params.provider} requires rotated API key before use.`
        : `${params.provider} API key is not configured.`,
    };
  }

  const cooldown = getProviderCooldownIso(params.provider);
  if (cooldown) {
    return {
      allowed: false,
      pctUsed: 0,
      status: "cooldown",
      reason: `${params.provider} on temporary cooldown until ${cooldown}.`,
    };
  }

  const keys = getCurrentPeriodKeys();
  const [userCfgRes, defRes, countersRes] = await Promise.all([
    params.supabase
      .from("provider_configurations")
      .select("is_enabled, daily_limit_override, monthly_limit_override")
      .eq("user_id", params.userId)
      .eq("provider_name", params.provider)
      .maybeSingle(),
    params.supabase
      .from("provider_quota_definitions")
      .select("*")
      .eq("provider_name", params.provider)
      .maybeSingle(),
    params.supabase
      .from("provider_quota_counters")
      .select("period_scope, period_key, requests_count, credits_used")
      .eq("user_id", params.userId)
      .eq("provider_name", params.provider)
      .in("period_key", [keys.daily, keys.monthly, "lifetime"]),
  ]);

  if (userCfgRes.data && userCfgRes.data.is_enabled === false) {
    return {
      allowed: false,
      pctUsed: 0,
      status: "disabled",
      reason: `${params.provider} disabled by user in API Control Center.`,
    };
  }

  const def = (defRes.data ?? null) as {
    rpd_limit: number | null;
    monthly_credit_limit: number | null;
    lifetime_credit_limit: number | null;
  } | null;

  const counters = (countersRes.data ?? []) as Array<{
    period_scope: string;
    requests_count: number;
    credits_used: number;
  }>;

  const dailyUsed =
    counters
      .filter((c) => c.period_scope === "daily")
      .reduce(
        (s, c) =>
          s +
          Number(
            params.provider === "youtube" ? c.credits_used || 0 : c.requests_count || 0
          ),
        0
      ) ?? 0;

  const monthlyUsed =
    counters
      .filter((c) => c.period_scope === "monthly")
      .reduce((s, c) => s + Number(c.credits_used || 0), 0) ?? 0;

  const lifetimeUsed =
    counters
      .filter((c) => c.period_scope === "lifetime")
      .reduce((s, c) => s + Number(c.credits_used || 0), 0) ?? 0;

  const dailyCap =
    (userCfgRes.data?.daily_limit_override as number | null) ??
    (params.provider === "youtube"
      ? runtime.youtubeDailyQuotaUnits
      : def?.rpd_limit) ??
    null;
  const dailyEval = evaluateBudgetThreshold({
    used: dailyUsed,
    limit: dailyCap,
    isHighPriorityOrManual: params.isHighPriorityOrManual,
  });
  if (!dailyEval.allowed) return dailyEval;

  const monthlyCap =
    (userCfgRes.data?.monthly_limit_override as number | null) ??
    def?.monthly_credit_limit ??
    null;
  if (monthlyCap) {
    const mEval = evaluateBudgetThreshold({
      used: monthlyUsed,
      limit: monthlyCap,
      isHighPriorityOrManual: params.isHighPriorityOrManual,
    });
    if (!mEval.allowed) return mEval;
  }

  if (def?.lifetime_credit_limit) {
    const lEval = evaluateBudgetThreshold({
      used: lifetimeUsed,
      limit: def.lifetime_credit_limit,
      isHighPriorityOrManual: params.isHighPriorityOrManual,
    });
    if (!lEval.allowed) return lEval;
  }

  if (params.externalSearchModule) {
    const startOfDayIso = `${keys.daily}T00:00:00.000Z`;
    const { data: dayLogs } = await params.supabase
      .from("provider_usage_records")
      .select("module_name")
      .eq("user_id", params.userId)
      .in("operation_type", ["web_search", "semantic_search", "targeted_search"])
      .eq("cache_hit", false)
      .gte("created_at", startOfDayIso);

    const usedTotal = (dayLogs ?? []).length;
    const modUsed = (dayLogs ?? []).filter(
      (r) => (r as { module_name: string }).module_name === params.externalSearchModule
    ).length;

    const totalEval = evaluateBudgetThreshold({
      used: usedTotal,
      limit: runtime.searchBudgets.dailyExternalSearchLimit,
      isHighPriorityOrManual: params.externalSearchModule === "manual",
    });
    if (!totalEval.allowed) return totalEval;

    const modCap =
      params.externalSearchModule === "internship"
        ? runtime.searchBudgets.internshipLimit
        : params.externalSearchModule === "hackathon"
        ? runtime.searchBudgets.hackathonLimit
        : params.externalSearchModule === "event"
        ? runtime.searchBudgets.eventLimit
        : params.externalSearchModule === "social"
        ? runtime.searchBudgets.socialLimit
        : runtime.searchBudgets.manualLimit;

    if (modUsed >= modCap) {
      return {
        allowed: false,
        pctUsed: 100,
        status: "exhausted_100",
        reason: `${params.externalSearchModule} daily external search allocation reached (${modUsed}/${modCap}).`,
      };
    }
  }

  return dailyEval;
}

export async function recordMultiProviderTelemetry(params: {
  supabase: SupabaseClient;
  userId: string;
  response: NormalizedProviderResponse<unknown>;
  moduleName: string;
  fallbackFrom?: ProviderName | null;
  resultsCount?: number;
}): Promise<void> {
  const keys = getCurrentPeriodKeys();
  const r = params.response;
  const isOk = r.status === "success" || r.status === "cached";
  const statusLabel = r.cacheStatus === "hit"
    ? "cached"
    : !isOk
    ? "failed"
    : params.fallbackFrom
    ? "fallback_success"
    : "success";

  await params.supabase.from("provider_usage_records").insert({
    user_id: params.userId,
    provider_name: r.provider,
    model_id: r.modelId,
    operation_type: r.operation,
    module_name: params.moduleName,
    query_or_source: r.queryOrSource.slice(0, 300),
    status: statusLabel,
    cache_hit: r.cacheStatus === "hit",
    fallback_from: params.fallbackFrom ?? null,
    latency_ms: r.durationMs,
    input_tokens: r.usage.inputTokens,
    output_tokens: r.usage.outputTokens,
    total_tokens: r.usage.totalTokens,
    credits_consumed: r.cacheStatus === "hit" ? 0 : r.usage.creditsUsed,
    estimated_cost_usd: r.cacheStatus === "hit" ? 0 : r.usage.estimatedCostUsd,
    results_count: params.resultsCount ?? r.sourceUrls.length,
    error_code: r.errorCode,
  });

  if (isOk && r.cacheStatus !== "hit") {
    clearProviderCooldown(r.provider);
    const modelKey = r.modelId ?? "default";
    await Promise.all([
      params.supabase.rpc("increment_provider_quota_counter", {
        p_user_id: params.userId,
        p_provider_name: r.provider,
        p_model_or_operation: modelKey,
        p_period_scope: "daily",
        p_period_key: keys.daily,
        p_requests_delta: 1,
        p_tokens_delta: r.usage.totalTokens ?? 0,
        p_credits_delta: r.usage.creditsUsed,
      }),
      params.supabase.rpc("increment_provider_quota_counter", {
        p_user_id: params.userId,
        p_provider_name: r.provider,
        p_model_or_operation: modelKey,
        p_period_scope:
          r.provider === "serper" ? "lifetime" : "monthly",
        p_period_key: r.provider === "serper" ? "lifetime" : keys.monthly,
        p_requests_delta: 1,
        p_tokens_delta: r.usage.totalTokens ?? 0,
        p_credits_delta: r.usage.creditsUsed,
      }),
    ]);

    await params.supabase.from("provider_health_checks").upsert(
      {
        user_id: params.userId,
        provider_name: r.provider,
        connection_status: "connected",
        latency_ms: r.durationMs,
        error_code: null,
        message: "Latest operation succeeded cleanly.",
        checked_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider_name" }
    );
  } else if (!isOk && r.errorCode) {
    await params.supabase.from("provider_error_logs").insert({
      user_id: params.userId,
      provider_name: r.provider,
      operation_type: r.operation,
      error_code: r.errorCode,
      http_status: r.httpStatus,
      safe_message: r.errorMessage ?? "Provider request failed.",
      retryable: r.retryable,
    });

    const isQuota =
      r.errorCode === "DAILY_QUOTA_EXHAUSTED" ||
      r.errorCode === "MONTHLY_QUOTA_EXHAUSTED" ||
      r.errorCode === "INTRODUCTORY_CREDITS_EXHAUSTED" ||
      r.errorCode === "RATE_LIMIT_EXCEEDED";

    if (isQuota) {
      markProviderOnCooldown(r.provider, r.retryAfterSeconds ?? 180);
    }

    await params.supabase.from("provider_health_checks").upsert(
      {
        user_id: params.userId,
        provider_name: r.provider,
        connection_status: isQuota
          ? "quota_exhausted"
          : r.errorCode === "API_KEY_MISSING"
          ? "unconfigured"
          : "error",
        latency_ms: r.durationMs,
        error_code: r.errorCode,
        message: r.errorMessage ?? "Provider error.",
        checked_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider_name" }
    );
  }
}

export async function checkYouTubeEndpointQuota(params: {
  supabase?: SupabaseClient;
  userId?: string;
  endpoint:
    | "channels.list"
    | "playlistItems.list"
    | "videos.list"
    | "search.list"
    | "atom_rss"
    | "oembed";
  isHighPriorityOrManual?: boolean;
}): Promise<QuotaThresholdState> {
  if (params.endpoint === "atom_rss" || params.endpoint === "oembed") {
    return { allowed: true, pctUsed: 0, status: "ok" };
  }
  if (!params.supabase || !params.userId) {
    const runtime = getMultiApiRuntimeConfig();
    const cred = getProviderCredentialStatus("youtube");
    if (!runtime.enabledProviders.youtube) {
      return { allowed: false, pctUsed: 0, status: "disabled", reason: "YouTube Data API v3 disabled." };
    }
    if (!cred.configured) {
      return { allowed: false, pctUsed: 0, status: "unconfigured", reason: "YOUTUBE_API_KEY missing." };
    }
    return { allowed: true, pctUsed: 0, status: "ok" };
  }

  const state = await checkProviderAvailabilityAndQuota({
    supabase: params.supabase,
    userId: params.userId,
    provider: "youtube",
    isHighPriorityOrManual: params.isHighPriorityOrManual,
  });

  if (!state.allowed) return state;

  // At 85%+, prioritize Atom RSS + cache and disallow expensive 100-unit search.list calls
  if (params.endpoint === "search.list" && state.pctUsed >= 85) {
    return {
      allowed: false,
      pctUsed: state.pctUsed,
      status: state.status,
      reason:
        "YouTube daily unit budget >=85%; prioritizing zero-unit Atom RSS/cache and skipping 100-unit search.list.",
    };
  }

  return state;
}
