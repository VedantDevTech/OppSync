"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, Link2, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { OPPORTUNITY_PRIORITIES } from "@/lib/constants/opportunities";
import type {
  DuplicateMatch,
  OpportunityCategory,
  OpportunityPriority,
  OpportunityRecord,
} from "@/types/opportunities";

interface QuickSaveUrlModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: OpportunityCategory[];
  defaultBookmark?: boolean;
  onSaved?: (record: OpportunityRecord) => void;
}

export function QuickSaveUrlModal({
  open,
  onOpenChange,
  categories,
  defaultBookmark = false,
  onSaved,
}: QuickSaveUrlModalProps) {
  const [url, setUrl] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [organization, setOrganization] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [priority, setPriority] = React.useState<OpportunityPriority>("normal");
  const [notes, setNotes] = React.useState("");
  const [bookmark, setBookmark] = React.useState(defaultBookmark);
  const [pin, setPin] = React.useState(false);

  const [saving, setSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatch[]>([]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setBookmark(defaultBookmark);
      setDuplicates([]);
      setErrorMsg(null);
    }
    onOpenChange(nextOpen);
  };

  const submit = async (allowDuplicate = false) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/opportunities/quick-save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          title: title.trim() || null,
          organization: organization.trim() || null,
          category_id: categoryId || null,
          priority,
          notes: notes.trim() || null,
          bookmark,
          pin,
          allow_duplicate: allowDuplicate,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        data?: OpportunityRecord;
        error?: string;
        duplicates?: DuplicateMatch[];
      } | null;

      if (res.status === 409 && json?.duplicates) {
        setDuplicates(json.duplicates);
        setSaving(false);
        return;
      }

      if (!res.ok || !json?.data) {
        throw new Error(json?.error || "Could not save opportunity URL.");
      }

      setUrl("");
      setTitle("");
      setOrganization("");
      setNotes("");
      setDuplicates([]);
      onOpenChange(false);
      onSaved?.(json.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save URL.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-[#4F46E5]" />
            Quick Save Opportunity URL
          </DialogTitle>
          <DialogDescription>
            Save an opportunity link immediately without leaving your workflow.
            Records without a title are saved as pending enrichment for Gemini
            Smart Import analysis.
          </DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
          >
            {errorMsg}
          </div>
        )}

        {duplicates.length > 0 && (
          <div className="space-y-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
              Possible Duplicate Detected
            </div>
            {duplicates.map((d) => (
              <div
                key={d.opportunity.id}
                className="flex items-center justify-between gap-2 rounded border border-[#FDE68A] bg-white px-2.5 py-2 text-[#0F172A]"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {d.opportunity.title}
                  </div>
                  <div className="text-[11px] text-[#64748B]">
                    Match: {d.matchReason.replace(/_/g, " ")} ({d.confidenceLabel})
                  </div>
                </div>
                <Link
                  href={`/opportunities/${d.opportunity.id}`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-[#4F46E5] hover:underline"
                >
                  Open
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDuplicates([])}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => submit(true)}
                disabled={saving}
              >
                Keep Both Anyway
              </Button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          className="space-y-3.5"
        >
          <div className="space-y-1.5">
            <Label htmlFor="qs-url">Opportunity URL *</Label>
            <Input
              id="qs-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://careers.company.com/role"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qs-title">Title (optional)</Label>
              <Input
                id="qs-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Auto-labeled pending enrichment if blank"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qs-org">Organization (optional)</Label>
              <Input
                id="qs-org"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., Atlassian"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qs-cat">Category</Label>
              <select
                id="qs-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              >
                <option value="">Other / Auto-assign</option>
                {categories
                  .filter((c) => !c.is_archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qs-prio">Priority</Label>
              <select
                id="qs-prio"
                value={priority}
                onChange={(e) =>
                  setPriority(e.target.value as OpportunityPriority)
                }
                className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
              >
                {OPPORTUNITY_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qs-notes">Quick note (private)</Label>
            <textarea
              id="qs-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Why are you saving this link?"
              className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={bookmark}
                onCheckedChange={(v) => setBookmark(Boolean(v))}
              />
              <span>Add to Important Opportunities</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <Checkbox
                checked={pin}
                onCheckedChange={(v) => {
                  const val = Boolean(v);
                  setPin(val);
                  if (val) setBookmark(true);
                }}
              />
              <span>Pin at top</span>
            </label>
          </div>

          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
            <Badge variant="info" className="text-[11px]">
              <Sparkles className="h-3 w-3" />
              Enrich anytime via Smart Import
            </Badge>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save URL
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
