"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  Plus,
  Search,
  Sparkles,
  Sun,
  Target,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FocusTimerWidget } from "@/components/tasks/FocusTimerWidget";
import { TaskDetailDrawer } from "@/components/tasks/TaskDetailDrawer";
import { TaskFormModal } from "@/components/tasks/TaskFormModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type {
  DailyTargetRecord,
  FocusSessionRecord,
  TaskCategoryRecord,
  TaskRecord,
  TaskStatus,
  TaskTemplateRecord,
} from "@/types/productivity";

type TaskWorkspaceTab =
  | "my_day"
  | "list"
  | "kanban"
  | "eisenhower"
  | "upcoming"
  | "overdue"
  | "completed"
  | "timeline"
  | "analytics";

interface AnalyticsData {
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  overdueCount: number;
  totalFocusMinutesWeek: number;
  streakDays: number;
  dailySeries: Array<{ date: string; completed: number; focusMinutes: number }>;
  categoryBreakdown: Array<{ name: string; count: number; color: string }>;
}

interface DailyTasksClientProps {
  initialCategories: TaskCategoryRecord[];
  initialTemplates: TaskTemplateRecord[];
  initialTasks: TaskRecord[];
  initialTargets: DailyTargetRecord[];
  initialActiveFocus: FocusSessionRecord | null;
  initialAnalytics: AnalyticsData;
}

const WORKSPACE_TABS: Array<{ id: TaskWorkspaceTab; label: string }> = [
  { id: "my_day", label: "My Day" },
  { id: "list", label: "List" },
  { id: "kanban", label: "Kanban" },
  { id: "eisenhower", label: "Eisenhower Matrix" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "completed", label: "Completed" },
  { id: "timeline", label: "Timeline" },
  { id: "analytics", label: "Analytics" },
];

