import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { participationActionSchema } from "@/lib/validation/hackathons";
import { applyHackathonParticipationAction } from "@/services/hackathons/hackathon-workspace.service";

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

  const parsed = participationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await applyHackathonParticipationAction(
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
          err instanceof Error ? err.message : "Failed to execute participation action.",
      },
      { status: 500 }
    );
  }
}
