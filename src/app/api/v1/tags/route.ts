import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { tagCreateSchema } from "@/lib/validation/opportunities";
import {
  createTag,
  deleteTag,
  listTags,
  updateTag,
} from "@/services/category-tag.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const tags = await listTags(auth.supabase, auth.user.id);
    return NextResponse.json({ data: tags });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load tags." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = tagCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid tag." }, { status: 400 });
  }

  try {
    const created = await createTag(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create tag." },
      { status: 500 }
    );
  }
}

const patchSchema = tagCreateSchema.partial().extend({ id: z.string().uuid() });

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid tag update." }, { status: 400 });
  }

  try {
    const updated = await updateTag(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ data: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update tag." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Tag id is required." }, { status: 400 });
  }

  try {
    await deleteTag(auth.supabase, auth.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete tag." },
      { status: 500 }
    );
  }
}
