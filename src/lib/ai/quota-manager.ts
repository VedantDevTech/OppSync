import type { SupabaseClient } from "@supabase/supabase-js";
import { getCapabilitiesForModel } from "@/lib/ai/capabilities";
import { AiError } from "@/lib/ai/errors";
import {
  getGeminiRuntimeConfig,
  getModelQuotaSpec,
  ZERO_FREE_TIER_QUOTA_MODELS,
} from "@/lib/ai/model-config";
import type {
  AiModelTier,
  AiUserPreferencesRecord,
  ModelCapabilities,
  SearchBudgetModule,
} from "@/types/ai";

const ONE_MINUTE_MS = 60_000;

interface MinuteEntry {
  at: number;
  tokens: number;
}

const modelMinuteWindows = new Map<string, MinuteEntry[]>();
const unavailableModelUntil = new Map<string, number>();
const inFlightDedupe = new Map<string, Promise<unknown>>();

function pruneMinuteWindow(modelId: string, now = Date.now()): MinuteEntry[] {
  const entries = (modelMinuteWindows.get(modelId) ?? []).filter(
    (e) => now - e.at < ONE_MINUTE_MS
  );
  modelMinuteWindows.set(modelId, entries);
  return entries;
}

export function recordModelWindowUsage(modelId: string, estimatedTokens = 800): void {
  const entries = pruneMinuteWindow(modelId);
  entries.push({ at: Date.now(), tokens: Math.max(1, estimatedTokens) });
  modelMinuteWindows.set(modelId, entries);
}

export function markModelTemporarilyUnavailable(
  modelId: string,
  cooldownMs = 15 * 60_000
): void {
  unavailableModelUntil.set(modelId, Date.now() + cooldownMs);
}

export function isModelOnCooldown(modelId: string): boolean {
  const until = unavailableModelUntil.get(modelId);
  if (!until) return false;
  if (Date.now() >= until) {
    unavailableModelUntil.delete(modelId);
    return false;
  }
  return true;
}

export function getModelMinuteUsage(modelId: string): { rpmUsed: number; tpmUsed: number } {
  const entries = pruneMinuteWindow(modelId);
  return {
    rpmUsed: entries.length,
    tpmUsed: entries.reduce((sum, e) => sum + e.tokens, 0),
  };
}

export function runWithRequestDedupe<T>(
  dedupeKey: string | null | undefined,
  fn: () => Promise<T>
): Promise<T> {
  if (!dedupeKey) return fn();
  const existing = inFlightDedupe.get(dedupeKey) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => {
    inFlightDedupe.delete(dedupeKey);
  });
  inFlightDedupe.set(dedupeKey, p);
  return p;
}

export async function getTodayPerModelUsage(
  supabase: SupabaseClient,
  userId: string
): Promise<Map<string, { requests: number; groundingRequests: number; tokens: number }>> {
  const startOfDayIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const { data } = await supabase
    .from("ai_usage_logs")
    .select("model_id, used_grounding, total_tokens, status")
    .eq("user_id", userId)
    .gte("created_at", startOfDayIso)
    .limit(1000);

  const map = new Map<
    string,
    { requests: number; groundingRequests: number; tokens: number }
  >();
  for (const row of (data ?? []) as Array<{
    model_id: string;
    used_grounding: boolean;
    total_tokens: number | null;
    status: string;
  }>) {
    const prev = map.get(row.model_id) ?? {
      requests: 0,
      groundingRequests: 0,
      tokens: 0,
    };
    prev.requests += 1;
    if (row.used_grounding) prev.groundingRequests += 1;
    if (row.total_tokens) prev.tokens += row.total_tokens;
    map.set(row.model_id, prev);
  }
  return map;
}

export async function checkSearchModuleBudget(params: {
  supabase: SupabaseClient;
  userId: string;
  module: SearchBudgetModule;
  prefs: AiUserPreferencesRecord;
}): Promise<{
  allowed: boolean;
  reason?: string;
  moduleUsed: number;
  moduleCap: number;
  totalUsed: number;
  totalBudget: number;
}> {
  const cfg = getGeminiRuntimeConfig();
  const totalBudget = Math.max(
    1,
    params.prefs.search_daily_budget ?? cfg.searchBudget.totalDailyBudget
  );

  const startOfDayIso = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
  const { data } = await params.supabase
    .from("ai_usage_logs")
    .select("search_module, used_grounding, feature")
    .eq("user_id", params.userId)
    .eq("used_grounding", true)
    .gte("created_at", startOfDayIso);

  const rows = (data ?? []) as Array<{
    search_module: string | null;
    used_grounding: boolean;
    feature: string;
  }>;

  const totalUsed = rows.length;
  const counts: Record<string, number> = {
    internship: 0,
    hackathon: 0,
    event: 0,
    social: 0,
    manual: 0,
    diagnostic: 0,
  };

  for (const r of rows) {
    const feat = r.feature ?? "";
    const mod =
      r.search_module ??
      (feat.includes("internship")
        ? "internship"
        : feat.includes("hackathon")
        ? "hackathon"
        : feat.includes("event")
        ? "event"
        : feat.includes("social")
        ? "social"
        : feat.includes("diagnostic")
        ? "diagnostic"
        : "manual");
    counts[mod] = (counts[mod] ?? 0) + 1;
  }

  const baseAlloc = cfg.searchBudget;
  const isManualOrDiag = params.module === "manual" || params.module === "diagnostic";
  const moduleCap =
    params.module === "internship"
      ? baseAlloc.internship
      : params.module === "hackathon"
      ? baseAlloc.hackathon
      : params.module === "event"
      ? baseAlloc.event
      : params.module === "social"
      ? baseAlloc.social
      : baseAlloc.manual + baseAlloc.reserved;

  const moduleUsed = counts[params.module] ?? 0;

  if (totalUsed >= totalBudget) {
    return {
      allowed: false,
      reason: `Shared daily search budget reached (${totalUsed}/${totalBudget}). Permitted official source retrieval remains active.`,
      moduleUsed,
      moduleCap,
      totalUsed,
      totalBudget,
    };
  }

  // Reserve capacity for manual/user actions unless caller IS manual/diagnostic
  const remainingTotal = totalBudget - totalUsed;
  if (!isManualOrDiag && remainingTotal <= baseAlloc.reserved) {
    return {
      allowed: false,
      reason: `Remaining ${baseAlloc.reserved} daily search calls are reserved for manual user actions.`,
      moduleUsed,
      moduleCap,
      totalUsed,
      totalBudget,
    };
  }

  if (moduleUsed >= moduleCap) {
    return {
      allowed: false,
      reason: `${params.module} daily search allocation reached (${moduleUsed}/${moduleCap}).`,
      moduleUsed,
      moduleCap,
      totalUsed,
      totalBudget,
    };
  }

  return {
    allowed: true,
    moduleUsed,
    moduleCap,
    totalUsed,
    totalBudget,
  };
}

