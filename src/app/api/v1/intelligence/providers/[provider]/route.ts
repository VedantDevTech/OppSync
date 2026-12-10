import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { getMultiApiRuntimeConfig } from "@/lib/intelligence/configuration/env-config";

const providerEnum = z.enum([
  "gemini",
  "groq",
  "tavily",
  "exa",
  "serper",
  "firecrawl",
  "youtube",
  "scrapy_cloud",
]);

const patchSchema = z.object({
  isEnabled: z.boolean().optional(),
  priorityOrder: z.number().int().min(1).max(50).optional(),
  dailyLimitOverride: z.number().int().min(1).max(10000).nullable().optional(),
  monthlyLimitOverride: z.number().min(0).max(100000).nullable().optional(),
  preferredModelId: z.string().trim().max(120).nullable().optional(),
  fallbackProvider: providerEnum.nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { provider } = await context.params;
  const provParsed = providerEnum.safeParse(provider);
  if (!provParsed.success) {
    return NextResponse.json({ error: "Unsupported provider." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (
    provParsed.data === "scrapy_cloud" &&
    !getMultiApiRuntimeConfig().enabledProviders.scrapy_cloud &&
    d.isEnabled === true
  ) {
    return NextResponse.json(
      {
        error:
          "Zyte Scrapy Cloud routing is temporarily deferred until Phase 13 (ENABLE_SCRAPY_CLOUD=false).",
      },
      { status: 409 }
    );
  }
  const patch: Record<string, unknown> = {
    user_id: auth.user.id,
    provider_name: provParsed.data,
  };
  if (d.isEnabled !== undefined) patch.is_enabled = d.isEnabled;
  if (d.priorityOrder !== undefined) patch.priority_order = d.priorityOrder;
  if (d.dailyLimitOverride !== undefined)
    patch.daily_limit_override = d.dailyLimitOverride;
  if (d.monthlyLimitOverride !== undefined)
    patch.monthly_limit_override = d.monthlyLimitOverride;
  if (d.preferredModelId !== undefined)
    patch.preferred_model_id = d.preferredModelId;
  if (d.fallbackProvider !== undefined)
    patch.fallback_provider = d.fallbackProvider;

  const { data, error } = await auth.supabase
    .from("provider_configurations")
    .upsert(patch, { onConflict: "user_id,provider_name" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}
