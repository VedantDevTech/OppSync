import Link from "next/link";
import { CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";
import { Badge } from "@/components/ui/badge";

interface AuthSplitShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export function AuthSplitShell({ title, subtitle, children }: AuthSplitShellProps) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-12">
      {/* Left: Form Column */}
      <div className="flex flex-col justify-between px-4 py-8 sm:px-8 lg:col-span-6 lg:px-14">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            aria-label="OppSync Home"
            className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
          >
            <OppSyncLogo size="md" />
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
          >
            Back to overview
          </Link>
        </div>

        <div className="mx-auto my-10 w-full max-w-[400px]">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#0F172A]">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-[#64748B]">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>

        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <span>© {new Date().getFullYear()} OppSync</span>
          <div className="flex gap-4">
            <Link href="/privacy" className="hover:text-[#64748B]">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#64748B]">
              Terms
            </Link>
          </div>
        </div>
      </div>

      {/* Right: Branded Product Context Column */}
      <div className="hidden border-l border-[#E2E8F0] bg-[#F8FAFC] p-12 lg:col-span-6 lg:flex lg:flex-col lg:justify-between">
        <div>
          <Badge variant="brand">
            <Sparkles className="h-3 w-3" />
            Autonomous AI Career &amp; Productivity OS
          </Badge>
          <h2 className="mt-4 max-w-md text-2xl font-semibold tracking-[-0.02em] text-[#0F172A]">
            Your opportunities, deadlines, and skills—intelligently synchronized.
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#64748B]">
            Private-by-default workspaces backed by Supabase Authentication and
            PostgreSQL Row Level Security.
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.06)]">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <span className="text-xs font-semibold text-[#0F172A]">
              Workspace Preview
            </span>
            <Badge variant="success">
              <ShieldCheck className="h-3 w-3" />
              Sample Data
            </Badge>
          </div>
          <div className="mt-4 space-y-2.5 text-xs">
            {[
              "12 unified modules across opportunities, tasks, calendar, and skills",
              "Verified internship, hackathon & event tracking without duplicates",
              "Role-specific career assets & recruiter portfolio controls",
            ].map((point) => (
              <div key={point} className="flex items-start gap-2 text-[#475569]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#64748B]">
          Discover. Organize. Learn. Achieve. Showcase.
        </p>
      </div>
    </div>
  );
}
