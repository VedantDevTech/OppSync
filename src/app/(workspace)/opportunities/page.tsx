import { Suspense } from "react";
import { redirect } from "next/navigation";
import { OpportunityTrackerClient } from "@/components/opportunities/OpportunityTrackerClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ensureUserCategories,
  listCustomFieldDefinitions,
  listTags,
} from "@/services/category-tag.service";
import { getOrCreateDashboardPreferences } from "@/services/dashboard.service";
import {
  listOpportunities,
  type OpportunityFilterQuery,
} from "@/services/opportunity.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Opportunity Tracker",
};

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    category?: string;
    status?: string;
    priority?: string;
  }>;
}) {
  const params = await searchParams;
  const { userId, bundle } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const tz = bundle.profile?.timezone ?? "UTC";
  const [prefs, categories, tags, customFields] = await Promise.all([
    getOrCreateDashboardPreferences(supabase, userId),
    ensureUserCategories(supabase, userId),
    listTags(supabase, userId),
    listCustomFieldDefinitions(supabase, userId),
  ]);

  const listResult = await listOpportunities(
    supabase,
    userId,
    {
      q: params.q,
      tab: (params.tab as OpportunityFilterQuery["tab"]) ?? "all",
      categoryId: params.category,
      status: params.status,
      priority: params.priority,
      page: 1,
      pageSize: prefs.opportunity_table_prefs?.pageSize ?? 20,
    },
    tz
  );

  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-white" />}>
      <OpportunityTrackerClient
        initialItems={listResult.items}
        initialTotal={listResult.total}
        categories={categories}
        tags={tags}
        customFields={customFields}
        preferences={prefs}
        userTimezone={tz}
      />
    </Suspense>
  );
}
