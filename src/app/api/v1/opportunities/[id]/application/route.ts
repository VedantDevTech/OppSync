import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { applicationUpdateSchema } from "@/lib/validation/opportunities";
import { upsertApplicationRecord } from "@/services/application.service";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = applicationUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const record = await upsertApplicationRecord(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data
    );
    return NextResponse.json({ data: record });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save application." },
      { status: 500 }
    );
  }
}
