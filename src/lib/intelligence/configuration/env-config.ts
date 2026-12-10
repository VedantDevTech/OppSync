import { z } from "zod";
import type { ProviderName } from "@/lib/intelligence/types";

const PLACEHOLDER_PREFIXES = ["<existing", "your_", "placeholder", "changeme", "todo"];

export function isConfiguredSecretValue(raw: string | undefined | null): boolean {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed.length < 8) return false;
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_PREFIXES.some((p) => lower.startsWith(p));
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === "") return fallback;
  return raw.trim().toLowerCase() === "true";
}

function parseIntBounded(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

const multiApiConfigSchema = z.object({
  billingMode: z.enum(["free", "paid"]),
  allowPaidApiUsage: z.boolean(),
  enableDoppler: z.boolean(),
  enableDiagnostics: z.boolean(),
  logApiSecrets: z.boolean(),
  enableGeminiSearchGrounding: z.boolean(),
  enabledProviders: z.record(
    z.enum([
      "gemini",
      "groq",
      "tavily",
      "exa",
      "serper",
      "firecrawl",
      "scrapy_cloud",
      "youtube",
    ]),
    z.boolean()
  ),
  youtubeDailyQuotaUnits: z.number().int().min(100).max(1000000),
  searchBudgets: z.object({
    dailyExternalSearchLimit: z.number().int().min(1).max(5000),
    internshipLimit: z.number().int().min(0).max(2000),
    hackathonLimit: z.number().int().min(0).max(2000),
    eventLimit: z.number().int().min(0).max(2000),
    socialLimit: z.number().int().min(0).max(1000),
    manualLimit: z.number().int().min(0).max(1000),
  }),
  defaults: z.object({
    primaryWebSearch: z.string(),
    semanticSearch: z.string(),
    targetedSearch: z.string(),
    primaryRoutineAi: z.string(),
    primaryAdvancedAi: z.string(),
    advancedExtraction: z.string(),
  }),
  scrapyCloud: z.object({
    projectId: z.string(),
    autoDeploy: z.boolean(),
    maxConcurrentJobs: z.number().int().min(1).max(5),
    deferredToPhase13: z.boolean(),
  }),
});

export type MultiApiRuntimeConfig = z.infer<typeof multiApiConfigSchema>;

export function getMultiApiRuntimeConfig(): MultiApiRuntimeConfig {
  return multiApiConfigSchema.parse({
    billingMode:
      process.env.AI_BILLING_MODE?.toLowerCase() === "paid" ? "paid" : "free",
    allowPaidApiUsage: parseBool(process.env.ALLOW_PAID_API_USAGE, false),
    enableDoppler: parseBool(process.env.ENABLE_DOPPLER, false),
    enableDiagnostics: parseBool(process.env.ENABLE_PROVIDER_DIAGNOSTICS, true),
    logApiSecrets: false, // Never print secrets regardless of env
    enableGeminiSearchGrounding: parseBool(
      process.env.ENABLE_GEMINI_SEARCH_GROUNDING,
      false
    ),
    enabledProviders: {
      gemini: parseBool(process.env.ENABLE_GEMINI, true),
      groq: parseBool(process.env.ENABLE_GROQ, true),
      tavily: parseBool(process.env.ENABLE_TAVILY, true),
      exa: parseBool(process.env.ENABLE_EXA, true),
      serper: parseBool(process.env.ENABLE_SERPER, true),
      firecrawl: parseBool(process.env.ENABLE_FIRECRAWL, true),
      scrapy_cloud: parseBool(process.env.ENABLE_SCRAPY_CLOUD, false),
      youtube: parseBool(process.env.ENABLE_YOUTUBE, true),
    },
    youtubeDailyQuotaUnits: parseIntBounded(
      process.env.YOUTUBE_DAILY_QUOTA_UNITS,
      10000,
      100,
      1000000
    ),
    searchBudgets: {
      dailyExternalSearchLimit: parseIntBounded(
        process.env.DAILY_EXTERNAL_SEARCH_LIMIT,
        60,
        1,
        5000
      ),
      internshipLimit: parseIntBounded(
        process.env.DAILY_INTERNSHIP_SEARCH_LIMIT,
        25,
        0,
        2000
      ),
      hackathonLimit: parseIntBounded(
        process.env.DAILY_HACKATHON_SEARCH_LIMIT,
        15,
        0,
        2000
      ),
      eventLimit: parseIntBounded(process.env.DAILY_EVENT_SEARCH_LIMIT, 15, 0, 2000),
      socialLimit: parseIntBounded(process.env.DAILY_SOCIAL_SEARCH_LIMIT, 10, 0, 1000),
      manualLimit: parseIntBounded(process.env.DAILY_MANUAL_SEARCH_LIMIT, 5, 0, 1000),
    },
    defaults: {
      primaryWebSearch: process.env.PRIMARY_WEB_SEARCH_PROVIDER || "tavily",
      semanticSearch: process.env.SEMANTIC_SEARCH_PROVIDER || "exa",
      targetedSearch: process.env.TARGETED_SEARCH_PROVIDER || "serper",
      primaryRoutineAi: process.env.PRIMARY_ROUTINE_AI_PROVIDER || "groq",
      primaryAdvancedAi: process.env.PRIMARY_ADVANCED_AI_PROVIDER || "gemini",
      advancedExtraction: process.env.ADVANCED_EXTRACTION_PROVIDER || "firecrawl",
    },
    scrapyCloud: {
      projectId: process.env.SCRAPY_CLOUD_PROJECT_ID || "888116",
      autoDeploy: parseBool(process.env.SCRAPY_CLOUD_AUTO_DEPLOY, false),
      maxConcurrentJobs: parseIntBounded(
        process.env.SCRAPY_CLOUD_MAX_CONCURRENT_JOBS,
        1,
        1,
        5
      ),
      deferredToPhase13: !parseBool(process.env.ENABLE_SCRAPY_CLOUD, false),
    },
  });
}

export function getProviderCredentialStatus(provider: ProviderName): {
  configured: boolean;
  keyRotationRequired: boolean;
} {
  switch (provider) {
    case "gemini":
      return {
        configured: isConfiguredSecretValue(process.env.GEMINI_API_KEY),
        keyRotationRequired: false,
      };
    case "groq":
      return {
        configured: isConfiguredSecretValue(process.env.GROQ_API_KEY),
        keyRotationRequired: false,
      };
    case "tavily":
      return {
        configured: isConfiguredSecretValue(process.env.TAVILY_API_KEY),
        keyRotationRequired: false,
      };
    case "exa":
      return {
        configured: isConfiguredSecretValue(process.env.EXA_API_KEY),
        keyRotationRequired: false,
      };
    case "serper":
      return {
        configured: isConfiguredSecretValue(process.env.SERPER_API_KEY),
        keyRotationRequired: false,
      };
    case "firecrawl":
      return {
        configured: isConfiguredSecretValue(process.env.FIRECRAWL_API_KEY),
        keyRotationRequired: false,
      };
    case "scrapy_cloud": {
      const configured = isConfiguredSecretValue(process.env.SCRAPY_CLOUD_API_KEY);
      return {
        configured,
        // Require a freshly rotated key if empty or left unset for security
        keyRotationRequired: !configured,
      };
    }
    case "youtube":
      return {
        configured: isConfiguredSecretValue(process.env.YOUTUBE_API_KEY),
        keyRotationRequired: false,
      };
  }
}

export function getServerProviderSecret(provider: ProviderName): string | null {
  const map: Record<ProviderName, string | undefined> = {
    gemini: process.env.GEMINI_API_KEY,
    groq: process.env.GROQ_API_KEY,
    tavily: process.env.TAVILY_API_KEY,
    exa: process.env.EXA_API_KEY,
    serper: process.env.SERPER_API_KEY,
    firecrawl: process.env.FIRECRAWL_API_KEY,
    scrapy_cloud: process.env.SCRAPY_CLOUD_API_KEY,
    youtube: process.env.YOUTUBE_API_KEY,
  };
  const val = map[provider];
  return isConfiguredSecretValue(val) ? val!.trim() : null;
}
