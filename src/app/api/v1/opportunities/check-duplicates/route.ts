import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { findPotentialDuplicates } from "@/services/opportunity.service";

const checkSchema = z.object({
  title: z.string().trim().optional().nullable(),
  organization: z.string().trim().optional().nullable(),
  edition: z.string().trim().optional().nullable(),
  application_url: z.string().trim().optional().nullable(),
  source_url: z.string().trim().optional().nullable(),
  external_listing_id: z.string().trim().optional().nullable(),
  excludeId: z.string().uuid().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = checkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input." }, { status: 400 });
  }

  const matches = await findPotentialDuplicates(
    auth.supabase,
    auth.user.id,
    parsed.data
  );
  return NextResponse.json({ data: matches });
}
