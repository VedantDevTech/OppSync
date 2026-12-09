"use client";

import * as React from "react";
import {
  Award,
  BellRing,
  Bot,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Code2,
  FolderKanban,
  GraduationCap,
  Layers,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

const BENTO_FEATURES = [
  {
    title: "Internship Tracker",
    description:
      "Add any company career website dynamically, run autonomous search-grounded discovery, and inspect eligibility clarity.",
    icon: Briefcase,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 space-y-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-medium text-[#0F172A]">SWE Intern · Atlassian</span>
          <span className="rounded bg-[#F0FDF4] px-1.5 py-0.5 font-medium text-[#16A34A]">
            Eligible
          </span>
        </div>
        <div className="text-[#64748B]">My Sources + Autonomous + Social</div>
      </div>
    ),
  },
  {
    title: "Hackathon Tracker",
    description:
      "Track Hack2skill, Unstop, Devfolio, flagship challenges like SIH & Imagine Cup, and city-radius events.",
    icon: Trophy,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 space-y-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="font-medium text-[#0F172A]">KPIT Sparkle · Pune</span>
          <span className="text-[#4F46E5] font-medium">50 km Radius</span>
        </div>
        <div className="text-[#64748B]">Rounds, prizes &amp; team tracking</div>
      </div>
    ),
  },
  {
    title: "Event Tracker",
    description:
      "Discover DevFest, Microsoft Build, AWS Summits, NVIDIA GTC, and nearby community meetups.",
    icon: Sparkles,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <span className="font-medium text-[#0F172A]">AWS Community Day</span>
        <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 font-medium text-[#2563EB]">
          Free · In-Person
        </span>
      </div>
    ),
  },
  {
    title: "Smart Calendar",
    description:
      "Unified Day, Week, Month, Year, Agenda, and Timeline views with conflict detection and ICS/Google sync.",
    icon: CalendarDays,
    span: "lg:col-span-6",
    preview: (
      <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <div className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-1 text-[#DC2626]">
          Dec 28 · Deadline
        </div>
        <div className="rounded border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-1 text-[#4F46E5]">
          Dec 30 · Mock OA
        </div>
        <div className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-1 text-[#16A34A]">
          Daily · DSA Block
        </div>
      </div>
    ),
  },
  {
    title: "Priority Reminders",
    description:
      "Cloud-queued multi-offset reminders (30d down to 5m) across Email, Web Push, and Telegram.",
    icon: BellRing,
    span: "lg:col-span-3",
    preview: (
      <div className="mt-3 flex flex-wrap gap-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        {["14d", "7d", "3d", "1d", "2h"].map((t) => (
          <span
            key={t}
            className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[#0F172A]"
          >
            -{t}
          </span>
        ))}
      </div>
    ),
  },
  {
    title: "Daily Task Tracker",
    description:
      "My Day, Kanban, subtasks, dependencies, Pomodoro timer, and AI schedule recovery.",
    icon: CheckSquare,
    span: "lg:col-span-3",
    preview: (
      <div className="mt-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <div className="flex items-center justify-between text-[#0F172A]">
          <span>Daily Completion</span>
          <span className="font-mono font-medium text-[#4F46E5]">75%</span>
        </div>
        <Progress value={75} className="mt-1.5 h-1.5" />
      </div>
    ),
  },
  {
    title: "AI Skill Tracker",
    description:
      "Turn natural-language learning goals into structured modules, dynamic custom fields, and forecasts.",
    icon: GraduationCap,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569]">
        60-Day Data Analytics · Spaced revision active
      </div>
    ),
  },
  {
    title: "DSA Tracker",
    description:
      "Log LeetCode, Codeforces, or manual problems; track unique solved counts, complexity, and mistakes.",
    icon: Code2,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 font-mono text-[11px] text-[#0F172A]">
        <span>Two Pointers · O(n)</span>
        <span className="text-[#16A34A]">AC · 18m</span>
      </div>
    ),
  },
  {
    title: "Career Assets",
    description:
      "Central vault for skills, hackathon certificates, exam badges, projects, and custom evidence.",
    icon: FolderKanban,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <Award className="h-3.5 w-3.5 text-[#4F46E5]" />
        <span className="text-[#0F172A]">AI Certificate Metadata Extraction</span>
      </div>
    ),
  },
  {
    title: "Professional Portfolio",
    description:
      "Generate role-tailored public or revocable unlisted portfolios with QR codes and verified links.",
    icon: Layers,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <span className="font-mono text-[#475569]">/u/sample-swe</span>
        <span className="text-[#16A34A] font-medium">Opt-in Only</span>
      </div>
    ),
  },
  {
    title: "AI Coach",
    description:
      "Actionable career guidance, interview prep, daily briefings, and workload-aware planning.",
    icon: Bot,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#475569]">
        &ldquo;Focus on Graph BFS + CloudScale SQL prep today.&rdquo;
      </div>
    ),
  },
  {
    title: "Skill Gap Analyzer",
    description:
      "Benchmark verified opportunity requirements against your actual projects and certifications.",
    icon: Target,
    span: "lg:col-span-4",
    preview: (
      <div className="mt-3 flex items-center justify-between rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px]">
        <span className="text-[#0F172A]">Matched: 5/7</span>
        <span className="text-[#D97706] font-medium">2 Gap Labs Suggested</span>
      </div>
    ),
  },
];

