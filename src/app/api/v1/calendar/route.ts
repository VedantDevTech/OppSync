import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  calendarPreferencesSchema,
  createCalendarEventSchema,
} from "@/lib/validation/productivity";
import {
  CalendarServiceError,
  createCalendarEvent,
  listCalendarBundle,
} from "@/services/calendar.service";
import { createReminder } from "@/services/reminder.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  try {
    const bundle = await listCalendarBundle(auth.supabase, auth.user.id, {
      rangeStart: searchParams.get("start") ?? undefined,
      rangeEnd: searchParams.get("end") ?? undefined,
      categoryId: searchParams.get("categoryId") ?? undefined,
      eventKind: searchParams.get("eventKind") ?? undefined,
      priority: searchParams.get("priority") ?? undefined,
      search: searchParams.get("q") ?? undefined,
      respectCategoryVisibility:
        searchParams.get("showHidden") === "true" ? false : true,
    });
    return NextResponse.json({ data: bundle });
  } catch (err) {
    const status = err instanceof CalendarServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load calendar." },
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

  const parsed = createCalendarEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const event = await createCalendarEvent(
      auth.supabase,
      auth.user.id,
      parsed.data
    );

    if (parsed.data.reminderOffsets && parsed.data.reminderOffsets.length > 0) {
      await createReminder(auth.supabase, auth.user.id, {
        entityType: "calendar_event",
        entityId: event.id,
        title: event.title,
        description: event.description,
        category: "Calendar Events",
        priority: event.priority,
        targetPrecision:
          event.date_precision === "datetime" ? "datetime" : "date",
        targetDate: event.start_date,
        targetAt: event.start_at,
        timezone: event.timezone,
        offsetsMinutes: parsed.data.reminderOffsets,
      });
    }

    return NextResponse.json({ data: event }, { status: 201 });
  } catch (err) {
    const status = err instanceof CalendarServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create event." },
      { status }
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

  const parsed = calendarPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.defaultView !== undefined)
    patch.default_view = parsed.data.defaultView;
  if (parsed.data.timezone !== undefined) patch.timezone = parsed.data.timezone;
  if (parsed.data.autoSyncOpportunities !== undefined)
    patch.auto_sync_opportunities = parsed.data.autoSyncOpportunities;
  if (parsed.data.sidebarCollapsed !== undefined)
    patch.sidebar_collapsed = parsed.data.sidebarCollapsed;
  if (parsed.data.weekStartsOn !== undefined)
    patch.week_starts_on = parsed.data.weekStartsOn;

  const { data, error } = await auth.supabase
    .from("calendar_preferences")
    .upsert({ user_id: auth.user.id, ...patch }, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}
