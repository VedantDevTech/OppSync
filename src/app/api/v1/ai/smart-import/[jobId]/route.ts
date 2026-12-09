import { NextResponse } from "next/server";
import { z } from "zod";
import { AiError, toSafeAiError } from "@/lib/ai/errors";
import { requireApiUser } from "@/lib/auth/api-auth";
import {
  createAndProcessSmartImport,
  getSmartImportJob,
} from "@/services/ai/smart-import.service";
import type { SmartImportInputType } from "@/types/ai";

const patchJobSchema = z.object({
  action: z.enum(["cancel", "retry", "archive"]),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { jobId } = await context.params;

  const job = await getSmartImportJob(auth.supabase, auth.user.id, jobId);
  if (!job) {
    return NextResponse.json({ error: "Import job not found." }, { status: 404 });
  }
  return NextResponse.json({ data: job });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { jobId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = patchJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await getSmartImportJob(auth.supabase, auth.user.id, jobId);
  if (!existing) {
    return NextResponse.json({ error: "Import job not found." }, { status: 404 });
  }

  if (parsed.data.action === "cancel") {
    await auth.supabase
      .from("ai_import_jobs")
      .update({
        status: "cancelled",
        current_stage: "cancelled",
        completed_at: new Date().toISOString(),
      })
      .eq("id", jobId)
      .eq("user_id", auth.user.id);
    return NextResponse.json({
      data: await getSmartImportJob(auth.supabase, auth.user.id, jobId),
    });
  }

  if (parsed.data.action === "archive") {
    await auth.supabase
      .from("ai_import_jobs")
      .update({ status: "archived" })
      .eq("id", jobId)
      .eq("user_id", auth.user.id);
    return NextResponse.json({ data: { archived: true } });
  }

  // Retry failed or cancelled import using saved raw_payload
  const { data: fullRow } = await auth.supabase
    .from("ai_import_jobs")
    .select("input_type, source_url, raw_payload")
    .eq("id", jobId)
    .eq("user_id", auth.user.id)
    .single();

  const rawPayload = (fullRow?.raw_payload ?? {}) as {
    url?: string;
    urls?: string[];
    text?: string;
    fileName?: string;
    mimeType?: string;
  };

  try {
    const retried = await createAndProcessSmartImport(auth.supabase, auth.user.id, {
      inputType: (fullRow?.input_type as SmartImportInputType) ?? "url",
      url: rawPayload.url ?? existing.source_url ?? undefined,
      urls: rawPayload.urls,
      text: rawPayload.text,
      fileName: rawPayload.fileName,
      mimeType: rawPayload.mimeType,
    });
    return NextResponse.json({ data: retried });
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    return NextResponse.json(
      { error: safe.message, code: safe.code },
      { status: safe.status }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { jobId } = await context.params;

  const { error } = await auth.supabase
    .from("ai_import_jobs")
    .delete()
    .eq("id", jobId)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