export function FeatureBentoAndInternship() {
  return (
    <>
      {/* Section 8: Premium Feature Bento Grid */}
      <section
        id="features-bento"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge className="mb-3">Platform Capabilities</Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
              Designed for depth across your entire workflow.
            </h2>
            <p className="mt-2 text-sm text-[#64748B] sm:text-base">
              Every module shares canonical data—so a saved internship automatically
              informs your calendar, reminders, preparation tracker, and skill gap
              analysis.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-12">
            {BENTO_FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className={cn(
                    "group rounded-xl border border-[#E2E8F0] bg-white p-5 transition-all hover:border-[#CBD5E1] hover:shadow-[0_4px_16px_-6px_rgba(15,23,42,0.08)]",
                    feature.span
                  )}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#4F46E5] transition-colors group-hover:border-[#C7D2FE] group-hover:bg-[#EEF2FF]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {feature.title}
                    </h3>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#64748B]">
                    {feature.description}
                  </p>
                  {feature.preview}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 9: Internship Intelligence Showcase */}
      <section
        id="internship-intelligence"
        className="border-b border-[#E2E8F0] bg-white py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <Badge variant="brand" className="mb-3">
                Internship Intelligence · Sample Analysis
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                Know if you&apos;re eligible—and exactly what to prepare next.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                OppSync separates hard eligibility criteria (degree, graduation year,
                location) from skill overlap. Missing a preferred skill never marks
                you automatically ineligible, and skill overlap is never presented as
                a hiring probability.
              </p>
              <ul className="mt-5 space-y-2.5 text-xs text-[#475569]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  Distinguishes Eligible, Potentially Eligible, Unclear, and Not Eligible
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  Maps matching projects &amp; certifications from Career Assets
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                  Generates an approval-gated preparation tracker in 1 click
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 lg:col-span-7">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success">
                        <ShieldCheck className="h-3 w-3" />
                        Officially Verified
                      </Badge>
                      <Badge variant="brand">Eligible · 2027 Grad</Badge>
                      <span className="text-[11px] text-[#64748B]">Sample Record</span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-[#0F172A]">
                      Software Engineering Intern (Backend &amp; Platform)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      Atlassian · Official Career Portal · Deadline: Dec 28, 2026
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-3 py-2 text-right">
                    <div className="text-[11px] font-medium text-[#4F46E5]">
                      Skill Match (Explainable)
                    </div>
                    <div className="text-lg font-semibold tabular-nums text-[#0F172A]">
                      78% Overlap
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-semibold text-[#16A34A]">
                      Matching Skills (Evidence-Backed)
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {["TypeScript", "React", "REST APIs", "PostgreSQL", "Git"].map(
                        (skill) => (
                          <Badge key={skill} variant="success">
                            {skill}
                          </Badge>
                        )
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#D97706]">
                      Missing / Preferred Skills
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {["GraphQL", "Docker CI"].map((skill) => (
                        <Badge key={skill} variant="warning">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
                  <span className="font-semibold text-[#0F172A]">
                    Preparation Recommendation:
                  </span>{" "}
                  Complete 1 GraphQL resolver lab and solve 6 Graph/Tree OA questions
                  over the next 10 days before submitting.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
