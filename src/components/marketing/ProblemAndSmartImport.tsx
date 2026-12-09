"use client";

import * as React from "react";
import {
  ArrowRight,
  BellRing,
  Bot,
  CalendarDays,
  CheckCircle2,
  Compass,
  FolderX,
  Globe,
  Link2Off,
  Play,
  ShieldCheck,
  Sparkles,
  Youtube,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  SMART_IMPORT_PRESETS,
  SMART_IMPORT_STAGES,
} from "@/lib/constants/landing-data";
import { cn } from "@/lib/utils";

const PROBLEMS = [
  {
    title: "Opportunities scattered across 20+ portals",
    detail: "Company career pages, Unstop, Devpost, Meetup, and newsletters drift out of sync.",
  },
  {
    title: "Missed registration deadlines",
    detail: "Deadlines sit buried in screenshots or tabs until applications close.",
  },
  {
    title: "Important links lost in messaging apps",
    detail: "Forwarded internship announcements disappear in group chats within hours.",
  },
  {
    title: "Difficulty verifying genuine internships",
    detail: "Hard to tell official openings from reposted, expired, or unverified listings.",
  },
  {
    title: "Unorganized learning schedules",
    detail: "Roadmaps live in static docs detached from daily tasks and upcoming exams.",
  },
  {
    title: "Inconsistent coding practice",
    detail: "No structured mistake journal or spaced revision for solved DSA patterns.",
  },
  {
    title: "Certificates trapped in local folders",
    detail: "Hackathon badges, coursework, and project links stay disconnected.",
  },
  {
    title: "Hard-to-maintain portfolios",
    detail: "Updating role-specific resumes and recruiter links takes manual rework every time.",
  },
];

