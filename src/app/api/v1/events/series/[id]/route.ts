import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateFlagshipActionSchema } from "@/lib/validation/hackathons";
import { checkFlagshipEventSeriesUpdates } from "@/services/events/event-discovery.service";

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

  const parsed = updateFlagshipActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  if (d.action === "check_now") {
    try {
      const res = await checkFlagshipEventSeriesUpdates(
        auth.supabase,
        auth.user.id,
        id
      );
      return NextResponse.json({ data: res });
    } catch (err) {
      const safe = err instanceof AiError ? err : toSafeAiError(err);
      return NextResponse.json(
        { error: safe.message, code: safe.code },
        { status: safe.status }
      );
    }
  }

  const patch: Record<string, unknown> = {};
  if (d.action === "pause") patch.monitoring_enabled = false;
  if (d.action === "resume") patch.monitoring_enabled = true;

  const { data, error } = await auth.supabase
    .from("flagship_competitions")
    .update(patch)
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .eq("series_domain", "event")
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { error } = await auth.supabase
    .from("flagship_competitions")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .eq("series_domain", "event");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: { deleted: true } });
}
