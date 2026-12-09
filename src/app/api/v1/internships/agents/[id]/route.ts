import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateDiscoveryAgentSchema } from "@/lib/validation/internships";
import { runAutonomousInternshipDiscovery } from "@/services/discovery/autonomous-discovery.service";
import type { DiscoveryAgentRecord } from "@/types/internships";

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

  const parsed = updateDiscoveryAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;

  if (d.action === "run_now") {
    try {
      const result = await runAutonomousInternshipDiscovery(
        auth.supabase,
        auth.user.id,
        { agentId: id }
      );
      return NextResponse.json({ data: result });
    } catch (err) {
      const safe = err instanceof AiError ? err : toSafeAiError(err);
      return NextResponse.json(
        { error: safe.message, code: safe.code },
        { status: safe.status }
      );
    }
  }

  if (d.action === "duplicate") {
    const { data: orig } = await auth.supabase
      .from("discovery_agents")
      .select("*")
      .eq("id", id)
      .eq("user_id", auth.user.id)
      .single();
    if (!orig) {
      return NextResponse.json({ error: "Agent not found." }, { status: 404 });
    }
    const o = orig as DiscoveryAgentRecord;
    const { data: copy } = await auth.supabase
      .from("discovery_agents")
      .insert({
        user_id: auth.user.id,
        domain_type: o.domain_type,
        name: `${o.name} (Copy)`,
        natural_language_prompt: o.natural_language_prompt,
        categories: o.categories,
        search_keywords: o.search_keywords,
        target_roles: o.target_roles,
        target_companies: o.target_companies,
        preferred_locations: o.preferred_locations,
        excluded_keywords: o.excluded_keywords,
        frequency: o.frequency,
        preferred_time: o.preferred_time,
        timezone: o.timezone,
        status: "draft",
      })
      .select("*")
      .single();
    return NextResponse.json({ data: copy });
  }

  const patch: Record<string, unknown> = {};
  if (d.name !== undefined) patch.name = d.name;
  if (d.naturalLanguagePrompt !== undefined)
    patch.natural_language_prompt = d.naturalLanguagePrompt;
  if (d.targetRoles !== undefined) patch.target_roles = d.targetRoles;
  if (d.targetCompanies !== undefined) patch.target_companies = d.targetCompanies;
  if (d.preferredLocations !== undefined)
    patch.preferred_locations = d.preferredLocations;
  if (d.excludedKeywords !== undefined)
    patch.excluded_keywords = d.excludedKeywords;
  if (d.frequency !== undefined) patch.frequency = d.frequency;
  if (d.action === "activate") {
    patch.status = "active";
    patch.next_run_at = new Date(Date.now() + 24 * 3600_000).toISOString();
  } else if (d.action === "pause") {
    patch.status = "paused";
    patch.next_run_at = null;
  }

  const { data, error } = await auth.supabase
    .from("discovery_agents")
    .update(patch)
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  const { error } = await auth.supabase
    .from("discovery_agents")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
