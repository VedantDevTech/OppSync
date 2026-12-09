import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateEventPreferencesSchema } from "@/lib/validation/events";
import { generateEventDailyReport } from "@/services/events/event-intelligence.service";
import {
  getEventWorkspaceBundle,
  getOrCreateEventPreferences,
} from "@/services/events/event-workspace.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const bundle = await getEventWorkspaceBundle(auth.supabase, auth.user.id);
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load events." },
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

  const parsed = updateEventPreferencesSchema.safeParse(body);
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
  if (d.regionalCities !== undefined) patch.regional_cities = d.regionalCities;
  if (d.nationalCities !== undefined) patch.national_cities = d.nationalCities;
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
  if (d.maxRegistrationFee !== undefined) patch.max_registration_fee = d.maxRegistrationFee;
  if (d.includeNationalFlagshipOutsideRadius !== undefined) {
    patch.include_national_flagship_outside_radius = d.includeNationalFlagshipOutsideRadius;
  }
  if (d.preferredTopics !== undefined) patch.preferred_topics = d.preferredTopics;
  if (d.preferredFormats !== undefined) patch.preferred_formats = d.preferredFormats;
  if (d.experienceLevel !== undefined) patch.experience_level = d.experienceLevel;
  if (d.weekendOnly !== undefined) patch.weekend_only = d.weekendOnly;
  if (d.notifyMode !== undefined) patch.notify_mode = d.notifyMode;
  if (d.notifyNearby !== undefined) patch.notify_nearby = d.notifyNearby;
  if (d.notifyCorporate !== undefined) patch.notify_corporate = d.notifyCorporate;
  if (d.notifyFlagship !== undefined) patch.notify_flagship = d.notifyFlagship;
  if (d.notifyFreeWorkshops !== undefined) patch.notify_free_workshops = d.notifyFreeWorkshops;
  if (d.notifyCommunities !== undefined) patch.notify_communities = d.notifyCommunities;
  if (d.notifyScheduleChanges !== undefined) patch.notify_schedule_changes = d.notifyScheduleChanges;
  if (d.minRelevanceThreshold !== undefined) patch.min_relevance_threshold = d.minRelevanceThreshold;

  const { error } = await auth.supabase
    .from("event_preferences")
    .upsert(patch, { onConflict: "user_id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const prefs = await getOrCreateEventPreferences(auth.supabase, auth.user.id);
  return NextResponse.json({ data: prefs });
}

export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const report = await generateEventDailyReport(auth.supabase, auth.user.id);
    return NextResponse.json({ data: report }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate report." },
      { status: 500 }
    );
  }
}
