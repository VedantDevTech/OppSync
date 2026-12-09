import { NextResponse } from "next/server";
import { approveImportItemSchema } from "@/lib/ai/validation";
import { requireApiUser } from "@/lib/auth/api-auth";
import { approveAndSaveImportItem } from "@/services/ai/smart-import.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = approveImportItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await approveAndSaveImportItem(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save import item." },
      { status: 500 }
    );
  }
}
