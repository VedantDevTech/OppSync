import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_TASK_CATEGORIES,
  DEFAULT_TASK_TEMPLATES,
} from "@/lib/constants/productivity";
import { createCalendarEvent } from "@/services/calendar.service";
import type { OpportunityPriority } from "@/types/opportunities";
import type {
  DailyTargetRecord,
  FocusSessionRecord,
  TaskCategoryRecord,
  TaskChecklistRecord,
  TaskRecord,
  TaskStatus,
  TaskSubtaskRecord,
  TaskTemplateRecord,
} from "@/types/productivity";

export class TaskServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function getTodayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function ensureTasksInitialized(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  categories: TaskCategoryRecord[];
  templates: TaskTemplateRecord[];
}> {
  const [catsRes, tmplRes] = await Promise.all([
    supabase
      .from("task_categories")
      .select("*")
      .eq("user_id", userId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("task_templates")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true }),
  ]);

  let categories = (catsRes.data ?? []) as TaskCategoryRecord[];
  if (categories.length === 0) {
    const seedCats = DEFAULT_TASK_CATEGORIES.map((c) => ({
      user_id: userId,
      slug: c.slug,
      name: c.name,
      icon: c.icon,
      color: c.color,
      sort_order: c.sort_order,
      is_system: true,
    }));
    const { data } = await supabase
      .from("task_categories")
      .upsert(seedCats, { onConflict: "user_id,slug" })
      .select("*")
      .order("sort_order", { ascending: true });
    categories = (data ?? []) as TaskCategoryRecord[];
  }

  let templates = (tmplRes.data ?? []) as TaskTemplateRecord[];
  if (templates.length === 0) {
    const seedTemplates = DEFAULT_TASK_TEMPLATES.map((t) => ({
      user_id: userId,
      slug: t.slug,
      name: t.name,
      description: t.description,
      default_priority: t.default_priority,
      estimated_minutes: t.estimated_minutes,
      checklist_items: [...t.checklist_items],
      is_system: true,
    }));
    const { data } = await supabase
      .from("task_templates")
      .upsert(seedTemplates, { onConflict: "user_id,slug" })
      .select("*")
      .order("name", { ascending: true });
    templates = (data ?? []) as TaskTemplateRecord[];
  }

  return { categories, templates };
}

export function detectDependencyCycle(
  edges: Array<{ task_id: string; depends_on_task_id: string }>,
  taskId: string,
  newDependsOnId: string
): boolean {
  if (taskId === newDependsOnId) return true;
  const graph = new Map<string, string[]>();
  for (const edge of edges) {
    const list = graph.get(edge.task_id) ?? [];
    list.push(edge.depends_on_task_id);
    graph.set(edge.task_id, list);
  }
  const existing = graph.get(taskId) ?? [];
  existing.push(newDependsOnId);
  graph.set(taskId, existing);

  // Can we reach taskId starting from newDependsOnId? If yes -> cycle!
  const visited = new Set<string>();
  const stack = [newDependsOnId];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of graph.get(cur) ?? []) {
      stack.push(next);
    }
  }
  return false;
}

