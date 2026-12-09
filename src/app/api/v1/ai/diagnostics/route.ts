import { NextResponse } from "next/server";
import { z } from "zod";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import {
  generateSearchGroundedTextWithGemini,
  generateStructuredWithGemini,
} from "@/lib/ai/gemini-client";
import { requireApiUser } from "@/lib/auth/api-auth";

const diagSchema = z.object({
  action: z.enum(["test_model", "test_grounding"]),
});

const pingSchema = z.object({
  ok: z.boolean(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = diagSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const started = Date.now();

  try {
    if (parsed.data.action === "test_model") {
      const res = await generateStructuredWithGemini({
        supabase: auth.supabase,
        userId: auth.user.id,
        feature: "ai_diagnostics_ping",
        contents: 'Return JSON {"ok":true}',
        schema: pingSchema,
        preferredTier: "balanced",
      });
      return NextResponse.json({
        data: {
          ok: true,
          action: "test_model",
          modelId: res.modelId,
          latencyMs: Date.now() - started,
          tokens: res.usage.totalTokens,
        },
      });
    }

    const res = await generateSearchGroundedTextWithGemini({
      supabase: auth.supabase,
      userId: auth.user.id,
      feature: "ai_diagnostics_grounding",
      prompt: "Find the official Google Summer of Code homepage URL.",
      searchModule: "diagnostic",
    });

    return NextResponse.json({
      data: {
        ok: true,
        action: "test_grounding",
        modelId: res.modelId,
        latencyMs: Date.now() - started,
        tokens: res.usage.totalTokens,
        citationsCount: res.groundingUrls.length,
        groundingUrls: res.groundingUrls.slice(0, 5),
      },
    });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      {
        data: {
          ok: false,
          action: parsed.data.action,
          latencyMs: Date.now() - started,
          errorCode: safe.code,
          errorMessage: safe.message,
        },
      },
      { status: 200 }
    );
  }
}
