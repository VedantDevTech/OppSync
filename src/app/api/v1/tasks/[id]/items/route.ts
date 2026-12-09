import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { taskItemActionSchema } from "@/lib/validation/productivity";
import { mutateTaskItem, TaskServiceError } from "@/services/task.service";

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

  const parsed = taskItemActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const result = await mutateTaskItem(
      auth.supabase,
      auth.user.id,
      id,
      parsed.data
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    const status = err instanceof TaskServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update task item." },
      { status }
    );
  }
}
