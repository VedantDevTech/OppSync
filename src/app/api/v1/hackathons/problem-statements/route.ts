import { NextResponse } from "next/server";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { problemStatementActionSchema } from "@/lib/validation/hackathons";
import {
  analyzeProblemStatementWithGemini,
  extractProblemStatementsFromInput,
  generateHackathonIdeationWithGemini,
} from "@/services/hackathons/hackathon-intelligence.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("hackathon_problem_statements")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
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

  const parsed = problemStatementActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  try {
    if (d.action === "import_text" || d.action === "import_url") {
      if (!d.officialDescription) {
        return NextResponse.json(
          { error: "Provide problem statement text or extracted description." },
          { status: 400 }
        );
      }
      const created = await extractProblemStatementsFromInput(
        auth.supabase,
        auth.user.id,
        {
          opportunityId: d.opportunityId,
          discoveryResultId: d.discoveryResultId,
          psCode: d.psCode,
          title: d.title,
          domain: d.domain,
          officialDescription: d.officialDescription,
          sourceUrl: d.sourceUrl,
        }
      );
      return NextResponse.json({ data: created }, { status: 201 });
    }

    if (d.action === "analyze") {
      if (!d.problemStatementId) {
        return NextResponse.json({ error: "Missing problemStatementId." }, { status: 400 });
      }
      const analyzed = await analyzeProblemStatementWithGemini(
        auth.supabase,
        auth.user.id,
        d.problemStatementId
      );
      return NextResponse.json({ data: analyzed });
    }

    if (d.action === "ideate") {
      if (!d.problemStatementId) {
        return NextResponse.json({ error: "Missing problemStatementId." }, { status: 400 });
      }
      const idea = await generateHackathonIdeationWithGemini(
        auth.supabase,
        auth.user.id,
        {
          problemStatementId: d.problemStatementId,
          participationId: d.participationId,
        }
      );
      return NextResponse.json({ data: idea }, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
