import { NextResponse } from "next/server";
import { z } from "zod";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import { askOpportunityAssistant } from "@/services/ai/assistant.service";

const questionSchema = z.object({
  question: z.string().trim().min(2, "Enter a question.").max(1000),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = questionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const answer = await askOpportunityAssistant({
      supabase: auth.supabase,
      userId: auth.user.id,
      opportunityId: id,
      question: parsed.data.question,
    });
    return NextResponse.json({ data: answer });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}
