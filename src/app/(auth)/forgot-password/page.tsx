import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata = {
  title: "Reset Password",
  description: "Request a password reset link for your OppSync account.",
};

export default function ForgotPasswordPage() {
  return (
    <AuthSplitShell
      title="Reset your password"
      subtitle="Enter your email address and we will send you a password reset link."
    >
      <ForgotPasswordForm />
    </AuthSplitShell>
  );
}
