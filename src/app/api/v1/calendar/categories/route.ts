import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  createCalendarCategorySchema,
  updateCalendarCategorySchema,
} from "@/lib/validation/productivity";
import { ensureCalendarInitialized } from "@/services/calendar.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { categories } = await ensureCalendarInitialized(
    auth.supabase,
    auth.user.id
  );
  return NextResponse.json({ data: categories });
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

  const parsed = createCalendarCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const slug = parsed.data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  const { data, error } = await auth.supabase
    .from("calendar_categories")
    .insert({
      user_id: auth.user.id,
      slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
      name: parsed.data.name,
      color: parsed.data.color,
      icon: parsed.data.icon,
      sort_order: 100,
      is_visible: true,
      is_system: false,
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

  const parsed = updateCalendarCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.isVisible !== undefined)
    patch.is_visible = parsed.data.isVisible;
  if (parsed.data.color !== undefined) patch.color = parsed.data.color;
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;

  const { data, error } = await auth.supabase
    .from("calendar_categories")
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
