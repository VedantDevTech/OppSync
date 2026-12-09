import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { getCurrentWorkspaceUser } from "@/services/user-foundation.service";

export const metadata = {
  title: "Onboarding",
  description: "Personalize your OppSync career and productivity workspace.",
};

export default async function OnboardingPage() {
  const { isConfigured, userId, email, bundle } = await getCurrentWorkspaceUser();

  if (!isConfigured || !userId) {
    redirect("/sign-in?next=/onboarding");
  }

  return (
    <OnboardingWizard
      initialBundle={bundle}
      userEmail={email ?? bundle.profile?.email ?? ""}
    />
  );
}