export async function listTasksBundle(
  supabase: SupabaseClient,
  userId: string,
  filters: {
    includeArchived?: boolean;
    opportunityId?: string;
    categoryId?: string;
    status?: string;
    priority?: string;
    search?: string;
  } = {}
): Promise<{
  categories: TaskCategoryRecord[];
  templates: TaskTemplateRecord[];
  tasks: TaskRecord[];
  dailyTargets: DailyTargetRecord[];
  activeFocusSession: FocusSessionRecord | null;
  recentFocusSessions: FocusSessionRecord[];
}> {
  const { categories, templates } = await ensureTasksInitialized(
    supabase,
    userId
  );
  const today = getTodayYmd();

  let tasksQuery = supabase
    .from("tasks")
    .select("*")
    .eq("user_id", userId)
    .order("is_my_day", { ascending: false })
    .order("my_day_order", { ascending: true })
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (!filters.includeArchived) {
    tasksQuery = tasksQuery.eq("is_archived", false);
  }
  if (filters.opportunityId) {
    tasksQuery = tasksQuery.eq("opportunity_id", filters.opportunityId);
  }

  const [tasksRes, targetsRes, focusRes] = await Promise.all([
    tasksQuery,
    supabase
      .from("daily_targets")
      .select("*")
      .eq("user_id", userId)
      .eq("target_date", today)
      .order("created_at", { ascending: true }),
    supabase
      .from("focus_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(20),
  ]);

  const rawTasks = (tasksRes.data ?? []) as TaskRecord[];
  const taskIds = rawTasks.map((t) => t.id);

  let subtasks: TaskSubtaskRecord[] = [];
  let checklists: TaskChecklistRecord[] = [];
  let dependencies: Array<{ task_id: string; depends_on_task_id: string }> = [];
  let todayCompletions = new Set<string>();

  if (taskIds.length > 0) {
    const [subRes, chkRes, depRes, compRes] = await Promise.all([
      supabase
        .from("task_subtasks")
        .select("*")
        .in("task_id", taskIds)
        .order("sort_order", { ascending: true }),
      supabase
        .from("task_checklists")
        .select("*")
        .in("task_id", taskIds)
        .order("sort_order", { ascending: true }),
      supabase
        .from("task_dependencies")
        .select("task_id, depends_on_task_id")
        .in("task_id", taskIds),
      supabase
        .from("task_completion_history")
        .select("task_id")
        .in("task_id", taskIds)
        .eq("occurrence_date", today),
    ]);

    subtasks = (subRes.data ?? []) as TaskSubtaskRecord[];
    checklists = (chkRes.data ?? []) as TaskChecklistRecord[];
    dependencies = (depRes.data ?? []) as Array<{
      task_id: string;
      depends_on_task_id: string;
    }>;
    todayCompletions = new Set(
      (compRes.data ?? []).map((r) => r.task_id as string)
    );
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const statusMap = new Map(rawTasks.map((t) => [t.id, t.status]));

  const subByTask = new Map<string, TaskSubtaskRecord[]>();
  for (const s of subtasks) {
    const arr = subByTask.get(s.task_id) ?? [];
    arr.push(s);
    subByTask.set(s.task_id, arr);
  }

  const chkByTask = new Map<string, TaskChecklistRecord[]>();
  for (const c of checklists) {
    const arr = chkByTask.get(c.task_id) ?? [];
    arr.push(c);
    chkByTask.set(c.task_id, arr);
  }

  const depByTask = new Map<string, string[]>();
  for (const d of dependencies) {
    const arr = depByTask.get(d.task_id) ?? [];
    arr.push(d.depends_on_task_id);
    depByTask.set(d.task_id, arr);
  }

  const enriched: TaskRecord[] = rawTasks
    .map((t) => {
      const deps = depByTask.get(t.id) ?? [];
      const blockedByCount = deps.filter(
        (id) => statusMap.get(id) && statusMap.get(id) !== "completed"
      ).length;
      const effectiveStatus: TaskStatus =
        t.rrule && todayCompletions.has(t.id) ? "completed" : t.status;
      const isOverdue =
        effectiveStatus !== "completed" &&
        effectiveStatus !== "cancelled" &&
        Boolean(t.due_date && t.due_date < today);

      return {
        ...t,
        status: effectiveStatus,
        category: t.category_id ? catMap.get(t.category_id) ?? null : null,
        subtasks: subByTask.get(t.id) ?? [],
        checklists: chkByTask.get(t.id) ?? [],
        depends_on_ids: deps,
        blocked_by_count: blockedByCount,
        is_overdue: isOverdue,
      };
    })
    .filter((t) => {
      if (filters.categoryId && t.category_id !== filters.categoryId) return false;
      if (filters.status && t.status !== filters.status) return false;
      if (filters.priority && t.priority !== filters.priority) return false;
      if (filters.search) {
        const q = filters.search.toLowerCase();
        const hay = `${t.title} ${t.description ?? ""} ${t.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const focusSessions = (focusRes.data ?? []) as FocusSessionRecord[];
  const activeFocusSession =
    focusSessions.find((s) => s.status === "running" || s.status === "paused") ??
    null;

  return {
    categories,
    templates,
    tasks: enriched,
    dailyTargets: (targetsRes.data ?? []) as DailyTargetRecord[],
    activeFocusSession,
    recentFocusSessions: focusSessions,
  };
}

export async function createTask(
  supabase: SupabaseClient,
  userId: string,
  input: {
    categoryId?: string | null;
    opportunityId?: string | null;
    projectId?: string | null;
    learningGoalId?: string | null;
    title: string;
    description?: string | null;
    priority?: OpportunityPriority;
    status?: TaskStatus;
    isMyDay?: boolean;
    myDayOrder?: number;
    isUrgent?: boolean;
    isImportant?: boolean;
    startDate?: string | null;
    dueDate?: string | null;
    scheduledStartAt?: string | null;
    scheduledEndAt?: string | null;
    timezone?: string;
    estimatedMinutes?: number | null;
    tags?: string[];
    notes?: string | null;
    rrule?: string | null;
    recurrenceEndDate?: string | null;
    autoCompleteFromSubtasks?: boolean;
    subtasks?: string[];
    checklists?: string[];
    syncToCalendar?: boolean;
  }
): Promise<TaskRecord> {
  const { categories } = await ensureTasksInitialized(supabase, userId);

  const categoryId = input.categoryId ?? categories[0]?.id ?? null;

  const { data: created, error } = await supabase
    .from("tasks")
    .insert({
      user_id: userId,
      category_id: categoryId,
      opportunity_id: input.opportunityId ?? null,
      project_id: input.projectId ?? null,
      learning_goal_id: input.learningGoalId ?? null,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? "normal",
      status: input.status ?? "pending",
      is_my_day: input.isMyDay ?? false,
      my_day_order: input.myDayOrder ?? 0,
      is_urgent: input.isUrgent ?? false,
      is_important: input.isImportant ?? true,
      start_date: input.startDate ?? null,
      due_date: input.dueDate ?? null,
      scheduled_start_at: input.scheduledStartAt ?? null,
      scheduled_end_at: input.scheduledEndAt ?? null,
      timezone: input.timezone ?? "UTC",
      estimated_minutes: input.estimatedMinutes ?? null,
      tags: input.tags ?? [],
      notes: input.notes ?? null,
      rrule: input.rrule ?? null,
      recurrence_end_date: input.recurrenceEndDate ?? null,
      auto_complete_from_subtasks: input.autoCompleteFromSubtasks ?? false,
      completed_at:
        input.status === "completed" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new TaskServiceError(
      error?.message ?? "Failed to create task.",
      500
    );
  }

  const task = created as TaskRecord;

  if (input.subtasks && input.subtasks.length > 0) {
    await supabase.from("task_subtasks").insert(
      input.subtasks.map((title, idx) => ({
        user_id: userId,
        task_id: task.id,
        title,
        sort_order: idx,
      }))
    );
  }

  if (input.checklists && input.checklists.length > 0) {
    await supabase.from("task_checklists").insert(
      input.checklists.map((title, idx) => ({
        user_id: userId,
        task_id: task.id,
        title,
        sort_order: idx,
      }))
    );
  }

  if (
    input.syncToCalendar ||
    (input.scheduledStartAt && input.scheduledEndAt)
  ) {
    await createCalendarEvent(supabase, userId, {
      taskId: task.id,
      opportunityId: task.opportunity_id,
      title: `Task: ${task.title}`,
      description: task.description,
      eventKind: "task_block",
      datePrecision:
        input.scheduledStartAt && input.scheduledEndAt ? "datetime" : "date",
      startDate: task.due_date ?? getTodayYmd(),
      endDate: task.due_date ?? getTodayYmd(),
      startAt: input.scheduledStartAt ?? null,
      endAt: input.scheduledEndAt ?? null,
      priority: task.priority,
      sourceKey: `task:${task.id}`,
    }).catch(() => null);
  }

  await supabase.from("task_activity").insert({
    user_id: userId,
    task_id: task.id,
    action_type: "created",
    summary: `Created task "${task.title}"`,
  });

  return task;
}

export async function updateTask(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  input: {
    categoryId?: string | null;
    title?: string;
    description?: string | null;
    priority?: OpportunityPriority;
    status?: TaskStatus;
    isMyDay?: boolean;
    myDayOrder?: number;
    isUrgent?: boolean;
    isImportant?: boolean;
    startDate?: string | null;
    dueDate?: string | null;
    scheduledStartAt?: string | null;
    scheduledEndAt?: string | null;
    estimatedMinutes?: number | null;
    actualMinutes?: number;
    tags?: string[];
    notes?: string | null;
    rrule?: string | null;
    recurrenceEndDate?: string | null;
    autoCompleteFromSubtasks?: boolean;
    isArchived?: boolean;
    occurrenceDate?: string | null;
  }
): Promise<TaskRecord> {
  const { data: existingRow, error: fetchErr } = await supabase
    .from("tasks")
    .select("*")
    .eq("id", taskId)
    .eq("user_id", userId)
    .single();

  if (fetchErr || !existingRow) {
    throw new TaskServiceError("Task not found.", 404);
  }
  const existing = existingRow as TaskRecord;

  // Recurring tasks record occurrence completions in task_completion_history
  if (existing.rrule && input.status !== undefined) {
    const occDate = input.occurrenceDate ?? getTodayYmd();
    if (input.status === "completed") {
      await supabase.from("task_completion_history").upsert(
        {
          user_id: userId,
          task_id: taskId,
          occurrence_date: occDate,
        },
        { onConflict: "task_id,occurrence_date" }
      );
      return { ...existing, status: "completed" };
    } else if (input.status === "pending") {
      await supabase
        .from("task_completion_history")
        .delete()
        .eq("user_id", userId)
        .eq("task_id", taskId)
        .eq("occurrence_date", occDate);
      return { ...existing, status: "pending" };
    }
  }

  const patch: Record<string, unknown> = {};
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.status !== undefined) {
    patch.status = input.status;
    patch.completed_at =
      input.status === "completed" ? new Date().toISOString() : null;
  }
  if (input.isMyDay !== undefined) patch.is_my_day = input.isMyDay;
  if (input.myDayOrder !== undefined) patch.my_day_order = input.myDayOrder;
  if (input.isUrgent !== undefined) patch.is_urgent = input.isUrgent;
  if (input.isImportant !== undefined) patch.is_important = input.isImportant;
  if (input.startDate !== undefined) patch.start_date = input.startDate;
  if (input.dueDate !== undefined) patch.due_date = input.dueDate;
  if (input.scheduledStartAt !== undefined)
    patch.scheduled_start_at = input.scheduledStartAt;
  if (input.scheduledEndAt !== undefined)
    patch.scheduled_end_at = input.scheduledEndAt;
  if (input.estimatedMinutes !== undefined)
    patch.estimated_minutes = input.estimatedMinutes;
  if (input.actualMinutes !== undefined)
    patch.actual_minutes = input.actualMinutes;
  if (input.tags !== undefined) patch.tags = input.tags;
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.rrule !== undefined) patch.rrule = input.rrule;
  if (input.recurrenceEndDate !== undefined)
    patch.recurrence_end_date = input.recurrenceEndDate;
  if (input.autoCompleteFromSubtasks !== undefined)
    patch.auto_complete_from_subtasks = input.autoCompleteFromSubtasks;
  if (input.isArchived !== undefined) patch.is_archived = input.isArchived;

  const { data: updated, error: updErr } = await supabase
    .from("tasks")
    .update(patch)
    .eq("id", taskId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updErr || !updated) {
    throw new TaskServiceError(updErr?.message ?? "Failed to update task.", 500);
  }

  return updated as TaskRecord;
}

export async function mutateTaskItem(
  supabase: SupabaseClient,
  userId: string,
  taskId: string,
  payload:
    | {
        kind: "subtask" | "checklist";
        action: "add" | "toggle" | "delete" | "rename";
        itemId?: string;
        title?: string;
        isCompleted?: boolean;
      }
    | {
        kind: "dependency";
        action: "add" | "remove";
        dependsOnTaskId: string;
      }
): Promise<{ ok: true }> {
  const { data: taskRow } = await supabase
    .from("tasks")
    .select("id, auto_complete_from_subtasks")
    .eq("id", taskId)
    .eq("user_id", userId)
    .single();

  if (!taskRow) throw new TaskServiceError("Task not found.", 404);

  if (payload.kind === "dependency") {
    if (payload.action === "add") {
      const { data: edges } = await supabase
        .from("task_dependencies")
        .select("task_id, depends_on_task_id")
        .eq("user_id", userId);

      const hasCycle = detectDependencyCycle(
        (edges ?? []) as Array<{ task_id: string; depends_on_task_id: string }>,
        taskId,
        payload.dependsOnTaskId
      );
      if (hasCycle) {
        throw new TaskServiceError(
          "Cannot add dependency: circular task dependency detected.",
          409
        );
      }
      await supabase.from("task_dependencies").upsert(
        {
          user_id: userId,
          task_id: taskId,
          depends_on_task_id: payload.dependsOnTaskId,
        },
        { onConflict: "task_id,depends_on_task_id" }
      );
    } else {
      await supabase
        .from("task_dependencies")
        .delete()
        .eq("user_id", userId)
        .eq("task_id", taskId)
        .eq("depends_on_task_id", payload.dependsOnTaskId);
    }
    return { ok: true };
  }

  const table =
    payload.kind === "subtask" ? "task_subtasks" : "task_checklists";

  if (payload.action === "add" && payload.title) {
    const { count } = await supabase
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("task_id", taskId);

    await supabase.from(table).insert({
      user_id: userId,
      task_id: taskId,
      title: payload.title,
      sort_order: count ?? 0,
    });
  } else if (payload.action === "toggle" && payload.itemId) {
    await supabase
      .from(table)
      .update({ is_completed: Boolean(payload.isCompleted) })
      .eq("id", payload.itemId)
      .eq("user_id", userId);

    if (
      payload.kind === "subtask" &&
      taskRow.auto_complete_from_subtasks &&
      payload.isCompleted
    ) {
      const { data: subs } = await supabase
        .from("task_subtasks")
        .select("is_completed")
        .eq("task_id", taskId);
      if (subs && subs.length > 0 && subs.every((s) => s.is_completed)) {
        await supabase
          .from("tasks")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
          })
          .eq("id", taskId)
          .eq("user_id", userId);
      }
    }
  } else if (payload.action === "rename" && payload.itemId && payload.title) {
    await supabase
      .from(table)
      .update({ title: payload.title })
      .eq("id", payload.itemId)
      .eq("user_id", userId);
  } else if (payload.action === "delete" && payload.itemId) {
    await supabase
      .from(table)
      .delete()
      .eq("id", payload.itemId)
      .eq("user_id", userId);
  }

  return { ok: true };
}

export async function recoverMissedTasks(
  supabase: SupabaseClient,
  userId: string,
  taskIds: string[],
  strategy: "move_to_today" | "move_to_tomorrow" | "add_my_day" | "archive"
): Promise<{ updatedCount: number }> {
  const today = getTodayYmd();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const patch: Record<string, unknown> = {};
  if (strategy === "move_to_today") {
    patch.due_date = today;
    patch.is_my_day = true;
  } else if (strategy === "move_to_tomorrow") {
    patch.due_date = tomorrow;
  } else if (strategy === "add_my_day") {
    patch.is_my_day = true;
  } else if (strategy === "archive") {
    patch.is_archived = true;
  }

  const { data } = await supabase
    .from("tasks")
    .update(patch)
    .in("id", taskIds)
    .eq("user_id", userId)
    .select("id");

  return { updatedCount: (data ?? []).length };
}

export async function handleFocusSessionAction(
  supabase: SupabaseClient,
  userId: string,
  payload:
    | {
        action: "start";
        taskId?: string | null;
        categoryName?: string | null;
        sessionKind: "focus" | "short_break" | "long_break" | "custom";
        plannedMinutes: number;
        notes?: string | null;
      }
    | {
        action: "pause" | "resume" | "complete" | "stop";
        sessionId: string;
      }
): Promise<FocusSessionRecord> {
  const nowIso = new Date().toISOString();

  if (payload.action === "start") {
    const { data, error } = await supabase
      .from("focus_sessions")
      .insert({
        user_id: userId,
        task_id: payload.taskId ?? null,
        category_name: payload.categoryName ?? null,
        session_kind: payload.sessionKind,
        planned_minutes: payload.plannedMinutes,
        accumulated_seconds: 0,
        started_at: nowIso,
        last_resumed_at: nowIso,
        status: "running",
        notes: payload.notes ?? null,
      })
      .select("*")
      .single();
    if (error || !data) {
      throw new TaskServiceError(error?.message ?? "Failed to start focus session.", 500);
    }
    return data as FocusSessionRecord;
  }

  const { data: existingRow } = await supabase
    .from("focus_sessions")
    .select("*")
    .eq("id", payload.sessionId)
    .eq("user_id", userId)
    .single();

  if (!existingRow) throw new TaskServiceError("Focus session not found.", 404);
  const session = existingRow as FocusSessionRecord;

  const deltaSeconds =
    session.status === "running" && session.last_resumed_at
      ? Math.max(
          0,
          Math.floor((Date.now() - new Date(session.last_resumed_at).getTime()) / 1000)
        )
      : 0;
  const totalSeconds = session.accumulated_seconds + deltaSeconds;

  if (payload.action === "pause") {
    const { data } = await supabase
      .from("focus_sessions")
      .update({
        accumulated_seconds: totalSeconds,
        last_resumed_at: null,
        status: "paused",
      })
      .eq("id", session.id)
      .select("*")
      .single();
    return data as FocusSessionRecord;
  }

  if (payload.action === "resume") {
    const { data } = await supabase
      .from("focus_sessions")
      .update({
        last_resumed_at: nowIso,
        status: "running",
      })
      .eq("id", session.id)
      .select("*")
      .single();
    return data as FocusSessionRecord;
  }

  const finalStatus = payload.action === "complete" ? "completed" : "stopped";
  const { data: finished } = await supabase
    .from("focus_sessions")
    .update({
      accumulated_seconds: totalSeconds,
      last_resumed_at: null,
      ended_at: nowIso,
      status: finalStatus,
    })
    .eq("id", session.id)
    .select("*")
    .single();

  if (session.task_id && session.session_kind === "focus" && totalSeconds >= 60) {
    const addedMins = Math.round(totalSeconds / 60);
    const { data: taskRow } = await supabase
      .from("tasks")
      .select("actual_minutes")
      .eq("id", session.task_id)
      .maybeSingle();
    if (taskRow) {
      await supabase
        .from("tasks")
        .update({
          actual_minutes: ((taskRow.actual_minutes as number) ?? 0) + addedMins,
        })
        .eq("id", session.task_id);
    }
  }

  return finished as FocusSessionRecord;
}

export async function getProductivityAnalytics(
  supabase: SupabaseClient,
  userId: string,
  days = 14
): Promise<{
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  overdueCount: number;
  totalFocusMinutesWeek: number;
  streakDays: number;
  dailySeries: Array<{ date: string; completed: number; focusMinutes: number }>;
  categoryBreakdown: Array<{ name: string; count: number; color: string }>;
}> {
  const bundle = await listTasksBundle(supabase, userId, { includeArchived: true });
  const today = getTodayYmd();

  const nonArchived = bundle.tasks.filter((t) => !t.is_archived);
  const completedTasks = nonArchived.filter((t) => t.status === "completed").length;
  const overdueCount = nonArchived.filter((t) => t.is_overdue).length;
  const completionRate =
    nonArchived.length > 0
      ? Math.round((completedTasks / nonArchived.length) * 100)
      : 0;

  const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const focusSessions = bundle.recentFocusSessions.filter(
    (s) => s.session_kind === "focus" && s.started_at >= sevenDaysAgo
  );
  const totalFocusMinutesWeek = Math.round(
    focusSessions.reduce((acc, s) => acc + (s.accumulated_seconds ?? 0), 0) / 60
  );

  const dayList: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    dayList.push(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10));
  }

  const completedByDate = new Map<string, number>();
  for (const t of bundle.tasks) {
    if (t.completed_at) {
      const ymd = t.completed_at.slice(0, 10);
      completedByDate.set(ymd, (completedByDate.get(ymd) ?? 0) + 1);
    }
  }

  const focusByDate = new Map<string, number>();
  for (const s of bundle.recentFocusSessions) {
    if (s.session_kind === "focus") {
      const ymd = s.started_at.slice(0, 10);
      focusByDate.set(
        ymd,
        (focusByDate.get(ymd) ?? 0) + Math.round((s.accumulated_seconds ?? 0) / 60)
      );
    }
  }

  const dailySeries = dayList.map((date) => ({
    date,
    completed: completedByDate.get(date) ?? 0,
    focusMinutes: focusByDate.get(date) ?? 0,
  }));

  let streakDays = 0;
  for (let i = dailySeries.length - 1; i >= 0; i--) {
    const entry = dailySeries[i]!;
    if (entry.date === today && entry.completed === 0 && entry.focusMinutes === 0) {
      continue; // don't break streak before today ends
    }
    if (entry.completed > 0 || entry.focusMinutes > 0) {
      streakDays += 1;
    } else {
      break;
    }
  }

  const catCounts = new Map<string, { count: number; color: string }>();
  for (const t of nonArchived) {
    const name = t.category?.name ?? "Uncategorized";
    const color = t.category?.color ?? "#64748B";
    const cur = catCounts.get(name) ?? { count: 0, color };
    cur.count += 1;
    catCounts.set(name, cur);
  }
  const categoryBreakdown = [...catCounts.entries()].map(([name, val]) => ({
    name,
    count: val.count,
    color: val.color,
  }));

  return {
    totalTasks: nonArchived.length,
    completedTasks,
    completionRate,
    overdueCount,
    totalFocusMinutesWeek,
    streakDays,
    dailySeries,
    categoryBreakdown,
  };
}
