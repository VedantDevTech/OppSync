"use client";

import * as React from "react";
import {
  Award,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FolderGit2,
  Lock,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { SKILL_TRACKER_PRESETS } from "@/lib/constants/landing-data";
import { cn } from "@/lib/utils";

const CALENDAR_VIEWS = ["Month", "Week", "Agenda"] as const;

export function SkillCalendarAssetsShowcase() {
  const [selectedSkillId, setSelectedSkillId] = React.useState(
    SKILL_TRACKER_PRESETS[0]!.id
  );
  const [checkedMap, setCheckedMap] = React.useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const preset of SKILL_TRACKER_PRESETS) {
      for (const topic of preset.topics) {
        initial[topic.id] = topic.defaultDone;
      }
    }
    return initial;
  });

  const [calView, setCalView] =
    React.useState<(typeof CALENDAR_VIEWS)[number]>("Week");

  const activePreset =
    SKILL_TRACKER_PRESETS.find((p) => p.id === selectedSkillId) ??
    SKILL_TRACKER_PRESETS[0]!;

  const doneCount = activePreset.topics.filter((t) => checkedMap[t.id]).length;
  const pct = Math.round((doneCount / activePreset.topics.length) * 100);

  return (
    <>
      {/* Section 10: Skill Tracker Interactive Showcase */}
      <section
        id="skill-showcase"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Badge variant="brand" className="mb-3">
                Skill Tracker &amp; AI Custom Builder · Sample Demo
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                Describe your goal. Follow a living roadmap.
              </h2>
              <p className="mt-2 text-sm text-[#64748B] sm:text-base">
                Pick a category below and check off sample topics to see how daily
                checklists update roadmap progress and revision targets.
              </p>
            </div>
            <span className="text-xs text-[#64748B]">Sample interactive tracker</span>
          </div>

          {/* 8 Sample Categories */}
          <div className="mt-6 flex flex-wrap gap-2">
            {SKILL_TRACKER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedSkillId(preset.id)}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  selectedSkillId === preset.id
                    ? "border-[#4F46E5] bg-[#4F46E5] text-white"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                )}
              >
                {preset.name}
              </button>
            ))}
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-12">
            {/* Prompt & Milestones */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
              <div className="text-xs font-medium text-[#64748B]">
                Natural-Language Tracker Prompt
              </div>
              <div className="mt-2 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF]/60 p-3.5 text-sm font-medium text-[#0F172A]">
                &ldquo;{activePreset.prompt}&rdquo;
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] text-[#64748B]">Target Horizon</div>
                  <div className="mt-0.5 text-sm font-semibold tabular-nums text-[#0F172A]">
                    {activePreset.targetDays} Days
                  </div>
                </div>
                <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <div className="text-[11px] text-[#64748B]">Daily Commitment</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#0F172A]">
                    {activePreset.dailyTarget}
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <div className="text-xs font-semibold text-[#0F172A]">
                  Weekly Milestones &amp; Revision Plan
                </div>
                <ul className="mt-2.5 space-y-2">
                  {activePreset.milestones.map((m) => (
                    <li
                      key={m}
                      className="flex items-start gap-2 text-xs text-[#475569]"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
                      <span>{m}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Interactive Checklist & Progress Analytics */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F172A]">
                    {activePreset.name} — Today&apos;s Topic Checklist
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Toggle checkboxes to update sample progress
                  </p>
                </div>
                <Badge variant={pct === 100 ? "success" : "brand"}>
                  {pct}% Complete ({doneCount}/{activePreset.topics.length})
                </Badge>
              </div>

              <Progress value={pct} className="mt-3 h-2" />

              <div className="mt-4 space-y-2.5">
                {activePreset.topics.map((topic) => {
                  const checked = Boolean(checkedMap[topic.id]);
                  return (
                    <label
                      key={topic.id}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 transition-colors hover:border-[#CBD5E1]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() =>
                            setCheckedMap((prev) => ({
                              ...prev,
                              [topic.id]: !prev[topic.id],
                            }))
                          }
                        />
                        <span
                          className={cn(
                            "text-xs font-medium",
                            checked
                              ? "text-[#94A3B8] line-through"
                              : "text-[#0F172A]"
                          )}
                        >
                          {topic.title}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#64748B]">
                        {topic.duration}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#475569]">
                <span>Spaced Repetition: Next review queued in 3 days</span>
                <span className="font-medium text-[#16A34A]">
                  Synced to Daily Task Tracker
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 11: Smart Calendar & Productivity Showcase */}
      <section
        id="calendar-productivity"
        className="border-b border-[#E2E8F0] bg-white py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Badge variant="info" className="mb-3">
                Unified Calendar &amp; Daily Execution · Sample View
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                Opportunity deadlines and daily study blocks in one place.
              </h2>
              <p className="mt-2 text-sm text-[#64748B] sm:text-base">
                Avoid scheduling conflicts between university exams, internship
                assessments, hackathon rounds, and daily DSA sessions.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
              {CALENDAR_VIEWS.map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setCalView(view)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer",
                    calView === view
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#64748B]"
                  )}
                >
                  {view}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 lg:col-span-8">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <CalendarDays className="h-4 w-4 text-[#4F46E5]" />
                  {calView} View — Sample Schedule
                </span>
                <span className="text-[#64748B]">Timezone: Asia/Kolkata</span>
              </div>

              {calView === "Month" ? (
                <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px]">
                  {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                    <div key={d} className="py-1 font-medium text-[#64748B]">
                      {d}
                    </div>
                  ))}
                  {Array.from({ length: 14 }, (_, idx) => {
                    const day = idx + 15;
                    const event =
                      day === 18
                        ? { label: "AWS Day", cls: "bg-[#EFF6FF] text-[#2563EB]" }
                        : day === 22
                          ? { label: "DBMS Exam", cls: "bg-[#FFFBEB] text-[#D97706]" }
                          : day === 28
                            ? { label: "Atlassian Due", cls: "bg-[#FEF2F2] text-[#DC2626]" }
                            : null;
                    return (
                      <div
                        key={day}
                        className="min-w-0 min-h-[64px] rounded-md border border-[#E2E8F0] bg-white p-1.5 text-left"
                      >
                        <div className="tabular-nums font-medium text-[#0F172A]">
                          {day}
                        </div>
                        {event && (
                          <div
                            className={cn(
                              "mt-1 truncate rounded px-1 py-0.5 text-[10px] font-medium",
                              event.cls
                            )}
                          >
                            {event.label}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : calView === "Week" ? (
                <div className="mt-4 space-y-2">
                  {[
                    {
                      time: "08:30 – 09:15",
                      title: "DSA Coding Practice (2 Medium Problems)",
                      tag: "Skill Tracker",
                      cls: "border-[#BBF7D0] bg-[#F0FDF4] text-[#16A34A]",
                    },
                    {
                      time: "14:00 – 15:30",
                      title: "Certification Exam Prep: Cloud Networking Lab",
                      tag: "Certification",
                      cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#D97706]",
                    },
                    {
                      time: "18:00 – 19:00",
                      title: "Online Assessment Window — Sample Tech Corp",
                      tag: "Assessment",
                      cls: "border-[#C7D2FE] bg-[#EEF2FF] text-[#4F46E5]",
                    },
                    {
                      time: "All-day · Dec 28",
                      title: "Atlassian SWE Intern Application Deadline",
                      tag: "Deadline",
                      cls: "border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {item.time}
                        </span>
                        <span className="font-medium text-[#0F172A]">
                          {item.title}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "rounded border px-2 py-0.5 text-[11px] font-medium",
                          item.cls
                        )}
                      >
                        {item.tag}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {[
                    "Dec 22 · University DBMS Examination (09:30 IST)",
                    "Dec 24 · Priority Reminder: 4 days before Atlassian deadline",
                    "Dec 28 · Internship Application Deadline (Date-only)",
                    "Jan 10 · KPIT Sparkle Round 1 Submission",
                  ].map((row) => (
                    <div
                      key={row}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
                    >
                      {row}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Connected Daily Task & Reminder Preview */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Connected Tasks &amp; Alerts
                </h3>
                <BellRing className="h-4 w-4 text-[#D97706]" />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                No duplicate records across Calendar, Tasks, and Trackers.
              </p>
              <div className="mt-4 space-y-2.5">
                {[
                  {
                    title: "Submit KPIT Sparkle team abstract",
                    source: "From Hackathon Tracker",
                    offset: "Reminder: 3d before",
                  },
                  {
                    title: "Solve 2 Tree BFS DSA problems",
                    source: "From Skill Tracker",
                    offset: "Daily 08:30 Target",
                  },
                  {
                    title: "Attach updated Resume v3",
                    source: "From Career Assets",
                    offset: "Linked to Atlassian",
                  },
                ].map((task) => (
                  <div
                    key={task.title}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
                  >
                    <div className="font-medium text-[#0F172A]">{task.title}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#64748B]">
                      <span>{task.source}</span>
                      <span className="text-[#4F46E5]">{task.offset}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 12: Career Assets & Professional Portfolio */}
      <section
        id="career-assets"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge variant="success" className="mb-3">
              Career Assets &amp; Portfolio Builder · Sample Showcase
            </Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
              Keep your proof-of-work private—until you choose to share it.
            </h2>
            <p className="mt-2 text-sm text-[#64748B] sm:text-base">
              Organize projects, verified certificates, coding profiles, and skills
              in one private vault. Publish role-specific portfolios with granular
              asset visibility.
            </p>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Private Vault */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <span className="text-sm font-semibold text-[#0F172A]">
                  Private Career Assets Vault
                </span>
                <Badge>
                  <Lock className="h-3 w-3" />
                  Private by Default
                </Badge>
              </div>
              <div className="mt-4 space-y-2.5 text-xs">
                {[
                  { label: "Technical Skills", value: "12 tracked (8 evidence-backed)", vis: "Selected for SWE" },
                  { label: "Hackathon Certificates", value: "3 (Winner + Finalist + Participation)", vis: "Selected" },
                  { label: "Professional Certifications", value: "2 Cloud & SQL Credentials", vis: "Selected" },
                  { label: "Projects", value: "4 documented with GitHub & Live links", vis: "3 Selected" },
                  { label: "Leadership & Experience", value: "ACM Chapter Lead · Summer Project", vis: "Private" },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5"
                  >
                    <div>
                      <div className="font-medium text-[#0F172A]">{row.label}</div>
                      <div className="text-[11px] text-[#64748B]">{row.value}</div>
                    </div>
                    <Badge variant={row.vis === "Private" ? "default" : "success"}>
                      {row.vis}
                    </Badge>
                  </div>
                ))}
              </div>
            </div>

            {/* Adjacent Public Portfolio Preview */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded bg-[#EEF2FF] px-2 py-0.5 font-mono text-[#4F46E5]">
                    oppsync.app/u/sample-engineer
                  </span>
                  <span className="text-[#64748B]">Role View: Software Engineering</span>
                </div>
                <Button size="sm" variant="outline" type="button" className="h-7 text-xs">
                  <Download className="h-3 w-3" />
                  Resume PDF (Sample)
                </Button>
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Aarav Kulkarni (Sample Profile)
                    </h3>
                    <p className="text-xs text-[#64748B]">
                      B.Tech Computer Science · Backend, TypeScript &amp; Distributed
                      Systems
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Badge variant="brand">
                      <Code2 className="h-3 w-3" />
                      GitHub
                    </Badge>
                    <Badge variant="info">
                      <Sparkles className="h-3 w-3" />
                      Verified Credentials
                    </Badge>
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5">
                        <FolderGit2 className="h-3.5 w-3.5 text-[#4F46E5]" />
                        QueuePulse Distributed Monitor
                      </span>
                      <ExternalLink className="h-3 w-3 text-[#64748B]" />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                      TypeScript + PostgreSQL job telemetry service with automated
                      dead-letter recovery.
                    </p>
                  </div>

                  <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                      <span className="inline-flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-[#16A34A]" />
                        Smart Transit — National Finalist
                      </span>
                      <ExternalLink className="h-3 w-3 text-[#64748B]" />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#64748B]">
                      Verified hackathon certificate linked with live deployment &amp;
                      architecture notes.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
