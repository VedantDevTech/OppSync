import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { mergeOpportunitySchema } from "@/lib/validation/opportunities";
import { mergeOpportunities } from "@/services/opportunity.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = mergeOpportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid merge payload." }, { status: 400 });
  }

  try {
    const merged = await mergeOpportunities(
      auth.supabase,
      auth.user.id,
      parsed.data.targetId,
      parsed.data.sourceId
    );
    return NextResponse.json({ data: merged });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to merge opportunities." },
      { status: 400 }
    );
  }
}
