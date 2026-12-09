"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Send,
  Settings2,
  Trash2,
} from "lucide-react";
import { NotificationPrefsModal } from "@/components/reminders/NotificationPrefsModal";
import { ReminderFormModal } from "@/components/reminders/ReminderFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ChannelReadiness } from "@/services/reminder.service";
import type {
  ExtendedNotificationPreferences,
  ReminderRecord,
  ReminderTemplateRecord,
} from "@/types/productivity";

interface RemindersClientProps {
  initialReminders: ReminderRecord[];
  initialTemplates: ReminderTemplateRecord[];
  initialPreferences: ExtendedNotificationPreferences;
  initialChannelReadiness: ChannelReadiness[];
  initialCounts: {
    active: number;
    snoozed: number;
    acknowledged: number;
    critical: number;
    dueToday: number;
  };
}

function formatOffsetLabel(mins: number): string {
  if (mins === 0) return "At event";
  if (mins < 0) return `+${Math.abs(Math.round(mins / 60))}h after`;
  if (mins >= 1440 && mins % 1440 === 0) return `${mins / 1440}d before`;
  if (mins >= 60 && mins % 60 === 0) return `${mins / 60}h before`;
  return `${mins}m before`;
}

export function RemindersClient({
  initialReminders,
  initialTemplates,
  initialPreferences,
  initialChannelReadiness,
  initialCounts,
}: RemindersClientProps) {
  const [reminders, setReminders] = useState(initialReminders);
  const [templates, setTemplates] = useState(initialTemplates);
  const [preferences, setPreferences] = useState(initialPreferences);
  const [channelReadiness, setChannelReadiness] = useState(
    initialChannelReadiness
  );
  const [counts, setCounts] = useState(initialCounts);

  const [viewMode, setViewMode] = useState<"list" | "table" | "timeline">(
    "list"
  );
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingReminder, setEditingReminder] =
    useState<ReminderRecord | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [dispatchNotice, setDispatchNotice] = useState<string | null>(null);

  async function refreshReminders() {
    const res = await fetch("/api/v1/reminders");
    if (!res.ok) return;
    const json = (await res.json()) as {
      data: {
        reminders: ReminderRecord[];
        templates: ReminderTemplateRecord[];
        preferences: ExtendedNotificationPreferences;
        channelReadiness: ChannelReadiness[];
        counts: typeof initialCounts;
      };
    };
    setReminders(json.data.reminders);
    setTemplates(json.data.templates);
    setPreferences(json.data.preferences);
    setChannelReadiness(json.data.channelReadiness);
    setCounts(json.data.counts);
  }

  async function runAction(
    id: string,
    action: "snooze" | "acknowledge" | "disable" | "enable" | "duplicate",
    snoozeMinutes?: number
  ) {
    await fetch(`/api/v1/reminders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, snoozeMinutes }),
    });
    await refreshReminders();
  }

  async function handleDelete(id: string) {
    await fetch(`/api/v1/reminders/${id}`, { method: "DELETE" });
    await refreshReminders();
  }

  async function handleDispatchNow() {
    const res = await fetch("/api/v1/notifications/dispatch", { method: "POST" });
    const json = (await res.json()) as {
      data?: { delivered: number; skippedExternal: number };
    };
    setDispatchNotice(
      `Processed due queue: ${json.data?.delivered ?? 0} in-app alerts delivered${
        json.data?.skippedExternal
          ? `, ${json.data.skippedExternal} external channel jobs skipped (awaiting credentials).`
          : "."
      }`
    );
    await refreshReminders();
  }

  const filtered = useMemo(() => {
    return reminders.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (priorityFilter !== "all" && r.priority !== priorityFilter)
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !`${r.title} ${r.category} ${r.description ?? ""}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [priorityFilter, reminders, search, statusFilter]);

  const priorityTone: Record<string, string> = {
    critical: "border-red-200 bg-red-50 text-red-700",
    high: "border-orange-200 bg-orange-50 text-orange-700",
    medium: "border-indigo-200 bg-indigo-50 text-indigo-700",
    normal: "border-slate-200 bg-slate-50 text-slate-700",
    low: "border-slate-200 bg-white text-slate-500",
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">
            Priority Reminders & Alert Engine
          </h1>
          <p className="text-xs text-[#64748B]">
            Multi-stage persistent alert queue synchronized with deadlines, calendar events, and tasks
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDispatchNow}
          >
            <Send className="mr-1.5 h-3.5 w-3.5" /> Process Due Queue
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPrefsOpen(true)}
          >
            <Settings2 className="mr-1.5 h-3.5 w-3.5" /> Preferences & Channels
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingReminder(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> New Reminder
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Active Alerts", val: counts.active, tone: "text-[#4F46E5]" },
          { label: "Critical Active", val: counts.critical, tone: "text-red-600" },
          { label: "Due Today", val: counts.dueToday, tone: "text-amber-600" },
          { label: "Snoozed", val: counts.snoozed, tone: "text-[#0F172A]" },
          { label: "Acknowledged", val: counts.acknowledged, tone: "text-emerald-600" },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-[#E2E8F0] bg-white shadow-none">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                {kpi.label}
              </p>
              <p className={cn("mt-1 text-2xl font-semibold tabular-nums", kpi.tone)}>
                {kpi.val}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {dispatchNotice && (
        <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900">
          <span>{dispatchNotice}</span>
          <button
            type="button"
            onClick={() => setDispatchNotice(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filter & View Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reminders..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="flex gap-1">
            {["all", "active", "snoozed", "acknowledged", "disabled"].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs capitalize transition",
                  statusFilter === s
                    ? "border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#4F46E5]"
                    : "border-[#E2E8F0] text-[#64748B] hover:bg-slate-50"
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>

        <div className="flex gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          {(["list", "table", "timeline"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setViewMode(m)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium capitalize",
                viewMode === m
                  ? "bg-white text-[#4F46E5] shadow-xs"
                  : "text-[#64748B]"
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardContent className="py-16 text-center">
            <Bell className="mx-auto h-10 w-10 text-[#94A3B8]" />
            <p className="mt-3 text-sm font-medium text-[#0F172A]">
              No reminders match this view
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Create a multi-stage reminder for an opportunity deadline, interview, exam, or daily learning goal.
            </p>
            <Button
              size="sm"
              className="mt-4"
              onClick={() => {
                setEditingReminder(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Create Reminder
            </Button>
          </CardContent>
        </Card>
      ) : viewMode === "table" ? (
        <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Title</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Priority</th>
                <th className="px-4 py-2.5 font-medium">Target</th>
                <th className="px-4 py-2.5 font-medium">Offsets</th>
                <th className="px-4 py-2.5 font-medium">Jobs</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-[#0F172A]">
                    {r.title}
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">{r.category}</td>
                  <td className="px-4 py-3">
                    <Badge
                      variant="outline"
                      className={cn("capitalize", priorityTone[r.priority])}
                    >
                      {r.priority}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-[#475569]">
                    {r.target_precision === "datetime" && r.target_at
                      ? new Date(r.target_at).toLocaleString()
                      : `${r.target_date ?? "TBD"} (${preferences.date_only_reminder_time})`}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {r.offsets_minutes.map((m) => (
                        <Badge key={m} variant="outline" className="text-[10px]">
                          {formatOffsetLabel(m)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#64748B]">
                    {r.jobs?.filter((j) => j.status === "queued").length ?? 0} queued
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => runAction(r.id, "acknowledge")}
                      >
                        Ack
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingReminder(r);
                          setFormOpen(true);
                        }}
                      >
                        Edit
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const queuedCount =
              r.jobs?.filter((j) => j.status === "queued").length ?? 0;
            const deliveredCount =
              r.jobs?.filter((j) => j.status === "delivered").length ?? 0;

            return (
              <Card
                key={r.id}
                className="border-[#E2E8F0] bg-white shadow-none transition hover:border-[#4F46E5]/40"
              >
                <CardContent className="flex flex-wrap items-start justify-between gap-4 p-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn("capitalize", priorityTone[r.priority])}
                      >
                        {r.priority}
                      </Badge>
                      <Badge variant="outline">{r.category}</Badge>
                      <Badge variant="secondary" className="capitalize">
                        {r.status}
                      </Badge>
                      {r.entity_type === "opportunity" && r.entity_id && (
                        <Link
                          href={`/opportunities/${r.entity_id}`}
                          className="text-xs font-medium text-[#4F46E5] hover:underline"
                        >
                          Linked Opportunity
                        </Link>
                      )}
                    </div>

                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {r.title}
                    </h3>

                    <p className="flex items-center gap-1.5 text-xs text-[#64748B]">
                      <Clock className="h-3.5 w-3.5" />
                      {r.target_precision === "datetime" && r.target_at
                        ? new Date(r.target_at).toLocaleString()
                        : `${r.target_date ?? "Unscheduled"} (date-only deadline — alerts at ${preferences.date_only_reminder_time})`}
                      {r.status === "snoozed" && r.snoozed_until && (
                        <span className="ml-2 text-amber-700">
                          • Snoozed until{" "}
                          {new Date(r.snoozed_until).toLocaleString()}
                        </span>
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.offsets_minutes.map((m) => (
                        <Badge
                          key={m}
                          variant="outline"
                          className="bg-[#F8FAFC] text-[11px]"
                        >
                          {formatOffsetLabel(m)}
                        </Badge>
                      ))}
                      <span className="ml-1 text-[11px] text-[#64748B]">
                        • {queuedCount} queued / {deliveredCount} delivered
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runAction(r.id, "snooze", 60)}
                      title="Snooze 1 hour"
                    >
                      <AlarmClock className="mr-1 h-3.5 w-3.5" /> +1h
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => runAction(r.id, "acknowledge")}
                    >
                      <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                      Acknowledge
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        runAction(
                          r.id,
                          r.status === "disabled" ? "enable" : "disable"
                        )
                      }
                    >
                      {r.status === "disabled" ? (
                        <>
                          <PlayCircle className="mr-1 h-3.5 w-3.5" /> Enable
                        </>
                      ) : (
                        <>
                          <PauseCircle className="mr-1 h-3.5 w-3.5" /> Pause
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => runAction(r.id, "duplicate")}
                      title="Duplicate reminder"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingReminder(r);
                        setFormOpen(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(r.id)}
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ReminderFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        reminder={editingReminder}
        templates={templates}
        channelReadiness={channelReadiness}
        timezone={preferences.preferred_timezone}
        onSaved={refreshReminders}
      />

      <NotificationPrefsModal
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
        preferences={preferences}
        channelReadiness={channelReadiness}
        onSaved={refreshReminders}
      />
    </div>
  );
}
