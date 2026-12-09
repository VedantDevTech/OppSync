"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  SAMPLE_OPPORTUNITIES,
  type ProductPreviewTabId,
} from "@/lib/constants/landing-data";
import { cn } from "@/lib/utils";

const PREVIEW_TABS: { id: ProductPreviewTabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "opportunities", label: "Opportunities" },
  { id: "internships", label: "Internships" },
  { id: "hackathons", label: "Hackathons" },
  { id: "calendar", label: "Calendar" },
  { id: "skills", label: "Skill Tracker" },
  { id: "assets", label: "Career Assets" },
  { id: "ai", label: "AI Intelligence" },
];

export function HeroWithPreview() {
  const shouldReduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = React.useState<ProductPreviewTabId>("overview");
  const [expandedCardId, setExpandedCardId] = React.useState<string>("opp-1");
  const [calendarMode, setCalendarMode] = React.useState<"week" | "agenda">("week");
  const [sampleTasks, setSampleTasks] = React.useState([
    { id: "st-1", title: "Review Atlassian SWE Intern requirements & OA syllabus", done: true },
    { id: "st-2", title: "Solve 2 Sliding Window DSA problems", done: false },
    { id: "st-3", title: "Upload KPIT Sparkle architecture diagram to Career Assets", done: false },
  ]);

  const toggleTask = (id: string) => {
    setSampleTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  };

  const completedTasks = sampleTasks.filter((t) => t.done).length;

  return (
    <>
      {/* Section 3: Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E2E8F0] bg-white pt-14 pb-16 sm:pt-20 sm:pb-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.06),transparent_65%)]"
        />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl text-center"
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-xs font-medium text-[#475569]">
              <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
              <span>Autonomous AI Career &amp; Productivity Operating System</span>
            </div>

            <h1 className="text-4xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
              Your entire career journey.{" "}
              <span className="text-[#4F46E5]">Intelligently connected.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Discover verified opportunities, manage deadlines, master new skills and
              showcase your achievements — all in one intelligent workspace.
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="xl" asChild className="w-full sm:w-auto">
                <Link href="/sign-up">
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button size="xl" variant="outline" asChild className="w-full sm:w-auto">
                <a href="#product-preview">Explore Product</a>
              </Button>
            </div>
          </motion.div>

          {/* Compact Realistic Application Preview Strip */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="mt-12 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 shadow-[0_12px_36px_-10px_rgba(15,23,42,0.08)] sm:p-3"
          >
            <div className="rounded-lg border border-[#E2E8F0] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs font-medium text-[#0F172A]">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                  <span>OppSync Workspace Preview</span>
                </div>
                <Badge variant="brand">Sample Data · Interactive Demo</Badge>
              </div>

              <div className="grid gap-4 p-4 md:grid-cols-3">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>Verified Open Deadlines</span>
                    <Compass className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                    3 Tracked
                  </p>
                  <p className="mt-1 text-xs text-[#16A34A]">
                    Next closing: Atlassian Intern · Dec 28
                  </p>
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>Daily Execution &amp; DSA</span>
                    <GraduationCap className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                    {completedTasks}/{sampleTasks.length} Tasks
                  </p>
                  <Progress
                    value={(completedTasks / sampleTasks.length) * 100}
                    className="mt-2 h-1.5"
                  />
                </div>

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>Cloud Reminder Queue</span>
                    <BellRing className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums text-[#0F172A]">
                    7d · 3d · 1d
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Email, Web Push &amp; Calendar synced
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 4: Interactive Product Preview */}
      <section
        id="product-preview"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Badge variant="info" className="mb-3">
                Interactive Product Walkthrough · Sample Data
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                One operating system. Twelve interconnected modules.
              </h2>
              <p className="mt-2 text-sm text-[#64748B] sm:text-base">
                Switch tabs below to inspect how OppSync organizes opportunities,
                deadlines, learning roadmaps, career assets, and AI guidance using
                labeled sample records.
              </p>
            </div>
            <span className="text-xs text-[#64748B]">
              Isolated demo state — does not affect live accounts
            </span>
          </div>

          {/* Interactive Tab Bar */}
          <div
            role="tablist"
            aria-label="OppSync Workspace Modules Preview"
            className="mt-8 flex flex-wrap gap-1.5 rounded-lg border border-[#E2E8F0] bg-white p-1.5"
          >
            {PREVIEW_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]",
                    selected
                      ? "bg-[#4F46E5] text-white"
                      : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Interactive Tab Viewport */}
          <div className="mt-4 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-[0_6px_24px_-8px_rgba(15,23,42,0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 font-medium text-[#0F172A]">
                <span className="rounded bg-[#EEF2FF] px-2 py-0.5 text-[#4F46E5]">
                  /
                  {activeTab === "ai"
                    ? "ai-intelligence"
                    : activeTab === "assets"
                      ? "career-assets"
                      : activeTab}
                </span>
                <span className="text-[#64748B]">Sample Workspace</span>
              </div>
              <span className="text-[11px] font-medium text-[#64748B]">
                Sample Data Only
              </span>
            </div>

            <div className="p-5 sm:p-6">
              {(activeTab === "overview" ||
                activeTab === "opportunities" ||
                activeTab === "internships" ||
                activeTab === "hackathons") && (
                <div className="grid gap-6 lg:grid-cols-3">
                  <div className="space-y-3 lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        {activeTab === "internships"
                          ? "Sample Verified Internships"
                          : activeTab === "hackathons"
                            ? "Sample Hackathon Discovery"
                            : "Sample Verified Opportunity Feed"}
                      </h3>
                      <span className="text-xs text-[#64748B]">
                        Click a card to expand details
                      </span>
                    </div>

                    {SAMPLE_OPPORTUNITIES.filter((item) => {
                      if (activeTab === "internships")
                        return item.category === "Internship";
                      if (activeTab === "hackathons")
                        return item.category === "Hackathon";
                      return true;
                    }).map((item) => {
                      const isExpanded = expandedCardId === item.id;
                      return (
                        <div
                          key={item.id}
                          className="rounded-lg border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="brand">{item.category}</Badge>
                                <Badge variant="success">
                                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                                  {item.verification}
                                </Badge>
                                <Badge
                                  variant={
                                    item.priority === "Critical" ? "error" : "warning"
                                  }
                                >
                                  {item.priority}
                                </Badge>
                              </div>
                              <h4 className="mt-2 text-sm font-semibold text-[#0F172A]">
                                {item.title}
                              </h4>
                              <p className="text-xs text-[#64748B]">
                                {item.organization} · {item.location} ({item.mode})
                              </p>
                            </div>

                            <div className="text-right">
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF2F2] px-2 py-1 text-xs font-medium tabular-nums text-[#DC2626]">
                                <Clock className="h-3 w-3" aria-hidden="true" />
                                {item.countdown}
                              </span>
                              <p className="mt-1 text-[11px] text-[#64748B]">
                                Due {item.deadlineLabel}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[#F1F5F9] pt-2.5 text-xs">
                            <span className="text-[#475569]">{item.eligibility}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCardId(isExpanded ? "" : item.id)
                              }
                              className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline cursor-pointer"
                            >
                              {isExpanded ? "Hide details" : "Inspect record"}
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="mt-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569]">
                              <p>{item.summary}</p>
                              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
                                <span>Official Domain: {item.officialDomain}</span>
                                <span className="inline-flex items-center gap-1 font-medium text-[#2563EB]">
                                  Canonical Record · Synced to Calendar
                                  <ExternalLink className="h-3 w-3" />
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Interactive Daily Checklist Panel */}
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Today&apos;s Sample Tasks
                      </h3>
                      <span className="text-xs font-medium tabular-nums text-[#4F46E5]">
                        {completedTasks}/{sampleTasks.length}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Click checkboxes to test live task progress.
                    </p>
                    <Progress
                      value={(completedTasks / sampleTasks.length) * 100}
                      className="mt-3 h-1.5"
                    />
                    <div className="mt-4 space-y-2.5">
                      {sampleTasks.map((task) => (
                        <label
                          key={task.id}
                          className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E2E8F0] bg-white p-2.5 text-xs"
                        >
                          <Checkbox
                            checked={task.done}
                            onCheckedChange={() => toggleTask(task.id)}
                            className="mt-0.5"
                          />
                          <span
                            className={cn(
                              "leading-snug",
                              task.done
                                ? "text-[#94A3B8] line-through"
                                : "text-[#0F172A]"
                            )}
                          >
                            {task.title}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "calendar" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Sample Unified Calendar
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Date-only external deadlines stay date-only; personal study
                        blocks remain editable.
                      </p>
                    </div>
                    <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5">
                      <button
                        type="button"
                        onClick={() => setCalendarMode("week")}
                        className={cn(
                          "rounded px-2.5 py-1 text-xs font-medium cursor-pointer",
                          calendarMode === "week"
                            ? "bg-white text-[#0F172A] shadow-xs"
                            : "text-[#64748B]"
                        )}
                      >
                        Week Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalendarMode("agenda")}
                        className={cn(
                          "rounded px-2.5 py-1 text-xs font-medium cursor-pointer",
                          calendarMode === "agenda"
                            ? "bg-white text-[#0F172A] shadow-xs"
                            : "text-[#64748B]"
                        )}
                      >
                        Agenda List
                      </button>
                    </div>
                  </div>

                  {calendarMode === "week" ? (
                    <div className="grid gap-2 sm:grid-cols-5">
                      {[
                        {
                          day: "Mon 21",
                          items: [
                            { title: "SQL Window Lab", tone: "bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]" },
                          ],
                        },
                        {
                          day: "Tue 22",
                          items: [
                            { title: "DSA 2 Problems", tone: "bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]" },
                          ],
                        },
                        {
                          day: "Wed 23",
                          items: [
                            { title: "Mock OA · 18:00", tone: "bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE]" },
                          ],
                        },
                        {
                          day: "Thu 24",
                          items: [
                            { title: "Reminder: 4d left", tone: "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]" },
                          ],
                        },
                        {
                          day: "Mon 28",
                          items: [
                            { title: "Atlassian Deadline", tone: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]" },
                          ],
                        },
                      ].map((col) => (
                        <div
                          key={col.day}
                          className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                        >
                          <div className="text-xs font-semibold text-[#0F172A]">
                            {col.day}
                          </div>
                          <div className="mt-2 space-y-1.5">
                            {col.items.map((ev) => (
                              <div
                                key={ev.title}
                                className={cn(
                                  "rounded border px-2 py-1.5 text-[11px] font-medium",
                                  ev.tone
                                )}
                              >
                                {ev.title}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
                      {[
                        { date: "Dec 23 · 18:00", label: "Practice Assessment Simulation", cat: "Interview / OA" },
                        { date: "Dec 28 · All-day", label: "Atlassian SWE Intern Deadline (Date-only)", cat: "Opportunity Deadline" },
                        { date: "Jan 10 · All-day", label: "KPIT Sparkle Registration Closes", cat: "Hackathon" },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                        >
                          <span className="font-medium text-[#0F172A]">{row.label}</span>
                          <div className="flex items-center gap-2">
                            <Badge>{row.cat}</Badge>
                            <span className="tabular-nums text-[#64748B]">{row.date}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === "skills" && (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-[#E2E8F0] p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Data Analytics · 60-Day Sample Tracker
                      </h3>
                      <Badge variant="success">64% Complete</Badge>
                    </div>
                    <Progress value={64} className="mt-3 h-2" />
                    <ul className="mt-4 space-y-2 text-xs text-[#475569]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                        Module 1: SQL Aggregations &amp; Joins (Completed)
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                        Module 2: Python Pandas &amp; Data Cleaning (Completed)
                      </li>
                      <li className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-[#4F46E5]" />
                        Module 3: Cohort Dashboards &amp; Statistical Testing (In Progress)
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      DSA &amp; Coding Practice Log (Sample)
                    </h3>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-md border border-[#E2E8F0] bg-white p-2.5">
                        <div className="text-lg font-semibold tabular-nums text-[#0F172A]">
                          42
                        </div>
                        <div className="text-[11px] text-[#64748B]">Unique Solved</div>
                      </div>
                      <div className="rounded-md border border-[#E2E8F0] bg-white p-2.5">
                        <div className="text-lg font-semibold tabular-nums text-[#16A34A]">
                          12d
                        </div>
                        <div className="text-[11px] text-[#64748B]">Streak</div>
                      </div>
                      <div className="rounded-md border border-[#E2E8F0] bg-white p-2.5">
                        <div className="text-lg font-semibold tabular-nums text-[#4F46E5]">
                          2/day
                        </div>
                        <div className="text-[11px] text-[#64748B]">Daily Target</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "assets" && (
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="rounded-lg border border-[#E2E8F0] p-4">
                    <Badge variant="brand">Demonstrated Skills</Badge>
                    <p className="mt-2 text-sm font-semibold text-[#0F172A]">
                      TypeScript, PostgreSQL, Python
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Backed by 3 shipped projects &amp; 2 verified certificates.
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] p-4">
                    <Badge variant="success">Hackathon Certificates</Badge>
                    <p className="mt-2 text-sm font-semibold text-[#0F172A]">
                      Smart Transit — Finalist
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Verification link &amp; project repo attached.
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E2E8F0] p-4">
                    <Badge variant="info">Portfolio Visibility</Badge>
                    <p className="mt-2 text-sm font-semibold text-[#0F172A]">
                      Private by Default
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Publish role-specific snapshots only when you opt in.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === "ai" && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#4F46E5]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                    <span>Sample Daily Intelligence Briefing</span>
                  </div>
                  <p className="mt-2 text-sm font-medium text-[#0F172A]">
                    &ldquo;You have 1 verified internship deadline in 23 days (Atlassian),
                    2 DSA problems queued today, and 1 SQL window-function lab pending.&rdquo;
                  </p>
                  <p className="mt-2 text-xs text-[#64748B]">
                    AI Intelligence never alters your calendar or submits applications
                    without explicit confirmation.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
