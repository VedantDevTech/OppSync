import Link from "next/link";
import { BookOpen, Keyboard, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = {
  title: "Help",
};

export default function HelpPage() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <h1 className="text-xl font-semibold text-[#0F172A]">
          OppSync Help &amp; Workspace Guide
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Quick references for navigating your workspace, keyboard shortcuts, and
          data privacy controls.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Keyboard className="h-4 w-4 text-[#4F46E5]" />
              Keyboard Shortcuts
            </CardTitle>
            <CardDescription>Navigate across modules faster.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-[#475569]">
            <div className="flex justify-between">
              <span>Open Command Palette</span>
              <kbd className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono">
                Ctrl / Cmd + K
              </kbd>
            </div>
            <div className="flex justify-between">
              <span>Close Modal / Palette</span>
              <kbd className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 font-mono">
                Esc
              </kbd>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <BookOpen className="h-4 w-4 text-[#2563EB]" />
              Phased Rollout Status
            </CardTitle>
            <CardDescription>Currently in Phase 2 Foundation.</CardDescription>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-[#64748B]">
            Authentication, onboarding, profile settings, and the 12-module
            navigation shell are active. Opportunity, Calendar, Task, and Gemini
            AI features roll out sequentially across Phases 3–14.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
              Privacy &amp; Setup Docs
            </CardTitle>
            <CardDescription>Transparent data boundaries.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-[#64748B]">
            <p>All workspace records are private by default via Supabase RLS.</p>
            <Link
              href="/privacy"
              className="inline-block font-medium text-[#4F46E5] hover:underline"
            >
              Read Privacy Policy
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
