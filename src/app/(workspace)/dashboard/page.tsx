import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  listCustomFieldDefinitions,
  listTags,
} from "@/services/category-tag.service";
import { getDashboardBundle } from "@/services/dashboard.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const { userId, email, bundle } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const tz = bundle.profile?.timezone ?? "UTC";
  const [dashboardBundle, tags, customFields] = await Promise.all([
    getDashboardBundle(supabase, userId, tz),
    listTags(supabase, userId),
    listCustomFieldDefinitions(supabase, userId),
  ]);

  return (
    <DashboardClient
      initialBundle={dashboardBundle}
      userName={bundle.profile?.full_name ?? ""}
      userEmail={email ?? bundle.profile?.email ?? ""}
      userTimezone={tz}
      tags={tags}
      customFields={customFields}
    />
  );
}
