import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { socialResultActionSchema } from "@/lib/validation/social";
import { promoteSocialResultToOpportunity } from "@/services/social/social-discovery.service";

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

  const parsed = socialResultActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "save_to_tracker") {
      const saved = await promoteSocialResultToOpportunity(
        auth.supabase,
        auth.user.id,
        id,
        {
          alsoCreateCalendar: parsed.data.alsoCreateCalendar,
          alsoCreateReminders: parsed.data.alsoCreateReminders,
        }
      );
      return NextResponse.json({ data: saved });
    }

    if (parsed.data.action === "dismiss") {
      const { data, error } = await auth.supabase
        .from("discovery_results")
        .update({ is_dismissed: true, is_viewed: true })
        .eq("id", id)
        .eq("user_id", auth.user.id)
        .select("id")
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      if (!data) {
        return NextResponse.json({ error: "Social discovery result not found." }, { status: 404 });
      }
      return NextResponse.json({ data: { dismissed: true } });
    }

    const { data, error } = await auth.supabase
      .from("discovery_results")
      .update({ last_verified_at: new Date().toISOString(), is_viewed: true })
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .select("*")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Social discovery result not found." }, { status: 404 });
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
