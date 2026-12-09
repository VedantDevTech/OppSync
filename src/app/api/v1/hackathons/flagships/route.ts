import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createFlagshipCompetitionSchema } from "@/lib/validation/hackathons";
import { computeNextScheduledScanAt } from "@/services/discovery/source-manager.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const [{ data: flagships, error }, { data: editions }] = await Promise.all([
    auth.supabase
      .from("flagship_competitions")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false }),
    auth.supabase
      .from("competition_editions")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("edition_year", { ascending: false, nullsFirst: false }),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    data: { flagships: flagships ?? [], editions: editions ?? [] },
  });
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

  const parsed = createFlagshipCompetitionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data: flagship, error } = await auth.supabase
    .from("flagship_competitions")
    .upsert(
      {
        user_id: auth.user.id,
        competition_name: d.competitionName,
        organizer_name: d.organizerName,
        competition_kind: d.competitionKind,
        official_website: d.officialWebsite ?? null,
        known_official_sources: d.knownOfficialSources,
        typical_announcement_period: d.typicalAnnouncementPeriod ?? null,
        monitoring_instructions: d.monitoringInstructions ?? null,
        scan_frequency: d.scanFrequency,
        monitoring_enabled: d.monitoringEnabled,
        notifications_enabled: d.notificationsEnabled,
        next_scheduled_check_at: d.monitoringEnabled
          ? computeNextScheduledScanAt(d.scanFrequency)
          : null,
      },
      { onConflict: "user_id,competition_name" }
    )
    .select("*")
    .single();

  if (error || !flagship) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to follow flagship competition." },
      { status: 500 }
    );
  }

  if (d.initialEditionYear) {
    await auth.supabase.from("competition_editions").upsert(
      {
        user_id: auth.user.id,
        flagship_competition_id: flagship.id as string,
        competition_name: d.competitionName,
        organizer_name: d.organizerName,
        edition_year: d.initialEditionYear,
        edition_identifier: `${d.competitionName} ${d.initialEditionYear}`,
        official_announcement_url: d.officialWebsite ?? null,
        edition_status: d.initialEditionStatus,
        is_estimated_prediction: false,
      },
      { onConflict: "flagship_competition_id,edition_identifier" }
    );
  }

  return NextResponse.json({ data: flagship }, { status: 201 });
}