export function ProblemAndSmartImport() {
  const [selectedPresetId, setSelectedPresetId] = React.useState(
    SMART_IMPORT_PRESETS[0]!.id
  );
  const [activeStage, setActiveStage] = React.useState<number>(
    SMART_IMPORT_STAGES.length - 1
  );
  const [isAnimating, setIsAnimating] = React.useState(false);

  const preset =
    SMART_IMPORT_PRESETS.find((p) => p.id === selectedPresetId) ??
    SMART_IMPORT_PRESETS[0]!;

  const runDemoPipeline = React.useCallback((presetId: string) => {
    setSelectedPresetId(presetId);
    setActiveStage(0);
    setIsAnimating(true);
  }, []);

  React.useEffect(() => {
    if (!isAnimating) return;
    const timer = window.setTimeout(() => {
      setActiveStage((s) => {
        const next = Math.min(s + 1, SMART_IMPORT_STAGES.length - 1);
        if (next >= SMART_IMPORT_STAGES.length - 1) {
          setIsAnimating(false);
        }
        return next;
      });
    }, 260);
    return () => window.clearTimeout(timer);
  }, [activeStage, isAnimating]);

  return (
    <>
      {/* Section 5: The Problem OppSync Solves */}
      <section className="border-b border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge className="mb-3">Why OppSync Exists</Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
              Career momentum breaks when tools are fragmented.
            </h2>
            <p className="mt-2 text-sm text-[#64748B] sm:text-base">
              Students and engineers shouldn&apos;t need spreadsheets, chat bookmarks,
              sticky notes, and five disconnected apps just to stay ready.
            </p>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PROBLEMS.map((problem, idx) => (
              <div
                key={problem.title}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
                  <span className="tabular-nums">0{idx + 1}</span>
                  {idx % 2 === 0 ? (
                    <Link2Off className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                  ) : (
                    <FolderX className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
                  )}
                </div>
                <h3 className="mt-2.5 text-sm font-semibold text-[#0F172A]">
                  {problem.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                  {problem.detail}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/60 p-5 sm:flex-row sm:items-center">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                The Unified Workspace
              </div>
              <p className="mt-1 text-sm font-medium text-[#0F172A]">
                OppSync connects verified opportunity discovery directly to your
                calendar, tasks, skill roadmaps, and portfolio.
              </p>
            </div>
            <a
              href="#smart-import-demo"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#4F46E5] hover:text-[#4338CA]"
            >
              See Smart Import in action
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* Section 6: Smart Import Interactive Demo */}
      <section
        id="smart-import-demo"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Badge variant="brand" className="mb-3">
                Gemini Smart Import · Interactive Deterministic Demo
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                Paste an opportunity URL. Leave with a verified plan.
              </h2>
              <p className="mt-2 text-sm text-[#64748B] sm:text-base">
                Select a sample URL to watch how Smart Import extracts fields, checks
                official verification, and schedules calendar deadlines and reminders.
              </p>
            </div>
            <span className="text-xs text-[#64748B]">
              Deterministic sample output · No live API calls
            </span>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Input & Pipeline */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#64748B]">
                  Sample URLs:
                </span>
                {SMART_IMPORT_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => runDemoPipeline(item.id)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      selectedPresetId === item.id
                        ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-[#CBD5E1]"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 flex min-w-0 items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                <Globe className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                <code className="min-w-0 flex-1 truncate font-mono text-xs text-[#0F172A]">
                  {preset.url}
                </code>
                <Button
                  size="sm"
                  onClick={() => runDemoPipeline(preset.id)}
                  disabled={isAnimating}
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  {isAnimating ? "Running..." : "Simulate"}
                </Button>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {SMART_IMPORT_STAGES.map((stage, idx) => {
                  const completed = idx <= activeStage;
                  return (
                    <div
                      key={stage}
                      className={cn(
                        "rounded-md border px-2.5 py-2 text-[11px] font-medium transition-colors",
                        completed
                          ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#16A34A]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] text-[#94A3B8]"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="tabular-nums">0{idx + 1}</span>
                        {completed && <CheckCircle2 className="h-3 w-3" />}
                      </div>
                      <div className="mt-1 leading-tight">{stage}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Resulting Structured Card */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="brand">{preset.category}</Badge>
                  <Badge variant="success">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {preset.verificationStatus}
                  </Badge>
                  <Badge variant={preset.priority === "Critical" ? "error" : "warning"}>
                    {preset.priority} Priority
                  </Badge>
                </div>
                <span className="text-[11px] text-[#64748B]">Sample Output</span>
              </div>

              <h3 className="mt-3 text-base font-semibold text-[#0F172A]">
                {preset.title}
              </h3>
              <p className="text-xs font-medium text-[#4F46E5]">
                {preset.organization}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                {preset.description}
              </p>

              <dl className="mt-4 grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[11px] font-medium text-[#64748B]">
                    Eligibility
                  </dt>
                  <dd className="mt-0.5 text-[#0F172A]">{preset.eligibility}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-[#64748B]">
                    Published Deadline
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#DC2626]">
                    {preset.deadline}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-[#64748B]">
                    Official Source
                  </dt>
                  <dd className="mt-0.5 text-[#0F172A]">{preset.officialSource}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-medium text-[#64748B]">
                    Calendar &amp; Reminders
                  </dt>
                  <dd className="mt-0.5 text-[#0F172A]">
                    {preset.reminderOffsets.join(" · ")}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Section 7: Autonomous Opportunity Discovery */}
      <section
        id="discovery-engine"
        className="border-b border-[#E2E8F0] bg-white py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="info" className="mb-3">
              Autonomous Opportunity Discovery Architecture
            </Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
              From raw web sources to verified workspace actions
            </h2>
            <p className="mt-2 text-sm text-[#64748B] sm:text-base">
              Three compliant discovery channels feed into Gemini extraction and a
              strict verification gate before entering your active tracker.
            </p>
          </div>

          <div className="mt-10 grid items-center gap-4 lg:grid-cols-3">
            {/* 3 Discovery Channels */}
            <div className="space-y-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Globe className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
                  1. User-Provided Websites
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Company career pages, Unstop, Devpost, Luma, and university portals
                  monitored dynamically.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Compass className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  2. Autonomous AI Internet Discovery
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Search-grounded discovery tailored to your graduation year,
                  location, and target roles.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Youtube className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                  3. Public Social &amp; YouTube Discovery
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Public announcements &amp; supported YouTube videos cross-checked
                  against official pages.
                </p>
              </div>
            </div>

            {/* Center Pipeline */}
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#C7D2FE] bg-[#EEF2FF]/50 p-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#4F46E5] text-white">
                <Bot className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Gemini Intelligence + Verification Gate
              </h3>
              <p className="text-xs leading-relaxed text-[#475569]">
                Extracts structured metadata, verifies official registration links
                and active editions, and filters out expired or suspicious URLs.
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                <Badge variant="success">Official Source Check</Badge>
                <Badge variant="brand">Eligibility Match</Badge>
                <Badge variant="info">Deduplication</Badge>
              </div>
            </div>

            {/* Outputs */}
            <div className="space-y-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <Sparkles className="h-4 w-4 text-[#4F46E5]" aria-hidden="true" />
                  Smart Categorization &amp; Eligibility
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Routes items to Internship, Hackathon, or Event trackers with clear
                  eligibility status.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <CalendarDays className="h-4 w-4 text-[#16A34A]" aria-hidden="true" />
                  Calendar Synchronization
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Projects registration windows, OAs, and deadlines onto your
                  unified calendar.
                </p>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <BellRing className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                  Cloud Priority Notifications
                </div>
                <p className="mt-1 text-xs text-[#64748B]">
                  Schedules multi-offset alerts via Email, Web Push, and Telegram.
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-[#64748B]">
            Discovery respects platform policies and operates strictly on publicly
            accessible sources, configured URLs, and supported APIs—never bypassing
            private accounts, authentication walls, or CAPTCHAs.
          </p>
        </div>
      </section>
    </>
  );
}
