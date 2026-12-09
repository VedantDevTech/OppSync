import { afterEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError } from "@/lib/ai/errors";
import {
  checkSearchModuleBudget,
  markModelTemporarilyUnavailable,
  recordModelWindowUsage,
  resetQuotaManagerForTests,
  selectHybridModelRoute,
} from "@/lib/ai/quota-manager";
import type { AiUserPreferencesRecord } from "@/types/ai";

function makeFakeSupabase(usageRows: Array<Record<string, unknown>>) {
  let eqFilters: Array<[string, unknown]> = [];
  const exec = () => {
    const filtered = usageRows.filter((row) =>
      eqFilters.every(([k, v]) => (k === "user_id" ? true : row[k] === v))
    );
    eqFilters = [];
    return { data: filtered, error: null };
  };
  const query = {
    select: () => query,
    eq: (k: string, v: unknown) => {
      eqFilters.push([k, v]);
      return query;
    },
    gte: () => query,
    limit: async () => exec(),
    then: (resolve: (val: { data: unknown[]; error: null }) => void) =>
      resolve(exec()),
  };
  return {
    from: () => query,
  } as unknown as SupabaseClient;
}

const basePrefs: AiUserPreferencesRecord = {
  user_id: "user-1",
  ai_enabled: true,
  import_mode: "review_everything",
  auto_organize: true,
  auto_calendar: false,
  auto_reminders: false,
  auto_bookmark: false,
  daily_request_limit: 50,
  batch_size_limit: 10,
  preferred_model_tier: "balanced",
  primary_model_id: "gemini-3.5-flash-lite",
  secondary_model_id: "gemini-3.1-flash-lite",
  reasoning_model_id: "gemini-4-hydrogen",
  search_model_id: "gemini-2.5-flash-lite",
  search_daily_budget: 20,
};

describe("Hybrid Free-Tier Model Router & Quota Manager", () => {
  afterEach(() => {
    resetQuotaManagerForTests();
  });

  it("enforces module allocations and protects reserved manual search budget", async () => {
    // 18 grounding requests already used today -> only 2 reserved remain out of 20
    const rows = Array.from({ length: 18 }, (_, i) => ({
      search_module: i < 5 ? "internship" : i < 8 ? "hackathon" : "event",
      used_grounding: true,
      feature: "test",
    }));
    const supabase = makeFakeSupabase(rows);

    const internshipRes = await checkSearchModuleBudget({
      supabase,
      userId: "user-1",
      module: "internship",
      prefs: basePrefs,
    });
    expect(internshipRes.allowed).toBe(false);
    expect(internshipRes.reason).toContain("reserved");

    const manualRes = await checkSearchModuleBudget({
      supabase,
      userId: "user-1",
      module: "manual",
      prefs: basePrefs,
    });
    expect(manualRes.allowed).toBe(true);
  });

  it("fails over from primary to secondary when primary RPM limit is reached", async () => {
    const supabase = makeFakeSupabase([]);
    for (let i = 0; i < 15; i += 1) {
      recordModelWindowUsage("gemini-3.5-flash-lite", 500);
    }

    const candidates = await selectHybridModelRoute({
      supabase,
      userId: "user-1",
      prefs: basePrefs,
      preferredTier: "balanced",
      requiredCapabilities: ["textInput", "structuredOutput"],
    });

    expect(candidates[0]).toBe("gemini-3.1-flash-lite");
    expect(candidates).not.toContain("gemini-3.5-flash-lite");
  });

  it("fails over reasoning requests when gemini-4-hydrogen hits 20 RPD or cooldown", async () => {
    const rows = Array.from({ length: 20 }, () => ({
      model_id: "gemini-4-hydrogen",
      used_grounding: false,
      total_tokens: 400,
      status: "success",
    }));
    const supabase = makeFakeSupabase(rows);
    markModelTemporarilyUnavailable("gemini-3.8-flash", 60_000);

    const candidates = await selectHybridModelRoute({
      supabase,
      userId: "user-1",
      prefs: basePrefs,
      preferredTier: "reasoning",
      requiredCapabilities: ["textInput", "structuredOutput"],
    });

    expect(candidates).toEqual(["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  });

  it("caps search grounding model by 20 RPD model limit even if grounding RPD is higher, and blocks zero-quota models", async () => {
    // 20 non-grounding requests already consumed gemini-2.5-flash-lite & gemini-2.5-flash daily model cap
    const rows = [
      ...Array.from({ length: 20 }, () => ({
        model_id: "gemini-2.5-flash-lite",
        used_grounding: false,
        total_tokens: 300,
        status: "success",
      })),
      ...Array.from({ length: 20 }, () => ({
        model_id: "gemini-2.5-flash",
        used_grounding: false,
        total_tokens: 300,
        status: "success",
      })),
    ];
    const supabase = makeFakeSupabase(rows);

    await expect(
      selectHybridModelRoute({
        supabase,
        userId: "user-1",
        prefs: { ...basePrefs, search_daily_budget: 25 },
        preferredTier: "search",
        requiredCapabilities: ["textInput", "googleSearch"],
        useGoogleSearch: true,
        searchModule: "manual",
      })
    ).rejects.toMatchObject({ code: "SEARCH_GROUNDING_UNAVAILABLE" } satisfies Partial<AiError>);

    const filteredCandidates = await selectHybridModelRoute({
      supabase: makeFakeSupabase([]),
      userId: "user-1",
      prefs: {
        ...basePrefs,
        primary_model_id: "gemini-4-neon",
      },
      preferredTier: "balanced",
      requiredCapabilities: ["textInput", "structuredOutput"],
    });
    expect(filteredCandidates).not.toContain("gemini-4-neon");
    expect(filteredCandidates[0]).toBe("gemini-3.1-flash-lite");
  });
});
