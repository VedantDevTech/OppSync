import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateInAppNotificationSchema } from "@/lib/validation/productivity";
import { listInAppNotifications } from "@/services/reminder.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const bundle = await listInAppNotifications(auth.supabase, auth.user.id);
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateInAppNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { action, id, snoozeMinutes } = parsed.data;

  if (action === "mark_all_read") {
    await auth.supabase
      .from("in_app_notifications")
      .update({ is_read: true })
      .eq("user_id", auth.user.id)
      .eq("is_read", false);
  } else if (action === "mark_read" && id) {
    await auth.supabase
      .from("in_app_notifications")
      .update({ is_read: true })
      .eq("id", id)
      .eq("user_id", auth.user.id);
  } else if (action === "dismiss" && id) {
    await auth.supabase
      .from("in_app_notifications")
      .update({ is_dismissed: true, is_read: true })
      .eq("id", id)
      .eq("user_id", auth.user.id);
  } else if (action === "snooze" && id) {
    const until = new Date(
      Date.now() + (snoozeMinutes ?? 30) * 60_000
    ).toISOString();
    await auth.supabase
      .from("in_app_notifications")
      .update({ snoozed_until: until, is_read: true })
      .eq("id", id)
      .eq("user_id", auth.user.id);
  }

  const updated = await listInAppNotifications(auth.supabase, auth.user.id);
  return NextResponse.json({ data: updated });
}
