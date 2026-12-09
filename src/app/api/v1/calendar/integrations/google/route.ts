import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";

const googleSettingsSchema = z.object({
  syncEnabled: z.boolean().optional(),
  targetCalendarName: z.string().trim().max(120).optional(),
  syncDirection: z.enum(["one_way_push", "two_way"]).optional(),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const oauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );

  const { data } = await auth.supabase
    .from("calendar_integrations")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("provider", "google_calendar")
    .maybeSingle();

  return NextResponse.json({
    data: {
      oauthConfigured,
      integration: data ?? {
        provider: "google_calendar",
        status: "disconnected",
        sync_enabled: false,
        sync_direction: "one_way_push",
        target_calendar_name: "OppSync Schedule",
        last_sync_at: null,
        last_error: null,
      },
    },
  });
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

  const parsed = googleSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const oauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );

  if (parsed.data.syncEnabled && !oauthConfigured) {
    return NextResponse.json(
      {
        error:
          "Google OAuth credentials are not configured in this environment. Use .ics export/import or configure GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET.",
      },
      { status: 409 }
    );
  }

  const { data, error } = await auth.supabase
    .from("calendar_integrations")
    .upsert(
      {
        user_id: auth.user.id,
        provider: "google_calendar",
        status: oauthConfigured && parsed.data.syncEnabled ? "connected" : "disconnected",
        sync_enabled: Boolean(parsed.data.syncEnabled && oauthConfigured),
        sync_direction: parsed.data.syncDirection ?? "one_way_push",
        target_calendar_name: parsed.data.targetCalendarName ?? "OppSync Schedule",
      },
      { onConflict: "user_id,provider" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}
