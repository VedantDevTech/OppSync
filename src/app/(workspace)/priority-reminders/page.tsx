import { redirect } from "next/navigation";
import { RemindersClient } from "@/components/reminders/RemindersClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listRemindersBundle } from "@/services/reminder.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Priority Reminders",
};

export default async function PriorityRemindersPage() {
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const bundle = await listRemindersBundle(supabase, userId);

  return (
    <RemindersClient
      initialReminders={bundle.reminders}
      initialTemplates={bundle.templates}
      initialPreferences={bundle.preferences}
      initialChannelReadiness={bundle.channelReadiness}
      initialCounts={bundle.counts}
    />
  );
}
