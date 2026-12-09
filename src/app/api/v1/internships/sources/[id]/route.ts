import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateCareerSourceSchema } from "@/lib/validation/internships";
import {
  computeNextScheduledScanAt,
  repairCareerSourceWithGemini,
  rollbackSourceVersion,
  runCareerSourceScan,
} from "@/services/discovery/source-manager.service";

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

  const parsed = updateCareerSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    if (d.action === "scan_now" || d.action === "test_scan") {
      const scanRes = await runCareerSourceScan(auth.supabase, auth.user.id, id, {
        isTestScan: d.action === "test_scan",
      });
      return NextResponse.json({ data: scanRes });
    }

    if (d.action === "repair") {
      const rep = await repairCareerSourceWithGemini(
        auth.supabase,
        auth.user.id,
        id
      );
      return NextResponse.json({ data: rep });
    }

    if (d.action === "rollback" && d.rollbackVersion) {
      await rollbackSourceVersion(
        auth.supabase,
        auth.user.id,
        id,
        d.rollbackVersion
      );
      return NextResponse.json({ data: { rolledBackTo: d.rollbackVersion } });
    }

    const patch: Record<string, unknown> = {};
    if (d.organizationName !== undefined)
      patch.organization_name = d.organizationName;
    if (d.customInstructions !== undefined)
      patch.custom_instructions = d.customInstructions;
    if (d.scanFrequency !== undefined) {
      patch.scan_frequency = d.scanFrequency;
      patch.next_scheduled_scan_at = computeNextScheduledScanAt(
        d.scanFrequency,
        d.customIntervalHours
      );
    }
    if (d.customIntervalHours !== undefined)
      patch.custom_interval_hours = d.customIntervalHours;
    if (d.preferredScanTime !== undefined)
      patch.preferred_scan_time = d.preferredScanTime;
    if (d.roleKeywords !== undefined) patch.role_keywords = d.roleKeywords;
    if (d.excludedKeywords !== undefined)
      patch.excluded_keywords = d.excludedKeywords;
    if (d.preferredLocations !== undefined)
      patch.preferred_locations = d.preferredLocations;
    if (d.action === "pause") {
      patch.status = "paused";
      patch.next_scheduled_scan_at = null;
    } else if (d.action === "resume") {
      patch.status = "active";
      patch.next_scheduled_scan_at = computeNextScheduledScanAt("daily");
    }

    const { data, error } = await auth.supabase
      .from("discovery_sources")
      .update(patch)
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Source operation failed." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  // Deleting a source preserves previously saved canonical opportunities!
  const { data, error } = await auth.supabase
    .from("discovery_sources")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Source not found." }, { status: 404 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
