"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  DateSelectArg,
  EventClickArg,
  EventDropArg,
  EventInput,
} from "@fullcalendar/core";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import listPlugin from "@fullcalendar/list";
import multiMonthPlugin from "@fullcalendar/multimonth";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileUp,
  Filter,
  Link2,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { CalendarEventModal } from "@/components/calendar/CalendarEventModal";
import {
  GoogleCalendarModal,
  IcsModal,
} from "@/components/calendar/CalendarModals";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type {
  CalendarCategory,
  CalendarEventRecord,
  CalendarIntegrationRecord,
  CalendarPreferences,
  CalendarViewType,
  ScheduleConflict,
} from "@/types/productivity";

interface CalendarClientProps {
  initialCategories: CalendarCategory[];
  initialPreferences: CalendarPreferences;
  initialIntegration: CalendarIntegrationRecord | null;
  initialEvents: CalendarEventRecord[];
  initialConflicts: ScheduleConflict[];
}

const VIEW_TABS: Array<{ id: CalendarViewType; label: string }> = [
  { id: "timeGridDay", label: "Day" },
  { id: "timeGridWeek", label: "Week" },
  { id: "dayGridMonth", label: "Month" },
  { id: "multiMonthYear", label: "Year" },
  { id: "listWeek", label: "Agenda" },
  { id: "timeline", label: "Timeline" },
];

