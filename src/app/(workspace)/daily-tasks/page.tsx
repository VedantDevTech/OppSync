import { redirect } from "next/navigation";
import { DailyTasksClient } from "@/components/tasks/DailyTasksClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getProductivityAnalytics,
  listTasksBundle,
} from "@/services/task.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Daily Task Tracker",
};

export default async function DailyTasksPage() {
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const [bundle, analytics] = await Promise.all([
    listTasksBundle(supabase, userId),
    getProductivityAnalytics(supabase, userId, 14),
  ]);

  return (
    <DailyTasksClient
      initialCategories={bundle.categories}
      initialTemplates={bundle.templates}
      initialTasks={bundle.tasks}
      initialTargets={bundle.dailyTargets}
      initialActiveFocus={bundle.activeFocusSession}
      initialAnalytics={analytics}
    />
  );
}
