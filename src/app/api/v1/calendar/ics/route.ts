import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { importIcsSchema } from "@/lib/validation/productivity";
import {
  exportCalendarAsIcs,
  importIcsToCalendar,
} from "@/services/calendar.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const ics = await exportCalendarAsIcs(auth.supabase, auth.user.id);
    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="oppsync-calendar.ics"',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export ICS." },
      { status: 500 }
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

  const parsed = importIcsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await importIcsToCalendar(
      auth.supabase,
      auth.user.id,
      parsed.data.icsContent,
      parsed.data.categoryId
    );
    return NextResponse.json({ data: res }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import ICS." },
      { status: 500 }
    );
  }
}
