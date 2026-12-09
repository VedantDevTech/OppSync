import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createTaskSchema } from "@/lib/validation/productivity";
import {
  createTask,
  listTasksBundle,
  TaskServiceError,
} from "@/services/task.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  try {
    const bundle = await listTasksBundle(auth.supabase, auth.user.id, {
      includeArchived: searchParams.get("includeArchived") === "true",
      opportunityId: searchParams.get("opportunityId") ?? undefined,
      categoryId: searchParams.get("categoryId") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      priority: searchParams.get("priority") ?? undefined,
      search: searchParams.get("q") ?? undefined,
    });
    return NextResponse.json({ data: bundle });
  } catch (err) {
    const status = err instanceof TaskServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load tasks." },
      { status }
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

  const parsed = createTaskSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const created = await createTask(auth.supabase, auth.user.id, parsed.data);
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    const status = err instanceof TaskServiceError ? err.status : 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create task." },
      { status }
    );
  }
}
