import { afterEach, describe, expect, it } from "vitest";
import {
  getAllConfiguredModelCapabilities,
  getCapabilitiesForModel,
  selectModelWithCapability,
} from "@/lib/ai/capabilities";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import {
  assertGeminiConfigured,
  getGeminiRuntimeConfig,
  getModelQuotaSpec,
  sanitizeModelId,
  ZERO_FREE_TIER_QUOTA_MODELS,
} from "@/lib/ai/model-config";
import { simplifyJsonSchemaForGemini } from "@/lib/ai/gemini-client";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import {
  getModelMinuteUsage,
  isModelOnCooldown,
  markModelTemporarilyUnavailable,
  recordModelWindowUsage,
  resetQuotaManagerForTests,
  runWithRequestDedupe,
} from "@/lib/ai/quota-manager";
import { z } from "zod";
import {
  acquireAiConcurrencySlot,
  resetAiRateLimiterForTests,
} from "@/lib/ai/rate-limiter";

describe("Phase 5 Gemini Configuration, Capabilities & Rate Limiter", () => {
  const origKey = process.env.GEMINI_API_KEY;
  const origEnabled = process.env.AI_ENABLED;

  afterEach(() => {
    process.env.GEMINI_API_KEY = origKey;
    process.env.AI_ENABLED = origEnabled;
    resetAiRateLimiterForTests();
    resetQuotaManagerForTests();
  });

  it("sanitizes deprecated model IDs and resolves runtime config safely without exposing API keys", () => {
    expect(sanitizeModelId("gemini-1.5-pro", "gemini-3.8-flash")).toBe(
      "gemini-3.8-flash"
    );
    expect(sanitizeModelId("gemini-3.8-flash", "gemini-4-hydrogen")).toBe(
      "gemini-3.8-flash"
    );

    delete process.env.GEMINI_API_KEY;
    const cfg = getGeminiRuntimeConfig();
    expect(cfg.hasApiKey).toBe(false);
    expect(() => assertGeminiConfigured()).toThrowError(AiError);

    process.env.GEMINI_MODEL_PRIMARY = "gemini-2.5-flash";
    process.env.AI_MAX_DAILY_USER_REQUESTS = "100";
    const envFallbackCfg = getGeminiRuntimeConfig();
    expect(envFallbackCfg.models.balanced).toBe("gemini-2.5-flash");
    expect(envFallbackCfg.dailyRequestLimit).toBe(100);
    delete process.env.GEMINI_MODEL_PRIMARY;
    delete process.env.AI_MAX_DAILY_USER_REQUESTS;
  });

  it("tracks capability flags per model and picks a capable fallback model", () => {
    const liteCaps = getCapabilitiesForModel("gemini-3.5-flash-lite", "fast");
    expect(liteCaps.structuredOutput).toBe(true);
    expect(liteCaps.urlContext).toBe(false);

    const urlModel = selectModelWithCapability(
      ["urlContext", "structuredOutput"],
      "fast"
    );
    expect(urlModel.urlContext).toBe(true);
    expect(getAllConfiguredModelCapabilities().length).toBe(5);
  });

  it("enforces concurrent request slots cleanly and masks provider secrets in error messages", () => {
    const release1 = acquireAiConcurrencySlot("user-1");
    const release2 = acquireAiConcurrencySlot("user-1");
    const release3 = acquireAiConcurrencySlot("user-1");

    expect(() => acquireAiConcurrencySlot("user-1")).toThrowError(AiError);
    release1();
    release2();
    release3();

    const releaseAgain = acquireAiConcurrencySlot("user-1");
    releaseAgain();

    const safe = toSafeAiError(
      new Error("401 PERMISSION_DENIED API key invalid: AIzaSyTestFakeKey123")
    );
    expect(safe.code).toBe("AI_UNCONFIGURED");
    expect(safe.message).not.toContain("AIzaSyTestFakeKey123");
  });

  it("simplifies deeply nested Zod JSON schemas for Gemini grammar compatibility", () => {
    const raw = z.toJSONSchema(multiOpportunityExtractionSchema);
    const simplified = simplifyJsonSchemaForGemini(raw) as Record<
      string,
      unknown
    >;
    const serialized = JSON.stringify(simplified);
    expect(simplified.$schema).toBeUndefined();
    expect(simplified.additionalProperties).toBeUndefined();
    expect(serialized).not.toContain('"pattern"');
    expect(serialized).not.toContain('"maxLength"');
    expect(serialized).toContain('"opportunities"');
  });

  it("enforces free-tier model quota specs, zero-quota block, and specific error classification", () => {
    expect(ZERO_FREE_TIER_QUOTA_MODELS.has("gemini-4-neon")).toBe(true);
    expect(ZERO_FREE_TIER_QUOTA_MODELS.has("gemini-4-carbon")).toBe(true);
    expect(ZERO_FREE_TIER_QUOTA_MODELS.has("gemini-4-argon")).toBe(true);

    expect(getModelQuotaSpec("gemini-3.5-flash-lite")).toMatchObject({
      rpm: 15,
      tpm: 250000,
      rpd: 500,
    });
    expect(getModelQuotaSpec("gemini-4-hydrogen")).toMatchObject({
      rpm: 5,
      rpd: 20,
    });
    expect(getModelQuotaSpec("gemini-2.5-flash-lite")).toMatchObject({
      rpm: 10,
      rpd: 20,
    });

    expect(
      toSafeAiError(new Error("404 NOT_FOUND models/gemini-2.5-flash-lite is no longer available"))
        .code
    ).toBe("AI_MODEL_UNAVAILABLE");
    expect(
      toSafeAiError(new Error("429 RESOURCE_EXHAUSTED exceeded your current quota")).code
    ).toBe("DAILY_MODEL_QUOTA_EXHAUSTED");
    expect(
      toSafeAiError(new Error("503 UNAVAILABLE high demand")).code
    ).toBe("AI_TEMPORARY_UNAVAILABLE");
    expect(isQuotaExhaustionCode("DAILY_MODEL_QUOTA_EXHAUSTED")).toBe(true);
    expect(isQuotaExhaustionCode("INTERNAL_BUDGET_EXHAUSTED")).toBe(true);
    expect(isQuotaExhaustionCode("AI_PROVIDER_ERROR")).toBe(false);
  });

  it("tracks rolling RPM/TPM windows, model cooldowns, and request deduplication", async () => {
    recordModelWindowUsage("gemini-3.5-flash-lite", 1200);
    recordModelWindowUsage("gemini-3.5-flash-lite", 800);
    expect(getModelMinuteUsage("gemini-3.5-flash-lite")).toEqual({
      rpmUsed: 2,
      tpmUsed: 2000,
    });

    markModelTemporarilyUnavailable("gemini-3.8-flash", 60_000);
    expect(isModelOnCooldown("gemini-3.8-flash")).toBe(true);

    let executions = 0;
    const [a, b] = await Promise.all([
      runWithRequestDedupe("same-scan-key", async () => {
        executions += 1;
        await new Promise((r) => setTimeout(r, 10));
        return "ok";
      }),
      runWithRequestDedupe("same-scan-key", async () => {
        executions += 1;
        return "other";
      }),
    ]);
    expect(a).toBe("ok");
    expect(b).toBe("ok");
    expect(executions).toBe(1);
  });
});
