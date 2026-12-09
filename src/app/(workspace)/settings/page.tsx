import { redirect } from "next/navigation";
import { SettingsForm } from "@/components/settings/SettingsForm";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Settings",
};

export default async function SettingsPage() {
  const { userId, email, bundle } = await getCurrentWorkspaceUser();
  if (!userId) redirect("/sign-in");

  return (
    <SettingsForm
      bundle={bundle}
      userId={userId}
      userEmail={email ?? bundle.profile?.email ?? ""}
    />
  );
}
