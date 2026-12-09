import { redirect } from "next/navigation";
import { ImportantOpportunitiesClient } from "@/components/important/ImportantOpportunitiesClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  ensureUserCategories,
  listCustomFieldDefinitions,
  listTags,
} from "@/services/category-tag.service";
import { getOrCreateDashboardPreferences } from "@/services/dashboard.service";
import { listOpportunities } from "@/services/opportunity.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Important Opportunities",
};

export default async function ImportantOpportunitiesPage() {
  const { userId, bundle } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const tz = bundle.profile?.timezone ?? "UTC";
  const [listResult, categories, tags, customFields, prefs] = await Promise.all([
    listOpportunities(
      supabase,
      userId,
      { tab: "important", page: 1, pageSize: 100 },
      tz
    ),
    ensureUserCategories(supabase, userId),
    listTags(supabase, userId),
    listCustomFieldDefinitions(supabase, userId),
    getOrCreateDashboardPreferences(supabase, userId),
  ]);

  return (
    <ImportantOpportunitiesClient
      initialItems={listResult.items}
      initialView={prefs.important_view_pref}
      categories={categories}
      tags={tags}
      customFields={customFields}
      userTimezone={tz}
    />
  );
}
