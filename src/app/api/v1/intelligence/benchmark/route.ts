import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { runControlledSearchBenchmark } from "@/services/intelligence/control-center.service";

const benchmarkSchema = z.object({
  category: z.string().trim().min(2).max(100),
  query: z.string().trim().min(4).max(260),
  providers: z
    .array(z.enum(["tavily", "exa", "serper"]))
    .min(1)
    .max(3)
    .optional(),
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

  const parsed = benchmarkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const out = await runControlledSearchBenchmark({
      supabase: auth.supabase,
      userId: auth.user.id,
      category: parsed.data.category,
      query: parsed.data.query,
      providers: parsed.data.providers,
    });
    return NextResponse.json({ data: out }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run benchmark.",
      },
      { status: 500 }
    );
  }
}