export function CalendarClient({
  initialCategories,
  initialPreferences,
  initialIntegration,
  initialEvents,
  initialConflicts,
}: CalendarClientProps) {
  const calendarRef = useRef<FullCalendar | null>(null);

  const [categories, setCategories] = useState(initialCategories);
  const [preferences, setPreferences] = useState(initialPreferences);
  const [integration] = useState(initialIntegration);
  const [events, setEvents] = useState(initialEvents);
  const [conflicts, setConflicts] = useState(initialConflicts);

  const [activeView, setActiveView] = useState<CalendarViewType>(
    initialPreferences.default_view ?? "dayGridMonth"
  );
  const [sidebarOpen, setSidebarOpen] = useState(
    !initialPreferences.sidebar_collapsed
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [miniMonthDate, setMiniMonthDate] = useState(() => new Date());

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] =
    useState<CalendarEventRecord | null>(null);
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);
  const [icsOpen, setIcsOpen] = useState(false);
  const [googleOpen, setGoogleOpen] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: "info" | "warning" | "error";
    text: string;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);

  async function refreshCalendar() {
    const res = await fetch("/api/v1/calendar");
    if (!res.ok) return;
    const json = (await res.json()) as {
      data: {
        categories: CalendarCategory[];
        preferences: CalendarPreferences;
        events: CalendarEventRecord[];
        conflicts: ScheduleConflict[];
      };
    };
    setCategories(json.data.categories);
    setPreferences(json.data.preferences);
    setEvents(json.data.events);
    setConflicts(json.data.conflicts);
  }

  async function handleToggleCategory(cat: CalendarCategory) {
    const nextVisible = !cat.is_visible;
    setCategories((prev) =>
      prev.map((c) => (c.id === cat.id ? { ...c, is_visible: nextVisible } : c))
    );
    await fetch("/api/v1/calendar/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id, isVisible: nextVisible }),
    });
    await refreshCalendar();
  }

  async function handleViewChange(view: CalendarViewType) {
    setActiveView(view);
    if (view !== "timeline") {
      calendarRef.current?.getApi().changeView(view);
    }
    await fetch("/api/v1/calendar", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ defaultView: view }),
    }).catch(() => null);
  }

  async function handleSyncOpportunities() {
    setSyncing(true);
    setBannerMessage(null);
    try {
      const res = await fetch("/api/v1/calendar/sync-opportunities", {
        method: "POST",
      });
      const json = (await res.json()) as {
        data?: { syncedOpportunities: number; syncedEvents: number };
        error?: string;
      };
      if (!res.ok) {
        setBannerMessage({
          type: "error",
          text: json.error ?? "Failed to sync opportunities.",
        });
      } else {
        setBannerMessage({
          type: "info",
          text: `Synchronized ${json.data?.syncedEvents ?? 0} schedule items from ${json.data?.syncedOpportunities ?? 0} opportunities.`,
        });
        await refreshCalendar();
      }
    } finally {
      setSyncing(false);
    }
  }

  const filteredEvents = useMemo(() => {
    const visibleCatIds = new Set(
      categories.filter((c) => c.is_visible).map((c) => c.id)
    );
    return events.filter((ev) => {
      if (ev.category_id && !visibleCatIds.has(ev.category_id)) return false;
      if (priorityFilter !== "all" && ev.priority !== priorityFilter)
        return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${ev.title} ${ev.description ?? ""} ${ev.location ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categories, events, priorityFilter, searchQuery]);

  const fcEvents: EventInput[] = useMemo(() => {
    return filteredEvents.map((ev) => {
      const color = ev.category?.color ?? "#4F46E5";
      const isDateOnly = ev.date_precision !== "datetime";
      return {
        id: ev.id,
        title:
          ev.date_precision === "date"
            ? `${ev.title} (Date-only)`
            : ev.title,
        allDay: isDateOnly,
        start: isDateOnly
          ? ev.start_date ?? undefined
          : ev.start_at ?? undefined,
        end: isDateOnly
          ? ev.end_date ?? ev.start_date ?? undefined
          : ev.end_at ?? undefined,
        backgroundColor: isDateOnly ? `${color}18` : color,
        borderColor: color,
        textColor: isDateOnly ? "#0F172A" : "#FFFFFF",
        editable: !ev.is_source_controlled,
        extendedProps: { raw: ev },
      };
    });
  }, [filteredEvents]);

  const timelineGroups = useMemo(() => {
    const sorted = [...filteredEvents].sort((a, b) => {
      const da = a.start_at ?? a.start_date ?? "9999-12-31";
      const db = b.start_at ?? b.start_date ?? "9999-12-31";
      return da.localeCompare(db);
    });
    const groups = new Map<string, CalendarEventRecord[]>();
    for (const ev of sorted) {
      const ymd = (ev.start_at ?? ev.start_date ?? "").slice(0, 7) || "Unscheduled";
      const arr = groups.get(ymd) ?? [];
      arr.push(ev);
      groups.set(ymd, arr);
    }
    return [...groups.entries()];
  }, [filteredEvents]);

  async function handleEventDrop(info: EventDropArg) {
    const raw = info.event.extendedProps?.raw as CalendarEventRecord | undefined;
    if (!raw) return;

    if (raw.is_source_controlled) {
      info.revert();
      setBannerMessage({
        type: "warning",
        text: "Official opportunity deadlines cannot be dragged to a different date here. Open the opportunity page to verify or change its official deadline.",
      });
      return;
    }

    const isAllDay = info.event.allDay;
    const payload = isAllDay
      ? {
          datePrecision: raw.date_precision === "date" ? "date" : "all_day",
          startDate: info.event.startStr.slice(0, 10),
          endDate: (info.event.endStr || info.event.startStr).slice(0, 10),
          recurrenceScope: raw.is_recurring_instance ? "single" : "series",
          occurrenceDate: raw.occurrence_date ?? null,
        }
      : {
          datePrecision: "datetime",
          startAt: info.event.start?.toISOString(),
          endAt: (
            info.event.end ??
            new Date((info.event.start?.getTime() ?? Date.now()) + 3600_000)
          ).toISOString(),
          startDate: info.event.startStr.slice(0, 10),
          endDate: (info.event.endStr || info.event.startStr).slice(0, 10),
          recurrenceScope: raw.is_recurring_instance ? "single" : "series",
          occurrenceDate: raw.occurrence_date ?? null,
        };

    const res = await fetch(
      `/api/v1/calendar/${encodeURIComponent(raw.id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      info.revert();
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setBannerMessage({
        type: "error",
        text: err.error ?? "Unable to move event.",
      });
      return;
    }

    await refreshCalendar();
  }

  function handleDateSelect(selectInfo: DateSelectArg) {
    setSelectedEvent(null);
    setDefaultDate(selectInfo.startStr.slice(0, 10));
    setModalOpen(true);
  }

  function handleEventClick(clickInfo: EventClickArg) {
    const raw = clickInfo.event.extendedProps?.raw as CalendarEventRecord | undefined;
    if (!raw) return;
    setSelectedEvent(raw);
    setDefaultDate(undefined);
    setModalOpen(true);
  }

  // Mini calendar grid helper
  const miniCalendarDays = useMemo(() => {
    const year = miniMonthDate.getFullYear();
    const month = miniMonthDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ label: number | null; ymd: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ label: null, ymd: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, "0");
      const dStr = String(d).padStart(2, "0");
      cells.push({ label: d, ymd: `${year}-${mStr}-${dStr}` });
    }
    return cells;
  }, [miniMonthDate]);

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Toggle calendar sidebar"
            onClick={() => setSidebarOpen((v) => !v)}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </Button>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">
              Smart Calendar
            </h1>
            <p className="text-xs text-[#64748B]">
              Unified deadlines, interviews, assessments, study blocks & milestones ({preferences.timezone})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48 sm:w-56">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search events..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSyncOpportunities}
            disabled={syncing}
          >
            <RefreshCw
              className={cn("mr-1.5 h-3.5 w-3.5", syncing && "animate-spin")}
            />
            {syncing ? "Syncing..." : "Sync Opportunities"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIcsOpen(true)}
          >
            <FileUp className="mr-1.5 h-3.5 w-3.5" /> .ics Import/Export
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setGoogleOpen(true)}
          >
            <Link2 className="mr-1.5 h-3.5 w-3.5" /> Google Sync
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => {
              setSelectedEvent(null);
              setDefaultDate(new Date().toISOString().slice(0, 10));
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> New Event
          </Button>
        </div>
      </div>

      {/* View Switcher & Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {activeView !== "timeline" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => calendarRef.current?.getApi().prev()}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => calendarRef.current?.getApi().today()}
              >
                Today
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => calendarRef.current?.getApi().next()}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </>
          )}
          <Badge variant="outline" className="ml-2 text-xs text-[#64748B]">
            {filteredEvents.length} visible items
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleViewChange(tab.id)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition",
                activeView === tab.id
                  ? "bg-white text-[#4F46E5] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {bannerMessage && (
        <div
          className={cn(
            "flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs",
            bannerMessage.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : bannerMessage.type === "warning"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-indigo-200 bg-indigo-50 text-indigo-900"
          )}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {sidebarOpen && (
          <aside className="space-y-4 lg:col-span-3">
            {/* Mini Month Navigator */}
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    {miniMonthDate.toLocaleDateString("en-US", {
                      month: "long",
                      year: "numeric",
                    })}
                  </CardTitle>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setMiniMonthDate(
                          new Date(
                            miniMonthDate.getFullYear(),
                            miniMonthDate.getMonth() - 1,
                            1
                          )
                        )
                      }
                      className="rounded p-1 hover:bg-slate-100"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMiniMonthDate(
                          new Date(
                            miniMonthDate.getFullYear(),
                            miniMonthDate.getMonth() + 1,
                            1
                          )
                        )
                      }
                      className="rounded p-1 hover:bg-slate-100"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-[#94A3B8]">
                  {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                    <span key={i}>{d}</span>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-7 gap-1 text-center text-xs">
                  {miniCalendarDays.map((cell, i) =>
                    cell.label && cell.ymd ? (
                      <button
                        key={cell.ymd}
                        type="button"
                        onClick={() => {
                          if (activeView === "timeline") {
                            setDefaultDate(cell.ymd!);
                          } else {
                            calendarRef.current?.getApi().gotoDate(cell.ymd!);
                          }
                        }}
                        className={cn(
                          "rounded py-1 text-[11px] hover:bg-[#EEF2FF] hover:text-[#4F46E5]",
                          cell.ymd === new Date().toISOString().slice(0, 10)
                            ? "bg-[#4F46E5] font-semibold text-white hover:bg-[#4338CA] hover:text-white"
                            : "text-[#0F172A]"
                        )}
                      >
                        {cell.label}
                      </button>
                    ) : (
                      <span key={i} />
                    )
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Priority Filter */}
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  <Filter className="h-3.5 w-3.5" /> Priority Filter
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {["all", "critical", "high", "medium", "normal", "low"].map(
                  (p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriorityFilter(p)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[11px] font-medium capitalize transition",
                        priorityFilter === p
                          ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                          : "border-[#E2E8F0] text-[#64748B] hover:bg-slate-50"
                      )}
                    >
                      {p}
                    </button>
                  )
                )}
              </CardContent>
            </Card>

            {/* Conflict Warnings */}
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  <span className="flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    Schedule Conflicts
                  </span>
                  <Badge variant="outline">{conflicts.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {conflicts.length === 0 ? (
                  <p className="text-[#64748B]">
                    No timed schedule overlaps detected. Date-only deadlines never block time slots.
                  </p>
                ) : (
                  conflicts.slice(0, 4).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-950"
                    >
                      <p className="font-medium">
                        {c.eventA.title} overlaps {c.eventB.title}
                      </p>
                      {c.suggestedSlots[0] && (
                        <p className="mt-1 text-[11px] text-amber-800">
                          Suggested open slot: {c.suggestedSlots[0].label}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Calendar Categories */}
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Calendars ({categories.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {categories.map((cat) => (
                  <label
                    key={cat.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 truncate text-[#0F172A]">
                      <Checkbox
                        checked={cat.is_visible}
                        onCheckedChange={() => handleToggleCategory(cat)}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate">{cat.name}</span>
                    </span>
                  </label>
                ))}
              </CardContent>
            </Card>
          </aside>
        )}

        {/* Calendar Surface */}
        <section
          className={cn(
            "rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs",
            sidebarOpen ? "lg:col-span-9" : "lg:col-span-12"
          )}
        >
          {activeView === "timeline" ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Chronological Opportunity & Milestone Timeline
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Clear month-by-month execution roadmap with date-only deadline fidelity
                  </p>
                </div>
              </div>

              {timelineGroups.length === 0 ? (
                <div className="py-16 text-center">
                  <CalendarIcon className="mx-auto h-10 w-10 text-[#94A3B8]" />
                  <p className="mt-3 text-sm font-medium text-[#0F172A]">
                    No events in your visible timeline
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Add a schedule block or synchronize your tracked opportunities.
                  </p>
                </div>
              ) : (
                timelineGroups.map(([monthKey, items]) => (
                  <div key={monthKey} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
                      {monthKey}
                    </h3>
                    <div className="space-y-2 border-l-2 border-[#E2E8F0] pl-4">
                      {items.map((ev) => (
                        <div
                          key={ev.id}
                          onClick={() => {
                            setSelectedEvent(ev);
                            setModalOpen(true);
                          }}
                          className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 transition hover:border-[#4F46E5]/50 hover:bg-white"
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: ev.category?.color ?? "#4F46E5",
                              }}
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-[#0F172A]">
                                  {ev.title}
                                </p>
                                {ev.is_source_controlled && (
                                  <Lock className="h-3 w-3 text-amber-600" />
                                )}
                                <Badge variant="outline" className="text-[10px]">
                                  {ev.category?.name ?? ev.event_kind}
                                </Badge>
                              </div>
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                                <Clock className="h-3 w-3" />
                                {ev.date_precision === "datetime" && ev.start_at
                                  ? new Date(ev.start_at).toLocaleString()
                                  : `${ev.start_date ?? "TBD"} — closing time not specified`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {ev.opportunity_id && (
                              <Link
                                href={`/opportunities/${ev.opportunity_id}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs font-medium text-[#4F46E5] hover:underline"
                              >
                                View Opportunity
                              </Link>
                            )}
                            <Badge variant="secondary" className="capitalize">
                              {ev.priority}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="oppsync-fullcalendar text-sm">
              <FullCalendar
                ref={calendarRef}
                plugins={[
                  dayGridPlugin,
                  timeGridPlugin,
                  listPlugin,
                  multiMonthPlugin,
                  interactionPlugin,
                ]}
                initialView={activeView}
                headerToolbar={{
                  left: "",
                  center: "title",
                  right: "",
                }}
                events={fcEvents}
                firstDay={preferences.week_starts_on ?? 1}
                selectable
                editable
                dayMaxEvents={4}
                height="auto"
                select={handleDateSelect}
                eventClick={handleEventClick}
                eventDrop={handleEventDrop}
              />
            </div>
          )}
        </section>
      </div>

      <CalendarEventModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        event={selectedEvent}
        defaultDate={defaultDate}
        categories={categories}
        timezone={preferences.timezone}
        onSaved={refreshCalendar}
      />

      <IcsModal
        open={icsOpen}
        onOpenChange={setIcsOpen}
        categories={categories}
        onImported={refreshCalendar}
      />

      <GoogleCalendarModal
        open={googleOpen}
        onOpenChange={setGoogleOpen}
        integration={integration}
      />
    </div>
  );
}
