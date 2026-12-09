import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";

export const metadata = {
  title: "Terms of Service",
  description: "Terms governing the use of the OppSync workspace.",
};

export default function TermsPage() {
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
        <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
        <p className="mt-2 text-xs text-[#64748B]">Last updated: December 5, 2026</p>
        <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#475569]">
          <section>
            <h2 className="text-base font-semibold text-[#0F172A]">
              1. Opportunity Verification &amp; External Links
            </h2>
            <p className="mt-2">
              OppSync assists with discovering and verifying publicly accessible
              opportunities. Always confirm final registration terms, eligibility, and
              deadlines directly on the official organizer&apos;s website before
              submitting applications.
            </p>
          </section>
          <section>
            <h2 className="text-base font-semibold text-[#0F172A]">
              2. Acceptable Use
            </h2>
            <p className="mt-2">
              Users may only configure publicly accessible sources they are permitted
              to monitor and must not use OppSync to bypass authentication walls,
              rate limits, or platform restrictions.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
