import { describe, expect, it } from "vitest";
import {
  createTaskSchema,
  focusSessionActionSchema,
  recoverMissedTasksSchema,
} from "@/lib/validation/productivity";
import { detectDependencyCycle } from "@/services/task.service";

describe("Daily Tasks, Dependencies, Recovery & Focus Validation", () => {
  it("prevents circular dependencies (self, 2-hop, 3-hop) while allowing valid DAG chains", () => {
    const edges = [
      { task_id: "B", depends_on_task_id: "A" },
      { task_id: "C", depends_on_task_id: "B" },
    ];

    expect(detectDependencyCycle(edges, "A", "A")).toBe(true);
    expect(detectDependencyCycle(edges, "A", "B")).toBe(true);
    expect(detectDependencyCycle(edges, "A", "C")).toBe(true);
    expect(detectDependencyCycle(edges, "D", "C")).toBe(false);
  });

  it("validates task creation, missed-task recovery strategies, and focus session payloads", () => {
    const taskRes = createTaskSchema.safeParse({
      title: "Solve 2 Graph Traversal problems",
      priority: "high",
      isMyDay: true,
      estimatedMinutes: 60,
      subtasks: ["BFS shortest path", "Dijkstra review"],
    });
    expect(taskRes.success).toBe(true);

    const recoverRes = recoverMissedTasksSchema.safeParse({
      taskIds: ["11111111-1111-4111-8111-111111111111"],
      strategy: "move_to_today",
    });
    expect(recoverRes.success).toBe(true);

    const focusRes = focusSessionActionSchema.safeParse({
      action: "start",
      sessionKind: "focus",
      plannedMinutes: 25,
    });
    expect(focusRes.success).toBe(true);
  });
});
