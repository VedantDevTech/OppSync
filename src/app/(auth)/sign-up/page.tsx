import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { SignUpForm } from "@/components/auth/SignUpForm";

export const metadata = {
  title: "Create Account",
  description: "Create your private OppSync workspace.",
};

export default function SignUpPage() {
  return (
    <AuthSplitShell
      title="Create your OppSync account"
      subtitle="Start organizing verified opportunities, daily execution, and career assets."
    >
      <SignUpForm />
    </AuthSplitShell>
  );
}
