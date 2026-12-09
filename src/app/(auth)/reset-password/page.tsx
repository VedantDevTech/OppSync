import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";

export const metadata = {
  title: "Set New Password",
  description: "Choose a new password for your OppSync account.",
};

export default function ResetPasswordPage() {
  return (
    <AuthSplitShell
      title="Set a new password"
      subtitle="Choose a strong password for your OppSync workspace."
    >
      <ResetPasswordForm />
    </AuthSplitShell>
  );
}
