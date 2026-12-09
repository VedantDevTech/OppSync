import Link from "next/link";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";

export const metadata = {
  title: "Contact",
  description: "Contact and support channels for OppSync.",
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Link href="/">
            <OppSyncLogo size="sm" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Contact OppSync</h1>
        <p className="mt-2 text-sm text-[#64748B]">
          Questions about deployment, Supabase configuration, or workspace security.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <Mail className="h-5 w-5 text-[#4F46E5]" />
            <h2 className="mt-3 text-sm font-semibold text-[#0F172A]">
              Workspace Support
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Signed-in users can also review setup guides and release notes inside
              the in-app Help Center.
            </p>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
            <ShieldCheck className="h-5 w-5 text-[#16A34A]" />
            <h2 className="mt-3 text-sm font-semibold text-[#0F172A]">
              Security &amp; Privacy
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Review our zero-trust RLS and data ownership documentation in
              SECURITY.md and Privacy Policy.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
