import { GoogleGenAI } from "@google/genai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getCapabilitiesForModel } from "@/lib/ai/capabilities";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { assertGeminiConfigured } from "@/lib/ai/model-config";
import {
  markModelTemporarilyUnavailable,
  recordModelWindowUsage,
  runWithRequestDedupe,
  selectHybridModelRoute,
} from "@/lib/ai/quota-manager";
import { acquireAiConcurrencySlot } from "@/lib/ai/rate-limiter";
import { OPPSYNC_SECURITY_SYSTEM_PROMPT } from "@/lib/ai/security";
import {
  assertDailyAiBudgetAvailable,
  recordAiUsageLog,
} from "@/lib/ai/usage-tracker";
import type { AiModelTier, ModelCapabilities, SearchBudgetModule } from "@/types/ai";

export interface GeminiStructuredRequest<T> {
  supabase: SupabaseClient;
  userId: string;
  feature: string;
  contents:
    | string
    | Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
        | { fileData: { fileUri: string; mimeType: string } }
      >;
  schema: z.ZodType<T>;
  preferredTier?: AiModelTier;
  requiredCapabilities?: Array<keyof Omit<ModelCapabilities, "id" | "tier" | "quotas">>;
  useGoogleSearch?: boolean;
  useUrlContext?: boolean;
  temperature?: number;
  systemInstructionExtra?: string;
  searchModule?: SearchBudgetModule;
  dedupeKey?: string;
}

export interface GeminiStructuredResponse<T> {
  data: T;
  modelId: string;
  groundingQueries: string[];
  groundingUrls: string[];
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
  };
}

export interface GeminiGroundedSearchResponse {
  text: string;
  modelId: string;
  groundingQueries: string[];
  groundingUrls: string[];
  usage: {
    inputTokens: number | null;
    outputTokens: number | null;
    totalTokens: number | null;
  };
}

/**
 * Strips high-cardinality JSON Schema facets (`minLength`, `maxLength`, `pattern`,
 * `minimum`, `maximum`, `minItems`, `maxItems`, `$schema`, `additionalProperties`,
 * `default`) so Gemini's structured grammar compiler stays within state limits.
 * Full constraints are still strictly enforced afterwards by Zod `safeParse`.
 */
export function simplifyJsonSchemaForGemini(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => simplifyJsonSchemaForGemini(item));
  }
  if (!node || typeof node !== "object") {
    return node;
  }

  const record = node as Record<string, unknown>;
  const stripKeys = new Set([
    "$schema",
    "additionalProperties",
    "minLength",
    "maxLength",
    "pattern",
    "format",
    "minimum",
    "maximum",
    "minItems",
    "maxItems",
    "default",
  ]);

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (stripKeys.has(key)) continue;
    if (key === "properties" && value && typeof value === "object") {
      const nextProps: Record<string, unknown> = {};
      for (const [propKey, propSchema] of Object.entries(
        value as Record<string, unknown>
      )) {
        nextProps[propKey] = simplifyJsonSchemaForGemini(propSchema);
      }
      out.properties = nextProps;
    } else if (key === "anyOf" && Array.isArray(value)) {
      const nonNull = value.filter(
        (v) => !(v && typeof v === "object" && (v as { type?: string }).type === "null")
      );
      if (nonNull.length === 1 && value.length === 2) {
        const simplified = simplifyJsonSchemaForGemini(nonNull[0]) as Record<
          string,
          unknown
        >;
        return { ...simplified, nullable: true };
      }
      out.anyOf = value.map((v) => simplifyJsonSchemaForGemini(v));
    } else {
      out[key] = simplifyJsonSchemaForGemini(value);
    }
  }
  return out;
}

