import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { addYouTubeChannelSchema } from "@/lib/validation/social";
import { addYouTubeChannelWatchlist } from "@/services/social/social-discovery.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("youtube_channels")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("priority_level", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = addYouTubeChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await addYouTubeChannelWatchlist(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: result }, { status: 201 });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
