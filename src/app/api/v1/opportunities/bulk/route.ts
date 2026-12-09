import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { bulkOpportunitySchema } from "@/lib/validation/opportunities";
import { bulkExecuteOpportunities } from "@/services/opportunity.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = bulkOpportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid bulk action payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await bulkExecuteOpportunities(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bulk operation failed." },
      { status: 500 }
    );
  }
}
