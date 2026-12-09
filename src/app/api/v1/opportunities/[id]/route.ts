import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { updateOpportunitySchema } from "@/lib/validation/opportunities";
import {
  archiveOpportunity,
  deleteOpportunity,
  getOpportunityDetailBundle,
  restoreOpportunity,
  updateOpportunity,
} from "@/services/opportunity.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const bundle = await getOpportunityDetailBundle(
      auth.supabase,
      auth.user.id,
      id
    );
    if (!bundle) {
      return NextResponse.json(
        { error: "Opportunity not found." },
        { status: 404 }
      );
    }
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load details." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Support archive / restore lifecycle flags cleanly
  if ("_action" in body) {
    try {
      if (body._action === "archive") {
        await archiveOpportunity(auth.supabase, auth.user.id, id);
        return NextResponse.json({ ok: true });
      }
      if (body._action === "restore") {
        await restoreOpportunity(auth.supabase, auth.user.id, id);
        return NextResponse.json({ ok: true });
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Action failed." },
        { status: 500 }
      );
    }
  }

  const parsed = updateOpportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const updated = await updateOpportunity(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data
    );
    return NextResponse.json({ data: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update opportunity." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const permanent = searchParams.get("permanent") === "true";

  try {
    await deleteOpportunity(auth.supabase, auth.user.id, id, permanent);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete opportunity.";
    const status = msg.startsWith("NOT_FOUND:") ? 404 : 500;
    return NextResponse.json({ error: msg.replace(/^NOT_FOUND:\s*/, "") }, { status });
  }
}
