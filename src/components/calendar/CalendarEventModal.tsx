"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  ExternalLink,
  Lock,
  MapPin,
  Repeat,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { REMINDER_OFFSET_PRESETS } from "@/lib/constants/productivity";
import {
  buildRRuleString,
  describeRRule,
  type RecurrenceFrequency,
} from "@/lib/utils/recurrence";
import type { OpportunityPriority } from "@/types/opportunities";
import type {
  CalendarCategory,
  CalendarDatePrecision,
  CalendarEventKind,
  CalendarEventRecord,
} from "@/types/productivity";

interface CalendarEventModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: CalendarEventRecord | null;
  defaultDate?: string;
  categories: CalendarCategory[];
  timezone: string;
  onSaved: () => void;
}

const EVENT_KIND_OPTIONS: Array<{ value: CalendarEventKind; label: string }> = [
  { value: "personal", label: "Personal Event" },
  { value: "meeting", label: "Meeting" },
  { value: "opportunity_deadline", label: "Opportunity Deadline" },
  { value: "registration_open", label: "Registration Opening" },
  { value: "interview", label: "Interview" },
  { value: "assessment", label: "Online Assessment" },
  { value: "hackathon_event", label: "Hackathon Event" },
  { value: "competition", label: "Competition" },
  { value: "tech_event", label: "Tech Event" },
  { value: "certification_exam", label: "Certification Exam" },
  { value: "voucher_expiry", label: "Certification Voucher" },
  { value: "university_exam", label: "University Exam" },
  { value: "learning_session", label: "Learning Session" },
  { value: "dsa_practice", label: "DSA Practice" },
  { value: "revision_session", label: "Revision Session" },
  { value: "project_milestone", label: "Project Milestone" },
  { value: "task_block", label: "Task Time Block" },
];

export function CalendarEventModal(props: CalendarEventModalProps) {
  const modalKey = `${props.event?.id ?? "new"}_${props.defaultDate ?? ""}_${props.open}`;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-white">
        <CalendarEventFormBody key={modalKey} {...props} />
      </DialogContent>
    </Dialog>
  );
}

