"use client";

import { useState } from "react";
import {
  Bell,
  Bookmark,
  CalendarDays,
  ExternalLink,
  ShieldCheck,
  Trophy,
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

export function HackathonResultDrawer({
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
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!result) return null;

  const safeRegisterUrl = sanitizeExternalUrl(
    result.application_url ?? result.canonical_url
  );
  const ext = result.extracted_details as {
    prize?: string | null;
    teamSize?: string | null;
    isFree?: boolean | null;
    rounds?: string[];
    detailedBrief?: {
      overview?: string | null;
      recommendedNextAction?: string | null;
    };
  };

  async function runAction(
    action:
      | "save"
      | "save_important"
      | "track_application"
      | "schedule_calendar"
      | "create_reminder"
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/hackathons/results/${result!.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setNotice(`Action "${action.replace(/_/g, " ")}" completed.`);
        onActionDone();
      } else {
        setNotice("Could not complete action.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto bg-white text-xs">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                result.publication_gate === "verified_open"
                  ? "success"
                  : result.publication_gate === "review_queue"
                    ? "warning"
                    : "secondary"
              }
            >
              {result.publication_gate.replace(/_/g, " ")}
            </Badge>
            <Badge variant="outline">
              {result.eligibility_status.replace(/_/g, " ")}
            </Badge>
            {result.relevance_score !== null ? (
              <Badge variant="brand">Relevance {result.relevance_score}/100</Badge>
            ) : null}
          </div>
          <DialogTitle className="pt-1 text-base text-[#0F172A]">
            {result.title}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#64748B]">
            {result.company_name} · {result.location_text ?? result.work_mode} ·
            Registration Deadline: {result.deadline_date ?? "Not stated"}
          </DialogDescription>
        </DialogHeader>

        {notice ? (
          <div className="rounded border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[#15803D]">
            {notice}
          </div>
        ) : null}

        <div className="space-y-4">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <p className="font-semibold text-[#0F172A]">AI Quick Summary</p>
            <p className="mt-1 text-[#334155]">
              {result.short_summary ??
                ext.detailedBrief?.overview ??
                "Inspect the official competition portal for full rules and tracks."}
            </p>
            <p className="mt-2 text-[11px] text-[#64748B]">
              Note: Official organizer rules govern eligibility and deadlines; AI summaries are
              advisory only.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#E2E8F0] p-3 sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-[#64748B]">Prize Pool</p>
              <p className="font-semibold text-[#0F172A]">
                {result.stipend_text ?? ext.prize ?? "Unknown"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#64748B]">Team Size</p>
              <p className="font-semibold text-[#0F172A]">
                {ext.teamSize ?? "Check rules"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#64748B]">Registration Fee</p>
              <p className="font-semibold text-[#0F172A]">
                {ext.isFree === true
                  ? "Free"
                  : ext.isFree === false
                    ? "Paid / Check rules"
                    : "Unknown"}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#64748B]">Last Verified</p>
              <p className="font-semibold text-[#0F172A]">
                {result.last_verified_at
                  ? new Date(result.last_verified_at).toLocaleDateString()
                  : "Pending"}
              </p>
            </div>
          </div>

          {result.relevance_explanation ? (
            <div className="rounded-lg border border-[#E2E8F0] p-3">
              <p className="font-semibold text-[#0F172A]">
                Explainable Relevance Breakdown
              </p>
              <p className="mt-1 text-[#475569]">{result.relevance_explanation}</p>
            </div>
          ) : null}

          {result.verification_evidence.length > 0 ? (
            <div className="rounded-lg border border-[#E2E8F0] p-3">
              <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
                Verification Evidence
              </p>
              <ul className="mt-1.5 space-y-1 text-[11px] text-[#475569]">
                {result.verification_evidence.slice(0, 4).map((ev, i) => (
                  <li key={`${ev.field}-${i}`}>
                    <strong>{ev.field}:</strong> {ev.verificationStatus} (
                    {ev.sourceType})
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
            {safeRegisterUrl ? (
              <a
                href={safeRegisterUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#4F46E5] px-3 font-medium text-white hover:bg-[#4338CA]"
              >
                Register on Official Website
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runAction("track_application")}
            >
              <Trophy className="mr-1 h-3.5 w-3.5" />
              Track Participation
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runAction("save_important")}
            >
              <Bookmark className="mr-1 h-3.5 w-3.5" />
              Save Important
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runAction("schedule_calendar")}
            >
              <CalendarDays className="mr-1 h-3.5 w-3.5" />
              Add to Calendar
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runAction("create_reminder")}
            >
              <Bell className="mr-1 h-3.5 w-3.5" />
              Reminder
            </Button>
          </div>
          <p className="text-[11px] text-[#64748B]">
            Opening an external registration link does not mark you as registered until you
            confirm it in My Hackathons.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
