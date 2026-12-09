"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Briefcase,
  CalendarDays,
  ChevronDown,
  FolderKanban,
  GraduationCap,
  Menu,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { OppSyncLogo } from "@/components/shared/OppSyncLogo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const PRODUCT_LINKS = [
  {
    label: "Opportunity & Internship Tracker",
    href: "#product-preview",
    icon: Briefcase,
    desc: "Verified discovery and pipeline tracking",
  },
  {
    label: "Hackathon & Event Intelligence",
    href: "#discovery-engine",
    icon: Trophy,
    desc: "Flagship competitions & nearby tech events",
  },
  {
    label: "Smart Calendar & Task OS",
    href: "#calendar-productivity",
    icon: CalendarDays,
    desc: "Deadlines, study blocks, and reminders",
  },
  {
    label: "AI Skill & DSA Tracker",
    href: "#skill-showcase",
    icon: GraduationCap,
    desc: "Custom roadmaps, streaks, and coding logs",
  },
  {
    label: "Career Assets & Portfolio",
    href: "#career-assets",
    icon: FolderKanban,
    desc: "Certificates, projects, and recruiter links",
  },
  {
    label: "AI Intelligence Hub",
    href: "#ai-showcase",
    icon: Bot,
    desc: "Smart Import, Skill Gap, and AI Coach",
  },
];

const SOLUTION_LINKS = [
  {
    label: "University & Internship Seekers",
    href: "#internship-intelligence",
    desc: "Eligibility clarity & preparation roadmaps",
  },
  {
    label: "Hackathon Builders",
    href: "#features-bento",
    desc: "Location discovery, team milestones & certificates",
  },
  {
    label: "Job-Ready Engineers",
    href: "#career-assets",
    desc: "Role-tailored portfolios & verifiable proof-of-work",
  },
];

export function MarketingNavbar() {
  const [scrolled, setScrolled] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {/* Section 1: Announcement Bar */}
      <div className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-center gap-2 px-4 py-2 text-center text-xs text-[#475569] sm:px-6">
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#C7D2FE] bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-medium text-[#4F46E5]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI Career OS
          </span>
          <span>
            Introducing OppSync — Your AI-powered career and productivity workspace.
          </span>
          <a
            href="#product-preview"
            className="hidden items-center gap-1 font-medium text-[#4F46E5] hover:text-[#4338CA] sm:inline-flex"
          >
            Explore product
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Section 2: Sticky Navigation */}
      <header
        className={cn(
          "sticky top-0 z-40 w-full border-b transition-colors duration-200",
          scrolled
            ? "border-[#E2E8F0] bg-white/95 backdrop-blur-sm shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
            : "border-transparent bg-white/90"
        )}
      >
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link
              href="/"
              aria-label="OppSync Home"
              className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            >
              <OppSyncLogo size="md" />
            </Link>

            <nav
              aria-label="Primary Navigation"
              className="hidden items-center gap-1 lg:flex"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
                  >
                    Product
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-80 p-2">
                  <DropdownMenuLabel>Core Workspace Modules</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {PRODUCT_LINKS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <DropdownMenuItem key={item.label} asChild>
                        <a href={item.href} className="flex items-start gap-3 py-2">
                          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#4F46E5]">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="flex flex-col">
                            <span className="text-xs font-semibold text-[#0F172A]">
                              {item.label}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {item.desc}
                            </span>
                          </span>
                        </a>
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>

              <a
                href="#features-bento"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                Features
              </a>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] cursor-pointer"
                  >
                    Solutions
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-72 p-2">
                  <DropdownMenuLabel>Built for Career Stages</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {SOLUTION_LINKS.map((item) => (
                    <DropdownMenuItem key={item.label} asChild>
                      <a href={item.href} className="flex flex-col items-start py-2">
                        <span className="text-xs font-semibold text-[#0F172A]">
                          {item.label}
                        </span>
                        <span className="text-[11px] text-[#64748B]">{item.desc}</span>
                      </a>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <a
                href="#ai-showcase"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                AI Intelligence
              </a>
              <a
                href="#how-it-works"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                How It Works
              </a>
              <a
                href="#faq"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                FAQ
              </a>
            </nav>
          </div>

          <div className="hidden items-center gap-2.5 lg:flex">
            <Button variant="ghost" size="sm" asChild>
              <Link href="/sign-in">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/sign-up">
                Get Started
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>

          <button
            type="button"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] lg:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="border-t border-[#E2E8F0] bg-white px-4 py-4 lg:hidden">
            <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
              {[
                { label: "Product", href: "#product-preview" },
                { label: "Features", href: "#features-bento" },
                { label: "Solutions", href: "#internship-intelligence" },
                { label: "AI Intelligence", href: "#ai-showcase" },
                { label: "How It Works", href: "#how-it-works" },
                { label: "FAQ", href: "#faq" },
              ].map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-md px-3 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                >
                  {link.label}
                </a>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3">
                <Button variant="outline" asChild className="w-full">
                  <Link href="/sign-in" onClick={() => setMobileOpen(false)}>
                    Sign In
                  </Link>
                </Button>
                <Button asChild className="w-full">
                  <Link href="/sign-up" onClick={() => setMobileOpen(false)}>
                    Get Started
                  </Link>
                </Button>
              </div>
            </nav>
          </div>
        )}
      </header>
    </>
  );
}
