import { Suspense } from "react";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { SignInForm } from "@/components/auth/SignInForm";

export const metadata = {
  title: "Sign In",
  description: "Sign in to your OppSync career and productivity workspace.",
};

export default function SignInPage() {
  return (
    <AuthSplitShell
      title="Welcome back"
      subtitle="Sign in to access your verified opportunities, deadlines, and learning workspace."
    >
      <Suspense fallback={<div className="h-64 animate-pulse rounded-lg bg-[#F1F5F9]" />}>
        <SignInForm />
      </Suspense>
    </AuthSplitShell>
  );
}
