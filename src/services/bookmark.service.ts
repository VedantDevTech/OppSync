import type { SupabaseClient } from "@supabase/supabase-js";
import type { OpportunityBookmark } from "@/types/opportunities";

export async function upsertBookmark(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string,
  input: {
    is_pinned?: boolean;
    pin_order?: number;
    importance_reason?: string | null;
  }
): Promise<OpportunityBookmark> {
  const { data: existing } = await supabase
    .from("opportunity_bookmarks")
    .select("*")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId)
    .maybeSingle();

  let nextPinOrder = input.pin_order ?? existing?.pin_order ?? 0;
  if (input.is_pinned && !existing?.is_pinned && input.pin_order === undefined) {
    const { data: maxRow } = await supabase
      .from("opportunity_bookmarks")
      .select("pin_order")
      .eq("user_id", userId)
      .eq("is_pinned", true)
      .order("pin_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    nextPinOrder = (maxRow?.pin_order ?? 0) + 1;
  }

  const { data, error } = await supabase
    .from("opportunity_bookmarks")
    .upsert(
      {
        user_id: userId,
        opportunity_id: opportunityId,
        is_pinned: input.is_pinned ?? existing?.is_pinned ?? false,
        pin_order: nextPinOrder,
        importance_reason:
          input.importance_reason !== undefined
            ? input.importance_reason
            : existing?.importance_reason ?? null,
      },
      { onConflict: "user_id,opportunity_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to update bookmark.");
  }

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: existing ? "bookmark_updated" : "opportunity_bookmarked",
    summary: existing
      ? input.is_pinned !== undefined
        ? input.is_pinned
          ? "Pinned important opportunity"
          : "Unpinned opportunity"
        : "Updated importance reason"
      : "Bookmarked as Important Opportunity",
  });

  return data as OpportunityBookmark;
}

export async function removeBookmark(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<void> {
  const { error } = await supabase
    .from("opportunity_bookmarks")
    .delete()
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId);

  if (error) throw new Error(error.message);

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: "bookmark_removed",
    summary: "Removed from Important Opportunities",
  });
}

export async function reorderPinnedBookmarks(
  supabase: SupabaseClient,
  userId: string,
  orderedOpportunityIds: string[]
): Promise<void> {
  for (let idx = 0; idx < orderedOpportunityIds.length; idx++) {
    const oppId = orderedOpportunityIds[idx]!;
    await supabase
      .from("opportunity_bookmarks")
      .update({ pin_order: idx + 1, is_pinned: true })
      .eq("user_id", userId)
      .eq("opportunity_id", oppId);
  }
}
