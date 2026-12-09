import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";

export const metadata = {
  title: "Privacy Policy",
  description: "How OppSync isolates, protects, exports, and deletes user data.",
};

export default function PrivacyPage() {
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
        <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="mt-2 text-xs text-[#64748B]">Last updated: December 5, 2026</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#475569]">
          <section>
            <h2 className="text-base font-semibold text-[#0F172A]">
              1. Private-by-Default Workspaces
            </h2>
            <p className="mt-2">
              Your profile, career preferences, learning goals, saved opportunities,
              tasks, and career assets are isolated per account using Supabase
              Authentication and PostgreSQL Row Level Security (RLS). Nothing is
              shared publicly unless you explicitly opt in when publishing a portfolio.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#0F172A]">
              2. AI Processing Boundaries
            </h2>
            <p className="mt-2">
              AI requests are routed strictly through authenticated server-side
              endpoints. OppSync does not expose AI provider credentials to client
              browsers and does not fabricate personal credentials or achievements.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#0F172A]">
              3. Data Export &amp; Account Deletion
            </h2>
            <p className="mt-2">
              You retain full ownership of your workspace data and can update,
              export, or permanently delete your account information from Settings.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
