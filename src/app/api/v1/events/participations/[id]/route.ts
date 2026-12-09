import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { eventParticipationActionSchema } from "@/lib/validation/events";
import { applyEventParticipationAction } from "@/services/events/event-workspace.service";

export async function POST(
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

  const parsed = eventParticipationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await applyEventParticipationAction(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data as Record<string, unknown>
    );
    return NextResponse.json(res);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to apply event workspace action.",
      },
      { status: 500 }
    );
  }
}