function parseJsonSafely(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Central, server-side Gemini structured execution gateway with hybrid
 * quota-aware routing (`gemini-3.5-flash-lite` primary -> `gemini-3.1-flash-lite`
 * secondary fallback -> reasoning/tier fallback), request deduplication,
 * exponential backoff, and transparent per-model usage logging.
 */
export async function generateStructuredWithGemini<T>(
  req: GeminiStructuredRequest<T>
): Promise<GeminiStructuredResponse<T>> {
  return runWithRequestDedupe(req.dedupeKey, async () => {
    const cfg = assertGeminiConfigured();
    const prefs = await assertDailyAiBudgetAvailable(req.supabase, req.userId);

    const candidateModels = await selectHybridModelRoute({
      supabase: req.supabase,
      userId: req.userId,
      prefs,
      preferredTier: req.preferredTier ?? "balanced",
      requiredCapabilities: req.requiredCapabilities ?? ["textInput", "structuredOutput"],
      useGoogleSearch: req.useGoogleSearch,
      searchModule: req.searchModule,
    });

    const releaseSlot = acquireAiConcurrencySlot(req.userId);
    const startMs = Date.now();
    let loggedModelId = candidateModels[0] ?? cfg.models.balanced;

    try {
      const ai = new GoogleGenAI({ apiKey: cfg.apiKey! });
      const rawJsonSchema = z.toJSONSchema(req.schema) as Record<string, unknown>;
      const jsonSchema = simplifyJsonSchemaForGemini(rawJsonSchema) as Record<
        string,
        unknown
      >;
      const systemInstruction = req.systemInstructionExtra
        ? `${OPPSYNC_SECURITY_SYSTEM_PROMPT}\n\n${req.systemInstructionExtra}`
        : OPPSYNC_SECURITY_SYSTEM_PROMPT;

      let lastSafeError: AiError | null = null;

      for (const activeModelId of candidateModels) {
        loggedModelId = activeModelId;
        const modelCaps = getCapabilitiesForModel(
          activeModelId,
          req.preferredTier ?? "balanced"
        );
        const tools: Array<Record<string, Record<string, never>>> = [];
        if (req.useGoogleSearch && modelCaps.googleSearch) {
          tools.push({ googleSearch: {} });
        }
        if (req.useUrlContext && modelCaps.urlContext) {
          tools.push({ urlContext: {} });
        }

        let useStructuredSchema = !req.useGoogleSearch;
        const maxAttempts = req.requiredCapabilities?.includes("videoInput") ? 1 : 2;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            const result = await withTimeout(
              ai.models.generateContent({
                model: activeModelId,
                contents: req.contents,
                config: {
                  systemInstruction,
                  temperature: req.temperature ?? 0.15,
                  responseMimeType: "application/json",
                  ...(useStructuredSchema ? { responseJsonSchema: jsonSchema } : {}),
                  ...(tools.length > 0 ? { tools } : {}),
                },
              }),
              cfg.requestTimeoutMs
            );

            const rawText = result.text ?? "";
            if (!rawText) {
              throw new AiError(
                "AI_INVALID_OUTPUT",
                "Gemini returned an empty response.",
                502,
                true
              );
            }

            const parsedJson = parseJsonSafely(rawText);
            const validated = req.schema.safeParse(parsedJson);
            if (!validated.success) {
              throw new AiError(
                "AI_INVALID_OUTPUT",
                "Gemini response did not conform to OppSync structured output schema.",
                502,
                true
              );
            }

            const gm = result.candidates?.[0]?.groundingMetadata as
              | {
                  webSearchQueries?: string[];
                  groundingChunks?: Array<{ web?: { uri?: string } }>;
                }
              | undefined;

            const groundingQueries = gm?.webSearchQueries ?? [];
            const groundingUrls = (gm?.groundingChunks ?? [])
              .map((c) => c.web?.uri)
              .filter((u): u is string => Boolean(u));

            const usageMeta = result.usageMetadata;
            const usage = {
              inputTokens: usageMeta?.promptTokenCount ?? null,
              outputTokens: usageMeta?.candidatesTokenCount ?? null,
              totalTokens: usageMeta?.totalTokenCount ?? null,
            };

            recordModelWindowUsage(activeModelId, usage.totalTokens ?? 800);

            await recordAiUsageLog(req.supabase, {
              userId: req.userId,
              feature: req.feature,
              modelId: activeModelId,
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              totalTokens: usage.totalTokens,
              latencyMs: Date.now() - startMs,
              usedGrounding: Boolean(req.useGoogleSearch),
              usedUrlContext: Boolean(req.useUrlContext && modelCaps.urlContext),
              usedMultimodal: Array.isArray(req.contents),
              status: "success",
              searchModule: req.searchModule ?? null,
            });

            return {
              data: validated.data,
              modelId: activeModelId,
              groundingQueries,
              groundingUrls,
              usage,
            };
          } catch (err) {
            const rawErrMsg = err instanceof Error ? err.message.toLowerCase() : "";
            const safeErr = toSafeAiError(err, {
              modelId: activeModelId,
              usedGrounding: Boolean(req.useGoogleSearch),
              usedUrlContext: Boolean(req.useUrlContext),
            });
            lastSafeError = safeErr;

            if (
              useStructuredSchema &&
              (rawErrMsg.includes("too many states") ||
                rawErrMsg.includes("invalid_argument") ||
                rawErrMsg.includes("schema"))
            ) {
              useStructuredSchema = false;
              continue;
            }

            if (
              safeErr.code === "AI_MODEL_UNAVAILABLE" ||
              safeErr.code === "SEARCH_GROUNDING_UNAVAILABLE" ||
              safeErr.code === "DAILY_MODEL_QUOTA_EXHAUSTED" ||
              safeErr.code === "AI_RATE_LIMITED" ||
              safeErr.code === "RPM_EXHAUSTED"
            ) {
              markModelTemporarilyUnavailable(
                activeModelId,
                safeErr.code === "AI_RATE_LIMITED" || safeErr.code === "RPM_EXHAUSTED"
                  ? 90_000
                  : 15 * 60_000
              );
              break; // Try next candidate model immediately
            }

            if (safeErr.code === "AI_UNCONFIGURED") {
              throw safeErr;
            }

            if (!safeErr.retryable || attempt === maxAttempts) {
              break; // Move to next fallback candidate
            }

            const backoffMs = 600 * 2 ** (attempt - 1);
            await new Promise((r) => setTimeout(r, backoffMs));
          }
        }
      }

      throw lastSafeError ?? new AiError("AI_PROVIDER_ERROR", "All configured Gemini candidates failed.", 502, true);
    } catch (err) {
      const safeErr = toSafeAiError(err, {
        modelId: loggedModelId,
        usedGrounding: Boolean(req.useGoogleSearch),
        usedUrlContext: Boolean(req.useUrlContext),
      });
      await recordAiUsageLog(req.supabase, {
        userId: req.userId,
        feature: req.feature,
        modelId: loggedModelId,
        latencyMs: Date.now() - startMs,
        usedGrounding: Boolean(req.useGoogleSearch),
        usedUrlContext: Boolean(req.useUrlContext),
        usedMultimodal: Array.isArray(req.contents),
        status:
          safeErr.code === "AI_RATE_LIMITED" || safeErr.code === "RPM_EXHAUSTED"
            ? "rate_limited"
            : "failed",
        errorCode: safeErr.code,
        searchModule: req.searchModule ?? null,
      });
      throw safeErr;
    } finally {
      releaseSlot();
    }
  });
}

