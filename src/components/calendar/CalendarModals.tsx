"use client";

import { useState } from "react";
import { Download, FileUp, Info, Link2 } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  CalendarCategory,
  CalendarIntegrationRecord,
} from "@/types/productivity";

export function IcsModal({
  open,
  onOpenChange,
  categories,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: CalendarCategory[];
  onImported: () => void;
}) {
  const [icsContent, setIcsContent] = useState("");
  const [categoryId, setCategoryId] = useState<string>(
    categories.find((c) => c.slug === "personal-events")?.id ?? categories[0]?.id ?? ""
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setIcsContent(text);
  }

  async function handleImport() {
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/v1/calendar/ics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          icsContent,
          categoryId: categoryId || null,
        }),
      });
      const json = (await res.json()) as {
        data?: { imported: number; errors: string[] };
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Import failed.");
        return;
      }
      setStatusMsg(`Imported ${json.data?.imported ?? 0} events cleanly.`);
      onImported();
    } catch {
      setError("Network error while importing .ics file.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-[#4F46E5]" />
            Import & Export ICS Calendar
          </DialogTitle>
          <DialogDescription>
            Standard RFC 5545 .ics calendar interoperability with Google Calendar,
            Apple Calendar, Outlook, and university timetables.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div>
              <p className="text-sm font-medium text-[#0F172A]">
                Export OppSync Schedule
              </p>
              <p className="text-xs text-[#64748B]">
                Downloads all your events and deadlines as <code>oppsync-calendar.ics</code>
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <a href="/api/v1/calendar/ics" download="oppsync-calendar.ics">
                <Download className="mr-1.5 h-3.5 w-3.5" /> Export .ics
              </a>
            </Button>
          </div>

          <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
            <Label>Import Events from .ics File or Text</Label>
            <input
              type="file"
              accept=".ics,text/calendar"
              onChange={handleFileSelect}
              className="block w-full text-xs text-[#64748B] file:mr-3 file:rounded-md file:border file:border-[#E2E8F0] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#0F172A]"
            />

            <div className="space-y-1">
              <Label className="text-xs">Target Category</Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose category" />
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

            <textarea
              rows={5}
              value={icsContent}
              onChange={(e) => setIcsContent(e.target.value)}
              placeholder="Paste BEGIN:VCALENDAR ... END:VCALENDAR contents here"
              className="w-full rounded-md border border-[#E2E8F0] p-2.5 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}
          {statusMsg && (
            <p className="rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              {statusMsg}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            disabled={loading || icsContent.trim().length < 10}
            onClick={handleImport}
          >
            {loading ? "Importing..." : "Import ICS Events"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GoogleCalendarModal({
  open,
  onOpenChange,
  integration,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  integration: CalendarIntegrationRecord | null;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-white">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[#4F46E5]" />
            Google Calendar Integration
          </DialogTitle>
          <DialogDescription>
            Architecture and OAuth connection status for external Google Calendar sync.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <span className="font-medium text-[#0F172A]">Connection Status</span>
            <Badge variant="outline">
              {integration?.status === "connected"
                ? "Connected"
                : "Not Connected (OAuth Setup Required)"}
            </Badge>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
            <div className="space-y-1">
              <p className="font-medium">Ready for OAuth & External Sync</p>
              <p className="text-blue-900">
                OppSync stores external event mappings in{" "}
                <code>external_calendar_mappings</code> and never invents fake sync
                confirmations. Configure <code>GOOGLE_CLIENT_ID</code> and{" "}
                <code>GOOGLE_CLIENT_SECRET</code> in production to authorize two-way or
                one-way Google Calendar sync, or use immediate <code>.ics</code> export.
              </p>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
