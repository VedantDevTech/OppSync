"use client";

import { useState } from "react";
import { Bell, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
  PRIORITY_DEFAULT_OFFSETS,
  REMINDER_OFFSET_PRESETS,
} from "@/lib/constants/productivity";
import type { ChannelReadiness } from "@/services/reminder.service";
import type { OpportunityPriority } from "@/types/opportunities";
import type {
  NotificationChannel,
  ReminderEntityType,
  ReminderRecord,
  ReminderTemplateRecord,
} from "@/types/productivity";

interface ReminderFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reminder: ReminderRecord | null;
  templates: ReminderTemplateRecord[];
  channelReadiness: ChannelReadiness[];
  defaultEntity?: {
    entityType: ReminderEntityType;
    entityId?: string | null;
    title?: string;
    targetDate?: string | null;
    targetAt?: string | null;
    targetPrecision?: "date" | "datetime";
    priority?: OpportunityPriority;
    category?: string;
  };
  timezone: string;
  onSaved: () => void;
}

export function ReminderFormModal(props: ReminderFormModalProps) {
  const modalKey = `${props.reminder?.id ?? "new"}_${props.defaultEntity?.entityId ?? ""}_${props.open}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-white">
        <ReminderFormBody key={modalKey} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ReminderFormBody({
  reminder,
  templates,
  channelReadiness,
  defaultEntity,
  timezone,
  onOpenChange,
  onSaved,
}: ReminderFormModalProps) {
  const isEditing = Boolean(reminder);
  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState(
    reminder?.title ?? defaultEntity?.title ?? ""
  );
  const [category, setCategory] = useState(
    reminder?.category ?? defaultEntity?.category ?? "Internship Applications"
  );
  const [entityType, setEntityType] = useState<ReminderEntityType>(
    reminder?.entity_type ?? defaultEntity?.entityType ?? "personal"
  );
  const [priority, setPriority] = useState<OpportunityPriority>(
    reminder?.priority ?? defaultEntity?.priority ?? "high"
  );
  const [targetPrecision, setTargetPrecision] = useState<"date" | "datetime">(
    reminder?.target_precision ?? defaultEntity?.targetPrecision ?? "date"
  );
  const [targetDate, setTargetDate] = useState(
    reminder?.target_date ??
      defaultEntity?.targetDate ??
      (reminder?.target_at ? reminder.target_at.slice(0, 10) : today)
  );
  const [targetTime, setTargetTime] = useState(
    reminder?.target_at ? reminder.target_at.slice(11, 16) : "18:00"
  );
  const [offsetsMinutes, setOffsetsMinutes] = useState<number[]>(
    reminder?.offsets_minutes ?? [...PRIORITY_DEFAULT_OFFSETS[priority]]
  );
  const [channels, setChannels] = useState<NotificationChannel[]>(
    reminder?.channels ?? ["in_app"]
  );
  const [quietHoursOverride, setQuietHoursOverride] = useState(
    reminder?.quiet_hours_override ?? false
  );
  const [notes, setNotes] = useState(reminder?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function applyTemplate(templateId: string) {
    const t = templates.find((x) => x.id === templateId);
    if (!t) return;
    setCategory(t.category);
    setOffsetsMinutes([...t.offsets_minutes]);
  }

  function toggleOffset(mins: number) {
    setOffsetsMinutes((prev) =>
      prev.includes(mins) ? prev.filter((x) => x !== mins) : [...prev, mins]
    );
  }

  function toggleChannel(ch: NotificationChannel) {
    setChannels((prev) =>
      prev.includes(ch)
        ? prev.length > 1
          ? prev.filter((x) => x !== ch)
          : prev
        : [...prev, ch]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (offsetsMinutes.length === 0) {
      setError("Select at least one reminder offset.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        entityType,
        entityId: reminder?.entity_id ?? defaultEntity?.entityId ?? null,
        title: title.trim(),
        category,
        priority,
        targetPrecision,
        targetDate: targetDate || today,
        targetAt:
          targetPrecision === "datetime"
            ? `${targetDate || today}T${targetTime || "09:00"}:00Z`
            : null,
        timezone,
        offsetsMinutes,
        channels,
        quietHoursOverride,
        notes: notes.trim() || null,
      };

      const res = await fetch(
        isEditing ? `/api/v1/reminders/${reminder!.id}` : "/api/v1/reminders",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to save reminder.");
        return;
      }
      onSaved();
      onOpenChange(false);
    } catch {
      setError("Network error while saving reminder.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <Bell className="h-4 w-4 text-[#4F46E5]" />
          {isEditing ? "Edit Priority Reminder" : "Create Priority Reminder"}
        </DialogTitle>
        <DialogDescription className="text-[#64748B]">
          Configure multi-stage alerts backed by OppSync&apos;s persistent notification job queue.
        </DialogDescription>
      </DialogHeader>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {!isEditing && templates.length > 0 && (
        <div className="space-y-1">
          <Label className="text-xs">Apply Reminder Template</Label>
          <Select onValueChange={applyTemplate}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a multi-offset template (optional)" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} ({t.offsets_minutes.length} alerts)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="rem-title">Reminder Title</Label>
        <Input
          id="rem-title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Submit GSoC Proposal Draft"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Internship Applications"
          />
        </div>

        <div className="space-y-1.5">
          <Label>Priority</Label>
          <Select
            value={priority}
            onValueChange={(v) => {
              const nextP = v as OpportunityPriority;
              setPriority(nextP);
              if (!isEditing) {
                setOffsetsMinutes([...PRIORITY_DEFAULT_OFFSETS[nextP]]);
              }
            }}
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
          <Label>Entity Type</Label>
          <Select
            value={entityType}
            onValueChange={(v) => setEntityType(v as ReminderEntityType)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="personal">Personal</SelectItem>
              <SelectItem value="opportunity">Opportunity</SelectItem>
              <SelectItem value="calendar_event">Calendar Event</SelectItem>
              <SelectItem value="task">Task</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
        <div className="flex items-center justify-between">
          <Label className="flex items-center gap-1.5 text-xs font-medium">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5]" /> Target Date & Time
          </Label>
          <div className="flex gap-1">
            {(["date", "datetime"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setTargetPrecision(p)}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  targetPrecision === p
                    ? "bg-[#4F46E5] text-white"
                    : "border border-[#E2E8F0] bg-white text-[#475569]"
                }`}
              >
                {p === "date" ? "Date-only" : "Exact Time"}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            type="date"
            required
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
          {targetPrecision === "datetime" ? (
            <Input
              type="time"
              required
              value={targetTime}
              onChange={(e) => setTargetTime(e.target.value)}
            />
          ) : (
            <div className="flex items-center text-[11px] text-[#64748B]">
              Alerts align to your configured morning reminder hour (default 09:00 UTC).
            </div>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">
          Reminder Timing Offsets ({offsetsMinutes.length} selected)
        </Label>
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-[#E2E8F0] p-2.5">
          {REMINDER_OFFSET_PRESETS.map((preset) => {
            const active = offsetsMinutes.includes(preset.minutes);
            return (
              <button
                key={preset.minutes}
                type="button"
                onClick={() => toggleOffset(preset.minutes)}
                className={`rounded-md border px-2 py-1 text-xs transition ${
                  active
                    ? "border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#4F46E5]"
                    : "border-[#E2E8F0] bg-white text-[#64748B] hover:bg-slate-50"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">Delivery Channels</Label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {channelReadiness.map((ch) => (
            <label
              key={ch.channel}
              className="flex cursor-pointer items-center justify-between rounded-md border border-[#E2E8F0] px-3 py-2 text-xs hover:bg-slate-50"
            >
              <span className="flex items-center gap-2">
                <Checkbox
                  checked={channels.includes(ch.channel)}
                  onCheckedChange={() => toggleChannel(ch.channel)}
                />
                <span className="font-medium text-[#0F172A]">{ch.label}</span>
              </span>
              <Badge
                variant="outline"
                className={
                  ch.configured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "text-[#64748B]"
                }
              >
                {ch.configured ? "Active" : "Needs Setup"}
              </Badge>
            </label>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs text-[#0F172A]">
        <Checkbox
          checked={quietHoursOverride}
          onCheckedChange={(v) => setQuietHoursOverride(Boolean(v))}
        />
        Bypass quiet hours & weekend pause for this reminder
      </label>

      <div className="space-y-1">
        <Label className="text-xs">Notes</Label>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Links, checklists, or instructions..."
          className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Scheduling..." : isEditing ? "Save & Reschedule" : "Create Reminder"}
        </Button>
      </DialogFooter>
    </form>
  );
}