export function DailyTasksClient({
  initialCategories,
  initialTemplates,
  initialTasks,
  initialTargets,
  initialActiveFocus,
  initialAnalytics,
}: DailyTasksClientProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [templates, setTemplates] = useState(initialTemplates);
  const [tasks, setTasks] = useState(initialTasks);
  const [targets, setTargets] = useState(initialTargets);
  const [activeFocus, setActiveFocus] = useState(initialActiveFocus);
  const [analytics, setAnalytics] = useState(initialAnalytics);

  const [activeTab, setActiveTab] = useState<TaskWorkspaceTab>("my_day");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [quickTitle, setQuickTitle] = useState("");
  const [newTargetTitle, setNewTargetTitle] = useState("");
  const [newTargetVal, setNewTargetVal] = useState("2");

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);
  const [inspectTask, setInspectTask] = useState<TaskRecord | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  async function refreshAll() {
    const [bundleRes, analyticsRes] = await Promise.all([
      fetch("/api/v1/tasks"),
      fetch("/api/v1/tasks/analytics"),
    ]);
    if (bundleRes.ok) {
      const json = (await bundleRes.json()) as {
        data: {
          categories: TaskCategoryRecord[];
          templates: TaskTemplateRecord[];
          tasks: TaskRecord[];
          dailyTargets: DailyTargetRecord[];
          activeFocusSession: FocusSessionRecord | null;
        };
      };
      setCategories(json.data.categories);
      setTemplates(json.data.templates);
      setTasks(json.data.tasks);
      setTargets(json.data.dailyTargets);
      setActiveFocus(json.data.activeFocusSession);
      if (inspectTask) {
        const refreshed = json.data.tasks.find((t) => t.id === inspectTask.id);
        if (refreshed) setInspectTask(refreshed);
      }
    }
    if (analyticsRes.ok) {
      const aJson = (await analyticsRes.json()) as { data: AnalyticsData };
      setAnalytics(aJson.data);
    }
  }

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const t = quickTitle.trim();
    if (t.length < 2) return;
    setQuickTitle("");
    await fetch("/api/v1/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: t,
        isMyDay: activeTab === "my_day",
        dueDate: today,
      }),
    });
    await refreshAll();
  }

  async function toggleTaskComplete(task: TaskRecord) {
    const nextStatus: TaskStatus =
      task.status === "completed" ? "pending" : "completed";
    await fetch(`/api/v1/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, occurrenceDate: today }),
    });
    await refreshAll();
  }

  async function updateTaskField(id: string, patch: Record<string, unknown>) {
    await fetch(`/api/v1/tasks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await refreshAll();
  }

  async function deleteTask(id: string) {
    await fetch(`/api/v1/tasks/${id}`, { method: "DELETE" });
    await refreshAll();
  }

  async function moveMyDayOrder(task: TaskRecord, dir: -1 | 1) {
    const nextOrder = Math.max(0, task.my_day_order + dir);
    await updateTaskField(task.id, { myDayOrder: nextOrder });
  }

  async function handleRecoverOverdue(
    strategy: "move_to_today" | "move_to_tomorrow" | "add_my_day" | "archive"
  ) {
    const overdueIds = tasks.filter((t) => t.is_overdue).map((t) => t.id);
    if (overdueIds.length === 0) return;
    await fetch("/api/v1/tasks/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ taskIds: overdueIds, strategy }),
    });
    await refreshAll();
  }

  async function handleAddTarget(e: React.FormEvent) {
    e.preventDefault();
    if (newTargetTitle.trim().length < 2) return;
    await fetch("/api/v1/tasks/targets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newTargetTitle.trim(),
        targetValue: Math.max(1, Number(newTargetVal) || 1),
        targetType: "numeric",
        targetDate: today,
      }),
    });
    setNewTargetTitle("");
    await refreshAll();
  }

  async function incrementTarget(target: DailyTargetRecord, delta: number) {
    await fetch("/api/v1/tasks/targets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: target.id, delta }),
    });
    await refreshAll();
  }

  async function applyTemplateQuick(templateId: string) {
    if (!templateId) return;
    await fetch("/api/v1/tasks/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, isMyDay: true, dueDate: today }),
    });
    await refreshAll();
  }

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (categoryFilter !== "all" && t.category_id !== categoryFilter)
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !`${t.title} ${t.description ?? ""} ${t.tags.join(" ")}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [categoryFilter, search, tasks]);

  const overdueTasks = filteredTasks.filter((t) => t.is_overdue);

  let tabTasks = filteredTasks;
  if (activeTab === "my_day") {
    tabTasks = filteredTasks
      .filter((t) => t.is_my_day || t.due_date === today)
      .sort((a, b) => a.my_day_order - b.my_day_order);
  } else if (activeTab === "upcoming") {
    tabTasks = filteredTasks
      .filter(
        (t) =>
          t.status !== "completed" && (!t.due_date || t.due_date >= today)
      )
      .sort((a, b) =>
        (a.due_date ?? "9999-12-31").localeCompare(
          b.due_date ?? "9999-12-31"
        )
      );
  } else if (activeTab === "overdue") {
    tabTasks = overdueTasks;
  } else if (activeTab === "completed") {
    tabTasks = filteredTasks.filter((t) => t.status === "completed");
  }

  const priorityTone: Record<string, string> = {
    critical: "border-red-200 bg-red-50 text-red-700",
    high: "border-orange-200 bg-orange-50 text-orange-700",
    medium: "border-indigo-200 bg-indigo-50 text-indigo-700",
    normal: "border-slate-200 bg-slate-50 text-slate-700",
    low: "border-slate-200 bg-white text-slate-500",
  };

  function renderTaskRow(task: TaskRecord, showOrderControls = false) {
    const subDone =
      task.subtasks?.filter((s) => s.is_completed).length ?? 0;
    const subTotal = task.subtasks?.length ?? 0;
    const chkDone =
      task.checklists?.filter((c) => c.is_completed).length ?? 0;
    const chkTotal = task.checklists?.length ?? 0;

    return (
      <div
        key={task.id}
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3 transition hover:border-[#4F46E5]/40",
          task.status === "completed" && "bg-slate-50/60 opacity-80"
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <Checkbox
            checked={task.status === "completed"}
            onCheckedChange={() => toggleTaskComplete(task)}
            className="mt-1"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInspectTask(task);
                  setDrawerOpen(true);
                }}
                className={cn(
                  "truncate text-left text-sm font-medium hover:text-[#4F46E5]",
                  task.status === "completed"
                    ? "text-[#94A3B8] line-through"
                    : "text-[#0F172A]"
                )}
              >
                {task.title}
              </button>
              <Badge
                variant="outline"
                className={cn("capitalize text-[10px]", priorityTone[task.priority])}
              >
                {task.priority}
              </Badge>
              {task.category && (
                <Badge variant="outline" className="text-[10px]">
                  <span
                    className="mr-1 inline-block h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: task.category.color }}
                  />
                  {task.category.name}
                </Badge>
              )}
              {(task.blocked_by_count ?? 0) > 0 && (
                <Badge
                  variant="outline"
                  className="border-amber-200 bg-amber-50 text-[10px] text-amber-800"
                >
                  <Lock className="mr-1 h-2.5 w-2.5" />
                  Blocked ({task.blocked_by_count})
                </Badge>
              )}
              {task.is_overdue && (
                <Badge
                  variant="outline"
                  className="border-red-200 bg-red-50 text-[10px] text-red-700"
                >
                  Overdue
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
              {task.due_date && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {task.due_date}
                </span>
              )}
              {subTotal > 0 && (
                <span>
                  Subtasks {subDone}/{subTotal}
                </span>
              )}
              {chkTotal > 0 && (
                <span>
                  Checklist {chkDone}/{chkTotal}
                </span>
              )}
              {task.estimated_minutes && (
                <span>Est {task.estimated_minutes}m</span>
              )}
              {task.actual_minutes > 0 && (
                <span className="text-[#4F46E5]">
                  Focus {task.actual_minutes}m
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {showOrderControls && (
            <>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => moveMyDayOrder(task, -1)}
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => moveMyDayOrder(task, 1)}
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => updateTaskField(task.id, { isMyDay: !task.is_my_day })}
            title="Toggle My Day"
          >
            <Sun
              className={cn(
                "h-3.5 w-3.5",
                task.is_my_day ? "text-amber-500" : "text-[#94A3B8]"
              )}
            />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setInspectTask(task);
              setDrawerOpen(true);
            }}
          >
            Details
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => deleteTask(task.id)}
            className="text-red-600 hover:text-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Quick Capture */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#0F172A]">
            Daily Task Tracker & Execution OS
          </h1>
          <p className="text-xs text-[#64748B]">
            My Day focus, Kanban workflow, Eisenhower priorities, dependencies, daily targets & Pomodoro timer
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value=""
            onChange={(e) => applyTemplateQuick(e.target.value)}
            className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A]"
          >
            <option value="">+ Apply Template...</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            onClick={() => {
              setEditingTask(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> New Task
          </Button>
        </div>
      </div>

      {/* Overdue Recovery Prompt */}
      {overdueTasks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <span>
              <strong>{overdueTasks.length} overdue tasks</strong> need rescheduling or My Day recovery.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 bg-white text-xs"
              onClick={() => handleRecoverOverdue("move_to_today")}
            >
              Move All to Today
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 bg-white text-xs"
              onClick={() => handleRecoverOverdue("move_to_tomorrow")}
            >
              Reschedule Tomorrow
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 bg-white text-xs"
              onClick={() => handleRecoverOverdue("archive")}
            >
              Archive Overdue
            </Button>
          </div>
        </div>
      )}

      {/* Workspace Tabs + Search/Filter */}
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {WORKSPACE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition",
                  activeTab === t.id
                    ? "bg-white text-[#4F46E5] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                {t.label}
                {t.id === "overdue" && overdueTasks.length > 0
                  ? ` (${overdueTasks.length})`
                  : ""}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tasks..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
            >
              <option value="all">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleQuickAdd} className="flex gap-2">
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Quick add a task (e.g., Revise Dynamic Programming notes or Apply to Stripe Intern)..."
            className="h-9 text-sm"
          />
          <Button type="submit" size="sm" className="h-9 px-4">
            Add
          </Button>
        </form>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          {activeTab === "kanban" ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {(
                [
                  { id: "pending", label: "Pending" },
                  { id: "in_progress", label: "In Progress" },
                  { id: "on_hold", label: "On Hold" },
                  { id: "completed", label: "Completed" },
                ] as const
              ).map((col) => {
                const colItems = filteredTasks.filter(
                  (t) => t.status === col.id
                );
                return (
                  <Card
                    key={col.id}
                    className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none"
                  >
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                        <span>{col.label}</span>
                        <Badge variant="outline">{colItems.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {colItems.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs shadow-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setInspectTask(t);
                              setDrawerOpen(true);
                            }}
                            className="text-left font-medium text-[#0F172A] hover:text-[#4F46E5]"
                          >
                            {t.title}
                          </button>
                          <div className="mt-2 flex items-center justify-between">
                            <Badge variant="outline" className="text-[10px]">
                              {t.priority}
                            </Badge>
                            <select
                              value={t.status}
                              onChange={(e) =>
                                updateTaskField(t.id, {
                                  status: e.target.value as TaskStatus,
                                })
                              }
                              className="rounded border border-[#E2E8F0] px-1.5 py-0.5 text-[10px]"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In Progress</option>
                              <option value="on_hold">On Hold</option>
                              <option value="completed">Completed</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : activeTab === "eisenhower" ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[
                {
                  title: "Q1: Do First (Urgent & Important)",
                  filter: (t: TaskRecord) => t.is_urgent && t.is_important,
                  tone: "border-red-200 bg-red-50/40",
                },
                {
                  title: "Q2: Schedule (Not Urgent & Important)",
                  filter: (t: TaskRecord) => !t.is_urgent && t.is_important,
                  tone: "border-indigo-200 bg-indigo-50/40",
                },
                {
                  title: "Q3: Delegate / Minimize (Urgent Only)",
                  filter: (t: TaskRecord) => t.is_urgent && !t.is_important,
                  tone: "border-amber-200 bg-amber-50/40",
                },
                {
                  title: "Q4: Defer / Eliminate",
                  filter: (t: TaskRecord) => !t.is_urgent && !t.is_important,
                  tone: "border-slate-200 bg-slate-50/60",
                },
              ].map((quad) => {
                const items = filteredTasks.filter(
                  (t) => t.status !== "completed" && quad.filter(t)
                );
                return (
                  <Card key={quad.title} className={cn("shadow-none", quad.tone)}>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center justify-between text-xs font-semibold text-[#0F172A]">
                        <span>{quad.title}</span>
                        <Badge variant="outline">{items.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {items.length === 0 ? (
                        <p className="text-xs text-[#64748B]">No tasks here.</p>
                      ) : (
                        items.map((t) => renderTaskRow(t))
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : activeTab === "analytics" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card className="border-[#E2E8F0] bg-white shadow-none">
                  <CardContent className="p-3.5">
                    <p className="text-[11px] text-[#64748B]">Completion Rate</p>
                    <p className="mt-1 text-2xl font-semibold text-[#4F46E5] tabular-nums">
                      {analytics.completionRate}%
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-[#E2E8F0] bg-white shadow-none">
                  <CardContent className="p-3.5">
                    <p className="text-[11px] text-[#64748B]">Completed Tasks</p>
                    <p className="mt-1 text-2xl font-semibold text-emerald-600 tabular-nums">
                      {analytics.completedTasks}/{analytics.totalTasks}
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-[#E2E8F0] bg-white shadow-none">
                  <CardContent className="p-3.5">
                    <p className="text-[11px] text-[#64748B]">Weekly Focus</p>
                    <p className="mt-1 text-2xl font-semibold text-[#0F172A] tabular-nums">
                      {analytics.totalFocusMinutesWeek}m
                    </p>
                  </CardContent>
                </Card>
                <Card className="border-[#E2E8F0] bg-white shadow-none">
                  <CardContent className="p-3.5">
                    <p className="text-[11px] text-[#64748B]">Active Streak</p>
                    <p className="mt-1 flex items-center gap-1 text-2xl font-semibold text-amber-600 tabular-nums">
                      <Flame className="h-5 w-5" /> {analytics.streakDays}d
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                    14-Day Real Task Completion & Focus Minutes
                  </CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 10 }}
                        tickFormatter={(v: string) => v.slice(5)}
                      />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar
                        dataKey="completed"
                        name="Completed Tasks"
                        fill="#4F46E5"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="focusMinutes"
                        name="Focus Minutes"
                        fill="#2563EB"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          ) : tabTasks.length === 0 ? (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="py-16 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#94A3B8]" />
                <p className="mt-3 text-sm font-medium text-[#0F172A]">
                  No tasks in {WORKSPACE_TABS.find((t) => t.id === activeTab)?.label}
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Use quick capture above or start from an interview / DSA / application template.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {tabTasks.map((t) => renderTaskRow(t, activeTab === "my_day"))}
            </div>
          )}
        </div>

        {/* Right Productivity Column: Daily Targets + Pomodoro Timer */}
        <aside className="space-y-4 lg:col-span-4">
          <FocusTimerWidget
            activeSession={activeFocus}
            tasks={tasks}
            onUpdated={refreshAll}
          />

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                <span className="flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-[#4F46E5]" />
                  Daily Targets ({today})
                </span>
                <Badge variant="outline">{targets.length}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {targets.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Set measurable daily quotas (e.g., 2 DSA problems, 1 internship application).
                </p>
              ) : (
                targets.map((target) => {
                  const pct = Math.min(
                    100,
                    Math.round(
                      (target.completed_value / Math.max(1, target.target_value)) *
                        100
                    )
                  );
                  return (
                    <div
                      key={target.id}
                      className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0F172A]">
                          {target.title}
                        </span>
                        <span className="font-mono text-[11px] text-[#4F46E5]">
                          {target.completed_value}/{target.target_value}
                        </span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                      <div className="flex justify-end gap-1 pt-0.5">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => incrementTarget(target, -1)}
                        >
                          -1
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 px-2 text-[11px]"
                          onClick={() => incrementTarget(target, 1)}
                        >
                          +1
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}

              <form onSubmit={handleAddTarget} className="flex gap-1.5 pt-1">
                <Input
                  value={newTargetTitle}
                  onChange={(e) => setNewTargetTitle(e.target.value)}
                  placeholder="New target (e.g., DSA)"
                  className="h-8 text-xs"
                />
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={newTargetVal}
                  onChange={(e) => setNewTargetVal(e.target.value)}
                  className="h-8 w-14 text-xs"
                />
                <Button type="submit" size="sm" variant="outline" className="h-8">
                  <Sparkles className="h-3.5 w-3.5" />
                </Button>
              </form>
            </CardContent>
          </Card>
        </aside>
      </div>

      <TaskFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        task={editingTask}
        categories={categories}
        templates={templates}
        defaultIsMyDay={activeTab === "my_day"}
        onSaved={refreshAll}
      />

      <TaskDetailDrawer
        task={inspectTask}
        allTasks={tasks}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        onUpdated={refreshAll}
        onEdit={(t) => {
          setEditingTask(t);
          setFormOpen(true);
        }}
      />
    </div>
  );
}
