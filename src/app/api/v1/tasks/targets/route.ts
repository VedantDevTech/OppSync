import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  createDailyTargetSchema,
  updateDailyTargetSchema,
} from "@/lib/validation/productivity";
import { getTodayYmd } from "@/services/task.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? getTodayYmd();

  const { data, error } = await auth.supabase
    .from("daily_targets")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("target_date", date)
    .order("created_at", { ascending: true });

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

  const parsed = createDailyTargetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("daily_targets")
    .insert({
      user_id: auth.user.id,
      target_date: parsed.data.targetDate ?? getTodayYmd(),
      title: parsed.data.title,
      target_type: parsed.data.targetType,
      target_value: parsed.data.targetValue,
      completed_value: parsed.data.completedValue,
      unit_label: parsed.data.unitLabel,
      linked_task_id: parsed.data.linkedTaskId ?? null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateDailyTargetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existing } = await auth.supabase
    .from("daily_targets")
    .select("*")
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "Target not found." }, { status: 404 });
  }

  const nextCompleted =
    parsed.data.completedValue !== undefined
      ? parsed.data.completedValue
      : parsed.data.delta !== undefined
      ? Math.max(0, (existing.completed_value as number) + parsed.data.delta)
      : (existing.completed_value as number);

  const patch: Record<string, unknown> = {
    completed_value: nextCompleted,
  };
  if (parsed.data.targetValue !== undefined)
    patch.target_value = parsed.data.targetValue;
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;

  const { data, error } = await auth.supabase
    .from("daily_targets")
    .update(patch)
    .eq("id", parsed.data.id)
    .eq("user_id", auth.user.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data });
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing target id." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("daily_targets")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
