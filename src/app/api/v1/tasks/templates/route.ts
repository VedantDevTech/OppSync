import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  createTask,
  ensureTasksInitialized,
  getTodayYmd,
} from "@/services/task.service";

const applyTemplateSchema = z.object({
  templateId: z.string().uuid(),
  opportunityId: z.string().uuid().optional().nullable(),
  titleOverride: z.string().trim().min(2).max(200).optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  isMyDay: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { templates } = await ensureTasksInitialized(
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

  const parsed = applyTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { templates } = await ensureTasksInitialized(
    auth.supabase,
    auth.user.id
  );
  const template = templates.find((t) => t.id === parsed.data.templateId);
  if (!template) {
    return NextResponse.json({ error: "Template not found." }, { status: 404 });
  }

  const task = await createTask(auth.supabase, auth.user.id, {
    opportunityId: parsed.data.opportunityId ?? null,
    title: parsed.data.titleOverride ?? template.name.replace(/ Template$/i, ""),
    description: template.description,
    priority: template.default_priority,
    estimatedMinutes: template.estimated_minutes,
    dueDate: parsed.data.dueDate ?? getTodayYmd(),
    isMyDay: parsed.data.isMyDay ?? true,
    checklists: template.checklist_items,
  });

  return NextResponse.json({ data: task }, { status: 201 });
}
