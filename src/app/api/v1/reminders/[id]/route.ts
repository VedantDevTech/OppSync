import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateReminderSchema } from "@/lib/validation/productivity";
import {
  ReminderServiceError,
  updateReminder,
} from "@/services/reminder.service";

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

  const parsed = updateReminderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const updated = await updateReminder(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data
    );
    return NextResponse.json({ data: updated });
  } catch (err) {
    const status = err instanceof ReminderServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update reminder." },
      { status }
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
    .from("reminders")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
