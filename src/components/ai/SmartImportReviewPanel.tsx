"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  GitMerge,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import type { AiImportItemRecord } from "@/types/ai";
import type { OpportunityCategory, OpportunityPriority } from "@/types/opportunities";

interface SmartImportReviewPanelProps {
  item: AiImportItemRecord;
  categories?: OpportunityCategory[];
  defaultSaveImportant?: boolean;
  onCompleted: (savedOpportunityId: string | null) => void;
}

export function SmartImportReviewPanel({
  item,
  categories = [],
  defaultSaveImportant = false,
  onCompleted,
}: SmartImportReviewPanelProps) {
  const c = item.extracted_payload;
  const v = item.verification_payload;
  const e = item.eligibility_payload;
  const sm = item.skill_match_payload;
  const sched = item.schedule_suggestions;

  const primaryDeadline =
    c.importantDates.find(
      (d) =>
        d.kind === "application_deadline" || d.kind === "submission_deadline"
    )?.date ?? "";

  const [title, setTitle] = useState(item.title || c.title || "");
  const [organization, setOrganization] = useState(
    item.organization || c.organization || ""
  );
  const [shortDesc, setShortDesc] = useState(c.shortDescription || "");
  const [appUrl, setAppUrl] = useState(c.applicationUrl || "");
  const [deadlineDate, setDeadlineDate] = useState(primaryDeadline);
  const [categoryId, setCategoryId] = useState<string>(
    categories.find((cat) => cat.slug === item.category_slug)?.id ?? ""
  );
  const [priority, setPriority] = useState<OpportunityPriority>(
    item.priority_recommendation.priority ?? "normal"
  );
  const [notes, setNotes] = useState("");
  const [createCalendar, setCreateCalendar] = useState(
    sched.calendarEvents.length > 0
  );
  const [createReminders, setCreateReminders] = useState(
    sched.reminders.length > 0
  );
  const [createTasks, setCreateTasks] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (item.review_status === "saved" || item.review_status === "merged") {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Saved to Opportunity Tracker: {item.title}
          </span>
          {item.saved_opportunity_id && (
            <Link
              href={`/opportunities/${item.saved_opportunity_id}`}
              className="font-medium text-[#4F46E5] hover:underline"
            >
              Open Opportunity
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (item.review_status === "discarded") {
    return (
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
        Discarded candidate: {item.title}
      </div>
    );
  }

  async function submitDecision(
    mode:
      | "save_opportunity"
      | "save_important"
      | "save_and_schedule"
      | "save_for_review"
      | "merge_existing"
      | "discard",
    mergeTargetOpportunityId?: string
  ) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/ai/smart-import/${item.job_id}/approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: item.id,
            mode,
            mergeTargetOpportunityId: mergeTargetOpportunityId ?? null,
            createCalendarEvents:
              mode === "discard" ? false : createCalendar,
            createReminders: mode === "discard" ? false : createReminders,
            createTasks:
              mode === "save_and_schedule" ? true : mode === "discard" ? false : createTasks,
            overrides: {
              title: title.trim() || undefined,
              organization: organization.trim() || null,
              categoryId: categoryId || null,
              shortDescription: shortDesc.trim() || null,
              applicationUrl: appUrl.trim() || null,
              deadlineDate: deadlineDate.trim() || null,
              priority,
              notes: notes.trim() || null,
            },
          }),
        }
      );

      const json = (await res.json()) as {
        data?: { savedOpportunityId: string | null };
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? "Failed to persist opportunity.");
        return;
      }
      onCompleted(json.data?.savedOpportunityId ?? null);
    } catch {
      setError("Network error while saving extracted opportunity.");
    } finally {
      setSubmitting(false);
    }
  }

  const verTone =
    v.status === "officially_verified"
      ? "success"
      : v.status === "suspicious"
      ? "error"
      : v.status === "partially_verified" || v.status === "upcoming_announcement"
      ? "warning"
      : "outline";

  const eligTone =
    e.status === "eligible"
      ? "success"
      : e.status === "not_eligible"
      ? "error"
      : e.status === "potentially_eligible"
      ? "info"
      : "outline";

  return (
    <div className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={verTone} className="capitalize">
            {v.status === "officially_verified" ? (
              <ShieldCheck className="mr-1 h-3 w-3" />
            ) : (
              <ShieldAlert className="mr-1 h-3 w-3" />
            )}
            {v.status.replace(/_/g, " ")}
          </Badge>
          <Badge variant="outline" className="capitalize">
            Registration: {v.registrationStatus}
          </Badge>
          <Badge variant={eligTone} className="capitalize">
            Eligibility: {e.status.replace(/_/g, " ")}
          </Badge>
          {sm.relevanceScore !== null && (
            <Badge variant="brand">Skill Overlap: {sm.relevanceScore}%</Badge>
          )}
        </div>
        {c.category && <Badge variant="secondary">{c.category}</Badge>}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-700">
          {error}
        </div>
      )}

      {/* Conflicting Information Alert */}
      {v.conflicts.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Conflicting Source Information Detected
          </p>
          {v.conflicts.map((conf, idx) => (
            <div key={idx} className="space-y-0.5 text-[11px]">
              <p>
                <strong>{conf.field}</strong> — Recommended:{" "}
                <code>{conf.recommendedValue}</code> ({conf.reason})
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Duplicate Candidates Alert */}
      {item.duplicate_candidates.length > 0 && (
        <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-indigo-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <GitMerge className="h-3.5 w-3.5 text-[#4F46E5]" />
            Potential Duplicate Already in Your Tracker
          </p>
          {item.duplicate_candidates.slice(0, 2).map((dup) => (
            <div
              key={dup.opportunityId}
              className="flex flex-wrap items-center justify-between gap-2 rounded bg-white p-2 border border-indigo-100"
            >
              <div>
                <span className="font-medium text-[#0F172A]">{dup.title}</span>
                <span className="ml-2 text-[11px] text-[#64748B]">
                  ({dup.reason})
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting}
                onClick={() =>
                  submitDecision("merge_existing", dup.opportunityId)
                }
              >
                Merge AI Evidence &amp; Updates
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Editable Overview */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-[11px]">Opportunity Title</Label>
          <Input value={title} onChange={(ev) => setTitle(ev.target.value)} />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px]">Organization</Label>
          <Input
            value={organization}
            onChange={(ev) => setOrganization(ev.target.value)}
            placeholder="Organization"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px]">Application URL</Label>
          <Input
            value={appUrl}
            onChange={(ev) => setAppUrl(ev.target.value)}
            placeholder="https://..."
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label className="text-[11px]">Deadline (YYYY-MM-DD)</Label>
            <Input
              type="date"
              value={deadlineDate}
              onChange={(ev) => setDeadlineDate(ev.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Priority</Label>
            <select
              value={priority}
              onChange={(ev) =>
                setPriority(ev.target.value as OpportunityPriority)
              }
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="space-y-1">
          <Label className="text-[11px]">OppSync Category</Label>
          <select
            value={categoryId}
            onChange={(ev) => setCategoryId(ev.target.value)}
            className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
          >
            <option value="">Auto-matched ({c.category ?? "Other"})</option>
            {categories
              .filter((cat) => !cat.is_archived)
              .map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
          </select>
        </div>
      )}

      <div className="space-y-1">
        <Label className="text-[11px]">AI Quick Summary</Label>
        <textarea
          rows={2}
          value={shortDesc}
          onChange={(ev) => setShortDesc(ev.target.value)}
          className="w-full rounded-md border border-[#E2E8F0] p-2 text-xs focus:border-[#4F46E5] focus:outline-none"
        />
      </div>

      {/* Verification Evidence & Eligibility & Skill Match 3-Column Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="font-semibold text-[#0F172A]">Verification Evidence</p>
          <p className="text-[11px] text-[#64748B]">{v.summary}</p>
          {v.evidence.slice(0, 3).map((ev, idx) => {
            const safeHref = sanitizeExternalUrl(ev.sourceUrl);
            return (
              <div
                key={idx}
                className="rounded border border-[#E2E8F0] bg-white p-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{ev.field}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {ev.sourceType}
                  </Badge>
                </div>
                {ev.evidenceExcerpt && (
                  <p className="mt-0.5 line-clamp-2 text-[#64748B]">
                    {ev.evidenceExcerpt}
                  </p>
                )}
                {safeHref && (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-0.5 inline-flex items-center gap-1 text-[#4F46E5] hover:underline"
                  >
                    Source <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
            );
          })}
        </div>

        <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="font-semibold text-[#0F172A]">Eligibility Breakdown</p>
          <p className="text-[11px] text-[#64748B]">{e.summary}</p>
          {e.reasons.slice(0, 4).map((r, idx) => (
            <div
              key={idx}
              className="rounded border border-[#E2E8F0] bg-white p-1.5 text-[11px]"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{r.criterion}</span>
                <Badge variant="outline" className="text-[10px]">
                  {r.outcome.replace(/_/g, " ")}
                </Badge>
              </div>
              <p className="mt-0.5 text-[#64748B]">{r.explanation}</p>
            </div>
          ))}
        </div>

        <div className="space-y-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="font-semibold text-[#0F172A]">Skill Overlap &amp; Prep</p>
          <p className="text-[11px] text-[#64748B]">{sm.calculationExplanation}</p>
          {sm.matchingRequired.length > 0 && (
            <p className="text-[11px] text-emerald-700">
              Matched: {sm.matchingRequired.join(", ")}
            </p>
          )}
          {sm.missingRequired.length > 0 && (
            <p className="text-[11px] text-amber-800">
              Missing required: {sm.missingRequired.join(", ")}
            </p>
          )}
          {c.aiRecommendations.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[#475569]">
              {c.aiRecommendations.slice(0, 3).map((rec, idx) => (
                <li key={idx}>{rec}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Automation Preview & Approval Checkboxes */}
      <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
        <p className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
          <CalendarDays className="h-3.5 w-3.5 text-[#4F46E5]" />
          Downstream Automation Preview (Upon Save)
        </p>
        <div className="flex flex-wrap gap-4 text-[11px]">
          <label className="flex items-center gap-2">
            <Checkbox
              checked={createCalendar}
              onCheckedChange={(val) => setCreateCalendar(Boolean(val))}
            />
            Sync to Smart Calendar ({sched.calendarEvents.length} dates)
          </label>
          <label className="flex items-center gap-2">
            <Checkbox
              checked={createReminders}
              onCheckedChange={(val) => setCreateReminders(Boolean(val))}
            />
            Schedule Priority Reminders ({sched.reminders.length} chains)
          </label>
          <label className="flex items-center gap-2">
            <Checkbox
              checked={createTasks}
              onCheckedChange={(val) => setCreateTasks(Boolean(val))}
            />
            Create Preparation Task ({sched.preparationTasks.length} checklist)
          </label>
        </div>
        <Input
          value={notes}
          onChange={(ev) => setNotes(ev.target.value)}
          placeholder="Optional personal import note..."
          className="h-8 bg-white text-xs"
        />
      </div>

      {c.missingFields.length > 0 && (
        <p className="text-[11px] text-[#64748B]">
          Not specified in source (preserved as unknown):{" "}
          {c.missingFields.join(", ")}
        </p>
      )}

      {/* Decision Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={submitting}
          onClick={() => submitDecision("discard")}
          className="text-red-600 hover:text-red-700"
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" /> Discard
        </Button>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={submitting}
            onClick={() => submitDecision("save_for_review")}
          >
            Save for Review
          </Button>
          <Button
            type="button"
            size="sm"
            variant={defaultSaveImportant ? "default" : "outline"}
            disabled={submitting}
            onClick={() => submitDecision("save_important")}
          >
            Save as Important
          </Button>
          <Button
            type="button"
            size="sm"
            variant={defaultSaveImportant ? "outline" : "default"}
            disabled={submitting}
            onClick={() => submitDecision("save_and_schedule")}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            {submitting ? "Saving..." : "Save & Schedule"}
          </Button>
        </div>
      </div>
    </div>
  );
}
