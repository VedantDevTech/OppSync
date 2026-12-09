import { AiError } from "@/lib/ai/errors";
import type { AiModelTier, ModelQuotaSpec } from "@/types/ai";

export interface GeminiRuntimeConfig {
  enabled: boolean;
  hasApiKey: boolean;
  apiKey: string | null;
  models: {
    balanced: string;
    secondary: string;
    fast: string;
    reasoning: string;
    reasoningFallback: string;
    search: string;
  };
  dailyRequestLimit: number;
  maxConcurrentRequests: number;
  requestTimeoutMs: number;
  searchBudget: {
    totalDailyBudget: number;
    internship: number;
    hackathon: number;
    event: number;
    social: number;
    manual: number;
    reserved: number;
  };
}

const DEFAULT_PRIMARY_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_SECONDARY_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_FAST_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_REASONING_MODEL = "gemini-4-hydrogen";
const DEFAULT_REASONING_FALLBACK_MODEL = "gemini-3.8-flash";
const DEFAULT_SEARCH_MODEL = "gemini-2.5-flash-lite";

export const ZERO_FREE_TIER_QUOTA_MODELS = new Set([
  "gemini-4-neon",
  "gemini-4-carbon",
  "gemini-4-argon",
]);

export const FREE_TIER_MODEL_QUOTAS: Record<string, ModelQuotaSpec> = {
  "gemini-3.5-flash-lite": {
    rpm: 15,
    tpm: 250_000,
    rpd: 500,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-3.1-flash-lite": {
    rpm: 15,
    tpm: 250_000,
    rpd: 500,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-3.8-flash": {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-4-hydrogen": {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-3.6-flash": {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-3-flash": {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 0,
    mapGrounding: false,
  },
  "gemini-2.5-flash-lite": {
    rpm: 10,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 1500,
    mapGrounding: false,
  },
  "gemini-2.5-flash": {
    rpm: 10,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: 1500,
    mapGrounding: false,
  },
  "gemini-4-neon": {
    rpm: 0,
    tpm: 0,
    rpd: 0,
    googleSearchRpd: 0,
    mapGrounding: false,
    zeroFreeTierQuota: true,
  },
  "gemini-4-carbon": {
    rpm: 0,
    tpm: 0,
    rpd: 0,
    googleSearchRpd: 0,
    mapGrounding: false,
    zeroFreeTierQuota: true,
  },
  "gemini-4-argon": {
    rpm: 0,
    tpm: 0,
    rpd: 0,
    googleSearchRpd: 0,
    mapGrounding: false,
    zeroFreeTierQuota: true,
  },
};

export function getModelQuotaSpec(modelId: string): ModelQuotaSpec {
  const known = FREE_TIER_MODEL_QUOTAS[modelId];
  if (known) return known;
  return {
    rpm: 5,
    tpm: 250_000,
    rpd: 20,
    googleSearchRpd: modelId.startsWith("gemini-2") ? 1500 : 0,
    mapGrounding: false,
  };
}

export function sanitizeModelId(raw: string | undefined, fallback: string): string {
  const cleaned = raw?.trim();
  if (!cleaned) return fallback;
  if (/^gemini-(1\.0|1\.5)/i.test(cleaned)) {
    return fallback;
  }
  if (cleaned === "gemini-2.5-pro") {
    return DEFAULT_REASONING_FALLBACK_MODEL;
  }
  if (ZERO_FREE_TIER_QUOTA_MODELS.has(cleaned)) {
    return fallback;
  }
  return cleaned;
}

export function getGeminiRuntimeConfig(): GeminiRuntimeConfig {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || null;
  const enabledFlag = process.env.AI_ENABLED !== "false";

  const balanced = sanitizeModelId(
    process.env.GEMINI_MODEL ?? process.env.GEMINI_MODEL_PRIMARY,
    DEFAULT_PRIMARY_MODEL
  );
  const secondary = sanitizeModelId(
    process.env.GEMINI_SECONDARY_MODEL ?? process.env.GEMINI_MODEL_SECONDARY,
    DEFAULT_SECONDARY_MODEL
  );
  const fast = sanitizeModelId(
    process.env.GEMINI_FAST_MODEL ??
      process.env.GEMINI_MODEL_FAST ??
      process.env.GEMINI_MODEL_LITE,
    DEFAULT_FAST_MODEL
  );
  const reasoning = sanitizeModelId(
    process.env.GEMINI_REASONING_MODEL ??
      process.env.GEMINI_MODEL_REASONING ??
      process.env.GEMINI_MODEL_PRO,
    DEFAULT_REASONING_MODEL
  );
  const reasoningFallback = sanitizeModelId(
    process.env.GEMINI_REASONING_FALLBACK_MODEL ??
      process.env.GEMINI_MODEL_REASONING_FALLBACK,
    DEFAULT_REASONING_FALLBACK_MODEL
  );
  const search = sanitizeModelId(
    process.env.GEMINI_SEARCH_MODEL,
    DEFAULT_SEARCH_MODEL
  );

  const dailyRequestLimit = Math.max(
    1,
    Number(
      process.env.AI_DAILY_REQUEST_LIMIT ??
        process.env.AI_MAX_DAILY_USER_REQUESTS ??
        process.env.AI_DAILY_USER_BUDGET_CALLS ??
        100
    ) || 100
  );
  const maxConcurrentRequests = Math.max(
    1,
    Number(process.env.AI_MAX_CONCURRENT_REQUESTS ?? 3) || 3
  );
  const requestTimeoutMs = Math.max(
    5000,
    Number(process.env.AI_REQUEST_TIMEOUT_MS ?? 25000) || 25000
  );

  const internship = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_INTERNSHIP ?? 5) || 5);
  const hackathon = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_HACKATHON ?? 3) || 3);
  const event = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_EVENT ?? 3) || 3);
  const social = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_SOCIAL ?? 3) || 3);
  const manual = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_MANUAL ?? 4) || 4);
  const reserved = Math.max(0, Number(process.env.AI_SEARCH_BUDGET_RESERVED ?? 2) || 2);
  const totalDailyBudget = Math.max(
    1,
    Number(process.env.AI_SEARCH_DAILY_BUDGET ?? internship + hackathon + event + social + manual + reserved) ||
      20
  );

  return {
    enabled: enabledFlag,
    hasApiKey: Boolean(apiKey),
    apiKey,
    models: {
      balanced,
      secondary,
      fast,
      reasoning,
      reasoningFallback,
      search,
    },
    dailyRequestLimit,
    maxConcurrentRequests,
    requestTimeoutMs,
    searchBudget: {
      totalDailyBudget,
      internship,
      hackathon,
      event,
      social,
      manual,
      reserved,
    },
  };
}

export function resolveModelForTier(tier: AiModelTier): string {
  const cfg = getGeminiRuntimeConfig();
  switch (tier) {
    case "secondary":
      return cfg.models.secondary;
    case "fast":
      return cfg.models.fast;
    case "reasoning":
      return cfg.models.reasoning;
    case "search":
      return cfg.models.search;
    default:
      return cfg.models.balanced;
  }
}

export function assertGeminiConfigured(): GeminiRuntimeConfig {
  const cfg = getGeminiRuntimeConfig();
  if (!cfg.enabled) {
    throw new AiError(
      "AI_DISABLED",
      "Gemini AI features are disabled via AI_ENABLED=false.",
      503,
      false
    );
  }
  if (!cfg.hasApiKey || !cfg.apiKey) {
    throw new AiError(
      "AI_UNCONFIGURED",
      "GEMINI_API_KEY is not configured in the server environment. Set it in .env.local to activate Gemini Smart Import.",
      503,
      false
    );
  }
  return cfg;
}
