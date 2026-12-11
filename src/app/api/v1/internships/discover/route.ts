import { NextResponse } from "next/server";
import { z } from "zod";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { runAutonomousInternshipDiscovery } from "@/services/discovery/autonomous-discovery.service";

const discoverSchema = z.object({
  agentId: z.string().uuid().optional().nullable(),
  customFocus: z.string().trim().max(300).optional(),
  mode: z.enum(["my_sources", "autonomous", "all"]).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => ({}))) as unknown;
  const parsed = discoverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await runAutonomousInternshipDiscovery(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
