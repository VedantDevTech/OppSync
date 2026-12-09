import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { smartImportRequestSchema } from "@/lib/ai/validation";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  createAndProcessSmartImport,
  listSmartImportJobs,
} from "@/services/ai/smart-import.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const jobs = await listSmartImportJobs(auth.supabase, auth.user.id);
    return NextResponse.json({ data: jobs });
  } catch (err) {
    const safe = toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = smartImportRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const job = await createAndProcessSmartImport(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: job }, { status: 201 });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