function CalendarEventFormBody({
  event,
  defaultDate,
  categories,
  timezone,
  onOpenChange,
  onSaved,
}: CalendarEventModalProps) {
  const isEditing = Boolean(event);
  const isLockedDates = Boolean(event?.is_source_controlled);

  const today = defaultDate || new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [eventKind, setEventKind] = useState<CalendarEventKind>(
    event?.event_kind ?? "personal"
  );
  const [categoryId, setCategoryId] = useState<string>(
    event?.category_id ?? categories[0]?.id ?? ""
  );
  const [priority, setPriority] = useState<OpportunityPriority>(
    event?.priority ?? "normal"
  );
  const [precision, setPrecision] = useState<CalendarDatePrecision>(
    event?.date_precision ?? "datetime"
  );
  const [startDate, setStartDate] = useState(
    event?.start_date ?? (event?.start_at ? event.start_at.slice(0, 10) : today)
  );
  const [endDate, setEndDate] = useState(
    event?.end_date ?? (event?.end_at ? event.end_at.slice(0, 10) : today)
  );
  const [startTime, setStartTime] = useState(
    event?.start_at ? event.start_at.slice(11, 16) : "10:00"
  );
  const [endTime, setEndTime] = useState(
    event?.end_at ? event.end_at.slice(11, 16) : "11:00"
  );
  const [location, setLocation] = useState(event?.location ?? "");
  const [meetingLink, setMeetingLink] = useState(event?.meeting_link ?? "");
  const notes = event?.notes ?? "";
  const [recurFreq, setRecurFreq] = useState<"NONE" | RecurrenceFrequency>(() => {
    if (!event?.rrule) return "NONE";
    if (event.rrule.includes("DAILY")) return "DAILY";
    if (event.rrule.includes("WEEKLY")) return "WEEKLY";
    if (event.rrule.includes("MONTHLY")) return "MONTHLY";
    if (event.rrule.includes("YEARLY")) return "YEARLY";
    return "NONE";
  });
  const [recurUntil, setRecurUntil] = useState(event?.recurrence_end_date ?? "");
  const [recurrenceScope, setRecurrenceScope] = useState<"single" | "series">(
    event?.is_recurring_instance ? "single" : "series"
  );
  const [selectedOffsets, setSelectedOffsets] = useState<number[]>(
    isEditing ? [] : [1440, 60]
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleOffset = (mins: number) => {
    setSelectedOffsets((prev) =>
      prev.includes(mins) ? prev.filter((x) => x !== mins) : [...prev, mins]
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const rrule =
        recurFreq === "NONE"
          ? null
          : buildRRuleString({
              freq: recurFreq,
              interval: 1,
              untilDate: recurUntil || null,
            });

      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || null,
        eventKind,
        categoryId: categoryId || null,
        priority,
        location: location.trim() || null,
        meetingLink: meetingLink.trim() || null,
        notes: notes.trim() || null,
        rrule,
        recurrenceEndDate: recurUntil || null,
        timezone,
      };

      if (!isLockedDates) {
        payload.datePrecision = precision;
        if (precision === "datetime") {
          payload.startDate = startDate;
          payload.endDate = endDate || startDate;
          payload.startAt = `${startDate}T${startTime || "09:00"}:00Z`;
          payload.endAt = `${endDate || startDate}T${endTime || "10:00"}:00Z`;
        } else {
          payload.startDate = startDate;
          payload.endDate = endDate || startDate;
          payload.startAt = null;
          payload.endAt = null;
        }
      }

      if (!isEditing && selectedOffsets.length > 0) {
        payload.reminderOffsets = selectedOffsets;
      }

      if (isEditing && event?.rrule) {
        payload.recurrenceScope = recurrenceScope;
        payload.occurrenceDate = event.occurrence_date ?? null;
      }

      const url = isEditing
        ? `/api/v1/calendar/${encodeURIComponent(event!.id)}`
        : "/api/v1/calendar";
      const res = await fetch(url, {
        method: isEditing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Unable to save event.");
        setSubmitting(false);
        return;
      }

      onSaved();
      onOpenChange(false);
    } catch {
      setError("Network error while saving calendar event.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(scope: "single" | "series") {
    if (!event) return;
    setSubmitting(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set("scope", scope);
      if (event.occurrence_date) qs.set("occurrenceDate", event.occurrence_date);
      const res = await fetch(
        `/api/v1/calendar/${encodeURIComponent(event.id)}?${qs.toString()}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const j = (await res.json()) as { error?: string };
        setError(j.error ?? "Failed to delete event.");
        return;
      }
      onSaved();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <Calendar className="h-4 w-4 text-[#4F46E5]" />
          {isEditing ? "Edit Calendar Event" : "New Calendar Event"}
        </DialogTitle>
        <DialogDescription className="text-[#64748B]">
          Schedule deadlines, study blocks, interviews, or personal commitments.
        </DialogDescription>
      </DialogHeader>

      {isLockedDates && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-medium">
              Source-controlled official opportunity date
            </p>
            <p className="text-amber-800">
              Official deadline dates are protected from accidental calendar edits.
              You can still edit personal notes or inspect the opportunity record.
            </p>
            {event?.opportunity_id && (
              <Link
                href={`/opportunities/${event.opportunity_id}`}
                className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline"
              >
                Open linked opportunity <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
        </div>
      )}

      {event?.is_recurring_instance && (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
          <p className="mb-1.5 font-medium text-[#0F172A]">
            Recurring Event Edit Scope ({event.occurrence_date})
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={recurrenceScope === "single" ? "default" : "outline"}
              onClick={() => setRecurrenceScope("single")}
            >
              This occurrence only
            </Button>
            <Button
              type="button"
              size="sm"
              variant={recurrenceScope === "series" ? "default" : "outline"}
              onClick={() => setRecurrenceScope("series")}
            >
              Entire series
            </Button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="cal-title">Title</Label>
        <Input
          id="cal-title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Google STEP Technical Interview or Graph Theory Sprint"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Event Kind</Label>
          <Select
            value={eventKind}
            onValueChange={(v) => setEventKind(v as CalendarEventKind)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EVENT_KIND_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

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
      </div>

      <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5]" />
            Date & Time Precision
          </Label>
          <div className="flex gap-1">
            {(
              [
                { value: "datetime", label: "Exact Time" },
                { value: "date", label: "Date-only" },
                { value: "all_day", label: "All-day" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={isLockedDates}
                onClick={() => setPrecision(opt.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  precision === opt.value
                    ? "bg-[#4F46E5] text-white"
                    : "border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {precision === "date" && (
          <p className="text-[11px] text-[#64748B]">
            Date-only deadlines stay marked without an artificial closing time and never block your timed schedule.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-[11px]">Start Date</Label>
            <Input
              type="date"
              required
              disabled={isLockedDates}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          {precision === "datetime" && (
            <div className="space-y-1">
              <Label className="text-[11px]">Start Time</Label>
              <Input
                type="time"
                required
                disabled={isLockedDates}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-[11px]">End Date</Label>
            <Input
              type="date"
              disabled={isLockedDates}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          {precision === "datetime" && (
            <div className="space-y-1">
              <Label className="text-[11px]">End Time</Label>
              <Input
                type="time"
                required
                disabled={isLockedDates}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#64748B]" /> Location
          </Label>
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Online / Auditorium / Campus"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Meeting / Portal Link</Label>
          <Input
            type="url"
            value={meetingLink}
            onChange={(e) => setMeetingLink(e.target.value)}
            placeholder="https://..."
          />
        </div>
      </div>

      {!isLockedDates && (
        <div className="space-y-2 rounded-lg border border-[#E2E8F0] p-3">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1.5 text-xs font-medium">
              <Repeat className="h-3.5 w-3.5 text-[#4F46E5]" /> Recurrence
            </Label>
            {recurFreq !== "NONE" && (
              <Badge variant="outline" className="text-[11px]">
                {describeRRule(buildRRuleString({ freq: recurFreq }))}
              </Badge>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                <SelectItem value="NONE">Does not repeat</SelectItem>
                <SelectItem value="DAILY">Daily</SelectItem>
                <SelectItem value="WEEKLY">Weekly</SelectItem>
                <SelectItem value="MONTHLY">Monthly</SelectItem>
                <SelectItem value="YEARLY">Yearly</SelectItem>
              </SelectContent>
            </Select>
            {recurFreq !== "NONE" && (
              <Input
                type="date"
                value={recurUntil}
                onChange={(e) => setRecurUntil(e.target.value)}
                placeholder="End date (optional)"
              />
            )}
          </div>
        </div>
      )}

      {!isEditing && (
        <div className="space-y-1.5">
          <Label className="text-xs">Automatic Reminder Offsets</Label>
          <div className="flex flex-wrap gap-1.5">
            {REMINDER_OFFSET_PRESETS.filter((p) =>
              [10080, 4320, 1440, 120, 60, 30, 15].includes(p.minutes)
            ).map((preset) => {
              const active = selectedOffsets.includes(preset.minutes);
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
      )}

      <div className="space-y-1.5">
        <Label htmlFor="cal-desc">Description / Preparation Notes</Label>
        <textarea
          id="cal-desc"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Agenda, syllabus, topics to review..."
          className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      <DialogFooter className="flex flex-wrap items-center justify-between gap-2 pt-2">
        {isEditing ? (
          <div className="flex gap-2">
            {event?.is_recurring_instance && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => handleDelete("single")}
                className="text-red-600 hover:text-red-700"
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove Occurrence
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => handleDelete("series")}
              className="text-red-600 hover:text-red-700"
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
            </Button>
          </div>
        ) : (
          <div />
        )}

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? "Saving..."
              : isEditing
              ? "Save Changes"
              : "Create Event"}
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
