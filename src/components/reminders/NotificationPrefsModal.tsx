"use client";

import { useState } from "react";
import { Settings2 } from "lucide-react";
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
import type { ChannelReadiness } from "@/services/reminder.service";
import type { ExtendedNotificationPreferences } from "@/types/productivity";

interface NotificationPrefsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: ExtendedNotificationPreferences;
  channelReadiness: ChannelReadiness[];
  onSaved: () => void;
}

export function NotificationPrefsModal({
  open,
  onOpenChange,
  preferences,
  channelReadiness,
  onSaved,
}: NotificationPrefsModalProps) {
  const [dateOnlyTime, setDateOnlyTime] = useState(
    preferences.date_only_reminder_time ?? "09:00"
  );
  const [dailyBriefingTime, setDailyBriefingTime] = useState(
    preferences.daily_briefing_time ?? "08:00"
  );
  const [quietStart, setQuietStart] = useState(
    preferences.quiet_hours_start ?? "22:00"
  );
  const [quietEnd, setQuietEnd] = useState(
    preferences.quiet_hours_end ?? "07:00"
  );
  const [criticalBypass, setCriticalBypass] = useState(
    preferences.critical_bypass_quiet_hours
  );
  const [weekendBehavior, setWeekendBehavior] = useState(
    preferences.weekend_behavior
  );
  const [frequency, setFrequency] = useState(
    preferences.notification_frequency
  );
  const [digestEnabled, setDigestEnabled] = useState(preferences.digest_enabled);
  const [learningReminders, setLearningReminders] = useState(
    preferences.learning_reminders_enabled
  );
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/v1/reminders/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateOnlyReminderTime: dateOnlyTime,
          dailyBriefingTime,
          quietHoursStart: quietStart || null,
          quietHoursEnd: quietEnd || null,
          criticalBypassQuietHours: criticalBypass,
          weekendBehavior,
          notificationFrequency: frequency,
          digestEnabled,
          learningRemindersEnabled: learningReminders,
        }),
      });
      if (res.ok) {
        onSaved();
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-[#4F46E5]" />
            Notification & Quiet Hours Preferences
          </DialogTitle>
          <DialogDescription>
            Control quiet hours, date-only deadline firing time, digests, and inspect channel readiness.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Delivery Channel Status
            </p>
            <div className="space-y-2">
              {channelReadiness.map((ch) => (
                <div
                  key={ch.channel}
                  className="flex items-start justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-[#0F172A]">{ch.label}</p>
                    <p className="text-[11px] text-[#64748B]">{ch.reason}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      ch.configured
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "text-[#64748B]"
                    }
                  >
                    {ch.configured ? "Active" : "Not Configured"}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Date-Only Reminder Hour</Label>
              <Input
                type="time"
                value={dateOnlyTime}
                onChange={(e) => setDateOnlyTime(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Daily Morning Briefing</Label>
              <Input
                type="time"
                value={dailyBriefingTime}
                onChange={(e) => setDailyBriefingTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Quiet Hours Start</Label>
              <Input
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Quiet Hours End</Label>
              <Input
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Weekend Behavior</Label>
              <Select
                value={weekendBehavior}
                onValueChange={(v) =>
                  setWeekendBehavior(v as "normal" | "quiet" | "critical_only")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal Schedule</SelectItem>
                  <SelectItem value="critical_only">Critical Alerts Only</SelectItem>
                  <SelectItem value="quiet">Defer Until Monday</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Delivery Frequency</Label>
              <Select
                value={frequency}
                onValueChange={(v) =>
                  setFrequency(v as "realtime" | "hourly_digest" | "daily_digest")
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="realtime">Real-Time Alerts</SelectItem>
                  <SelectItem value="hourly_digest">Hourly Digest</SelectItem>
                  <SelectItem value="daily_digest">Daily Digest</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2 pt-1 text-xs">
            <label className="flex items-center gap-2">
              <Checkbox
                checked={criticalBypass}
                onCheckedChange={(v) => setCriticalBypass(Boolean(v))}
              />
              Allow Critical reminders to bypass Quiet Hours
            </label>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={digestEnabled}
                onCheckedChange={(v) => setDigestEnabled(Boolean(v))}
              />
              Include missed & pending reminders in Daily Morning Briefing
            </label>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={learningReminders}
                onCheckedChange={(v) => setLearningReminders(Boolean(v))}
              />
              Enable daily DSA & learning streak reminders
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save Preferences"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
