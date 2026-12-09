import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApplicationRecord } from "@/types/opportunities";

export async function upsertApplicationRecord(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string,
  input: {
    application_date?: string | null;
    status?: string;
    reference_number?: string | null;
    resume_version?: string | null;
    application_notes?: string | null;
    assessment_info?: string | null;
    interview_info?: string | null;
    result_text?: string | null;
    follow_up_date?: string | null;
    timeline_entry?: { date: string; event: string; note?: string };
  }
): Promise<ApplicationRecord> {
  const { data: existing } = await supabase
    .from("applications")
    .select("*")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  const existingTimeline = Array.isArray(existing?.timeline)
    ? (existing.timeline as Array<{ date: string; event: string; note?: string }>)
    : [];

  const nextTimeline = input.timeline_entry
    ? [...existingTimeline, input.timeline_entry]
    : existingTimeline;

  const { data, error } = await supabase
    .from("applications")
    .upsert(
      {
        user_id: userId,
        opportunity_id: opportunityId,
        application_date:
          input.application_date !== undefined
            ? input.application_date
            : existing?.application_date ?? null,
        status: input.status ?? existing?.status ?? "preparing",
        reference_number:
          input.reference_number !== undefined
            ? input.reference_number
            : existing?.reference_number ?? null,
        resume_version:
          input.resume_version !== undefined
            ? input.resume_version
            : existing?.resume_version ?? null,
        application_notes:
          input.application_notes !== undefined
            ? input.application_notes
            : existing?.application_notes ?? null,
        assessment_info:
          input.assessment_info !== undefined
            ? input.assessment_info
            : existing?.assessment_info ?? null,
        interview_info:
          input.interview_info !== undefined
            ? input.interview_info
            : existing?.interview_info ?? null,
        result_text:
          input.result_text !== undefined
            ? input.result_text
            : existing?.result_text ?? null,
        follow_up_date:
          input.follow_up_date !== undefined
            ? input.follow_up_date
            : existing?.follow_up_date ?? null,
        timeline: nextTimeline,
      },
      { onConflict: "user_id,opportunity_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to save application tracking.");
  }

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: "application_updated",
    summary: input.timeline_entry
      ? `Application timeline: ${input.timeline_entry.event}`
      : "Updated application tracking details",
  });

  return data as ApplicationRecord;
}
