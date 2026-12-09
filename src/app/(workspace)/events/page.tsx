import { redirect } from "next/navigation";
import { EventTrackerClient } from "@/components/events/EventTrackerClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getEventWorkspaceBundle } from "@/services/events/event-workspace.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Event Tracker",
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const bundle = await getEventWorkspaceBundle(supabase, userId);

  return (
    <EventTrackerClient
      initialBundle={bundle}
      initialSection={params.section ?? null}
    />
  );
}
