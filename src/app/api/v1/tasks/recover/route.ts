import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { recoverMissedTasksSchema } from "@/lib/validation/productivity";
import { recoverMissedTasks } from "@/services/task.service";

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = recoverMissedTasksSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const res = await recoverMissedTasks(
      auth.supabase,
      auth.user.id,
      parsed.data.taskIds,
      parsed.data.strategy
    );
    return NextResponse.json({ data: res });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to recover tasks." },
      { status: 500 }
    );
  }
}
