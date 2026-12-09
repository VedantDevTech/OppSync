"use client";

import { useState } from "react";
import { Loader2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EditionStatus, FlagshipCompetitionKind } from "@/types/hackathons";

export function AddFlagshipModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [organizer, setOrganizer] = useState("");
  const [kind, setKind] = useState<FlagshipCompetitionKind>("corporate");
  const [website, setWebsite] = useState("");
  const [period, setPeriod] = useState("");
  const [editionYear, setEditionYear] = useState("2027");
  const [editionStatus, setEditionStatus] =
    useState<EditionStatus>("awaiting_announcement");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/hackathons/flagships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitionName: name.trim(),
          organizerName: organizer.trim(),
          competitionKind: kind,
          officialWebsite: website.trim() || null,
          typicalAnnouncementPeriod: period.trim() || null,
          initialEditionYear: editionYear ? Number(editionYear) : null,
          initialEditionStatus: editionStatus,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to follow flagship competition.");
        return;
      }
      setName("");
      setOrganizer("");
      setWebsite("");
      onCreated();
      onOpenChange(false);
    } catch {
      setError("Network error adding flagship competition.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white text-xs">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
            <Trophy className="h-4 w-4 text-[#4F46E5]" />
            Follow Flagship Competition
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Track recurring competitions by name across independent annual editions (e.g., 2026,
            2027, 2028) without overwriting historical editions.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700">
              {error}
            </p>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fl-name">Competition Name</Label>
              <Input
                id="fl-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Microsoft Imagine Cup"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fl-org">Organizer</Label>
              <Input
                id="fl-org"
                required
                value={organizer}
                onChange={(e) => setOrganizer(e.target.value)}
                placeholder="e.g., Microsoft"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fl-kind">Category</Label>
              <select
                id="fl-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as FlagshipCompetitionKind)}
                className="flex h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs"
              >
                <option value="corporate">Corporate Flagship</option>
                <option value="university">University / IIT / NIT</option>
                <option value="national">National Innovation</option>
                <option value="international">International</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="fl-web">Official Website (Optional)</Label>
              <Input
                id="fl-web"
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://imaginecup.microsoft.com/"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fl-year">Target Edition Year</Label>
              <Input
                id="fl-year"
                type="number"
                min={2020}
                max={2035}
                value={editionYear}
                onChange={(e) => setEditionYear(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fl-edstat">Current Edition Status</Label>
              <select
                id="fl-edstat"
                value={editionStatus}
                onChange={(e) => setEditionStatus(e.target.value as EditionStatus)}
                className="flex h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs"
              >
                <option value="awaiting_announcement">Awaiting Announcement</option>
                <option value="officially_announced">Officially Announced</option>
                <option value="registration_upcoming">Registration Upcoming</option>
                <option value="registration_open">Registration Open</option>
                <option value="previous_edition">Previous Edition</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="fl-period">Typical Announcement Pattern (Estimate Only)</Label>
            <Input
              id="fl-period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              placeholder="e.g., Historically opens around October–December"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Follow Competition
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
