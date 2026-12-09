import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  syncAllOpportunitiesToCalendar,
  syncOpportunityToCalendar,
} from "@/services/calendar.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let opportunityId: string | undefined;
  try {
    const body = (await request.json().catch(() => ({}))) as {
      opportunityId?: string;
    };
    opportunityId = body.opportunityId;
  } catch {
    opportunityId = undefined;
  }

  try {
    if (opportunityId) {
      const result = await syncOpportunityToCalendar(
        auth.supabase,
        auth.user.id,
        opportunityId
      );
      return NextResponse.json({ data: result });
    }
    const result = await syncAllOpportunitiesToCalendar(
      auth.supabase,
      auth.user.id
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sync calendar." },
      { status: 500 }
    );
  }
}
