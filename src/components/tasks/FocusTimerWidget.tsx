"use client";

import { useEffect, useState } from "react";
import { Check, Pause, Play, Square, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { FocusSessionRecord, TaskRecord } from "@/types/productivity";

interface FocusTimerWidgetProps {
  activeSession: FocusSessionRecord | null;
  tasks: TaskRecord[];
  onUpdated: () => void;
}

function computeElapsedSeconds(
  session: FocusSessionRecord | null,
  nowMs: number
): number {
  if (!session) return 0;
  if (session.status !== "running" || !session.last_resumed_at) {
    return session.accumulated_seconds ?? 0;
  }
  const delta = Math.max(
    0,
    Math.floor((nowMs - new Date(session.last_resumed_at).getTime()) / 1000)
  );
  return (session.accumulated_seconds ?? 0) + delta;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function FocusTimerWidget({
  activeSession,
  tasks,
  onUpdated,
}: FocusTimerWidgetProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(
    activeSession?.task_id ?? ""
  );
  const [plannedMinutes, setPlannedMinutes] = useState<number>(25);
  const [sessionKind, setSessionKind] = useState<
    "focus" | "short_break" | "long_break"
  >("focus");
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeSession || activeSession.status !== "running") return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeSession]);

  async function callFocusApi(payload: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/tasks/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        onUpdated();
      }
    } finally {
      setBusy(false);
    }
  }

  const elapsedSeconds = computeElapsedSeconds(activeSession, nowMs);
  const plannedSecs = (activeSession?.planned_minutes ?? plannedMinutes) * 60;
  const remainingSecs = Math.max(0, plannedSecs - elapsedSeconds);
  const linkedTask = tasks.find(
    (t) => t.id === (activeSession?.task_id ?? selectedTaskId)
  );

  return (
    <Card className="border-[#E2E8F0] bg-white shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#64748B]">
          <span className="flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5 text-[#4F46E5]" />
            Focus & Pomodoro Mode
          </span>
          {activeSession && (
            <Badge
              variant="outline"
              className="border-indigo-200 bg-indigo-50 text-[#4F46E5] capitalize"
            >
              {activeSession.status}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-4 text-center">
          <div className="font-mono text-3xl font-bold tracking-tight text-[#0F172A] tabular-nums">
            {activeSession
              ? formatClock(remainingSecs)
              : formatClock(plannedMinutes * 60)}
          </div>
          <p className="mt-1 text-[11px] text-[#64748B]">
            {activeSession
              ? `Elapsed: ${formatClock(elapsedSeconds)}${
                  linkedTask ? ` • ${linkedTask.title}` : ""
                }`
              : "Timestamp-persisted session timer"}
          </p>
        </div>

        {!activeSession ? (
          <>
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: "25m Focus", mins: 25, kind: "focus" as const },
                { label: "50m Deep", mins: 50, kind: "focus" as const },
                { label: "5m Break", mins: 5, kind: "short_break" as const },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setPlannedMinutes(preset.mins);
                    setSessionKind(preset.kind);
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    plannedMinutes === preset.mins &&
                    sessionKind === preset.kind
                      ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                      : "border-[#E2E8F0] text-[#64748B] hover:bg-slate-50"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
            >
              <option value="">Link to task (optional)</option>
              {tasks
                .filter((t) => t.status !== "completed" && !t.is_archived)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>

            <Button
              type="button"
              size="sm"
              className="w-full"
              disabled={busy}
              onClick={() =>
                callFocusApi({
                  action: "start",
                  taskId: selectedTaskId || null,
                  sessionKind,
                  plannedMinutes,
                })
              }
            >
              <Play className="mr-1.5 h-3.5 w-3.5" /> Start Focus Session
            </Button>
          </>
        ) : (
          <div className="flex gap-2">
            {activeSession.status === "running" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={busy}
                onClick={() =>
                  callFocusApi({
                    action: "pause",
                    sessionId: activeSession.id,
                  })
                }
              >
                <Pause className="mr-1 h-3.5 w-3.5" /> Pause
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="flex-1"
                disabled={busy}
                onClick={() =>
                  callFocusApi({
                    action: "resume",
                    sessionId: activeSession.id,
                  })
                }
              >
                <Play className="mr-1 h-3.5 w-3.5" /> Resume
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                callFocusApi({
                  action: "complete",
                  sessionId: activeSession.id,
                })
              }
              title="Complete & log minutes to task"
            >
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                callFocusApi({
                  action: "stop",
                  sessionId: activeSession.id,
                })
              }
              title="Stop session"
            >
              <Square className="h-3.5 w-3.5 text-red-600" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
