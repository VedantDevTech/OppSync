import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateSearchPreferencesSchema } from "@/lib/validation/internships";
import {
  generateAndSaveInternshipDailyReport,
  getInternshipWorkspaceBundle,
  getOrCreateInternshipSearchPrefs,
} from "@/services/internships/internship.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const bundle = await getInternshipWorkspaceBundle(
      auth.supabase,
      auth.user.id
    );
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load internships.",
      },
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

  const parsed = updateSearchPreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const patch: Record<string, unknown> = { user_id: auth.user.id };
  if (d.preferredRoles !== undefined) patch.preferred_roles = d.preferredRoles;
  if (d.preferredLocations !== undefined)
    patch.preferred_locations = d.preferredLocations;
  if (d.preferredCities !== undefined) patch.preferred_cities = d.preferredCities;
  if (d.preferredCountries !== undefined)
    patch.preferred_countries = d.preferredCountries;
  if (d.allowRemote !== undefined) patch.allow_remote = d.allowRemote;
  if (d.allowHybrid !== undefined) patch.allow_hybrid = d.allowHybrid;
  if (d.allowOnsite !== undefined) patch.allow_onsite = d.allowOnsite;
  if (d.willingToRelocate !== undefined)
    patch.willing_to_relocate = d.willingToRelocate;
  if (d.workAuthorization !== undefined)
    patch.work_authorization = d.workAuthorization;
  if (d.paidOnly !== undefined) patch.paid_only = d.paidOnly;
  if (d.minStipendNumeric !== undefined)
    patch.min_stipend_numeric = d.minStipendNumeric;
  if (d.preferredDuration !== undefined)
    patch.preferred_duration = d.preferredDuration;
  if (d.availabilityStart !== undefined)
    patch.availability_start = d.availabilityStart;
  if (d.availabilityEnd !== undefined) patch.availability_end = d.availabilityEnd;
  if (d.fullTimeAvailable !== undefined)
    patch.full_time_available = d.fullTimeAvailable;
  if (d.partTimeAvailable !== undefined)
    patch.part_time_available = d.partTimeAvailable;
  if (d.notifyMode !== undefined) patch.notify_mode = d.notifyMode;
  if (d.notifyEligibleOnly !== undefined)
    patch.notify_eligible_only = d.notifyEligibleOnly;
  if (d.minRelevanceThreshold !== undefined)
    patch.min_relevance_threshold = d.minRelevanceThreshold;

  const { error } = await auth.supabase
    .from("internship_search_preferences")
    .upsert(patch, { onConflict: "user_id" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const prefs = await getOrCreateInternshipSearchPrefs(
    auth.supabase,
    auth.user.id
  );
  return NextResponse.json({ data: prefs });
}

export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const report = await generateAndSaveInternshipDailyReport(
      auth.supabase,
      auth.user.id
    );
    return NextResponse.json({ data: report }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to generate daily report.",
      },
      { status: 500 }
    );
  }
}
