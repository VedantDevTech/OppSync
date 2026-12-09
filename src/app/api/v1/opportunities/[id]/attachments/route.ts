import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  deleteOpportunityAttachment,
  uploadOpportunityAttachment,
} from "@/services/attachment.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");
  const kind = (formData?.get("attachment_kind") as string | null) ?? "supporting_file";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required." }, { status: 400 });
  }

  try {
    const uploaded = await uploadOpportunityAttachment(
      auth.supabase,
      auth.user.id,
      id,
      file,
      kind
    );
    return NextResponse.json({ data: uploaded }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const attachmentId = searchParams.get("attachmentId");
  if (!attachmentId) {
    return NextResponse.json(
      { error: "attachmentId is required." },
      { status: 400 }
    );
  }

  try {
    await deleteOpportunityAttachment(auth.supabase, auth.user.id, attachmentId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Delete failed." },
      { status: 400 }
    );
  }
}
