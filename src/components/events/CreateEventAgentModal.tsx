"use client";

import { useState } from "react";
import { Bot, Loader2 } from "lucide-react";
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

export function CreateEventAgentModal({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [frequency, setFrequency] = useState<
    "6h" | "12h" | "daily" | "weekly" | "manual"
  >("daily");
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/events/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || undefined,
          naturalLanguagePrompt: prompt.trim(),
          frequency,
          activateImmediately,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to create Event Search Agent.");
        return;
      }
      setName("");
      setPrompt("");
      onCreated();
      onOpenChange(false);
    } catch {
      setError("Network error creating Event Search Agent.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-white text-xs">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
            <Bot className="h-4 w-4 text-[#4F46E5]" />
            Create Event AI Search Agent
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Describe target conferences, workshops, developer communities, or cities in natural
            language.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error ? (
            <p className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700">
              {error}
            </p>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="eag-name">Agent Name (Optional)</Label>
            <Input
              id="eag-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Cloud & AI Events in Pune & Online"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="eag-prompt">Natural-Language Discovery Brief</Label>
            <textarea
              id="eag-prompt"
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Every morning, find upcoming cloud computing and AI events in Pune and Mumbai, plus free online AWS/Google workshops."
              className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1">
              <Label htmlFor="eag-freq">Frequency</Label>
              <select
                id="eag-freq"
                value={frequency}
                onChange={(e) =>
                  setFrequency(
                    e.target.value as "6h" | "12h" | "daily" | "weekly" | "manual"
                  )
                }
                className="flex h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                <option value="daily">Daily</option>
                <option value="6h">Every 6 Hours</option>
                <option value="12h">Every 12 Hours</option>
                <option value="weekly">Weekly</option>
                <option value="manual">Manual Only</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-4">
              <Checkbox
                checked={activateImmediately}
                onCheckedChange={(v) => setActivateImmediately(Boolean(v))}
              />
              Activate immediately
            </label>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Save Search Agent
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
