"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  Bookmark,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import type { DiscoveryResultRecord } from "@/types/internships";

interface PrepPlan {
  summary: string;
  interviewTopics: string[];
  recommendedProjects: string[];
  studyChecklist: string[];
  realisticNote: string;
}

export function InternshipResultDrawer({
  result,
  open,
  onOpenChange,
  onActionDone,
}: {
  result: DiscoveryResultRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onActionDone: () => void;
}) {
  const [prepWindow, setPrepWindow] = useState("2 weeks");
  const [prepPlan, setPrepPlan] = useState<PrepPlan | null>(null);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  if (!result) return null;

  const safeApplyUrl = sanitizeExternalUrl(
    result.application_url ?? result.canonical_url
  );

  async function runAction(
    action:
      | "save"
      | "save_important"
      | "track_application"
      | "create_prep_tasks"
      | "schedule_calendar"
      | "create_reminder"
  ) {
    setNotice(null);
    const res = await fetch(`/api/v1/internships/results/${result!.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      setNotice(`Completed "${action.replace(/_/g, " ")}" cleanly.`);
      onActionDone();
    } else {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setNotice(j.error ?? "Action failed.");
    }
  }

  async function requestPrepPlan() {
    setLoadingPrep(true);
    setPrepPlan(null);
    try {
      const res = await fetch(`/api/v1/internships/results/${result!.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "recheck", prepWindow }),
      });
      const json = (await res.json()) as { data?: { prepPlan: PrepPlan } };
      if (res.ok && json.data?.prepPlan) {
        setPrepPlan(json.data.prepPlan);
      }
    } finally {
      setLoadingPrep(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto bg-white text-xs">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                result.verification_status === "officially_verified"
                  ? "success"
                  : result.verification_status === "suspicious"
                  ? "error"
                  : "warning"
              }
              className="capitalize"
            >
              <ShieldCheck className="mr-1 h-3 w-3" />
              {result.verification_status.replace(/_/g, " ")}
            </Badge>
            <Badge variant="outline" className="capitalize">
              Registration: {result.registration_status}
            </Badge>
            <Badge variant="brand" className="capitalize">
              Eligibility: {result.eligibility_status.replace(/_/g, " ")}
            </Badge>
            {result.relevance_score !== null && (
              <Badge variant="info">Fit: {result.relevance_score}/100</Badge>
            )}
          </div>
          <DialogTitle className="pt-1 text-base text-[#0F172A]">
            {result.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            {result.company_name} · {result.location_text || "Location unspecified"} ·{" "}
            {result.deadline_date
              ? `Deadline: ${result.deadline_date}`
              : "Deadline not announced"}
          </DialogDescription>
        </DialogHeader>

        {notice && (
          <div className="rounded border border-indigo-200 bg-indigo-50 px-3 py-2 text-indigo-900">
            {notice}
          </div>
        )}

        <div className="space-y-4">
          {result.short_summary && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <p className="font-semibold text-[#0F172A]">Quick AI Summary</p>
              <p className="mt-1 text-[#475569]">{result.short_summary}</p>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap gap-2">
            {safeApplyUrl && (
              <Button size="sm" asChild>
                <a
                  href={safeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Apply Officially <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                </a>
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => runAction("save")}
            >
              <Bookmark className="mr-1.5 h-3.5 w-3.5" />
              {result.saved_opportunity_id ? "Saved" : "Save Opportunity"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => runAction("save_important")}
            >
              Important
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => runAction("schedule_calendar")}
            >
              <CalendarDays className="mr-1.5 h-3.5 w-3.5" />
              Calendar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => runAction("create_reminder")}
            >
              <Bell className="mr-1.5 h-3.5 w-3.5" />
              Remind Me
            </Button>
            {result.saved_opportunity_id && (
              <Button size="sm" variant="ghost" asChild>
                <Link href={`/opportunities/${result.saved_opportunity_id}`}>
                  Open Full Opportunity Record
                </Link>
              </Button>
            )}
          </div>

          {/* Eligibility & Relevance Explanation */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] p-3">
              <p className="font-semibold text-[#0F172A]">
                Eligibility Criterion Breakdown
              </p>
              {result.eligibility_reasons.length === 0 ? (
                <p className="text-[#64748B]">
                  No explicit degree/graduation criteria published in source.
                </p>
              ) : (
                result.eligibility_reasons.map((r, i) => (
                  <div
                    key={i}
                    className="rounded bg-[#F8FAFC] p-2 text-[11px]"
                  >
                    <div className="flex justify-between font-medium">
                      <span>{r.criterion}</span>
                      <span className="capitalize text-[#4F46E5]">
                        {r.outcome.replace(/_/g, " ")}
                      </span>
                    </div>
                    <p className="text-[#64748B]">{r.explanation}</p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] p-3">
              <p className="font-semibold text-[#0F172A]">
                Skill Match &amp; Relevance
              </p>
              <p className="text-[11px] text-[#64748B]">
                {result.relevance_explanation ||
                  result.skill_match?.calculationExplanation}
              </p>
              {result.skill_match?.matchingRequired?.length > 0 && (
                <p className="text-[11px] text-emerald-700">
                  Matching: {result.skill_match.matchingRequired.join(", ")}
                </p>
              )}
              {result.skill_match?.missingRequired?.length > 0 && (
                <p className="text-[11px] text-amber-800">
                  Missing required:{" "}
                  {result.skill_match.missingRequired.join(", ")}
                </p>
              )}
            </div>
          </div>

          {/* Internship Preparation Assistant */}
          <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" />
                Internship Preparation Assistant
              </p>
              <div className="flex items-center gap-2">
                <select
                  value={prepWindow}
                  onChange={(e) => setPrepWindow(e.target.value)}
                  className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-[11px]"
                >
                  <option value="3 days">3 Days</option>
                  <option value="1 week">1 Week</option>
                  <option value="2 weeks">2 Weeks</option>
                  <option value="1 month">1 Month</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={loadingPrep}
                  onClick={requestPrepPlan}
                >
                  {loadingPrep ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Generate Prep Plan"
                  )}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => runAction("create_prep_tasks")}
                >
                  <CheckSquare className="mr-1 h-3.5 w-3.5" /> Add Prep Tasks
                </Button>
              </div>
            </div>

            {prepPlan && (
              <div className="space-y-2 rounded border border-[#E2E8F0] bg-white p-3 text-[11px]">
                <p className="font-medium text-[#0F172A]">{prepPlan.summary}</p>
                {prepPlan.studyChecklist.length > 0 && (
                  <ul className="list-disc pl-4 text-[#475569]">
                    {prepPlan.studyChecklist.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                )}
                <p className="text-[#64748B] italic">{prepPlan.realisticNote}</p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
