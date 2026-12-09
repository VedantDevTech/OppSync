"use client";

import { useState } from "react";
import { GitBranch, ListChecks, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TaskRecord } from "@/types/productivity";

interface TaskDetailDrawerProps {
  task: TaskRecord | null;
  allTasks: TaskRecord[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
  onEdit: (task: TaskRecord) => void;
}

export function TaskDetailDrawer({
  task,
  allTasks,
  open,
  onOpenChange,
  onUpdated,
  onEdit,
}: TaskDetailDrawerProps) {
  const [newSubtask, setNewSubtask] = useState("");
  const [newChecklist, setNewChecklist] = useState("");
  const [depCandidate, setDepCandidate] = useState("");
  const [depError, setDepError] = useState<string | null>(null);

  if (!task) return null;

  async function mutateItem(payload: Record<string, unknown>) {
    setDepError(null);
    const res = await fetch(`/api/v1/tasks/${task!.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      setDepError(json.error ?? "Action failed.");
      return false;
    }
    onUpdated();
    return true;
  }

  const dependencyTasks = (task.depends_on_ids ?? [])
    .map((id) => allTasks.find((t) => t.id === id))
    .filter((t): t is TaskRecord => Boolean(t));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto bg-white">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="text-base text-[#0F172A]">
              {task.title}
            </DialogTitle>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onOpenChange(false);
                onEdit(task);
              }}
            >
              Edit
            </Button>
          </div>
          <DialogDescription className="text-xs text-[#64748B]">
            {task.description || "Manage subtasks, checklists, and task dependencies."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 text-xs">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="capitalize">
              {task.priority}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {task.status.replace("_", " ")}
            </Badge>
            {task.due_date && <Badge variant="outline">Due {task.due_date}</Badge>}
            <Badge variant="outline">
              Logged {task.actual_minutes}m
              {task.estimated_minutes ? ` / ${task.estimated_minutes}m est` : ""}
            </Badge>
          </div>

          {/* Subtasks */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
            <Label className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <ListChecks className="h-3.5 w-3.5 text-[#4F46E5]" /> Subtasks (
              {task.subtasks?.filter((s) => s.is_completed).length ?? 0}/
              {task.subtasks?.length ?? 0})
            </Label>
            <div className="space-y-1.5">
              {(task.subtasks ?? []).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-2.5 py-1.5"
                >
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={s.is_completed}
                      onCheckedChange={(checked) =>
                        mutateItem({
                          kind: "subtask",
                          action: "toggle",
                          itemId: s.id,
                          isCompleted: Boolean(checked),
                        })
                      }
                    />
                    <span
                      className={
                        s.is_completed ? "text-[#94A3B8] line-through" : ""
                      }
                    >
                      {s.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      mutateItem({
                        kind: "subtask",
                        action: "delete",
                        itemId: s.id,
                      })
                    }
                    className="text-[#94A3B8] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="New subtask..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (!newSubtask.trim()) return;
                  const ok = await mutateItem({
                    kind: "subtask",
                    action: "add",
                    title: newSubtask.trim(),
                  });
                  if (ok) setNewSubtask("");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Checklists */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
            <Label className="font-semibold text-[#0F172A]">
              Verification Checklist ({task.checklists?.filter((c) => c.is_completed).length ?? 0}/
              {task.checklists?.length ?? 0})
            </Label>
            <div className="space-y-1.5">
              {(task.checklists ?? []).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-md border border-[#E2E8F0] px-2.5 py-1.5"
                >
                  <label className="flex cursor-pointer items-center gap-2">
                    <Checkbox
                      checked={c.is_completed}
                      onCheckedChange={(checked) =>
                        mutateItem({
                          kind: "checklist",
                          action: "toggle",
                          itemId: c.id,
                          isCompleted: Boolean(checked),
                        })
                      }
                    />
                    <span
                      className={
                        c.is_completed ? "text-[#94A3B8] line-through" : ""
                      }
                    >
                      {c.title}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      mutateItem({
                        kind: "checklist",
                        action: "delete",
                        itemId: c.id,
                      })
                    }
                    className="text-[#94A3B8] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newChecklist}
                onChange={(e) => setNewChecklist(e.target.value)}
                placeholder="Add checklist item..."
                className="h-8 text-xs"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  if (!newChecklist.trim()) return;
                  const ok = await mutateItem({
                    kind: "checklist",
                    action: "add",
                    title: newChecklist.trim(),
                  });
                  if (ok) setNewChecklist("");
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Dependencies */}
          <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
            <Label className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <GitBranch className="h-3.5 w-3.5 text-[#4F46E5]" /> Blocked By
              (Dependencies)
            </Label>
            {depError && (
              <p className="rounded bg-red-50 px-2.5 py-1.5 text-red-700">
                {depError}
              </p>
            )}
            <div className="space-y-1">
              {dependencyTasks.map((dt) => (
                <div
                  key={dt.id}
                  className="flex items-center justify-between rounded bg-[#F8FAFC] px-2.5 py-1.5"
                >
                  <span>
                    {dt.title} ({dt.status})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateItem({
                        kind: "dependency",
                        action: "remove",
                        dependsOnTaskId: dt.id,
                      })
                    }
                    className="text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <select
                value={depCandidate}
                onChange={(e) => setDepCandidate(e.target.value)}
                className="h-8 flex-1 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                <option value="">Select prerequisite task...</option>
                {allTasks
                  .filter(
                    (t) =>
                      t.id !== task.id &&
                      !(task.depends_on_ids ?? []).includes(t.id)
                  )
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!depCandidate}
                onClick={async () => {
                  if (!depCandidate) return;
                  const ok = await mutateItem({
                    kind: "dependency",
                    action: "add",
                    dependsOnTaskId: depCandidate,
                  });
                  if (ok) setDepCandidate("");
                }}
              >
                Link
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
