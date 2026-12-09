import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { DEFAULT_DASHBOARD_WIDGET_ORDER } from "@/lib/constants/opportunities";
import { dashboardPreferencesSchema } from "@/lib/validation/opportunities";
import { getDashboardBundle } from "@/services/dashboard.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const { data: profile } = await auth.supabase
      .from("user_profiles")
      .select("timezone")
      .eq("id", auth.user.id)
      .maybeSingle();

    const bundle = await getDashboardBundle(
      auth.supabase,
      auth.user.id,
      profile?.timezone ?? "UTC"
    );
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load dashboard." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && "reset" in body && body.reset === true) {
    const { data, error } = await auth.supabase
      .from("dashboard_preferences")
      .upsert(
        {
          user_id: auth.user.id,
          layout_density: "comfortable",
          widget_order: [...DEFAULT_DASHBOARD_WIDGET_ORDER],
          hidden_widgets: [],
          opportunity_table_prefs: { pageSize: 20, hiddenColumns: [] },
          important_view_pref: "card",
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ data });
  }

  const parsed = dashboardPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid dashboard preferences.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (parsed.data.layout_density !== undefined) {
    patch.layout_density = parsed.data.layout_density;
  }
  if (parsed.data.widget_order !== undefined) {
    patch.widget_order = parsed.data.widget_order;
  }
  if (parsed.data.hidden_widgets !== undefined) {
    patch.hidden_widgets = parsed.data.hidden_widgets;
  }
  if (parsed.data.opportunity_table_prefs !== undefined) {
    patch.opportunity_table_prefs = parsed.data.opportunity_table_prefs;
  }
  if (parsed.data.important_view_pref !== undefined) {
    patch.important_view_pref = parsed.data.important_view_pref;
  }
  if (parsed.data.saved_filter_presets !== undefined) {
    patch.saved_filter_presets = parsed.data.saved_filter_presets;
  }

  const { data, error } = await auth.supabase
    .from("dashboard_preferences")
    .upsert(patch, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}
