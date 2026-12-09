import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Circle,
  Compass,
  FolderKanban,
  GraduationCap,
  Settings,
  UserCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatReadableDate } from "@/lib/utils";
import type { WorkspaceUserBundle } from "@/types/database";

interface DashboardFoundationProps {
  bundle: WorkspaceUserBundle;
  userEmail: string;
}

export function DashboardFoundation({
  bundle,
  userEmail,
}: DashboardFoundationProps) {
  const profile = bundle.profile;
  const career = bundle.careerProfile;
  const displayName =
    profile?.full_name || userEmail.split("@")[0] || "OppSync Member";
  const todayFormatted = formatReadableDate(new Date());

  const hasEducation = Boolean(career?.degree || career?.institution);
  const hasSkills = (career?.existing_skills?.length ?? 0) > 0;
  const hasGoals = (career?.learning_goals?.length ?? 0) > 0;
  const onboardingDone = Boolean(profile?.onboarding_completed);

  const checklist = [
    {
      label: "Create authenticated OppSync account",
      done: true,
      href: "/profile",
    },
    {
      label: "Complete workspace personalization & onboarding",
      done: onboardingDone,
      href: "/onboarding",
    },
    {
      label: "Add education & career interests",
      done: hasEducation || (career?.career_interests?.length ?? 0) > 0,
      href: "/settings",
    },
    {
      label: "Add existing technical skills",
      done: hasSkills,
      href: "/settings",
    },
    {
      label: "Save initial learning goals",
      done: hasGoals,
      href: "/settings",
    },
  ];

  const completedCount = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-[#4F46E5]">{todayFormatted}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Your OppSync workspace foundation is active. Metrics reflect your
            actual stored account data.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!onboardingDone && (
            <Button size="sm" asChild>
              <Link href="/onboarding">
                Continue Onboarding
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
          <Button size="sm" variant="outline" asChild>
            <Link href="/settings">
              <Settings className="h-3.5 w-3.5" />
              Workspace Settings
            </Link>
          </Button>
        </div>
      </div>

      {/* User Profile Summary + Getting Started Checklist */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <UserCircle className="h-4 w-4 text-[#4F46E5]" />
                Your Stored Profile Summary
              </CardTitle>
              <Link
                href="/profile"
                className="text-xs font-medium text-[#4F46E5] hover:underline"
              >
                Edit
              </Link>
            </div>
            <CardDescription>
              Loaded from your private PostgreSQL profile records.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Location &amp; Timezone</span>
              <span className="font-medium text-[#0F172A]">
                {[profile?.city, profile?.country].filter(Boolean).join(", ") ||
                  "Not set"}{" "}
                · {profile?.timezone ?? "UTC"}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Education</span>
              <span className="font-medium text-[#0F172A]">
                {[career?.degree, career?.institution]
                  .filter(Boolean)
                  .join(" · ") || "Not specified"}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
              <span className="text-[#64748B]">Career Interests</span>
              <span className="font-medium text-[#0F172A]">
                {career?.career_interests?.length
                  ? career.career_interests.join(", ")
                  : "None selected"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Saved Skills</span>
              <span className="font-medium text-[#0F172A]">
                {career?.existing_skills?.length ?? 0} skills recorded
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Getting Started Checklist</CardTitle>
              <Badge variant={completedCount === checklist.length ? "success" : "brand"}>
                {completedCount}/{checklist.length} Completed
              </Badge>
            </div>
            <CardDescription>
              Personalize your profile so future discovery and skill modules
              tailor directly to your background.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {checklist.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs transition-colors hover:border-[#CBD5E1]"
              >
                <span className="flex items-center gap-2.5 font-medium text-[#0F172A]">
                  {item.done ? (
                    <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  ) : (
                    <Circle className="h-4 w-4 text-[#94A3B8]" />
                  )}
                  {item.label}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[#94A3B8]" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Honest Empty / Upcoming States for Phase 3-12 Modules */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Compass className="h-4 w-4 text-[#4F46E5]" />
                Opportunity Overview
              </CardTitle>
              <Badge>Phase 3</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            0 opportunities tracked yet. Canonical opportunity tracking and
            bookmarks launch in Phase 3.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-[#2563EB]" />
                Upcoming Deadlines
              </CardTitle>
              <Badge>Phase 4</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            No deadlines scheduled. Unified calendar and cloud reminders unlock
            in Phase 4.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <CheckSquare className="h-4 w-4 text-[#16A34A]" />
                Daily Tasks
              </CardTitle>
              <Badge>Phase 4</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            0 daily tasks recorded. My Day, Kanban, and Focus Timer launch in
            Phase 4.
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <GraduationCap className="h-4 w-4 text-[#4F46E5]" />
                Saved Learning Goals
              </CardTitle>
              <Badge>Phase 10</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            {career?.learning_goals?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {career.learning_goals.map((g) => (
                  <Badge key={g} variant="brand">
                    {g}
                  </Badge>
                ))}
              </div>
            ) : (
              "No learning goals saved yet. Add goals in Settings or Onboarding."
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <FolderKanban className="h-4 w-4 text-[#D97706]" />
                Career Assets Overview
              </CardTitle>
              <Badge>Phase 11</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            {career?.existing_skills?.length
              ? `${career.existing_skills.length} initial skills recorded from onboarding. Full certificate, project, and portfolio management arrives in Phase 11.`
              : "No career assets uploaded yet. Projects, certificates, and portfolios launch in Phase 11."}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <Bot className="h-4 w-4 text-[#4F46E5]" />
                AI Intelligence
              </CardTitle>
              <Badge>Phase 5 &amp; 12</Badge>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            Central Gemini Smart Import activates in Phase 5, followed by full
            AI Coach, Skill Gap, and Daily Reports in Phase 12.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
