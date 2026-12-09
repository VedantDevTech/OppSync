"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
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
import type { EditionStatus } from "@/types/hackathons";

export function AddFlagshipEventModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [seriesName, setSeriesName] = useState("");
  const [organizerName, setOrganizerName] = useState("");
  const [officialWebsite, setOfficialWebsite] = useState("");
  const [knownLocations, setKnownLocations] = useState("");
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
      const res = await fetch("/api/v1/events/series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seriesName: seriesName.trim(),
          organizerName: organizerName.trim(),
          officialWebsite: officialWebsite.trim() || null,
          knownLocations: knownLocations
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          initialEditionYear: editionYear ? Number(editionYear) : null,
          initialEditionStatus: editionStatus,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to follow event series.");
        return;
      }
      setSeriesName("");
      setOrganizerName("");
      setOfficialWebsite("");
      setKnownLocations("");
      onCreated();
      onOpenChange(false);
    } catch {
      setError("Network error adding flagship event series.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white text-xs">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
            <Sparkles className="h-4 w-4 text-[#4F46E5]" />
            Follow Flagship Event Series
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Track recurring conferences (e.g., Google I/O, AWS re:Invent, Microsoft Build,
            NVIDIA GTC, GDG DevFest) with independent annual editions.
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
              <Label htmlFor="fev-name">Event Series Name</Label>
              <Input
                id="fev-name"
                required
                value={seriesName}
                onChange={(e) => setSeriesName(e.target.value)}
                placeholder="e.g., Google I/O"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fev-org">Organizer</Label>
              <Input
                id="fev-org"
                required
                value={organizerName}
                onChange={(e) => setOrganizerName(e.target.value)}
                placeholder="e.g., Google"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fev-web">Official Website (Optional)</Label>
              <Input
                id="fev-web"
                type="url"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://io.google/"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fev-locs">Known Locations</Label>
              <Input
                id="fev-locs"
                value={knownLocations}
                onChange={(e) => setKnownLocations(e.target.value)}
                placeholder="Online, Bengaluru, Global"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="fev-year">Target Edition Year</Label>
              <Input
                id="fev-year"
                type="number"
                min={2020}
                max={2035}
                value={editionYear}
                onChange={(e) => setEditionYear(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fev-stat">Edition Status</Label>
              <select
                id="fev-stat"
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

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Follow Event Series
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
