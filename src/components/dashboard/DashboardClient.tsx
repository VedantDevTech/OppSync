"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  BellRing,
  Bot,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  FolderKanban,
  GraduationCap,
  Link2,
  Plus,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DASHBOARD_WIDGET_CATALOG,
  DEFAULT_DASHBOARD_WIDGET_ORDER,
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
} from "@/lib/constants/opportunities";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import {
  DeadlineBadge,
  StatusBadge,
} from "@/components/opportunities/OpportunityBadges";
import { OpportunityFormModal } from "@/components/opportunities/OpportunityFormModal";
import { QuickSaveUrlModal } from "@/components/opportunities/QuickSaveUrlModal";
import type { DashboardBundle } from "@/services/dashboard.service";
import type {
  ApplicationStatus,
  CustomFieldDefinition,
  OpportunityPriority,
  TagRecord,
} from "@/types/opportunities";
import { cn } from "@/lib/utils";

interface DashboardClientProps {
  initialBundle: DashboardBundle;
  userName: string;
  userEmail: string;
  userTimezone: string;
  tags: TagRecord[];
  customFields: CustomFieldDefinition[];
}

type DeadlineWindow = "today" | "tomorrow" | "7d" | "14d" | "30d";

export function DashboardClient({
  initialBundle,
  userName,
  userEmail,
  userTimezone,
  tags,
  customFields,
}: DashboardClientProps) {
  const router = useRouter();
  const [bundle, setBundle] = React.useState<DashboardBundle>(initialBundle);
  const [deadlineFilter, setDeadlineFilter] =
    React.useState<DeadlineWindow>("30d");
  const [recentCatFilter, setRecentCatFilter] = React.useState<string>("");

  const [addOpen, setAddOpen] = React.useState(false);
  const [quickSaveOpen, setQuickSaveOpen] = React.useState(false);
  const [smartImportOpen, setSmartImportOpen] = React.useState(false);
  const [smartImportQuickUrl, setSmartImportQuickUrl] = React.useState("");
  const [customizeOpen, setCustomizeOpen] = React.useState(false);

  const [widgetOrder, setWidgetOrder] = React.useState<string[]>(
    initialBundle.preferences.widget_order.length > 0
      ? initialBundle.preferences.widget_order
      : [...DEFAULT_DASHBOARD_WIDGET_ORDER]
  );
  const [hiddenWidgets, setHiddenWidgets] = React.useState<string[]>(
    initialBundle.preferences.hidden_widgets ?? []
  );
  const [density, setDensity] = React.useState<"compact" | "comfortable">(
    initialBundle.preferences.layout_density ?? "comfortable"
  );

  const reloadDashboard = React.useCallback(async () => {
    const res = await fetch("/api/v1/dashboard");
    const json = (await res.json().catch(() => null)) as {
      data?: DashboardBundle;
    } | null;
    if (res.ok && json?.data) {
      setBundle(json.data);
    }
  }, []);

  const saveCustomization = async (
    nextOrder: string[],
    nextHidden: string[],
    nextDensity: "compact" | "comfortable"
  ) => {
    setWidgetOrder(nextOrder);
    setHiddenWidgets(nextHidden);
    setDensity(nextDensity);
    await fetch("/api/v1/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widget_order: nextOrder,
        hidden_widgets: nextHidden,
        layout_density: nextDensity,
      }),
    });
  };

  const restoreDefaultLayout = async () => {
    const defOrder = [...DEFAULT_DASHBOARD_WIDGET_ORDER];
    setWidgetOrder(defOrder);
    setHiddenWidgets([]);
    setDensity("comfortable");
    await fetch("/api/v1/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset: true }),
    });
  };

  const moveWidget = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= widgetOrder.length) return;
    const copy = [...widgetOrder];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved!);
    saveCustomization(copy, hiddenWidgets, density);
  };

  const todayFormatted = React.useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: userTimezone,
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(new Date());
    } catch {
      return new Date().toDateString();
    }
  }, [userTimezone]);

  const filteredUpcoming = React.useMemo(() => {
    return bundle.upcomingDeadlines.filter((opp) => {
      const a = analyzeDeadline(opp, userTimezone);
      if (a.isPassed || a.daysRemaining === null) return false;
      if (deadlineFilter === "today") return a.daysRemaining === 0;
      if (deadlineFilter === "tomorrow") return a.daysRemaining <= 1;
      if (deadlineFilter === "7d") return a.daysRemaining <= 7;
      if (deadlineFilter === "14d") return a.daysRemaining <= 14;
      return a.daysRemaining <= 30;
    });
  }, [bundle.upcomingDeadlines, deadlineFilter, userTimezone]);

  const filteredRecent = React.useMemo(() => {
    if (!recentCatFilter) return bundle.recentOpportunities;
    return bundle.recentOpportunities.filter(
      (o) => o.category_id === recentCatFilter
    );
  }, [bundle.recentOpportunities, recentCatFilter]);

  const isCompact = density === "compact";

  const renderWidget = (widgetId: string) => {
    if (hiddenWidgets.includes(widgetId)) return null;

    switch (widgetId) {
      case "overview_metrics":
        return (
          <section key={widgetId} className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            {[
              { label: "Total Saved", value: bundle.metrics.totalSaved, href: "/opportunities" },
              { label: "Active Opportunities", value: bundle.metrics.activeOpportunities, href: "/opportunities?tab=active" },
              { label: "Important", value: bundle.metrics.importantOpportunities, href: "/important-opportunities" },
              { label: "Upcoming Deadlines", value: bundle.metrics.upcomingDeadlines, href: "/opportunities?tab=closing_soon" },
              { label: "Submitted Apps", value: bundle.metrics.applicationsSubmitted, href: "/opportunities?tab=applied" },
              { label: "Shortlisted", value: bundle.metrics.shortlistedApplications, href: "/opportunities?status=shortlisted" },
              { label: "Selected", value: bundle.metrics.selectedApplications, href: "/opportunities?status=selected" },
              { label: "Closing Soon (7d)", value: bundle.metrics.closingSoon, href: "/opportunities?tab=closing_soon" },
            ].map((m) => (
              <Link
                key={m.label}
                href={m.href}
                className={cn(
                  "rounded-xl border border-[#E2E8F0] bg-white transition-colors hover:border-[#4F46E5]/50",
                  isCompact ? "p-3" : "p-4"
                )}
              >
                <div className="text-xs font-medium text-[#64748B]">
                  {m.label}
                </div>
                <div className="mt-1.5 text-2xl font-semibold tabular-nums text-[#0F172A]">
                  {m.value}
                </div>
              </Link>
            ))}
          </section>
        );

      case "upcoming_deadlines":
        return (
          <Card key={widgetId}>
            <CardHeader className={isCompact ? "p-4 pb-2" : undefined}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Upcoming Deadlines</CardTitle>
                  <CardDescription>
                    Filtered by your timezone ({userTimezone}).
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: "today", label: "Today" },
                      { id: "tomorrow", label: "Tomorrow" },
                      { id: "7d", label: "7d" },
                      { id: "14d", label: "14d" },
                      { id: "30d", label: "30d" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDeadlineFilter(f.id)}
                      className={cn(
                        "rounded px-2 py-1 text-xs font-medium cursor-pointer",
                        deadlineFilter === f.id
                          ? "bg-[#4F46E5] text-white"
                          : "bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className={isCompact ? "p-4 pt-2" : undefined}>
              {filteredUpcoming.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748B]">
                  No deadlines in this window. Add opportunities with deadlines to
                  track countdowns here.
                </p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {filteredUpcoming.map((opp) => {
                    const safeUrl = sanitizeExternalUrl(opp.application_url);
                    return (
                      <div
                        key={opp.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/opportunities/${opp.id}`}
                            className="font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                          >
                            {opp.title}
                          </Link>
                          <div className="text-[11px] text-[#64748B]">
                            {opp.organization || "No org"} ·{" "}
                            {opp.category?.name ?? "Other"}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={opp.application_status} />
                          <DeadlineBadge
                            deadlineDate={opp.deadline_date}
                            deadlineAt={opp.deadline_at}
                            deadlinePrecision={opp.deadline_precision}
                            userTimezone={userTimezone}
                          />
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#4F46E5] hover:underline"
                              aria-label="Open application URL"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "important_opportunities":
        return (
          <Card key={widgetId}>
            <CardHeader className={isCompact ? "p-4 pb-2" : undefined}>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Important Opportunities</CardTitle>
                  <CardDescription>
                    Bookmarked &amp; pinned items from your canonical tracker.
                  </CardDescription>
                </div>
                <Link
                  href="/important-opportunities"
                  className="text-xs font-medium text-[#4F46E5] hover:underline"
                >
                  Open Workspace
                </Link>
              </div>
            </CardHeader>
            <CardContent className={isCompact ? "p-4 pt-2" : undefined}>
              {bundle.importantOpportunities.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748B]">
                  No important opportunities bookmarked yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {bundle.importantOpportunities.map((opp) => {
                    const safeUrl = sanitizeExternalUrl(opp.application_url);
                    return (
                      <div
                        key={opp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/opportunities/${opp.id}`}
                            className="font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                          >
                            {opp.title}
                          </Link>
                          <div className="text-[11px] text-[#64748B]">
                            {opp.organization || "No org"}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Priority for ${opp.title}`}
                            value={opp.priority}
                            onChange={async (e) => {
                              await fetch(`/api/v1/opportunities/${opp.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  priority: e.target.value as OpportunityPriority,
                                }),
                              });
                              reloadDashboard();
                            }}
                            className="h-7 rounded border border-[#E2E8F0] bg-white px-1.5 text-[11px]"
                          >
                            {OPPORTUNITY_PRIORITIES.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={`Status for ${opp.title}`}
                            value={opp.application_status}
                            onChange={async (e) => {
                              await fetch(`/api/v1/opportunities/${opp.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  application_status: e.target
                                    .value as ApplicationStatus,
                                }),
                              });
                              reloadDashboard();
                            }}
                            className="h-7 rounded border border-[#E2E8F0] bg-white px-1.5 text-[11px]"
                          >
                            {OPPORTUNITY_STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-[#64748B]"
                            onClick={async () => {
                              await fetch(
                                `/api/v1/opportunities/${opp.id}/bookmark`,
                                { method: "DELETE" }
                              );
                              reloadDashboard();
                            }}
                          >
                            Unbookmark
                          </Button>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#4F46E5]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "category_overview":
        return (
          <Card key={widgetId}>
            <CardHeader>
              <CardTitle>Opportunity Category Overview</CardTitle>
              <CardDescription>
                Click any category bar to view filtered opportunities.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {bundle.categoryOverview.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#64748B]">
                  Add opportunities to visualize your category distribution.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bundle.categoryOverview}>
                      <XAxis
                        dataKey="name"
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={{ stroke: "#E2E8F0" }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "#64748B" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <RechartsTooltip
                        contentStyle={{
                          borderRadius: 8,
                          border: "1px solid #E2E8F0",
                          fontSize: 12,
                        }}
                      />
                      <Bar
                        dataKey="count"
                        radius={[6, 6, 0, 0]}
                        className="cursor-pointer"
                        onClick={(entry) => {
                          const catId = (
                            entry as unknown as {
                              payload?: { categoryId?: string };
                            }
                          )?.payload?.categoryId;
                          if (catId) {
                            router.push(
                              `/opportunities?category=${encodeURIComponent(catId)}`
                            );
                          }
                        }}
                      >
                        {bundle.categoryOverview.map((entry) => (
                          <Cell key={entry.categoryId} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "application_pipeline":
        return (
          <Card key={widgetId}>
            <CardHeader>
              <CardTitle>Application Pipeline</CardTitle>
              <CardDescription>
                Real counts across your active application stages.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
                {bundle.pipelineCounts.map((stage) => (
                  <Link
                    key={stage.status}
                    href={`/opportunities?status=${stage.status}`}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition-colors hover:border-[#4F46E5]"
                  >
                    <div className="text-[11px] font-medium text-[#64748B]">
                      {stage.label}
                    </div>
                    <div className="mt-1 text-lg font-semibold tabular-nums text-[#0F172A]">
                      {stage.count}
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        );

      case "recent_activity":
        return (
          <Card key={widgetId}>
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>
                Timestamped additions, updates, bookmarks, and status changes.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {bundle.recentActivity.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748B]">
                  No recorded activity yet.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {bundle.recentActivity.slice(0, 8).map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2"
                    >
                      {act.opportunity_id ? (
                        <Link
                          href={`/opportunities/${act.opportunity_id}`}
                          className="text-[#0F172A] hover:text-[#4F46E5]"
                        >
                          {act.summary}
                        </Link>
                      ) : (
                        <span className="text-[#0F172A]">{act.summary}</span>
                      )}
                      <span className="shrink-0 font-mono text-[10px] text-[#94A3B8]">
                        {act.created_at.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "recent_opportunities":
        return (
          <Card key={widgetId}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent Opportunities</CardTitle>
                  <CardDescription>
                    Recently added records across your workspace.
                  </CardDescription>
                </div>
                <select
                  aria-label="Filter recent opportunities by category"
                  value={recentCatFilter}
                  onChange={(e) => setRecentCatFilter(e.target.value)}
                  className="h-8 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Categories</option>
                  {bundle.categories
                    .filter((c) => !c.is_archived)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
            </CardHeader>
            <CardContent>
              {filteredRecent.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#64748B]">
                  No recent opportunities found.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {filteredRecent.map((opp) => (
                    <div
                      key={opp.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                    >
                      <div>
                        <Link
                          href={`/opportunities/${opp.id}`}
                          className="font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                        >
                          {opp.title}
                        </Link>
                        <div className="text-[11px] text-[#64748B]">
                          {opp.organization || "No org"} ·{" "}
                          {opp.category?.name ?? "Other"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={opp.application_status} />
                        <DeadlineBadge
                          deadlineDate={opp.deadline_date}
                          deadlineAt={opp.deadline_at}
                          deadlinePrecision={opp.deadline_precision}
                          userTimezone={userTimezone}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );

      case "upcoming_modules":
        return (
          <div key={widgetId} className="space-y-5">
            {bundle.productivity && (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>Daily Productivity Command</CardTitle>
                      <CardDescription>
                        Live schedule, My Day tasks, priority reminders, and focus telemetry.
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant="outline">
                        Completion {bundle.productivity.taskCompletionRate}%
                      </Badge>
                      <Badge variant="outline">
                        Weekly Focus {bundle.productivity.weeklyFocusMinutes}m
                      </Badge>
                      {bundle.productivity.conflictsCount > 0 && (
                        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">
                          {bundle.productivity.conflictsCount} Schedule Conflicts
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-3 text-xs">
                  <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                      <span>Today&apos;s Schedule</span>
                      <Link href="/calendar" className="text-[#4F46E5] hover:underline">
                        Calendar
                      </Link>
                    </div>
                    {bundle.productivity.todayEvents.length === 0 ? (
                      <p className="text-[#64748B]">No events scheduled for today.</p>
                    ) : (
                      bundle.productivity.todayEvents.map((ev) => (
                        <div key={ev.id} className="rounded bg-white px-2.5 py-1.5 border border-[#E2E8F0]">
                          <p className="font-medium text-[#0F172A] truncate">{ev.title}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {ev.date_precision === "datetime" && ev.start_at
                              ? new Date(ev.start_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                              : "Date-only"}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                      <span>My Day Tasks</span>
                      <Link href="/daily-tasks" className="text-[#4F46E5] hover:underline">
                        Tasks
                      </Link>
                    </div>
                    {bundle.productivity.todayTasks.length === 0 ? (
                      <p className="text-[#64748B]">
                        No My Day tasks pending.
                        {bundle.productivity.overdueTaskCount > 0
                          ? ` (${bundle.productivity.overdueTaskCount} overdue)`
                          : ""}
                      </p>
                    ) : (
                      bundle.productivity.todayTasks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-[#E2E8F0]">
                          <span className="truncate font-medium text-[#0F172A]">{t.title}</span>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {t.priority}
                          </Badge>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                    <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                      <span>Priority Reminders</span>
                      <Link href="/priority-reminders" className="text-[#4F46E5] hover:underline">
                        Reminders
                      </Link>
                    </div>
                    {bundle.productivity.activeReminders.length === 0 ? (
                      <p className="text-[#64748B]">No active reminders queued.</p>
                    ) : (
                      bundle.productivity.activeReminders.map((r) => (
                        <div key={r.id} className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-[#E2E8F0]">
                          <span className="truncate font-medium text-[#0F172A]">{r.title}</span>
                          <Badge variant="outline" className="text-[10px] capitalize">
                            {r.priority}
                          </Badge>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {bundle.internshipOverview && (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Radio className="h-4 w-4 text-[#4F46E5]" />
                        Internship Discovery & Career Sources
                      </CardTitle>
                      <CardDescription>
                        Phase 6 autonomous career monitoring and eligibility summary.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/internships?section=career-sources"
                        className="text-xs font-medium text-[#4F46E5] hover:underline"
                      >
                        Manage Sources
                      </Link>
                      <Link
                        href="/internships"
                        className="rounded-md bg-[#4F46E5] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#4338CA]"
                      >
                        Open Internships
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Newly Discovered</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.internshipOverview.newlyDiscovered}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Eligible Internships</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.internshipOverview.eligibleCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Active Career Sources</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.internshipOverview.activeSources}
                      </p>
                    </div>
                  </div>
                  {bundle.internshipOverview.latestReportSummary ? (
                    <p className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-[#334155]">
                      Latest report ({bundle.internshipOverview.latestReportDate}):{" "}
                      {bundle.internshipOverview.latestReportSummary}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            )}

            {bundle.hackathonOverview && (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Trophy className="h-4 w-4 text-[#4F46E5]" />
                        Hackathon &amp; Flagship Competition Intelligence
                      </CardTitle>
                      <CardDescription>
                        Phase 7 verified competitions, nearby offline alerts, and active teams.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/hackathons?section=flagship"
                        className="text-xs font-medium text-[#4F46E5] hover:underline"
                      >
                        Flagship Watchlist
                      </Link>
                      <Link
                        href="/hackathons"
                        className="rounded-md bg-[#4F46E5] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#4338CA]"
                      >
                        Open Hackathons
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Verified Open</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.hackathonOverview.verifiedOpen}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Eligible</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.hackathonOverview.eligibleCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Nearby Offline</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.hackathonOverview.nearbyCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Active Participations</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.hackathonOverview.activeParticipations}
                      </p>
                    </div>
                  </div>
                  {bundle.hackathonOverview.latestReportSummary ? (
                    <p className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-[#334155]">
                      Latest briefing ({bundle.hackathonOverview.latestReportDate}):{" "}
                      {bundle.hackathonOverview.latestReportSummary}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            )}

            {bundle.eventOverview && (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Sparkles className="h-4 w-4 text-[#4F46E5]" />
                        Technology Event &amp; Community Intelligence
                      </CardTitle>
                      <CardDescription>
                        Phase 8 nearby conferences, developer meetups, workshops, and registered events.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/events?section=nearby"
                        className="text-xs font-medium text-[#4F46E5] hover:underline"
                      >
                        Nearby Events
                      </Link>
                      <Link
                        href="/events"
                        className="rounded-md bg-[#4F46E5] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#4338CA]"
                      >
                        Open Event Tracker
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Verified Open</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.eventOverview.verifiedOpen}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Nearby Offline</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.eventOverview.nearbyCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Free Events</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.eventOverview.freeCount}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Registered Events</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.eventOverview.registeredCount}
                      </p>
                    </div>
                  </div>
                  {bundle.eventOverview.latestReportSummary ? (
                    <p className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-[#334155]">
                      Latest briefing ({bundle.eventOverview.latestReportDate}):{" "}
                      {bundle.eventOverview.latestReportSummary}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            )}

            {bundle.socialOverview && (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Radio className="h-4 w-4 text-[#4F46E5]" />
                        Social Media &amp; YouTube Discovery
                      </CardTitle>
                      <CardDescription>
                        Phase 9 RSS-first YouTube watchlist, public social signals, and official verification gate.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/ai-intelligence"
                        className="rounded-md bg-[#4F46E5] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#4338CA]"
                      >
                        Open Social Intelligence
                      </Link>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">YouTube Channels</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.socialOverview.activeChannels}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Pre-Filter Skipped</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.socialOverview.videosSkippedPrefilter}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Verified Social</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.socialOverview.verifiedSocialLeads}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                      <p className="text-[#64748B]">Needs Review</p>
                      <p className="mt-0.5 text-lg font-semibold text-[#0F172A]">
                        {bundle.socialOverview.needsReviewCount}
                      </p>
                    </div>
                  </div>
                  {bundle.socialOverview.latestReportSummary ? (
                    <p className="rounded border border-[#E2E8F0] bg-white px-3 py-2 text-[#334155]">
                      Latest briefing ({bundle.socialOverview.latestReportDate}):{" "}
                      {bundle.socialOverview.latestReportSummary}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Connected Modules</CardTitle>
                <CardDescription>
                  Active workspace modules and upcoming phase integrations.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
                  {[
                    { title: "Smart Calendar", phase: "Active", href: "/calendar", icon: CalendarDays },
                    { title: "Daily Task Tracker", phase: "Active", href: "/daily-tasks", icon: CheckSquare },
                    { title: "Priority Reminders", phase: "Active", href: "/priority-reminders", icon: BellRing },
                    { title: "Source Monitoring", phase: "Active", href: "/internships", icon: Radio },
                    { title: "Hackathon Tracker", phase: "Active", href: "/hackathons", icon: Trophy },
                    { title: "Event Tracker", phase: "Active", href: "/events", icon: Sparkles },
                    { title: "AI Intelligence", phase: "Active", href: "/ai-intelligence", icon: Bot },
                    { title: "Skill Tracker", phase: "Phase 10", href: "/skills", icon: GraduationCap },
                    { title: "Career Assets", phase: "Phase 11", href: "/career-assets", icon: FolderKanban },
                    { title: "Daily Intelligence Report", phase: "Phase 12", href: "/ai-intelligence?section=daily-report", icon: Sparkles },
                  ].map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <Link
                        key={mod.title}
                        href={mod.href}
                        className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 hover:border-[#CBD5E1]"
                      >
                        <div className="flex items-center justify-between">
                          <Icon className="h-4 w-4 text-[#4F46E5]" />
                          <Badge
                            variant={mod.phase === "Active" ? "outline" : "default"}
                            className={
                              mod.phase === "Active"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : ""
                            }
                          >
                            {mod.phase}
                          </Badge>
                        </div>
                        <div className="mt-2 font-semibold text-[#0F172A]">
                          {mod.title}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-5">
      {/* Welcome Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-[#4F46E5]">{todayFormatted}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#0F172A]">
            Welcome back, {userName || userEmail.split("@")[0]}
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Your personalized command center powered exclusively by your stored
            OppSync workspace data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => {
            setSmartImportQuickUrl("");
            setSmartImportOpen(true);
          }}>
            <Sparkles className="h-3.5 w-3.5" />
            Smart Import
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Opportunity
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setQuickSaveOpen(true)}
          >
            <Link2 className="h-3.5 w-3.5" />
            Quick Save URL
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setCustomizeOpen(true)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Customize
          </Button>
        </div>
      </div>

      {/* Phase 5 Smart Import Quick Bar & Verification Overview */}
      {bundle.aiOverview && (
        <div className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSmartImportOpen(true);
            }}
            className="flex flex-col justify-between gap-2 lg:col-span-6"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <Bot className="h-4 w-4 text-[#4F46E5]" />
                Gemini Smart Import Quick Launcher
              </span>
              <Link
                href="/ai-intelligence"
                className="text-[11px] font-medium text-[#4F46E5] hover:underline"
              >
                Open Smart Import Inbox ({bundle.aiOverview.pendingImportJobs} pending)
              </Link>
            </div>
            <div className="flex gap-2">
              <input
                type="url"
                value={smartImportQuickUrl}
                onChange={(e) => setSmartImportQuickUrl(e.target.value)}
                placeholder="Paste internship, hackathon, event, or voucher URL for Gemini extraction..."
                className="h-9 flex-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:bg-white focus:outline-none"
              />
              <Button type="submit" size="sm" className="h-9">
                <Sparkles className="mr-1 h-3.5 w-3.5" /> Analyze
              </Button>
            </div>
          </form>

          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 lg:col-span-6">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] uppercase text-[#64748B]">Verified</p>
              <p className="mt-0.5 text-lg font-semibold text-emerald-600 tabular-nums">
                {bundle.aiOverview.officiallyVerifiedCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] uppercase text-[#64748B]">Partial</p>
              <p className="mt-0.5 text-lg font-semibold text-amber-600 tabular-nums">
                {bundle.aiOverview.partiallyVerifiedCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] uppercase text-[#64748B]">Eligible</p>
              <p className="mt-0.5 text-lg font-semibold text-[#4F46E5] tabular-nums">
                {bundle.aiOverview.eligibleCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <p className="text-[10px] uppercase text-[#64748B]">Recent AI Jobs</p>
              <p className="mt-0.5 text-lg font-semibold text-[#0F172A] tabular-nums">
                {bundle.aiOverview.recentImports.length}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Ordered Customizable Widgets */}
      <div className={cn("space-y-5", isCompact && "space-y-3")}>
        {widgetOrder.map((wId) => renderWidget(wId))}
      </div>

      <OpportunityFormModal
        open={addOpen}
        onOpenChange={setAddOpen}
        categories={bundle.categories}
        tags={tags}
        customFields={customFields}
        onSaved={() => reloadDashboard()}
      />

      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        initialUrl={smartImportQuickUrl}
        categories={bundle.categories}
        onSaved={() => reloadDashboard()}
      />

      <QuickSaveUrlModal
        open={quickSaveOpen}
        onOpenChange={setQuickSaveOpen}
        categories={bundle.categories}
        onSaved={() => reloadDashboard()}
      />

      {/* Dashboard Customization Dialog */}
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Customize Dashboard Layout</DialogTitle>
            <DialogDescription>
              Toggle widgets, reorder sections, and choose layout density.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <span className="font-medium text-[#0F172A]">Layout Density</span>
              <div className="inline-flex rounded border border-[#E2E8F0] bg-white p-0.5">
                {(["comfortable", "compact"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => saveCustomization(widgetOrder, hiddenWidgets, d)}
                    className={cn(
                      "rounded px-2.5 py-1 capitalize cursor-pointer",
                      density === d
                        ? "bg-[#4F46E5] text-white"
                        : "text-[#64748B]"
                    )}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {widgetOrder.map((wId, idx) => {
                const meta = DASHBOARD_WIDGET_CATALOG.find((w) => w.id === wId);
                if (!meta) return null;
                const isVisible = !hiddenWidgets.includes(wId);
                return (
                  <div
                    key={wId}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <Checkbox
                        checked={isVisible}
                        onCheckedChange={(checked) => {
                          const nextHidden = checked
                            ? hiddenWidgets.filter((x) => x !== wId)
                            : [...hiddenWidgets, wId];
                          saveCustomization(widgetOrder, nextHidden, density);
                        }}
                      />
                      <span className="font-medium text-[#0F172A]">
                        {meta.label}
                      </span>
                    </label>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === 0}
                        onClick={() => moveWidget(idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={idx === widgetOrder.length - 1}
                        onClick={() => moveWidget(idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={restoreDefaultLayout}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Default
              </Button>
              <Button size="sm" onClick={() => setCustomizeOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
