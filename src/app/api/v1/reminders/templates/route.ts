import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createReminderTemplateSchema } from "@/lib/validation/productivity";
import { ensureReminderTemplatesInitialized } from "@/services/reminder.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const templates = await ensureReminderTemplatesInitialized(
    auth.supabase,
    auth.user.id
  );
  return NextResponse.json({ data: templates });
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

  const parsed = createReminderTemplateSchema.safeParse(body);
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
    .from("reminder_templates")
    .insert({
      user_id: auth.user.id,
      slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
      name: parsed.data.name,
      category: parsed.data.category,
      offsets_minutes: parsed.data.offsetsMinutes,
      is_system: false,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data }, { status: 201 });
}
