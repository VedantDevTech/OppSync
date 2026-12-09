import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { quickSaveSchema } from "@/lib/validation/opportunities";
import {
  DuplicateOpportunityError,
  quickSaveOpportunity,
} from "@/services/opportunity.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = quickSaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const created = await quickSaveOpportunity(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateOpportunityError) {
      return NextResponse.json(
        { error: err.message, duplicates: err.matches },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to quick save URL." },
      { status: 500 }
    );
  }
}
