import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { runProviderDiagnosticCheck } from "@/services/intelligence/control-center.service";

const diagSchema = z.object({
  provider: z.enum([
    "gemini",
    "groq",
    "tavily",
    "exa",
    "serper",
    "firecrawl",
    "youtube",
    "scrapy_cloud",
  ]),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = diagSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const res = await runProviderDiagnosticCheck(
    auth.supabase,
    auth.user.id,
    parsed.data.provider
  );
  return NextResponse.json({ data: res });
}
