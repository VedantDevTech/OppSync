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

interface AddCareerSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultUrl?: string;
  defaultCompanyName?: string;
  onCreated: () => void;
}

export function AddCareerSourceModal({
  open,
  onOpenChange,
  defaultUrl = "",
  defaultCompanyName = "",
  onCreated,
}: AddCareerSourceModalProps) {
  const modalKey = `${defaultUrl}_${defaultCompanyName}_${open}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto bg-white">
        <AddCareerSourceFormBody
          key={modalKey}
          defaultUrl={defaultUrl}
          defaultCompanyName={defaultCompanyName}
          onCreated={onCreated}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function AddCareerSourceFormBody({
  defaultUrl,
  defaultCompanyName,
  onCreated,
  onClose,
}: {
  defaultUrl: string;
  defaultCompanyName: string;
  onCreated: () => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [companyName, setCompanyName] = useState(defaultCompanyName);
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
    internshipCandidates: number;
    limitationReason: string | null;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setTestResult(null);

    try {
      const payload =
        mode === "bulk"
          ? {
              urls: bulkUrls
                .split(/\r?\n/)
                .map((s) => s.trim())
                .filter(Boolean),
              customInstructions: instructions.trim() || null,
              scanFrequency: frequency,
            }
          : {
              organizationName: companyName.trim() || undefined,
              url: url.trim(),
              customInstructions: instructions.trim() || null,
              scanFrequency: frequency,
              preferredLocations: locations
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
              runTestScan: true,
              activateImmediately: true,
            };

      const res = await fetch("/api/v1/internships/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: {
          testScan?: {
            accessible: boolean;
            candidatesFound: number;
            internshipCandidates: number;
            limitationReason: string | null;
          };
          created?: unknown[];
          errors?: Array<{ url: string; error: string }>;
        };
        error?: string;
      };

      if (!res.ok) {
        setError(json.error ?? "Failed to analyze and configure source.");
        return;
      }

      if (json.data?.testScan) {
        setTestResult(json.data.testScan);
      }
      onCreated();
      if (mode === "bulk" || !json.data?.testScan?.limitationReason) {
        onClose();
      }
    } catch {
      setError("Network error while configuring career source.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-[#0F172A]">
          <Globe className="h-4 w-4 text-[#4F46E5]" />
          Add Dynamic Career Source
        </DialogTitle>
        <DialogDescription className="text-xs text-[#64748B]">
          Add any company career website, ATS board, or university portal at
          runtime. OppSync analyzes the source, proposes filters, runs a test
          scan, and persists monitoring settings.
        </DialogDescription>
      </DialogHeader>

      <div className="flex gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
        {(
          [
            { id: "single", label: "Single Career URL" },
            { id: "bulk", label: "Bulk URLs (up to 15)" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 font-medium transition",
              mode === m.id
                ? "bg-white text-[#4F46E5] shadow-xs"
                : "text-[#64748B]"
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
            Source Saved &amp; Test Scan Completed
          </p>
          <p>
            Candidates found: <strong>{testResult.candidatesFound}</strong> ·
            Access:{" "}
            <Badge variant={testResult.accessible ? "success" : "warning"}>
              {testResult.accessible ? "Direct Access" : "Limited / Search Grounding"}
            </Badge>
          </p>
          {testResult.limitationReason && (
            <p className="text-[11px] text-amber-800">
              Note: {testResult.limitationReason}
            </p>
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
            <Label htmlFor="src-url">Career Portal / ATS URL</Label>
            <Input
              id="src-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://boards.greenhouse.io/stripe or https://careers.google.com/"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-org">Company / Org Name (Optional)</Label>
            <Input
              id="src-org"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Auto-detected if blank"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="src-loc">Preferred Locations (Comma separated)</Label>
            <Input
              id="src-loc"
              value={locations}
              onChange={(e) => setLocations(e.target.value)}
              placeholder="Bengaluru, Pune, Remote"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <Label htmlFor="src-bulk">One Career Portal URL Per Line</Label>
          <textarea
            id="src-bulk"
            rows={5}
            required
            value={bulkUrls}
            onChange={(e) => setBulkUrls(e.target.value)}
            placeholder={"https://careers.google.com/\nhttps://careers.microsoft.com/"}
            className="w-full rounded-md border border-[#E2E8F0] p-2.5 font-mono text-xs focus:border-[#4F46E5] focus:outline-none"
          />
        </div>
      )}

      <div className="space-y-1">
        <Label htmlFor="src-instr">
          Natural-Language Monitoring Instructions (Optional)
        </Label>
        <textarea
          id="src-instr"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder='e.g., "Monitor every day for software engineering and data analytics internships suitable for third-year B.Tech students in India. Exclude senior full-time roles."'
          className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      <div className="space-y-1">
        <Label>Scan Frequency</Label>
        <select
          value={frequency}
          onChange={(e) => setFrequency(e.target.value as ScanFrequency)}
          className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
        >
          <option value="6h">Every 6 hours</option>
          <option value="12h">Every 12 hours</option>
          <option value="daily">Daily (Recommended Default)</option>
          <option value="2d">Every 2 days</option>
          <option value="weekly">Weekly</option>
          <option value="manual">Manual only</option>
        </select>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              Analyzing &amp; Testing Source...
            </>
          ) : (
            "Analyze & Activate Source"
          )}
        </Button>
      </div>
    </form>
  );
}
