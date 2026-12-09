import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateCalendarEventSchema } from "@/lib/validation/productivity";
import {
  CalendarServiceError,
  deleteCalendarEvent,
  updateCalendarEvent,
} from "@/services/calendar.service";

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

  const parsed = updateCalendarEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const updated = await updateCalendarEvent(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data
    );
    return NextResponse.json({ data: updated });
  } catch (err) {
    const status = err instanceof CalendarServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update event." },
      { status }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { searchParams } = new URL(request.url);
  const scope =
    searchParams.get("scope") === "single" ? "single" : "series";
  const occurrenceDate = searchParams.get("occurrenceDate");

  try {
    const res = await deleteCalendarEvent(auth.supabase, auth.user.id, id, {
      scope,
      occurrenceDate,
    });
    return NextResponse.json({ data: res });
  } catch (err) {
    const status = err instanceof CalendarServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete event." },
      { status }
    );
  }
}
