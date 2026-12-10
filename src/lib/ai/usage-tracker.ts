import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/errors";
import { getGeminiRuntimeConfig, getModelQuotaSpec } from "@/lib/ai/model-config";
import type {
  AiUsageSummary,
  AiUserPreferencesRecord,
  PerModelUsageStats,
} from "@/types/ai";

export async function getOrCreateAiUserPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<AiUserPreferencesRecord> {
  const cfg = getGeminiRuntimeConfig();
  const { data } = await supabase
    .from("ai_user_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) {
    return data as AiUserPreferencesRecord;
  }

  const { data: inserted } = await supabase
    .from("ai_user_preferences")
    .upsert(
      {
        user_id: userId,
        ai_enabled: cfg.enabled,
        import_mode: "review_everything",
        auto_organize: true,
        auto_calendar: false,
        auto_reminders: false,
        auto_bookmark: false,
        daily_request_limit: cfg.dailyRequestLimit,
        batch_size_limit: 10,
        preferred_model_tier: "balanced",
        search_daily_budget: cfg.searchBudget.totalDailyBudget,
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  return (inserted ?? {
    user_id: userId,
    ai_enabled: cfg.enabled,
    import_mode: "review_everything",
    auto_organize: true,
    auto_calendar: false,
    auto_reminders: false,
    auto_bookmark: false,
    daily_request_limit: cfg.dailyRequestLimit,
    batch_size_limit: 10,
    preferred_model_tier: "balanced",
    primary_model_id: null,
    secondary_model_id: null,
    reasoning_model_id: null,
    search_model_id: null,
    search_daily_budget: cfg.searchBudget.totalDailyBudget,
  }) as AiUserPreferencesRecord;
}

export async function assertDailyAiBudgetAvailable(
  supabase: SupabaseClient,
  userId: string
): Promise<AiUserPreferencesRecord> {
  const prefs = await getOrCreateAiUserPreferences(supabase, userId);
  if (!prefs.ai_enabled) {
    throw new AiError(
      "AI_DISABLED",
      "AI features are turned off in your Settings preferences.",
      403,
      false
    );
  }

  const startOfDayIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const { data: todayRows, count } = await supabase
    .from("ai_usage_logs")
    .select("total_tokens", { count: "exact" })
    .eq("user_id", userId)
    .gte("created_at", startOfDayIso)
    .limit(500);

  const usedToday = count ?? (todayRows ?? []).length;
  if (usedToday >= prefs.daily_request_limit) {
    throw new AiError(
      "INTERNAL_BUDGET_EXHAUSTED",
      `Daily AI request budget reached (${usedToday}/${prefs.daily_request_limit}). Increase your limit in Settings or try again tomorrow.`,
      429,
      false
    );
  }

  const dailyTokenCap = Math.max(
    10_000,
    Number(process.env.AI_MAX_DAILY_USER_TOKENS ?? 250_000) || 250_000
  );
  const tokensUsedToday = (todayRows ?? []).reduce(
    (sum, r) => sum + Number((r as { total_tokens?: number | null }).total_tokens ?? 0),
    0
  );
  if (tokensUsedToday >= dailyTokenCap) {
    throw new AiError(
      "INTERNAL_BUDGET_EXHAUSTED",
      `Daily AI token budget reached (${tokensUsedToday}/${dailyTokenCap} tokens). Increase AI_MAX_DAILY_USER_TOKENS or retry tomorrow.`,
      429,
      false
    );
  }

  return prefs;
}

export async function recordAiUsageLog(
  supabase: SupabaseClient,
  entry: {
    userId: string;
    feature: string;
    modelId: string;
    inputTokens?: number | null;
    outputTokens?: number | null;
    totalTokens?: number | null;
    latencyMs: number;
    usedGrounding?: boolean;
    usedUrlContext?: boolean;
    usedMultimodal?: boolean;
    status: "success" | "failed" | "rate_limited" | "fallback";
    errorCode?: string | null;
    searchModule?: string | null;
  }
): Promise<void> {
  await supabase
    .from("ai_usage_logs")
    .insert({
      user_id: entry.userId,
      feature: entry.feature,
      model_id: entry.modelId,
      input_tokens: entry.inputTokens ?? null,
      output_tokens: entry.outputTokens ?? null,
      total_tokens: entry.totalTokens ?? null,
      latency_ms: Math.max(0, Math.round(entry.latencyMs)),
      used_grounding: Boolean(entry.usedGrounding),
      used_url_context: Boolean(entry.usedUrlContext),
      used_multimodal: Boolean(entry.usedMultimodal),
      status: entry.status,
      error_code: entry.errorCode ?? null,
      search_module: entry.searchModule ?? null,
    })
    .then(() => undefined, () => undefined);
}

export async function getAiUsageSummary(
  supabase: SupabaseClient,
  userId: string
): Promise<AiUsageSummary> {
  const [prefs, logsRes] = await Promise.all([
    getOrCreateAiUserPreferences(supabase, userId),
    supabase
      .from("ai_usage_logs")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const rows = (logsRes.data ?? []) as Array<{
    id: string;
    feature: string;
    model_id: string;
    total_tokens: number | null;
    latency_ms: number;
    used_grounding: boolean;
    used_multimodal: boolean;
    status: string;
    error_code?: string | null;
    search_module?: string | null;
    created_at: string;
  }>;

  const cfg = getGeminiRuntimeConfig();
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const featureCounts = new Map<string, number>();
  const modelCounts = new Map<string, number>();
  const perModelToday = new Map<
    string,
    { requests: number; tokens: number; grounding: number }
  >();
  const searchModuleCounts: Record<
    "internship" | "hackathon" | "event" | "social" | "manual" | "reserved",
    number
  > = {
    internship: 0,
    hackathon: 0,
    event: 0,
    social: 0,
    manual: 0,
    reserved: 0,
  };

  let successfulRequests = 0;
  let failedRequests = 0;
  let requestsToday = 0;
  let totalTokens = 0;
  let groundedRequests = 0;
  let groundingUsedToday = 0;
  let multimodalRequests = 0;
  let lastSuccessfulRequestAt: string | null = null;
  let lastSuccessfulGroundingAt: string | null = null;

  for (const row of rows) {
    if (row.status === "success") {
      successfulRequests += 1;
      if (!lastSuccessfulRequestAt) lastSuccessfulRequestAt = row.created_at;
      if (row.used_grounding && !lastSuccessfulGroundingAt) {
        lastSuccessfulGroundingAt = row.created_at;
      }
    }
    if (row.status === "failed" || row.status === "rate_limited") {
      failedRequests += 1;
    }
    const isToday = row.created_at.startsWith(todayPrefix);
    if (isToday) {
      requestsToday += 1;
      const pm = perModelToday.get(row.model_id) ?? {
        requests: 0,
        tokens: 0,
        grounding: 0,
      };
      pm.requests += 1;
      if (row.total_tokens) pm.tokens += row.total_tokens;
      if (row.used_grounding) {
        pm.grounding += 1;
        groundingUsedToday += 1;
        const mod = row.search_module;
        if (
          mod === "internship" ||
          mod === "hackathon" ||
          mod === "event" ||
          mod === "social" ||
          mod === "manual"
        ) {
          searchModuleCounts[mod] += 1;
        } else {
          searchModuleCounts.manual += 1;
        }
      }
      perModelToday.set(row.model_id, pm);
    }
    if (row.total_tokens) totalTokens += row.total_tokens;
    if (row.used_grounding) groundedRequests += 1;
    if (row.used_multimodal) multimodalRequests += 1;

    featureCounts.set(row.feature, (featureCounts.get(row.feature) ?? 0) + 1);
    modelCounts.set(row.model_id, (modelCounts.get(row.model_id) ?? 0) + 1);
  }

  const configuredRoleModels: Array<[string, string]> = [
    ["Primary", prefs.primary_model_id || cfg.models.balanced],
    ["Secondary", prefs.secondary_model_id || cfg.models.secondary],
    ["Reasoning", prefs.reasoning_model_id || cfg.models.reasoning],
    ["Search Candidate", prefs.search_model_id || cfg.models.search],
  ];
  const seenRoleModels = new Set<string>();
  const perModelUsage: PerModelUsageStats[] = [];
  for (const [role, mId] of configuredRoleModels) {
    if (seenRoleModels.has(mId)) continue;
    seenRoleModels.add(mId);
    const spec = getModelQuotaSpec(mId);
    const used = perModelToday.get(mId) ?? { requests: 0, tokens: 0, grounding: 0 };
    perModelUsage.push({
      modelId: mId,
      role,
      requestsToday: used.requests,
      rpdLimit: spec.rpd,
      rpmLimit: spec.rpm,
      tpmLimit: spec.tpm,
      tokensToday: used.tokens,
      groundingRequestsToday: used.grounding,
      groundingRpdLimit: spec.googleSearchRpd,
    });
  }

  const searchTotalBudget = Math.max(
    1,
    prefs.search_daily_budget ?? cfg.searchBudget.totalDailyBudget
  );

  return {
    totalRequests: rows.length,
    successfulRequests,
    failedRequests,
    requestsToday,
    dailyLimit: prefs.daily_request_limit,
    remainingEstimatedBudget: Math.max(0, prefs.daily_request_limit - requestsToday),
    totalTokens,
    groundedRequests,
    multimodalRequests,
    lastSuccessfulRequestAt,
    lastSuccessfulGroundingAt,
    byFeature: [...featureCounts.entries()].map(([feature, count]) => ({
      feature,
      count,
    })),
    byModel: [...modelCounts.entries()].map(([model, count]) => ({
      model,
      count,
    })),
    perModelUsage,
    searchBudgetAllocation: {
      totalBudget: searchTotalBudget,
      groundingUsedToday,
      remainingTotal: Math.max(0, searchTotalBudget - groundingUsedToday),
      reservedManualRemaining: Math.max(
        0,
        cfg.searchBudget.manual + cfg.searchBudget.reserved - searchModuleCounts.manual
      ),
      modules: {
        internship: {
          allocated: cfg.searchBudget.internship,
          used: searchModuleCounts.internship,
        },
        hackathon: {
          allocated: cfg.searchBudget.hackathon,
          used: searchModuleCounts.hackathon,
        },
        event: { allocated: cfg.searchBudget.event, used: searchModuleCounts.event },
        social: { allocated: cfg.searchBudget.social, used: searchModuleCounts.social },
        manual: { allocated: cfg.searchBudget.manual, used: searchModuleCounts.manual },
        reserved: { allocated: cfg.searchBudget.reserved, used: 0 },
      },
    },
    recentErrors: rows
      .filter((r) => r.status === "failed" || r.status === "rate_limited")
      .slice(0, 10)
      .map((r) => ({
        id: r.id,
        feature: r.feature,
        model_id: r.model_id,
        error_code: r.error_code ?? null,
        status: r.status,
        created_at: r.created_at,
      })),
    diagnosticsNote:
      "Usage counters and remaining budgets reflect requests logged locally by OppSync. Live Google AI Studio account quotas are enforced upstream by Google.",
    recentLogs: rows.slice(0, 20),
  };
}
