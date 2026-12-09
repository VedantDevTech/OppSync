import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { noteSchema } from "@/lib/validation/opportunities";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("opportunity_notes")
    .insert({
      user_id: auth.user.id,
      opportunity_id: id,
      title: parsed.data.title ?? null,
      content: parsed.data.content,
      note_category: parsed.data.note_category,
      is_private: true,
    })
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Failed to save note." },
      { status: 500 }
    );
  }

  await auth.supabase.from("opportunity_activity").insert({
    user_id: auth.user.id,
    opportunity_id: id,
    action_type: "note_added",
    summary: "Added private personal note",
  });

  return NextResponse.json({ data }, { status: 201 });
}

const patchNoteSchema = noteSchema.partial().extend({
  noteId: z.string().uuid(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchNoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid note update." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.content !== undefined) patch.content = parsed.data.content;
  if (parsed.data.note_category !== undefined) {
    patch.note_category = parsed.data.note_category;
  }

  const { data, error } = await auth.supabase
    .from("opportunity_notes")
    .update(patch)
    .eq("id", parsed.data.noteId)
    .eq("opportunity_id", id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Failed to update note." },
      { status: 500 }
    );
  }
  return NextResponse.json({ data });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const noteId = searchParams.get("noteId");
  if (!noteId) {
    return NextResponse.json({ error: "noteId is required." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("opportunity_notes")
    .delete()
    .eq("id", noteId)
    .eq("opportunity_id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
