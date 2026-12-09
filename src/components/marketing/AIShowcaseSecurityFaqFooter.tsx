"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  Download,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FAQ_ITEMS, SAMPLE_AI_PROMPTS } from "@/lib/constants/landing-data";
import { cn } from "@/lib/utils";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Discover",
    desc: "Monitor your saved career pages, run search-grounded discovery, and inspect public social/YouTube announcements.",
  },
  {
    step: "02",
    title: "Verify",
    desc: "Confirm official registration links, active editions, eligibility rules, and exact published deadlines.",
  },
  {
    step: "03",
    title: "Organize",
    desc: "Project deadlines to your unified calendar, schedule multi-offset cloud reminders, and plan daily tasks.",
  },
  {
    step: "04",
    title: "Learn",
    desc: "Turn skill gaps and certification targets into structured roadmaps, DSA logs, and spaced revision.",
  },
  {
    step: "05",
    title: "Showcase",
    desc: "Package verified certificates, projects, and skills into role-specific portfolios you control.",
  },
];

const SECURITY_PILLARS = [
  {
    icon: Lock,
    title: "Private Workspaces",
    desc: "PostgreSQL Row Level Security isolates every user's opportunities, notes, tasks, and files.",
  },
  {
    icon: KeyRound,
    title: "Secure Authentication",
    desc: "Supabase Auth with Google OAuth, email verification, and HTTP-only session cookies.",
  },
  {
    icon: EyeOff,
    title: "User-Controlled Visibility",
    desc: "Career assets stay private by default; portfolios only publish items you explicitly select.",
  },
  {
    icon: Bot,
    title: "Server-Side AI Integration",
    desc: "Gemini API keys remain strictly server-side with schema validation and prompt-injection fencing.",
  },
  {
    icon: Download,
    title: "Full Data Ownership & Export",
    desc: "Export your workspace data or permanently delete your account whenever you choose.",
  },
  {
    icon: ShieldCheck,
    title: "Source Verification",
    desc: "SSRF URL protection and official-domain verification keep external inputs safe and honest.",
  },
];

