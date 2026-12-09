"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { getAppUrl, supabaseConfigStatus } from "@/lib/env";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
} from "@/lib/validation/auth";

export function ForgotPasswordForm() {
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [sentEmail, setSentEmail] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setServerError(null);
    const supabase = createClient();
    if (!supabase) {
      setServerError("Supabase credentials are not configured yet.");
      return;
    }

    const redirectTo = `${getAppUrl()}/auth/callback?next=/reset-password`;
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo,
    });

    if (error) {
      setServerError(error.message);
      return;
    }
    setSentEmail(values.email);
  };

  if (sentEmail) {
    return (
      <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-5 text-xs text-[#166534]">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
          Reset link sent
        </div>
        <p className="mt-2 leading-relaxed">
          If an account exists for <span className="font-semibold">{sentEmail}</span>,
          a password reset email is on its way.
        </p>
        <Link
          href="/sign-in"
          className="mt-3 inline-block font-medium text-[#4F46E5] hover:underline"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="reset-email">Account email</Label>
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-[#DC2626]">{errors.email.message}</p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full"
          disabled={isSubmitting || !supabaseConfigStatus.isConfigured}
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Send Reset Link
        </Button>
      </form>

      <p className="text-center text-xs text-[#64748B]">
        Remembered your password?{" "}
        <Link href="/sign-in" className="font-medium text-[#4F46E5] hover:underline">
          Sign In
        </Link>
      </p>
    </div>
  );
}
