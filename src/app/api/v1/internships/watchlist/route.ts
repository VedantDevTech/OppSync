import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createFollowedCompanySchema } from "@/lib/validation/internships";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("followed_organizations")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: data ?? [] });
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

  const parsed = createFollowedCompanySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data, error } = await auth.supabase
    .from("followed_organizations")
    .upsert(
      {
        user_id: auth.user.id,
        organization_name: d.organizationName,
        group_name: d.groupName,
        official_website: d.officialWebsite ?? null,
        career_website: d.careerWebsite ?? null,
        preferred_roles: d.preferredRoles,
        preferred_locations: d.preferredLocations,
        priority: d.priority,
        monitoring_enabled: d.monitoringEnabled,
        notifications_enabled: d.notificationsEnabled,
        notes: d.notes ?? null,
      },
      { onConflict: "user_id,organization_name" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing organization id." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("followed_organizations")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