/**
 * Stage 1 Grounded Discovery request (plain text + Google Search tool ONLY,
 * intentionally separated from JSON schema enforcement so grounding works
 * independently of `responseJsonSchema`).
 */
export async function generateSearchGroundedTextWithGemini(params: {
  supabase: SupabaseClient;
  userId: string;
  feature: string;
  prompt: string;
  searchModule: SearchBudgetModule;
}): Promise<GeminiGroundedSearchResponse> {
  const cfg = assertGeminiConfigured();
  const prefs = await assertDailyAiBudgetAvailable(params.supabase, params.userId);

  const candidateModels = await selectHybridModelRoute({
    supabase: params.supabase,
    userId: params.userId,
    prefs,
    preferredTier: "search",
    requiredCapabilities: ["textInput", "googleSearch"],
    useGoogleSearch: true,
    searchModule: params.searchModule,
  });

  const releaseSlot = acquireAiConcurrencySlot(params.userId);
  const startMs = Date.now();
  let loggedModelId = candidateModels[0] ?? cfg.models.search;

  try {
    const ai = new GoogleGenAI({ apiKey: cfg.apiKey! });
    let lastErr: AiError | null = null;

    for (const activeModelId of candidateModels) {
      loggedModelId = activeModelId;
      try {
        const result = await withTimeout(
          ai.models.generateContent({
            model: activeModelId,
            contents: params.prompt,
            config: {
              systemInstruction: OPPSYNC_SECURITY_SYSTEM_PROMPT,
              temperature: 0.1,
              tools: [{ googleSearch: {} }],
            },
          }),
          cfg.requestTimeoutMs
        );

        const gm = result.candidates?.[0]?.groundingMetadata as
          | {
              webSearchQueries?: string[];
              groundingChunks?: Array<{ web?: { uri?: string } }>;
            }
          | undefined;

        const groundingQueries = gm?.webSearchQueries ?? [];
        const groundingUrls = (gm?.groundingChunks ?? [])
          .map((c) => c.web?.uri)
          .filter((u): u is string => Boolean(u));

        const usageMeta = result.usageMetadata;
        const usage = {
          inputTokens: usageMeta?.promptTokenCount ?? null,
          outputTokens: usageMeta?.candidatesTokenCount ?? null,
          totalTokens: usageMeta?.totalTokenCount ?? null,
        };

        recordModelWindowUsage(activeModelId, usage.totalTokens ?? 600);

        await recordAiUsageLog(params.supabase, {
          userId: params.userId,
          feature: params.feature,
          modelId: activeModelId,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          totalTokens: usage.totalTokens,
          latencyMs: Date.now() - startMs,
          usedGrounding: true,
          usedUrlContext: false,
          usedMultimodal: false,
          status: "success",
          searchModule: params.searchModule,
        });

        return {
          text: result.text ?? "",
          modelId: activeModelId,
          groundingQueries,
          groundingUrls,
          usage,
        };
      } catch (err) {
        const safeErr = toSafeAiError(err, {
          modelId: activeModelId,
          usedGrounding: true,
        });
        lastErr = safeErr;
        if (
          safeErr.code === "AI_MODEL_UNAVAILABLE" ||
          safeErr.code === "SEARCH_GROUNDING_UNAVAILABLE" ||
          safeErr.code === "DAILY_MODEL_QUOTA_EXHAUSTED"
        ) {
          markModelTemporarilyUnavailable(activeModelId);
        }
      }
    }

    throw (
      lastErr ??
      new AiError(
        "SEARCH_GROUNDING_UNAVAILABLE",
        "No search-grounded model succeeded on the current tier.",
        429,
        false
      )
    );
  } catch (err) {
    const safeErr = toSafeAiError(err, {
      modelId: loggedModelId,
      usedGrounding: true,
    });
    await recordAiUsageLog(params.supabase, {
      userId: params.userId,
      feature: params.feature,
      modelId: loggedModelId,
      latencyMs: Date.now() - startMs,
      usedGrounding: true,
      usedUrlContext: false,
      usedMultimodal: false,
      status: "failed",
      errorCode: safeErr.code,
      searchModule: params.searchModule,
    });
    throw safeErr;
  } finally {
    releaseSlot();
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new AiError(
          "AI_TIMEOUT",
          `AI request exceeded ${Math.round(ms / 1000)}s timeout.`,
          504,
          true
        )
      );
    }, ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}
