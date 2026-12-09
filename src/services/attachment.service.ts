import type { SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";
import type { OpportunityAttachmentRecord } from "@/types/opportunities";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
]);

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function listAttachmentsWithSignedUrls(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<OpportunityAttachmentRecord[]> {
  const { data, error } = await supabase
    .from("opportunity_attachments")
    .select("*")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const records = (data ?? []) as OpportunityAttachmentRecord[];
  const hydrated = await Promise.all(
    records.map(async (item) => {
      const { data: signed } = await supabase.storage
        .from(item.storage_bucket)
        .createSignedUrl(item.storage_path, 300);
      return {
        ...item,
        signed_url: signed?.signedUrl ?? null,
      };
    })
  );

  return hydrated;
}

export async function uploadOpportunityAttachment(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string,
  file: File,
  attachmentKind = "supporting_file"
): Promise<OpportunityAttachmentRecord> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error(
      "Unsupported file type. Allowed: PDF, PNG, JPEG, WebP, or plain text."
    );
  }
  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    throw new Error("File size must be between 1 byte and 10 MB.");
  }

  // Verify opportunity ownership before upload
  const { data: opp } = await supabase
    .from("opportunities")
    .select("id")
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!opp) {
    throw new Error("Opportunity not found.");
  }

  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
  const storagePath = `${userId}/${opportunityId}/${crypto.randomUUID()}.${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadErr } = await supabase.storage
    .from("opportunity-attachments")
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadErr) {
    throw new Error(`Storage upload failed: ${uploadErr.message}`);
  }

  const { data: inserted, error: dbErr } = await supabase
    .from("opportunity_attachments")
    .insert({
      user_id: userId,
      opportunity_id: opportunityId,
      storage_bucket: "opportunity-attachments",
      storage_path: storagePath,
      file_name: file.name.slice(0, 180),
      mime_type: file.type,
      size_bytes: file.size,
      attachment_kind: attachmentKind,
    })
    .select("*")
    .single();

  if (dbErr || !inserted) {
    await supabase.storage.from("opportunity-attachments").remove([storagePath]);
    throw new Error(dbErr?.message || "Failed to save attachment metadata.");
  }

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: "attachment_added",
    summary: `Attached file "${file.name.slice(0, 80)}"`,
  });

  const { data: signed } = await supabase.storage
    .from("opportunity-attachments")
    .createSignedUrl(storagePath, 300);

  return {
    ...(inserted as OpportunityAttachmentRecord),
    signed_url: signed?.signedUrl ?? null,
  };
}

export async function deleteOpportunityAttachment(
  supabase: SupabaseClient,
  userId: string,
  attachmentId: string
): Promise<void> {
  const { data: existing } = await supabase
    .from("opportunity_attachments")
    .select("*")
    .eq("id", attachmentId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!existing) {
    throw new Error("Attachment not found.");
  }

  await supabase.storage
    .from(existing.storage_bucket)
    .remove([existing.storage_path]);

  const { error } = await supabase
    .from("opportunity_attachments")
    .delete()
    .eq("id", attachmentId)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: existing.opportunity_id,
    action_type: "attachment_deleted",
    summary: `Deleted attachment "${existing.file_name}"`,
  });
}
