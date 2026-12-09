"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Globe, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { cn } from "@/lib/utils";
import type { ScanFrequency } from "@/types/internships";

interface AddHackathonSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultUrl?: string;
  defaultOrgName?: string;
  onCreated: () => void;
}

export function AddHackathonSourceModal({
  open,
  onOpenChange,
  defaultUrl = "",
  defaultOrgName = "",
  onCreated,
}: AddHackathonSourceModalProps) {
  const modalKey = `${defaultUrl}_${defaultOrgName}_${open}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-white">
        <HackathonSourceFormBody
          key={modalKey}
          defaultUrl={defaultUrl}
          defaultOrgName={defaultOrgName}
          onCreated={onCreated}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function HackathonSourceFormBody({
  defaultUrl,
  defaultOrgName,
  onCreated,
  onClose,
}: {
  defaultUrl: string;
  defaultOrgName: string;
  onCreated: () => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [orgName, setOrgName] = useState(defaultOrgName);
  const [url, setUrl] = useState(defaultUrl);
  const [bulkUrls, setBulkUrls] = useState("");
  const [instructions, setInstructions] = useState("");
  const [frequency, setFrequency] = useState<ScanFrequency>("daily");
  const [locations, setLocations] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    accessible: boolean;
    candidatesFound: number;
    limitationReason: string | null;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setTestResult(null);

    try {
      const endpoint = "/api/v1/hackathons/sources";
      if (mode === "bulk") {
        const urls = bulkUrls
          .split(/\r?\n/)
          .map((u) => u.trim())
          .filter(Boolean);
        if (urls.length === 0) {
          setError("Enter at least one public hackathon platform or event URL.");
          setLoading(false);
          return;
        }
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            urls,
            customInstructions: instructions.trim() || null,
            scanFrequency: frequency,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          }),
        });
        const json = (await res.json()) as {
          error?: string;
          data?: { created?: unknown[]; errors?: Array<{ url: string; error: string }> };
        };
        if (!res.ok) {
          setError(json.error ?? "Failed to add hackathon sources.");
          return;
        }
        onCreated();
        onClose();
        return;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: orgName.trim() || undefined,
          url: url.trim(),
          customInstructions: instructions.trim() || null,
          scanFrequency: frequency,
          preferredLocations: locations
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
          runTestScan: true,
          activateImmediately: true,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        data?: {
          testScan?: {
            accessible: boolean;
            candidatesFound: number;
            limitationReason: string | null;
          } | null;
        };
      };
      if (!res.ok) {
        setError(json.error ?? "Failed to add hackathon source.");
        return;
      }
      if (json.data?.testScan) {
        setTestResult(json.data.testScan);
      } else {
        onCreated();
        onClose();
        return;
      }
      onCreated();
    } catch {
      setError("Network error adding hackathon source.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <Globe className="h-4 w-4 text-[#4F46E5]" />
          Add Dynamic Hackathon Source
        </DialogTitle>
        <DialogDescription className="text-xs text-[#64748B]">
          Monitor Hack2skill, Unstop, Devpost, Devfolio, HackerEarth, MLH, IIT/NIT fests, or
          corporate innovation portals at runtime with zero redeployment.
        </DialogDescription>
      </DialogHeader>

      <div className="flex gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
        {(
          [
            { id: "single", label: "Single Platform / Portal URL" },
            { id: "bulk", label: "Bulk URLs (up to 15)" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 font-medium transition",
              mode === m.id ? "bg-white text-[#4F46E5] shadow-xs" : "text-[#64748B]"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {testResult && (
        <div className="space-y-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-indigo-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-[#4F46E5]" />
            Hackathon Source Saved &amp; Test Scan Completed
          </p>
          <p>
            Candidates found: <strong>{testResult.candidatesFound}</strong> · Access:{" "}
            <Badge variant={testResult.accessible ? "success" : "warning"}>
              {testResult.accessible ? "Direct Access" : "Limited / Search Grounding"}
            </Badge>
          </p>
          {testResult.limitationReason && (
            <p className="text-[11px] text-amber-800">{testResult.limitationReason}</p>
          )}
          <div className="pt-1">
            <Button type="button" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      )}

      {mode === "single" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="hsrc-url">Hackathon Platform or Event URL</Label>
            <Input
              id="hsrc-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://devpost.com/hackathons or https://techfest.org/"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hsrc-org">Organizer / Platform Name (Optional)</Label>
            <Input
              id="hsrc-org"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="Auto-detected if blank"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hsrc-loc">Preferred Cities (Comma separated)</Label>
            <Input
              id="hsrc-loc"
              value={locations}
              onChange={(e) => setLocations(e.target.value)}
              placeholder="Pune, Mumbai, Online"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="hsrc-bulk">One Hackathon URL Per Line</Label>
          <textarea
            id="hsrc-bulk"
            rows={5}
            required
            value={bulkUrls}
            onChange={(e) => setBulkUrls(e.target.value)}
            placeholder={"https://devpost.com/hackathons\nhttps://mlh.io/seasons/2026/events"}
            className="w-full rounded-md border border-[#E2E8F0] p-2.5 font-mono text-xs focus:border-[#4F46E5] focus:outline-none"
          />
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="hsrc-instr">
          Natural-Language Monitoring Instructions (Optional)
        </Label>
        <textarea
          id="hsrc-instr"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="e.g., Monitor Hack2skill every day. Find AI, cloud, and data analytics hackathons for undergraduate engineering students."
          className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor="hsrc-freq">Scan Schedule</Label>
        <select
          id="hsrc-freq"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as ScanFrequency)}
          className="flex h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-xs"
        >
          <option value="daily">Daily (Recommended)</option>
          <option value="6h">Every 6 Hours</option>
          <option value="12h">Every 12 Hours</option>
          <option value="2d">Every 2 Days</option>
          <option value="weekly">Weekly</option>
          <option value="manual">Manual Only</option>
        </select>
      </div>

      <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {mode === "bulk" ? "Add All & Test Scan" : "Analyze & Run Test Scan"}
        </Button>
      </div>
    </form>
  );
}
