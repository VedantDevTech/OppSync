import { redirect } from "next/navigation";
import { HackathonTrackerClient } from "@/components/hackathons/HackathonTrackerClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getHackathonWorkspaceBundle } from "@/services/hackathons/hackathon-workspace.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Hackathon Tracker",
};

export default async function HackathonsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const bundle = await getHackathonWorkspaceBundle(supabase, userId);

  return (
    <HackathonTrackerClient
      initialBundle={bundle}
      initialSection={params.section ?? null}
    />
  );
}
