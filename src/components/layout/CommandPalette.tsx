"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  BOTTOM_UTILITY_NAV,
  PRIMARY_SIDEBAR_MODULES,
} from "@/lib/constants/navigation";
import { OPPORTUNITY_STATUSES } from "@/lib/constants/opportunities";
import { ModuleIcon } from "@/components/layout/ModuleIcon";
import type { OpportunityRecord } from "@/types/opportunities";
import type {
  CalendarEventRecord,
  ReminderRecord,
  TaskRecord,
} from "@/types/productivity";

interface CommandItem {
  id: string;
  label: string;
  group: string;
  href: string;
  description: string;
  iconName?: React.ComponentProps<typeof ModuleIcon>["name"];
}

const ALL_COMMANDS: CommandItem[] = [
  {
    id: "quick-smart-import",
    label: "Smart Import with Gemini",
    group: "AI Quick Actions",
    href: "/ai-intelligence",
    description: "Extract, verify, and analyze URL, text, poster, or PDF",
    iconName: "Bot",
  },
  {
    id: "quick-add-career-source",
    label: "Add Career Source",
    group: "Internship Discovery",
    href: "/internships?section=career-sources",
    description: "Monitor a dynamic company career page or ATS board",
    iconName: "Briefcase",
  },
  {
    id: "quick-discover-internships",
    label: "Discover Internships Now",
    group: "Internship Discovery",
    href: "/internships?section=ai-discovery",
    description: "Run search-grounded internship discovery with Gemini",
    iconName: "Briefcase",
  },
  {
    id: "quick-create-search-agent",
    label: "Create Internship Search Agent",
    group: "Internship Discovery",
    href: "/internships?section=ai-discovery",
    description: "Configure a natural-language recurring AI Search Agent",
    iconName: "Bot",
  },
  {
    id: "quick-eligible-internships",
    label: "View Eligible Internships",
    group: "Internship Discovery",
    href: "/internships?section=eligibility-matching",
    description: "Inspect internship relevance breakdown and skill gaps",
    iconName: "Briefcase",
  },
  {
    id: "quick-target-companies",
    label: "View Target Companies",
    group: "Internship Discovery",
    href: "/internships?section=target-companies",
    description: "Manage followed organizations and career site monitors",
    iconName: "Briefcase",
  },
  {
    id: "quick-daily-internship-report",
    label: "View Daily Internship Report",
    group: "Internship Discovery",
    href: "/internships?section=history",
    description: "Read source scan logs and latest internship discovery report",
    iconName: "Briefcase",
  },
  {
    id: "quick-discover-hackathons",
    label: "Discover Hackathons Now",
    group: "Hackathon Discovery",
    href: "/hackathons?section=discover",
    description: "Run search-grounded hackathon discovery across corporate and college sites",
    iconName: "Trophy",
  },
  {
    id: "quick-add-hackathon-source",
    label: "Add Hackathon Source",
    group: "Hackathon Discovery",
    href: "/hackathons?section=sources",
    description: "Monitor Hack2skill, Unstop, Devpost, Devfolio, MLH, or IIT portals",
    iconName: "Trophy",
  },
  {
    id: "quick-follow-flagship",
    label: "Follow Flagship Competition",
    group: "Hackathon Discovery",
    href: "/hackathons?section=flagship",
    description: "Track recurring competitions like Imagine Cup, SIH, KPIT Sparkle, or EY Techathon",
    iconName: "Trophy",
  },
  {
    id: "quick-nearby-hackathons",
    label: "View Nearby Hackathons",
    group: "Hackathon Discovery",
    href: "/hackathons?section=nearby",
    description: "Configure home city, radius, and nearby offline hackathons",
    iconName: "Trophy",
  },
  {
    id: "quick-corporate-hackathons",
    label: "View Corporate Hackathons",
    group: "Hackathon Discovery",
    href: "/hackathons?section=corporate",
    description: "Explore corporate innovation challenges and open cohorts",
    iconName: "Trophy",
  },
  {
    id: "quick-university-hackathons",
    label: "View University Hackathons",
    group: "Hackathon Discovery",
    href: "/hackathons?section=university",
    description: "Browse IIT, NIT, IIIT, and university technical festival competitions",
    iconName: "Trophy",
  },
  {
    id: "quick-analyze-problem-statement",
    label: "Analyze Problem Statement",
    group: "Hackathon Preparation",
    href: "/hackathons?section=preparation",
    description: "Import official problem statements, analyze complexity, and ideate MVPs",
    iconName: "Trophy",
  },
  {
    id: "quick-upcoming-submissions",
    label: "View Upcoming Submissions",
    group: "Hackathon Participation",
    href: "/hackathons?section=teams-submissions",
    description: "Manage team skill gaps, competition rounds, and submission readiness",
    iconName: "Trophy",
  },
  {
    id: "quick-discover-events",
    label: "Discover Events Now",
    group: "Event Discovery",
    href: "/events?section=discover",
    description: "Run search-grounded discovery for conferences, workshops, and meetups",
    iconName: "Sparkles",
  },
  {
    id: "quick-add-event-source",
    label: "Add Event Source",
    group: "Event Discovery",
    href: "/events?section=sources",
    description: "Monitor Meetup, Luma, Eventbrite, Townscript, GDG, AWS, or `.ics` feeds",
    iconName: "Sparkles",
  },
  {
    id: "quick-follow-organizer",
    label: "Follow Organizer",
    group: "Event Discovery",
    href: "/events?section=organizers",
    description: "Follow developer communities and event organizers in your watchlist",
    iconName: "Sparkles",
  },
  {
    id: "quick-follow-flagship-event",
    label: "Follow Flagship Event",
    group: "Event Discovery",
    href: "/events?section=corporate",
    description: "Track recurring series like Google I/O, AWS re:Invent, Microsoft Build, NVIDIA GTC",
    iconName: "Sparkles",
  },
  {
    id: "quick-nearby-events",
    label: "View Nearby Events",
    group: "Event Discovery",
    href: "/events?section=nearby",
    description: "Filter offline and hybrid events by local/regional/national cities",
    iconName: "Sparkles",
  },
  {
    id: "quick-free-workshops",
    label: "View Free Workshops",
    group: "Event Discovery",
    href: "/events?section=workshops",
    description: "Discover hands-on developer workshops and webinars",
    iconName: "Sparkles",
  },
  {
    id: "quick-corporate-events",
    label: "View Corporate Events",
    group: "Event Discovery",
    href: "/events?section=corporate",
    description: "Browse official cloud and enterprise developer conferences",
    iconName: "Sparkles",
  },
  {
    id: "quick-community-events",
    label: "View Developer Community Events",
    group: "Event Discovery",
    href: "/events?section=community",
    description: "Explore GDG DevFest, AWS Community Days, CNCF, and meetup chapters",
    iconName: "Sparkles",
  },
  {
    id: "quick-my-upcoming-events",
    label: "View My Upcoming Events",
    group: "Event Attendance",
    href: "/events?section=my-events",
    description: "Manage registration, approval status, sessions, and learning journals",
    iconName: "Sparkles",
  },
  ...PRIMARY_SIDEBAR_MODULES.map((m) => ({
    id: m.id,
    label: m.label,
    group: "Workspace Modules",
    href: m.href,
    description: m.description,
    iconName: m.iconName,
  })),
  ...OPPORTUNITY_STATUSES.slice(0, 8).map((s) => ({
    id: `status-${s.value}`,
    label: `Filter: ${s.label} Opportunities`,
    group: "Application Status Filters",
    href: `/opportunities?status=${s.value}`,
    description: `Open Opportunity Tracker filtered by ${s.label}`,
    iconName: "Compass" as const,
  })),
  ...PRIMARY_SIDEBAR_MODULES.flatMap((m) =>
    (m.subsections ?? []).map((sub) => ({
      id: `${m.id}-${sub.id}`,
      label: `${m.label} → ${sub.label}`,
      group: "Module Subsections",
      href: sub.href,
      description: sub.description,
      iconName: m.iconName,
    }))
  ),
  ...BOTTOM_UTILITY_NAV.map((u) => ({
    id: u.id,
    label: u.label,
    group: "Account & Settings",
    href: u.href,
    description: `Open ${u.label}`,
    iconName: u.iconName,
  })),
];

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [oppResults, setOppResults] = React.useState<OpportunityRecord[]>([]);
  const [taskResults, setTaskResults] = React.useState<TaskRecord[]>([]);
  const [eventResults, setEventResults] = React.useState<CalendarEventRecord[]>(
    []
  );
  const [reminderResults, setReminderResults] = React.useState<ReminderRecord[]>(
    []
  );

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const enc = encodeURIComponent(q);
        const [oppRes, taskRes, calRes, remRes] = await Promise.all([
          fetch(`/api/v1/opportunities?q=${enc}&pageSize=5`),
          fetch(`/api/v1/tasks?q=${enc}`),
          fetch(`/api/v1/calendar?q=${enc}`),
          fetch(`/api/v1/reminders?q=${enc}`),
        ]);

        const oppJson = (await oppRes.json().catch(() => null)) as {
          data?: { items: OpportunityRecord[] };
        } | null;
        if (oppRes.ok && oppJson?.data) setOppResults(oppJson.data.items);

        const taskJson = (await taskRes.json().catch(() => null)) as {
          data?: { tasks: TaskRecord[] };
        } | null;
        if (taskRes.ok && taskJson?.data)
          setTaskResults(taskJson.data.tasks.slice(0, 4));

        const calJson = (await calRes.json().catch(() => null)) as {
          data?: { events: CalendarEventRecord[] };
        } | null;
        if (calRes.ok && calJson?.data)
          setEventResults(calJson.data.events.slice(0, 4));

        const remJson = (await remRes.json().catch(() => null)) as {
          data?: { reminders: ReminderRecord[] };
        } | null;
        if (remRes.ok && remJson?.data)
          setReminderResults(remJson.data.reminders.slice(0, 4));
      } catch {
        // Non-blocking search fallback
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery("");
      setOppResults([]);
      setTaskResults([]);
      setEventResults([]);
      setReminderResults([]);
    }
    onOpenChange(nextOpen);
  };

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_COMMANDS.slice(0, 12);
    return ALL_COMMANDS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [query]);

  const navigate = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="sr-only">
          <DialogTitle>Command Palette</DialogTitle>
        </DialogHeader>
        <div className="flex items-center border-b border-[#E2E8F0] px-3.5 py-2.5">
          <Search className="mr-2.5 h-4 w-4 shrink-0 text-[#64748B]" />
          <Input
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (val.trim().length < 2) {
                setOppResults([]);
                setTaskResults([]);
                setEventResults([]);
                setReminderResults([]);
              }
            }}
            placeholder="Search opportunities, tasks, events, reminders, or routes..."
            className="border-0 shadow-none focus-visible:ring-0 px-0 h-8"
            autoFocus
          />
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-2">
          {oppResults.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Your Saved Opportunities
              </div>
              {oppResults.map((opp) => (
                <button
                  key={opp.id}
                  type="button"
                  onClick={() => navigate(`/opportunities/${opp.id}`)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Compass className="h-4 w-4 shrink-0 text-[#4F46E5]" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#0F172A]">
                        {opp.title}
                      </div>
                      <div className="truncate text-[11px] text-[#64748B]">
                        {opp.organization || "No org"} ·{" "}
                        {opp.category?.name ?? "Opportunity"} ·{" "}
                        {opp.application_status}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          )}

          {taskResults.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Daily Tasks
              </div>
              {taskResults.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate("/daily-tasks")}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#0F172A]">
                      {t.title}
                    </div>
                    <div className="truncate text-[11px] text-[#64748B]">
                      Task · {t.status} {t.due_date ? `· Due ${t.due_date}` : ""}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          )}

          {eventResults.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Calendar Events
              </div>
              {eventResults.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => navigate("/calendar")}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#0F172A]">
                      {ev.title}
                    </div>
                    <div className="truncate text-[11px] text-[#64748B]">
                      Calendar · {ev.start_date ?? ev.start_at?.slice(0, 10) ?? ""}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          )}

          {reminderResults.length > 0 && (
            <div className="space-y-1">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Priority Reminders
              </div>
              {reminderResults.map((rem) => (
                <button
                  key={rem.id}
                  type="button"
                  onClick={() => navigate("/priority-reminders")}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[#0F172A]">
                      {rem.title}
                    </div>
                    <div className="truncate text-[11px] text-[#64748B]">
                      Reminder · {rem.priority} · {rem.status}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 &&
          oppResults.length === 0 &&
          taskResults.length === 0 &&
          eventResults.length === 0 &&
          reminderResults.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#64748B]">
              No matching opportunities or routes found.
            </p>
          ) : (
            <div className="space-y-1">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.href)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:bg-[#F8FAFC] focus-visible:outline-none cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.iconName && (
                      <ModuleIcon
                        name={item.iconName}
                        className="h-4 w-4 shrink-0 text-[#4F46E5]"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[#0F172A]">
                        {item.label}
                      </div>
                      <div className="truncate text-[11px] text-[#64748B]">
                        {item.description}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-[11px] text-[#64748B]">
          <span>Live Opportunity Search &amp; Route Navigation</span>
          <span>Esc to close</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
