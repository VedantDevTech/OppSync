import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { youtubeSearchSchema } from "@/lib/validation/social";
import { searchYouTubeIntelligent } from "@/services/social/youtube.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = youtubeSearchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await searchYouTubeIntelligent({
      supabase: auth.supabase,
      userId: auth.user.id,
      query: parsed.data.query,
      type: parsed.data.type,
      maxResults: parsed.data.maxResults,
    });
    return NextResponse.json({ data: res });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
