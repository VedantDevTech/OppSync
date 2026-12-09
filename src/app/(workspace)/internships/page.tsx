import { redirect } from "next/navigation";
import { InternshipTrackerClient } from "@/components/internships/InternshipTrackerClient";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getInternshipWorkspaceBundle } from "@/services/internships/internship.service";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Internship Tracker",
};

export default async function InternshipsPage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  const params = await searchParams;
  const { userId } = await getCurrentWorkspaceUser();
  const supabase = await createServerSupabaseClient();
  if (!userId || !supabase) redirect("/sign-in");

  const bundle = await getInternshipWorkspaceBundle(supabase, userId);

  return (
    <InternshipTrackerClient
      initialBundle={bundle}
      initialSection={params.section ?? null}
    />
  );
}
