import { redirect } from "next/navigation";
import { CalendarClient } from "@/components/calendar/CalendarClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { listCalendarBundle } from "@/services/calendar.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Smart Calendar",
};

export default async function CalendarPage() {
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const bundle = await listCalendarBundle(supabase, userId);

  return (
    <CalendarClient
      initialCategories={bundle.categories}
      initialPreferences={bundle.preferences}
      initialIntegration={bundle.googleIntegration}
      initialEvents={bundle.events}
      initialConflicts={bundle.conflicts}
    />
  );
}
