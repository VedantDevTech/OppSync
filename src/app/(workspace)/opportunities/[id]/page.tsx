import { notFound, redirect } from "next/navigation";
import { OpportunityDetailClient } from "@/components/opportunities/OpportunityDetailClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ensureUserCategories,
  listTags,
} from "@/services/category-tag.service";
import { getOpportunityDetailBundle } from "@/services/opportunity.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Opportunity Details",
};

export default async function OpportunityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, bundle } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const [detailBundle, categories, tags] = await Promise.all([
    getOpportunityDetailBundle(supabase, userId, id),
    ensureUserCategories(supabase, userId),
    listTags(supabase, userId),
  ]);

  if (!detailBundle) {
    notFound();
  }

  return (
    <OpportunityDetailClient
      initialBundle={detailBundle}
      categories={categories}
      tags={tags}
      userTimezone={bundle.profile?.timezone ?? "UTC"}
    />
  );
}
