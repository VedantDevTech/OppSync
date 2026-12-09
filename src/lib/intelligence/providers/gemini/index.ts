import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { getAllConfiguredModelCapabilities } from "@/lib/ai/capabilities";
import { AiError } from "@/lib/ai/errors";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { getGeminiRuntimeConfig } from "@/lib/ai/model-config";
import { getProviderCredentialStatus } from "@/lib/intelligence/configuration/env-config";
import type { NormalizedProviderResponse, OperationType } from "@/lib/intelligence/types";
import type { AiModelTier, ModelCapabilities } from "@/types/ai";

export function listGeminiCapabilities(): string[] {
  return getAllConfiguredModelCapabilities().map((m) => m.id);
}

export async function invokeGeminiStructured<T>(params: {
  supabase: SupabaseClient;
  userId: string;
  feature: string;
  operation: OperationType;
  prompt: string;
  schema: z.ZodType<T>;
  preferredTier?: AiModelTier;
  requiredCapabilities?: Array<keyof Omit<ModelCapabilities, "id" | "tier" | "quotas">>;
  inlineMedia?: { data: string; mimeType: string } | null;
}): Promise<NormalizedProviderResponse<T>> {
  const started = Date.now();
  const cred = getProviderCredentialStatus("gemini");

  if (!cred.configured) {
    return {
      provider: "gemini",
      modelId: null,
      operation: params.operation,
      queryOrSource: params.feature,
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
        isEstimated: false,
      },
      errorCode: "API_KEY_MISSING",
      errorMessage: "GEMINI_API_KEY is not configured.",
      httpStatus: 503,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const contents = params.inlineMedia
      ? [{ text: params.prompt }, { inlineData: params.inlineMedia }]
      : params.prompt;

    const res = await generateStructuredWithGemini({
      supabase: params.supabase,
      userId: params.userId,
      feature: params.feature,
      contents,
      schema: params.schema,
      preferredTier: params.preferredTier ?? "balanced",
      requiredCapabilities:
        params.requiredCapabilities ??
        (params.inlineMedia
          ? ["textInput", "imageInput", "structuredOutput"]
          : ["textInput", "structuredOutput"]),
    });

    return {
      provider: "gemini",
      modelId: res.modelId,
      operation: params.operation,
      queryOrSource: params.feature,
      status: "success",
      data: res.data,
      sourceUrls: res.groundingUrls,
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: res.usage.inputTokens,
        outputTokens: res.usage.outputTokens,
        totalTokens: res.usage.totalTokens,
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
    const aiErr = err instanceof AiError ? err : null;
    const mappedCode =
      aiErr?.code === "AI_UNCONFIGURED"
        ? "API_KEY_INVALID"
        : aiErr?.code === "AI_MODEL_UNAVAILABLE"
        ? "MODEL_UNAVAILABLE"
        : aiErr?.code === "RPM_EXHAUSTED" || aiErr?.code === "TPM_EXHAUSTED"
        ? "RATE_LIMIT_EXCEEDED"
        : aiErr?.code === "DAILY_MODEL_QUOTA_EXHAUSTED" ||
          aiErr?.code === "INTERNAL_BUDGET_EXHAUSTED"
        ? "DAILY_QUOTA_EXHAUSTED"
        : aiErr?.code === "AI_TIMEOUT"
        ? "REQUEST_TIMEOUT"
        : "PROVIDER_UNAVAILABLE";

    return {
      provider: "gemini",
      modelId: getGeminiRuntimeConfig().models.balanced,
      operation: params.operation,
      queryOrSource: params.feature,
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
        isEstimated: false,
      },
      errorCode: mappedCode,
      errorMessage: aiErr?.message ?? (err instanceof Error ? err.message : "Gemini request failed."),
      httpStatus: aiErr?.status ?? 502,
      retryable: aiErr?.retryable ?? false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }
}
