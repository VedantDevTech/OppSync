import { NextResponse } from "next/server";
import {
  getAllConfiguredModelCapabilities,
  getCatalogAvailableModels,
} from "@/lib/ai/capabilities";
import {
  getGeminiRuntimeConfig,
  ZERO_FREE_TIER_QUOTA_MODELS,
} from "@/lib/ai/model-config";
import {
  getAiUsageSummary,
  getOrCreateAiUserPreferences,
} from "@/lib/ai/usage-tracker";
import { aiPreferencesUpdateSchema } from "@/lib/ai/validation";
import { requireApiUser } from "@/lib/auth/api-auth";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const runtime = getGeminiRuntimeConfig();
  const [preferences, usage] = await Promise.all([
    getOrCreateAiUserPreferences(auth.supabase, auth.user.id),
    getAiUsageSummary(auth.supabase, auth.user.id),
  ]);

  return NextResponse.json({
    data: {
      configured: runtime.hasApiKey,
      aiEnabled: runtime.enabled && preferences.ai_enabled,
      configuredModels: runtime.models,
      models: getAllConfiguredModelCapabilities(),
      availableModels: getCatalogAvailableModels(),
      preferences,
      usage,
    },
  });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = aiPreferencesUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  for (const chosen of [
    d.primaryModelId,
    d.secondaryModelId,
    d.reasoningModelId,
    d.searchModelId,
  ]) {
    if (chosen && ZERO_FREE_TIER_QUOTA_MODELS.has(chosen)) {
      return NextResponse.json(
        {
          error: `Model ${chosen} has zero free-tier quota and is blocked under current configuration.`,
        },
        { status: 400 }
      );
    }
  }

  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (d.aiEnabled !== undefined) patch.ai_enabled = d.aiEnabled;
  if (d.importMode !== undefined) patch.import_mode = d.importMode;
  if (d.autoOrganize !== undefined) patch.auto_organize = d.autoOrganize;
  if (d.autoCalendar !== undefined) patch.auto_calendar = d.autoCalendar;
  if (d.autoReminders !== undefined) patch.auto_reminders = d.autoReminders;
  if (d.autoBookmark !== undefined) patch.auto_bookmark = d.autoBookmark;
  if (d.dailyRequestLimit !== undefined)
    patch.daily_request_limit = d.dailyRequestLimit;
  if (d.batchSizeLimit !== undefined) patch.batch_size_limit = d.batchSizeLimit;
  if (d.preferredModelTier !== undefined)
    patch.preferred_model_tier = d.preferredModelTier;
  if (d.primaryModelId !== undefined)
    patch.primary_model_id = d.primaryModelId || null;
  if (d.secondaryModelId !== undefined)
    patch.secondary_model_id = d.secondaryModelId || null;
  if (d.reasoningModelId !== undefined)
    patch.reasoning_model_id = d.reasoningModelId || null;
  if (d.searchModelId !== undefined)
    patch.search_model_id = d.searchModelId || null;
  if (d.searchDailyBudget !== undefined)
    patch.search_daily_budget = d.searchDailyBudget;

  const { data, error } = await auth.supabase
    .from("ai_user_preferences")
    .upsert(patch, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}
