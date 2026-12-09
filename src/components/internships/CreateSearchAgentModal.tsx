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

export function CreateSearchAgentModal({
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
      const res = await fetch("/api/v1/internships/agents", {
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
        setError(json.error ?? "Failed to create AI Search Agent.");
        return;
      }
      setName("");
      setPrompt("");
      onCreated();
      onOpenChange(false);
    } catch {
      setError("Network error creating Search Agent.");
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
            Create AI Internship Search Agent
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            Describe what internships Gemini should search for; OppSync converts
            your instructions into structured filters, verification rules, and a
            schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          {error && (
            <p className="rounded bg-red-50 px-3 py-2 text-red-700">{error}</p>
          )}

          <div className="space-y-1">
            <Label htmlFor="ag-name">Agent Name (Optional)</Label>
            <Input
              id="ag-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="India Data Analytics & SWE Internships"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="ag-prompt">Natural-Language Discovery Goal</Label>
            <textarea
              id="ag-prompt"
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder='e.g., "Every morning at 8 AM, find newly posted software engineering and cloud internships in Pune, Bengaluru, or remote matching my 2028 graduation year. Exclude senior roles."'
              className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Frequency</Label>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(
                    e.target.value as
                      | "6h"
                      | "12h"
                      | "daily"
                      | "weekly"
                      | "manual"
                  )
                }
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
              >
                <option value="daily">Daily</option>
                <option value="12h">Every 12 hours</option>
                <option value="6h">Every 6 hours</option>
                <option value="weekly">Weekly</option>
                <option value="manual">Manual Only</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-5">
              <Checkbox
                checked={activateImmediately}
                onCheckedChange={(v) => setActivateImmediately(Boolean(v))}
              />
              Activate agent immediately
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Building Config...
                </>
              ) : (
                "Create Search Agent"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