export async function selectHybridModelRoute(params: {
  supabase: SupabaseClient;
  userId: string;
  prefs: AiUserPreferencesRecord;
  preferredTier: AiModelTier;
  requiredCapabilities: Array<keyof Omit<ModelCapabilities, "id" | "tier" | "quotas">>;
  useGoogleSearch?: boolean;
  searchModule?: SearchBudgetModule;
}): Promise<string[]> {
  const cfg = getGeminiRuntimeConfig();

  const primary = params.prefs.primary_model_id || cfg.models.balanced;
  const secondary = params.prefs.secondary_model_id || cfg.models.secondary;
  const reasoning = params.prefs.reasoning_model_id || cfg.models.reasoning;
  const search = params.prefs.search_model_id || cfg.models.search;

  const rawCandidates: string[] = params.useGoogleSearch
    ? [search, "gemini-2.5-flash"]
    : params.requiredCapabilities.includes("videoInput")
    ? [reasoning, cfg.models.reasoningFallback, "gemini-3.6-flash", "gemini-3-flash"]
    : params.preferredTier === "reasoning"
    ? [reasoning, cfg.models.reasoningFallback, primary, secondary]
    : params.preferredTier === "secondary"
    ? [secondary, primary]
    : [primary, secondary, cfg.models.fast];

  const deduped = [...new Set(rawCandidates)].filter(
    (id) => id && !ZERO_FREE_TIER_QUOTA_MODELS.has(id)
  );

  if (params.useGoogleSearch) {
    const budgetCheck = await checkSearchModuleBudget({
      supabase: params.supabase,
      userId: params.userId,
      module: params.searchModule ?? "manual",
      prefs: params.prefs,
    });
    if (!budgetCheck.allowed) {
      throw new AiError(
        "INTERNAL_BUDGET_EXHAUSTED",
        budgetCheck.reason ?? "Daily search budget reached.",
        429,
        false
      );
    }
  }

  const todayUsage = await getTodayPerModelUsage(params.supabase, params.userId);
  const eligible: string[] = [];

  for (const modelId of deduped) {
    if (isModelOnCooldown(modelId)) continue;
    const caps = getCapabilitiesForModel(modelId, params.preferredTier);
    const quotas = getModelQuotaSpec(modelId);
    if (quotas.zeroFreeTierQuota || quotas.rpd <= 0) continue;

    // Capability filter (for non-search calls allow primary/secondary cleanly)
    const missingNonOptional = params.requiredCapabilities.some((cap) => {
      if (cap === "googleSearch" && !caps.googleSearch) return true;
      if (cap === "textInput" && !caps.textInput) return true;
      if (cap === "structuredOutput" && !caps.structuredOutput) return true;
      if (cap === "imageInput" && !caps.imageInput) return true;
      if (cap === "pdfInput" && !caps.pdfInput) return true;
      if (cap === "videoInput" && !caps.videoInput) return true;
      return false;
    });
    if (missingNonOptional) continue;

    const used = todayUsage.get(modelId) ?? {
      requests: 0,
      groundingRequests: 0,
      tokens: 0,
    };

    // Enforce model RPD limit independently of 1,500 grounding quota!
    if (used.requests >= quotas.rpd) continue;
    if (params.useGoogleSearch && used.groundingRequests >= quotas.googleSearchRpd) {
      continue;
    }

    const minute = getModelMinuteUsage(modelId);
    if (minute.rpmUsed >= quotas.rpm) continue;
    if (minute.tpmUsed >= quotas.tpm) continue;

    eligible.push(modelId);
  }

  if (eligible.length === 0) {
    if (params.useGoogleSearch) {
      throw new AiError(
        "SEARCH_GROUNDING_UNAVAILABLE",
        `Search grounding model quota (${search}: 20 RPD / cooldown) exhausted or unavailable on current tier.`,
        429,
        false
      );
    }
    throw new AiError(
      "DAILY_MODEL_QUOTA_EXHAUSTED",
      "Configured primary and fallback Gemini models have reached their RPM or daily RPD quotas.",
      429,
      false
    );
  }

  return eligible;
}

export function resetQuotaManagerForTests(): void {
  modelMinuteWindows.clear();
  unavailableModelUntil.clear();
  inFlightDedupe.clear();
}
