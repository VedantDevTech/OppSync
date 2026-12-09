import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  bulkCreateSourcesSchema,
  createCareerSourceSchema,
} from "@/lib/validation/internships";
import { createDynamicCareerSource } from "@/services/discovery/source-manager.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("discovery_sources")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("domain_type", "hackathon")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: data ?? [] });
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

  if (
    body &&
    typeof body === "object" &&
    Array.isArray((body as { urls?: unknown }).urls)
  ) {
    const bulkParsed = bulkCreateSourcesSchema.safeParse(body);
    if (!bulkParsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: bulkParsed.error.flatten() },
        { status: 400 }
      );
    }

    const created: unknown[] = [];
    const errors: Array<{ url: string; error: string }> = [];
    for (const url of bulkParsed.data.urls) {
      try {
        const res = await createDynamicCareerSource(auth.supabase, auth.user.id, {
          domainType: "hackathon",
          url,
          customInstructions: bulkParsed.data.customInstructions,
          scanFrequency: bulkParsed.data.scanFrequency,
          timezone: bulkParsed.data.timezone,
          runTestScan: true,
          activateImmediately: true,
        });
        created.push(res.source);
      } catch (err) {
        const safe = err instanceof AiError ? err : toSafeAiError(err);
        errors.push({ url, error: safe.message });
      }
    }
    return NextResponse.json(
      { data: { created, errors } },
      { status: created.length > 0 ? 201 : 400 }
    );
  }

  const parsed = createCareerSourceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await createDynamicCareerSource(auth.supabase, auth.user.id, {
      ...parsed.data,
      domainType: "hackathon",
    });
    return NextResponse.json({ data: res }, { status: 201 });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