export function AIShowcaseSecurityFaqFooter() {
  const [selectedPromptId, setSelectedPromptId] = React.useState(
    SAMPLE_AI_PROMPTS[0]!.id
  );
  const activePrompt =
    SAMPLE_AI_PROMPTS.find((p) => p.id === selectedPromptId) ??
    SAMPLE_AI_PROMPTS[0]!;

  const githubUrl = process.env.NEXT_PUBLIC_GITHUB_REPO_URL;

  return (
    <>
      {/* Section 13: AI Intelligence Showcase */}
      <section id="ai-showcase" className="border-b border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <Badge variant="brand" className="mb-3">
                AI Intelligence Showcase · Sample Responses
              </Badge>
              <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
                Context-aware Gemini intelligence across your entire workspace.
              </h2>
              <p className="mt-2 text-sm text-[#64748B] sm:text-base">
                Select any example prompt below to preview how OppSync connects
                verified opportunities, coding journals, and career assets.
              </p>
            </div>
            <span className="text-xs text-[#64748B]">
              Pre-authored example responses (not live AI output)
            </span>
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Prompt Selector */}
            <div className="min-w-0 space-y-2 lg:col-span-5">
              {SAMPLE_AI_PROMPTS.map((item) => {
                const selected = item.id === activePrompt.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedPromptId(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer",
                      selected
                        ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#CBD5E1]"
                    )}
                  >
                    <span>{item.prompt}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                );
              })}
            </div>

            {/* Conversational Response Card */}
            <div className="min-w-0 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A]">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#4F46E5] text-white">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                  <span>OppSync AI Assistant</span>
                </div>
                <Badge variant="info">{activePrompt.contextTag}</Badge>
              </div>

              <div className="mt-4 rounded-lg border border-[#E2E8F0] bg-white p-4">
                <div className="text-xs font-medium text-[#64748B]">
                  Prompt: &ldquo;{activePrompt.prompt}&rdquo;
                </div>
                <h3 className="mt-2 text-sm font-semibold text-[#0F172A]">
                  {activePrompt.responseTitle}
                </h3>
                <ul className="mt-3 space-y-2">
                  {activePrompt.bullets.map((b) => (
                    <li
                      key={b}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[#475569]"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 rounded-md border border-[#C7D2FE] bg-[#EEF2FF]/60 px-3 py-2 text-xs text-[#4338CA]">
                  <span className="font-semibold">Suggested Next Action:</span>{" "}
                  {activePrompt.recommendedAction}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 14: How It Works, Security & FAQ */}
      <section
        id="how-it-works"
        className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20"
      >
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <Badge className="mb-3">How OppSync Works</Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A]">
              Five disciplined steps from discovery to offer.
            </h2>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {WORKFLOW_STEPS.map((w) => (
              <div
                key={w.step}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4"
              >
                <span className="font-mono text-xs font-semibold text-[#4F46E5]">
                  {w.step}
                </span>
                <h3 className="mt-2 text-sm font-semibold text-[#0F172A]">
                  {w.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                  {w.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Security & Privacy */}
          <div id="security" className="mt-20">
            <div className="max-w-2xl">
              <Badge variant="success" className="mb-3">
                Security &amp; Privacy Architecture
              </Badge>
              <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#0F172A] sm:text-3xl">
                Built around data isolation and transparent boundaries.
              </h2>
              <p className="mt-2 text-sm text-[#64748B]">
                We document our actual engineering controls honestly—without
                inflated claims or unverified compliance badges.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {SECURITY_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-5"
                  >
                    <Icon className="h-5 w-5 text-[#4F46E5]" aria-hidden="true" />
                    <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* FAQ Accordion */}
          <div id="faq" className="mt-20">
            <div className="mx-auto max-w-3xl">
              <div className="text-center">
                <Badge className="mb-3">Frequently Asked Questions</Badge>
                <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#0F172A] sm:text-3xl">
                  Clear answers about how OppSync works.
                </h2>
              </div>

              <div className="mt-8 rounded-xl border border-[#E2E8F0] bg-white px-6 py-2">
                <Accordion type="single" collapsible>
                  {FAQ_ITEMS.map((item, idx) => (
                    <AccordionItem
                      key={item.q}
                      value={`faq-${idx}`}
                      className={idx === FAQ_ITEMS.length - 1 ? "border-b-0" : ""}
                    >
                      <AccordionTrigger>{item.q}</AccordionTrigger>
                      <AccordionContent>{item.a}</AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 15: Final CTA & Footer */}
      <section className="border-b border-[#E2E8F0] bg-white py-20">
        <div className="mx-auto max-w-[1200px] px-4 text-center sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-6 py-12 sm:px-10">
            <Badge variant="brand" className="mb-4">
              <Sparkles className="h-3 w-3" />
              Discover. Organize. Learn. Achieve. Showcase.
            </Badge>
            <h2 className="text-3xl font-semibold tracking-[-0.025em] text-[#0F172A] sm:text-4xl">
              Build your future with intention.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#64748B] sm:text-base">
              Discover more opportunities, stay organized, develop your skills and
              showcase your achievements with one intelligent workspace.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button size="xl" asChild>
                <Link href="/sign-up">
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="xl" variant="outline" asChild>
                <Link href="/sign-in">Sign In to Workspace</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#F8FAFC] py-12">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <OppSyncLogo size="md" />
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#64748B]">
                OppSync — Autonomous AI Career &amp; Productivity OS. Built for
                clarity, verified discovery, and intentional skill progression.
              </p>
              <div className="mt-4 flex items-center gap-2 text-[11px] text-[#64748B]">
                <Database className="h-3.5 w-3.5 text-[#4F46E5]" />
                <span>Next.js · Supabase PostgreSQL · Gemini AI</span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                Product
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#64748B]">
                <li>
                  <a href="#product-preview" className="hover:text-[#0F172A]">
                    Opportunities
                  </a>
                </li>
                <li>
                  <a href="#internship-intelligence" className="hover:text-[#0F172A]">
                    Internship Tracker
                  </a>
                </li>
                <li>
                  <a href="#skill-showcase" className="hover:text-[#0F172A]">
                    Skill Tracker
                  </a>
                </li>
                <li>
                  <a href="#career-assets" className="hover:text-[#0F172A]">
                    Career Assets
                  </a>
                </li>
                <li>
                  <a href="#ai-showcase" className="hover:text-[#0F172A]">
                    AI Intelligence
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                Resources
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#64748B]">
                <li>
                  <Link href="/help" className="hover:text-[#0F172A]">
                    Help Center
                  </Link>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#0F172A]">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-[#0F172A]">
                    FAQ
                  </a>
                </li>
                {githubUrl ? (
                  <li>
                    <a
                      href={githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#0F172A]"
                    >
                      GitHub
                    </a>
                  </li>
                ) : null}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0F172A]">
                Legal &amp; Company
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#64748B]">
                <li>
                  <Link href="/privacy" className="hover:text-[#0F172A]">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms" className="hover:text-[#0F172A]">
                    Terms of Service
                  </Link>
                </li>
                <li>
                  <a href="#security" className="hover:text-[#0F172A]">
                    About OppSync Security
                  </a>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-[#0F172A]">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B] sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} OppSync. All rights reserved.</span>
            <span>All landing page metrics &amp; cards shown are labeled sample data.</span>
          </div>
        </div>
      </footer>
    </>
  );
}
