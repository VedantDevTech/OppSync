import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateHackathonPreferencesSchema } from "@/lib/validation/hackathons";
import { generateHackathonDailyReport } from "@/services/hackathons/hackathon-intelligence.service";
import {
  getHackathonWorkspaceBundle,
  getOrCreateHackathonPreferences,
} from "@/services/hackathons/hackathon-workspace.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const bundle = await getHackathonWorkspaceBundle(auth.supabase, auth.user.id);
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load hackathons." },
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

  const parsed = updateHackathonPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (d.currentCity !== undefined) patch.current_city = d.currentCity;
  if (d.preferredCities !== undefined) patch.preferred_cities = d.preferredCities;
  if (d.preferredStates !== undefined) patch.preferred_states = d.preferredStates;
  if (d.preferredCountries !== undefined) patch.preferred_countries = d.preferredCountries;
  if (d.maxTravelDistanceKm !== undefined) patch.max_travel_distance_km = d.maxTravelDistanceKm;
  if (d.willingToTravel !== undefined) patch.willing_to_travel = d.willingToTravel;
  if (d.travelBudget !== undefined) patch.travel_budget = d.travelBudget;
  if (d.accommodationRequired !== undefined) patch.accommodation_required = d.accommodationRequired;
  if (d.allowOnline !== undefined) patch.allow_online = d.allowOnline;
  if (d.allowOffline !== undefined) patch.allow_offline = d.allowOffline;
  if (d.allowHybrid !== undefined) patch.allow_hybrid = d.allowHybrid;
  if (d.freeOnly !== undefined) patch.free_only = d.freeOnly;
  if (d.includeNationalFlagshipOutsideRadius !== undefined) {
    patch.include_national_flagship_outside_radius = d.includeNationalFlagshipOutsideRadius;
  }
  if (d.preferredThemes !== undefined) patch.preferred_themes = d.preferredThemes;
  if (d.preferredDomains !== undefined) patch.preferred_domains = d.preferredDomains;
  if (d.minTeamSize !== undefined) patch.min_team_size = d.minTeamSize;
  if (d.maxTeamSize !== undefined) patch.max_team_size = d.maxTeamSize;
  if (d.notifyMode !== undefined) patch.notify_mode = d.notifyMode;
  if (d.notifyFlagship !== undefined) patch.notify_flagship = d.notifyFlagship;
  if (d.notifyNearby !== undefined) patch.notify_nearby = d.notifyNearby;
  if (d.notifyCorporate !== undefined) patch.notify_corporate = d.notifyCorporate;
  if (d.notifyUniversity !== undefined) patch.notify_university = d.notifyUniversity;
  if (d.notifyEligibleOnly !== undefined) patch.notify_eligible_only = d.notifyEligibleOnly;
  if (d.notifyDeadlineExtensions !== undefined) {
    patch.notify_deadline_extensions = d.notifyDeadlineExtensions;
  }
  if (d.minRelevanceThreshold !== undefined) patch.min_relevance_threshold = d.minRelevanceThreshold;

  const { error } = await auth.supabase
    .from("hackathon_preferences")
    .upsert(patch, { onConflict: "user_id" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const prefs = await getOrCreateHackathonPreferences(auth.supabase, auth.user.id);
  return NextResponse.json({ data: prefs });
}

export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const report = await generateHackathonDailyReport(auth.supabase, auth.user.id);
    return NextResponse.json({ data: report }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate report." },
      { status: 500 }
    );
  }
}
