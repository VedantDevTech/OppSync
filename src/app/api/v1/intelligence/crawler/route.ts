import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";
import { triggerOrSyncCrawlJob } from "@/services/intelligence/control-center.service";

const crawlerActionSchema = z.object({
  action: z.enum(["schedule", "sync"]),
  spiderName: z
    .enum(["career_spider", "hackathon_spider", "event_spider", "generic_source_spider"])
    .optional(),
  targetUrl: z.string().trim().url().max(1200).optional(),
  domainType: z.enum(["internship", "hackathon", "event"]).optional(),
  crawlJobId: z.string().uuid().optional(),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const [jobsRes, resultsRes] = await Promise.all([
    auth.supabase
      .from("crawl_jobs")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    auth.supabase
      .from("crawl_results")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("retrieved_at", { ascending: false })
      .limit(40),
  ]);

  if (jobsRes.error) {
    return NextResponse.json({ error: jobsRes.error.message }, { status: 500 });
  }
  return NextResponse.json({
    data: {
      jobs: jobsRes.data ?? [],
      results: resultsRes.data ?? [],
    },
  });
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

  const parsed = crawlerActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.targetUrl) {
      validatePublicHttpUrlSyntax(parsed.data.targetUrl);
    }
    const out = await triggerOrSyncCrawlJob({
      supabase: auth.supabase,
      userId: auth.user.id,
      ...parsed.data,
    });
    return NextResponse.json({ data: out }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to run Scrapy Cloud crawl operation.",
      },
      { status: 400 }
    );
  }
}
