import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { reorderPinnedBookmarks } from "@/services/bookmark.service";

const reorderSchema = z.object({
  orderedOpportunityIds: z.array(z.string().uuid()).min(1).max(200),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reorder payload." }, { status: 400 });
  }

  try {
    await reorderPinnedBookmarks(
      auth.supabase,
      auth.user.id,
      parsed.data.orderedOpportunityIds
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reorder pins." },
      { status: 500 }
    );
  }
}
