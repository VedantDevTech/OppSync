import Link from "next/link";
import { ArrowRight, Clock, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ModuleIcon } from "@/components/layout/ModuleIcon";
import type { SidebarModuleConfig } from "@/lib/constants/navigation";
import { cn } from "@/lib/utils";

interface ModuleFoundationPageProps {
  moduleConfig: SidebarModuleConfig;
  activeSection?: string | null;
}

export function ModuleFoundationPage({
  moduleConfig,
  activeSection,
}: ModuleFoundationPageProps) {
  const subsections = moduleConfig.subsections ?? [];
  const activeSub = subsections.find((sub) => {
    const param = new URLSearchParams(sub.href.split("?")[1] ?? "").get(
      "section"
    );
    return param === activeSection;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]">
            <ModuleIcon name={moduleConfig.iconName} className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
                {moduleConfig.label}
              </h1>
              <Badge variant="info">
                <Clock className="h-3 w-3" />
                Scheduled for Phase {moduleConfig.phase}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-[#64748B]">
              {moduleConfig.description}
            </p>
          </div>
        </div>

        <Button variant="outline" size="sm" asChild>
          <Link href="/dashboard">
            Return to Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>

      {/* Subsection Navigation Tabs (when present) */}
      {subsections.length > 0 && (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Module Subsections
            </h2>
            <span className="text-xs text-[#64748B]">
              Route definitions ready for sequential implementation
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subsections.map((sub) => {
              const param = new URLSearchParams(
                sub.href.split("?")[1] ?? ""
              ).get("section");
              const selected = activeSection === param;
              return (
                <Link
                  key={sub.id}
                  href={sub.href}
                  className={cn(
                    "rounded-lg border p-4 transition-colors",
                    selected
                      ? "border-[#4F46E5] bg-[#EEF2FF]/60"
                      : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {sub.label}
                    </span>
                    <Badge>Phase {sub.phase}</Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                    {sub.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Honest Empty / Upcoming Feature State */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#4F46E5]" />
            <CardTitle className="text-base">
              {activeSub
                ? `${activeSub.label} — Phase ${activeSub.phase} Feature`
                : `${moduleConfig.label} Foundation Ready`}
            </CardTitle>
          </div>
          <CardDescription>
            {activeSub
              ? activeSub.description
              : `This workspace route is protected and integrated into the OppSync shell. Full database tables and interactive workflows for ${moduleConfig.label} will be built in Phase ${moduleConfig.phase}.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
          <span>
            No sample or fabricated records are shown inside your authenticated
            account.
          </span>
          <Link
            href="/settings"
            className="font-medium text-[#4F46E5] hover:underline"
          >
            Update preferences in Settings
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
