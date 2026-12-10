import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateYouTubeChannelSchema } from "@/lib/validation/social";
import { scanYouTubeChannelById } from "@/services/social/social-discovery.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateYouTubeChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "scan_now") {
      const scanRes = await scanYouTubeChannelById(auth.supabase, auth.user.id, id);
      return NextResponse.json({ data: scanRes });
    }

    const patch: Record<string, unknown> = {};
    if (parsed.data.action === "pause") patch.status = "paused";
    if (parsed.data.action === "resume") patch.status = "active";
    if (parsed.data.scanFrequency !== undefined)
      patch.scan_frequency = parsed.data.scanFrequency;
    if (parsed.data.priorityLevel !== undefined)
      patch.priority_level = parsed.data.priorityLevel;
    if (parsed.data.customKeywords !== undefined)
      patch.custom_keywords = parsed.data.customKeywords;
    if (parsed.data.preferVideoAi !== undefined)
      patch.prefer_video_ai = parsed.data.preferVideoAi;

    const { data, error } = await auth.supabase
      .from("youtube_channels")
      .update(patch)
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "YouTube channel not found." }, { status: 404 });
    }
    return NextResponse.json({ data });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { data, error } = await auth.supabase
    .from("youtube_channels")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "YouTube channel not found." }, { status: 404 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
