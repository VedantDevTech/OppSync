"use client";

import { useState } from "react";
import { CheckSquare, Plus, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildRRuleString,
  type RecurrenceFrequency,
} from "@/lib/utils/recurrence";
import type { OpportunityPriority } from "@/types/opportunities";
import type {
  TaskCategoryRecord,
  TaskRecord,
  TaskStatus,
  TaskTemplateRecord,
} from "@/types/productivity";

interface TaskFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: TaskRecord | null;
  categories: TaskCategoryRecord[];
  templates: TaskTemplateRecord[];
  defaultOpportunityId?: string | null;
  defaultIsMyDay?: boolean;
  onSaved: () => void;
}

export function TaskFormModal(props: TaskFormModalProps) {
  const modalKey = `${props.task?.id ?? "new"}_${props.defaultOpportunityId ?? ""}_${props.open}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-white">
        <TaskFormBody key={modalKey} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function TaskFormBody({
  task,
  categories,
  templates,
  defaultOpportunityId,
  defaultIsMyDay,
  onOpenChange,
  onSaved,
}: TaskFormModalProps) {
  const isEditing = Boolean(task);
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [categoryId, setCategoryId] = useState(
    task?.category_id ?? categories[0]?.id ?? ""
  );
  const [priority, setPriority] = useState<OpportunityPriority>(
    task?.priority ?? "medium"
  );
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "pending");
  const [dueDate, setDueDate] = useState(task?.due_date ?? today);
  const [estimatedMinutes, setEstimatedMinutes] = useState<string>(
    task?.estimated_minutes ? String(task.estimated_minutes) : "45"
  );
  const [isMyDay, setIsMyDay] = useState(
    task?.is_my_day ?? defaultIsMyDay ?? true
  );
  const [isUrgent, setIsUrgent] = useState(task?.is_urgent ?? false);
  const [isImportant, setIsImportant] = useState(task?.is_important ?? true);
  const [autoCompleteFromSubtasks, setAutoCompleteFromSubtasks] = useState(
    task?.auto_complete_from_subtasks ?? false
  );
  const [recurFreq, setRecurFreq] = useState<"NONE" | RecurrenceFrequency>(() => {
    if (!task?.rrule) return "NONE";
    if (task.rrule.includes("DAILY")) return "DAILY";
    if (task.rrule.includes("WEEKLY")) return "WEEKLY";
    if (task.rrule.includes("MONTHLY")) return "MONTHLY";
    return "NONE";
  });
  const [syncToCalendar, setSyncToCalendar] = useState(false);
  const [scheduleDateTime, setScheduleStartTime] = useState("16:00");
  const [subtaskDraft, setSubtaskDraft] = useState("");
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [checklists, setChecklists] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyTemplate(templateId: string) {
    const t = templates.find((x) => x.id === templateId);
    if (!t) return;
    if (!title.trim()) setTitle(t.name.replace(/ Template$/i, ""));
    setDescription(t.description ?? "");
    setPriority(t.default_priority);
    if (t.estimated_minutes) setEstimatedMinutes(String(t.estimated_minutes));
    setChecklists([...t.checklist_items]);
  }

  function addSubtaskDraft() {
    const trimmed = subtaskDraft.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [...prev, trimmed]);
    setSubtaskDraft("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const rrule =
        recurFreq === "NONE"
          ? null
          : buildRRuleString({ freq: recurFreq, interval: 1 });

      const mins = Number(estimatedMinutes) || null;
      const scheduledStartAt =
        syncToCalendar && dueDate
          ? `${dueDate}T${scheduleDateTime || "16:00"}:00Z`
          : null;
      const scheduledEndAt = scheduledStartAt
        ? new Date(
            new Date(scheduledStartAt).getTime() + (mins ?? 45) * 60_000
          ).toISOString()
        : null;

      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        categoryId: categoryId || null,
        opportunityId: task?.opportunity_id ?? defaultOpportunityId ?? null,
        priority,
        status,
        dueDate: dueDate || null,
        estimatedMinutes: mins,
        isMyDay,
        isUrgent,
        isImportant,
        autoCompleteFromSubtasks,
        rrule,
      };

      if (!isEditing) {
        payload.subtasks = subtasks;
        payload.checklists = checklists;
        payload.syncToCalendar = syncToCalendar;
        payload.scheduledStartAt = scheduledStartAt;
        payload.scheduledEndAt = scheduledEndAt;
      }

      const res = await fetch(
        isEditing ? `/api/v1/tasks/${task!.id}` : "/api/v1/tasks",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to save task.");
        return;
      }

      onSaved();
      onOpenChange(false);
    } catch {
      setError("Network error while saving task.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <CheckSquare className="h-4 w-4 text-[#4F46E5]" />
          {isEditing ? "Edit Task" : "Create Daily Task"}
        </DialogTitle>
        <DialogDescription className="text-[#64748B]">
          Organize daily execution, recurring practice, and opportunity milestones.
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {!isEditing && templates.length > 0 && (
        <div className="space-y-1">
          <Label className="text-xs">Start from Preparation Template</Label>
          <Select onValueChange={applyTemplate}>
            <SelectTrigger>
              <SelectValue placeholder="Choose template (optional)" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} ({t.checklist_items.length} steps)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="task-title">Task Title</Label>
        <Input
          id="task-title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Solve 2 Dynamic Programming problems on Graphs"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger>
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              {categories.map((cat) => (
                <SelectItem key={cat.id} value={cat.id}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Priority</Label>
          <Select
            value={priority}
            onValueChange={(v) => setPriority(v as OpportunityPriority)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select
            value={status}
            onValueChange={(v) => setStatus(v as TaskStatus)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="on_hold">On Hold</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label className="text-xs">Due Date</Label>
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Estimate (mins)</Label>
          <Input
            type="number"
            min={5}
            max={600}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label className="flex items-center gap-1 text-xs">
            <Repeat className="h-3 w-3" /> Recurrence
          </Label>
          <Select
            value={recurFreq}
            onValueChange={(v) =>
              setRecurFreq(v as "NONE" | RecurrenceFrequency)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">One-time</SelectItem>
              <SelectItem value="DAILY">Daily</SelectItem>
              <SelectItem value="WEEKLY">Weekly</SelectItem>
              <SelectItem value="MONTHLY">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
        <label className="flex items-center gap-2">
          <Checkbox
            checked={isMyDay}
            onCheckedChange={(v) => setIsMyDay(Boolean(v))}
          />
          Add to My Day focus
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={isUrgent}
            onCheckedChange={(v) => setIsUrgent(Boolean(v))}
          />
          Urgent (Eisenhower)
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={isImportant}
            onCheckedChange={(v) => setIsImportant(Boolean(v))}
          />
          Important (Eisenhower)
        </label>
        <label className="flex items-center gap-2">
          <Checkbox
            checked={autoCompleteFromSubtasks}
            onCheckedChange={(v) => setAutoCompleteFromSubtasks(Boolean(v))}
          />
          Auto-complete via subtasks
        </label>
      </div>

      {!isEditing && (
        <>
          <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-3 text-xs">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 font-medium text-[#0F172A]">
                <Checkbox
                  checked={syncToCalendar}
                  onCheckedChange={(v) => setSyncToCalendar(Boolean(v))}
                />
                Create Smart Calendar time block
              </label>
              {syncToCalendar && (
                <Input
                  type="time"
                  value={scheduleDateTime}
                  onChange={(e) => setScheduleStartTime(e.target.value)}
                  className="h-7 w-28 text-xs"
                />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Initial Subtasks</Label>
            <div className="flex gap-2">
              <Input
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSubtaskDraft();
                  }
                }}
                placeholder="Add subtask and press Enter..."
              />
              <Button type="button" variant="outline" size="sm" onClick={addSubtaskDraft}>
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {(subtasks.length > 0 || checklists.length > 0) && (
              <div className="space-y-1 pt-1 text-xs">
                {subtasks.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded bg-[#F8FAFC] px-2.5 py-1"
                  >
                    <span>Subtask: {s}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) => prev.filter((_, idx) => idx !== i))
                      }
                    >
                      <X className="h-3 w-3 text-[#64748B]" />
                    </button>
                  </div>
                ))}
                {checklists.map((c, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded bg-indigo-50/70 px-2.5 py-1 text-indigo-950"
                  >
                    <span>Checklist: {c}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setChecklists((prev) => prev.filter((_, idx) => idx !== i))
                      }
                    >
                      <X className="h-3 w-3 text-indigo-600" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <div className="space-y-1">
        <Label className="text-xs">Description / Notes</Label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Acceptance criteria, links, or study notes..."
          className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : isEditing ? "Save Changes" : "Create Task"}
        </Button>
      </DialogFooter>
    </form>
  );
}
