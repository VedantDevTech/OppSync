import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { focusSessionActionSchema } from "@/lib/validation/productivity";
import {
  handleFocusSessionAction,
  TaskServiceError,
} from "@/services/task.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = focusSessionActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const session = await handleFocusSessionAction(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: session });
  } catch (err) {
    const status = err instanceof TaskServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Focus timer error." },
      { status }
    );
  }
}
