import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createReminderSchema } from "@/lib/validation/productivity";
import {
  createReminder,
  listRemindersBundle,
  ReminderServiceError,
} from "@/services/reminder.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  try {
    const bundle = await listRemindersBundle(auth.supabase, auth.user.id, {
      status: searchParams.get("status") ?? undefined,
      priority: searchParams.get("priority") ?? undefined,
      category: searchParams.get("category") ?? undefined,
      entityType: searchParams.get("entityType") ?? undefined,
      search: searchParams.get("q") ?? undefined,
    });
    return NextResponse.json({ data: bundle });
  } catch (err) {
    const status = err instanceof ReminderServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load reminders." },
      { status }
    );
  }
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

  const parsed = createReminderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const created = await createReminder(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    const status = err instanceof ReminderServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create reminder." },
      { status }
    );
  }
}
