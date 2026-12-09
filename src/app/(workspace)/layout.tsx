import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/layout/WorkspaceShell";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isConfigured, userId, email, bundle } = await getCurrentWorkspaceUser();

  if (!isConfigured || !userId) {
    redirect("/sign-in");
  }

  return (
    <WorkspaceShell
      initialCollapsed={bundle.userPreferences?.sidebar_collapsed ?? false}
      userName={bundle.profile?.full_name ?? null}
      userEmail={email ?? bundle.profile?.email ?? ""}
      avatarUrl={bundle.profile?.avatar_url ?? null}
    >
      {children}
    </WorkspaceShell>
  );
}
