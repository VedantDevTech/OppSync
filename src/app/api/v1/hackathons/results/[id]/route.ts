import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { resultActionSchema } from "@/lib/validation/internships";
import { promoteHackathonResultToCanonicalOpportunity } from "@/services/hackathons/hackathon-workspace.service";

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

  const parsed = resultActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    if (d.action === "dismiss") {
      await auth.supabase
        .from("discovery_results")
        .update({ is_dismissed: true })
        .eq("id", id)
        .eq("user_id", auth.user.id);
      return NextResponse.json({ data: { dismissed: true } });
    }

    if (d.action === "feedback" && d.feedbackType) {
      await auth.supabase.from("discovery_feedback").insert({
        user_id: auth.user.id,
        result_id: id,
        feedback_type: d.feedbackType,
        note: d.feedbackNote ?? null,
      });
      return NextResponse.json({ data: { feedbackRecorded: true } });
    }

    const res = await promoteHackathonResultToCanonicalOpportunity(
      auth.supabase,
      auth.user.id,
      id,
      {
        important: d.action === "save_important",
        participationStatus:
          d.action === "track_application" ? "preparing" : "interested",
        syncCalendar:
          d.action === "schedule_calendar" || d.action === "track_application",
        createReminder:
          d.action === "create_reminder" || d.action === "track_application",
      }
    );

    return NextResponse.json({ data: res });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to apply hackathon action.",
      },
      { status: 500 }
    );
  }
}
