"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Bookmark,
  Bot,
  CalendarDays,
  Edit3,
  ExternalLink,
  FileText,
  GitMerge,
  Loader2,
  Paperclip,
  Pin,
  Plus,
  RotateCcw,
  ShieldQuestion,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
} from "@/lib/constants/opportunities";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import {
  DeadlineBadge,
  OrganizationAvatar,
  RegistrationBadge,
  VerificationBadge,
} from "@/components/opportunities/OpportunityBadges";
import { OpportunityFormModal } from "@/components/opportunities/OpportunityFormModal";
import type {
  ApplicationStatus,
  DuplicateMatch,
  OpportunityCategory,
  OpportunityDetailBundle,
  OpportunityPriority,
  TagRecord,
} from "@/types/opportunities";

interface OpportunityDetailClientProps {
  initialBundle: OpportunityDetailBundle;
  categories: OpportunityCategory[];
  tags: TagRecord[];
  userTimezone: string;
}

export function OpportunityDetailClient({
  initialBundle,
  categories,
  tags,
  userTimezone,
}: OpportunityDetailClientProps) {
  const router = useRouter();
  const [bundle, setBundle] =
    React.useState<OpportunityDetailBundle>(initialBundle);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  // Notes state
  const [noteTitle, setNoteTitle] = React.useState("");
  const [noteContent, setNoteContent] = React.useState("");
  const [noteCategory, setNoteCategory] = React.useState("general");
  const [noteSaving, setNoteSaving] = React.useState(false);

  // Application tracking state
  const [appDate, setAppDate] = React.useState(
    bundle.application?.application_date ?? ""
  );
  const [appRef, setAppRef] = React.useState(
    bundle.application?.reference_number ?? ""
  );
  const [appResume, setAppResume] = React.useState(
    bundle.application?.resume_version ?? ""
  );
  const [appNotes, setAppNotes] = React.useState(
    bundle.application?.application_notes ?? ""
  );
  const [appAssessment, setAppAssessment] = React.useState(
    bundle.application?.assessment_info ?? ""
  );
  const [appInterview, setAppInterview] = React.useState(
    bundle.application?.interview_info ?? ""
  );
  const [appResult, setAppResult] = React.useState(
    bundle.application?.result_text ?? ""
  );
  const [appFollowUp, setAppFollowUp] = React.useState(
    bundle.application?.follow_up_date ?? ""
  );
  const [timelineEvent, setTimelineEvent] = React.useState("");
  const [appSaving, setAppSaving] = React.useState(false);

  // Attachments & Duplicate Check
  const [uploading, setUploading] = React.useState(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [dupMatches, setDupMatches] = React.useState<DuplicateMatch[] | null>(
    null
  );
  const [prodNotice, setProdNotice] = React.useState<string | null>(null);
  const [reanalyzing, setReanalyzing] = React.useState(false);
  const [reanalyzeNote, setReanalyzeNote] = React.useState<string | null>(null);
  const [aiQuestion, setAiQuestion] = React.useState("");
  const [aiAsking, setAiAsking] = React.useState(false);
  const [aiReply, setAiReply] = React.useState<{
    answer: string;
    factsFromRecord: string[];
    recommendations: string[];
    citations: string[];
  } | null>(null);
  const [aiError, setAiError] = React.useState<string | null>(null);

  const opp = bundle.opportunity;
  const deadlineInfo = analyzeDeadline(opp, userTimezone);
  const safeAppUrl = sanitizeExternalUrl(opp.application_url);
  const safeWebUrl = sanitizeExternalUrl(opp.official_website_url);
  const safeSrcUrl = sanitizeExternalUrl(opp.source_url);

  const reloadDetail = async () => {
    const res = await fetch(`/api/v1/opportunities/${opp.id}`);
    const json = (await res.json().catch(() => null)) as {
      data?: OpportunityDetailBundle;
    } | null;
    if (res.ok && json?.data) {
      setBundle(json.data);
    }
  };

  const patchOpp = async (patch: Record<string, unknown>) => {
    await fetch(`/api/v1/opportunities/${opp.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    await reloadDetail();
  };

  const toggleBookmark = async () => {
    if (opp.bookmark) {
      await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
        method: "DELETE",
      });
    } else {
      await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_pinned: false }),
      });
    }
    await reloadDetail();
  };

  const togglePin = async () => {
    await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_pinned: !opp.bookmark?.is_pinned }),
    });
    await reloadDetail();
  };

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setNoteSaving(true);
    const res = await fetch(`/api/v1/opportunities/${opp.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: noteTitle.trim() || null,
        content: noteContent.trim(),
        note_category: noteCategory,
      }),
    });
    if (res.ok) {
      setNoteTitle("");
      setNoteContent("");
      await reloadDetail();
    }
    setNoteSaving(false);
  };

  const deleteNote = async (noteId: string) => {
    await fetch(
      `/api/v1/opportunities/${opp.id}/notes?noteId=${encodeURIComponent(noteId)}`,
      { method: "DELETE" }
    );
    await reloadDetail();
  };

  const saveApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppSaving(true);
    await fetch(`/api/v1/opportunities/${opp.id}/application`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        application_date: appDate || null,
        status: opp.application_status,
        reference_number: appRef || null,
        resume_version: appResume || null,
        application_notes: appNotes || null,
        assessment_info: appAssessment || null,
        interview_info: appInterview || null,
        result_text: appResult || null,
        follow_up_date: appFollowUp || null,
        timeline_entry: timelineEvent.trim()
          ? {
              date: new Date().toISOString().slice(0, 10),
              event: timelineEvent.trim(),
            }
          : undefined,
      }),
    });
    setTimelineEvent("");
    setAppSaving(false);
    await reloadDetail();
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    const formData = new FormData();
    formData.set("file", file);
    formData.set("attachment_kind", "supporting_file");
    const res = await fetch(`/api/v1/opportunities/${opp.id}/attachments`, {
      method: "POST",
      body: formData,
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setUploadError(json?.error || "Attachment upload failed.");
    } else {
      await reloadDetail();
    }
    setUploading(false);
  };

  const deleteAttachment = async (attachmentId: string) => {
    await fetch(
      `/api/v1/opportunities/${opp.id}/attachments?attachmentId=${encodeURIComponent(
        attachmentId
      )}`,
      { method: "DELETE" }
    );
    await reloadDetail();
  };

  const checkDuplicates = async () => {
    const res = await fetch("/api/v1/opportunities/check-duplicates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: opp.title,
        organization: opp.organization,
        application_url: opp.application_url,
        source_url: opp.source_url,
        excludeId: opp.id,
      }),
    });
    const json = (await res.json().catch(() => null)) as {
      data?: DuplicateMatch[];
    } | null;
    setDupMatches(json?.data ?? []);
  };

  const mergeIntoCurrent = async (sourceId: string) => {
    await fetch("/api/v1/opportunities/merge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetId: opp.id, sourceId }),
    });
    setDupMatches(null);
    await reloadDetail();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/opportunities"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Opportunity Tracker
        </Link>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={checkDuplicates}>
            <GitMerge className="h-3.5 w-3.5" />
            Check Duplicates
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </Button>
          {opp.is_archived ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => patchOpp({ _action: "restore" })}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await patchOpp({ _action: "archive" });
              }}
            >
              <Archive className="h-3.5 w-3.5" />
              Archive
            </Button>
          )}
          <Button
            size="sm"
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Overview Header */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <OrganizationAvatar
              name={opp.organization ?? opp.title}
              logoUrl={opp.organization_logo_url}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {opp.category && (
                  <Badge>
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: opp.category.color }}
                    />
                    {opp.category.name}
                  </Badge>
                )}
                <VerificationBadge status={opp.verification_status} />
                <RegistrationBadge status={opp.registration_status} />
              </div>
              <h1 className="mt-2 text-xl font-semibold text-[#0F172A]">
                {opp.title}
              </h1>
              <p className="text-sm text-[#64748B]">
                {opp.organization || "Organization unspecified"}
                {opp.location_text ? ` · ${opp.location_text}` : ""}
                {opp.participation_mode !== "unknown"
                  ? ` · ${opp.participation_mode}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={opp.bookmark ? "secondary" : "outline"}
              onClick={toggleBookmark}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${
                  opp.bookmark ? "fill-[#4F46E5] text-[#4F46E5]" : ""
                }`}
              />
              {opp.bookmark ? "Bookmarked" : "Bookmark"}
            </Button>
            <Button
              size="sm"
              variant={opp.bookmark?.is_pinned ? "secondary" : "outline"}
              onClick={togglePin}
            >
              <Pin
                className={`h-3.5 w-3.5 ${
                  opp.bookmark?.is_pinned ? "fill-[#D97706] text-[#D97706]" : ""
                }`}
              />
              {opp.bookmark?.is_pinned ? "Pinned" : "Pin"}
            </Button>
            {safeAppUrl && (
              <Button size="sm" asChild>
                <a href={safeAppUrl} target="_blank" rel="noopener noreferrer">
                  Official Application
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[#E2E8F0] pt-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[#64748B]">Priority:</span>
            <select
              value={opp.priority}
              onChange={(e) =>
                patchOpp({ priority: e.target.value as OpportunityPriority })
              }
              className="h-8 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 font-medium"
            >
              {OPPORTUNITY_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#64748B]">Application Status:</span>
            <select
              value={opp.application_status}
              onChange={(e) =>
                patchOpp({
                  application_status: e.target.value as ApplicationStatus,
                })
              }
              className="h-8 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 font-medium"
            >
              {OPPORTUNITY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <DeadlineBadge
            deadlineDate={opp.deadline_date}
            deadlineAt={opp.deadline_at}
            deadlinePrecision={opp.deadline_precision}
            userTimezone={userTimezone}
          />
        </div>

        {(opp.short_description || opp.detailed_description) && (
          <div className="mt-4 space-y-2 border-t border-[#F1F5F9] pt-4 text-sm text-[#475569]">
            {opp.short_description && (
              <p className="font-medium text-[#0F172A]">{opp.short_description}</p>
            )}
            {opp.detailed_description && (
              <p className="whitespace-pre-line text-xs leading-relaxed">
                {opp.detailed_description}
              </p>
            )}
          </div>
        )}
      </div>

      {dupMatches !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Duplicate Check Results</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {dupMatches.length === 0 ? (
              <p className="text-[#16A34A]">
                No duplicate opportunities detected in your workspace.
              </p>
            ) : (
              dupMatches.map((m) => (
                <div
                  key={m.opportunity.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3"
                >
                  <div>
                    <div className="font-semibold text-[#0F172A]">
                      {m.opportunity.title}
                    </div>
                    <div className="text-[#64748B]">
                      Match: {m.matchReason.replace(/_/g, " ")} (
                      {m.confidenceLabel})
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/opportunities/${m.opportunity.id}`}>
                        Open
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => mergeIntoCurrent(m.opportunity.id)}
                    >
                      Merge Into This Record
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 7 Cols */}
        <div className="space-y-6 lg:col-span-7">
          {/* Important Dates */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-[#4F46E5]" />
                Important Dates &amp; Deadlines
              </CardTitle>
              <CardDescription>
                Timezone: {opp.timezone || userTimezone} · Date-only deadlines
                never invent a closing time.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                <span className="text-[#64748B]">Application Deadline</span>
                <span className="font-medium text-[#0F172A]">
                  {deadlineInfo.displayDate}
                  {deadlineInfo.timeUnspecified ? " (time unspecified)" : ""}
                </span>
              </div>
              {opp.registration_open_date && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#64748B]">Registration Open</span>
                  <span className="font-medium">{opp.registration_open_date}</span>
                </div>
              )}
              {opp.assessment_date && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#64748B]">Assessment Date</span>
                  <span className="font-medium">{opp.assessment_date}</span>
                </div>
              )}
              {opp.interview_date && (
                <div className="flex justify-between border-b border-[#F1F5F9] pb-2">
                  <span className="text-[#64748B]">Interview Date</span>
                  <span className="font-medium">{opp.interview_date}</span>
                </div>
              )}
              {bundle.events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex justify-between border-b border-[#F1F5F9] pb-2"
                >
                  <span className="text-[#64748B]">{ev.title}</span>
                  <span className="font-medium">
                    {ev.event_date ?? ev.event_at ?? "Date unspecified"}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Eligibility & Financial */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Eligibility, Financial &amp; Participation
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
              <div>
                <div className="text-[#64748B]">Education / Degree</div>
                <div className="mt-0.5 font-medium text-[#0F172A]">
                  {[opp.education_requirements, opp.degree_requirements]
                    .filter(Boolean)
                    .join(" · ") || "Unspecified"}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Stipend / Prize</div>
                <div className="mt-0.5 font-medium text-[#0F172A]">
                  {[opp.stipend_text, opp.prize_text, opp.salary_text]
                    .filter(Boolean)
                    .join(" · ") || "Unspecified"}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Duration / Team Size</div>
                <div className="mt-0.5 font-medium text-[#0F172A]">
                  {[opp.duration_text, opp.team_size_text]
                    .filter(Boolean)
                    .join(" · ") || "Unspecified"}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">Registration Fee</div>
                <div className="mt-0.5 font-medium text-[#0F172A]">
                  {opp.registration_fee_text ||
                    (opp.is_free === true
                      ? "Free"
                      : opp.is_free === false
                        ? "Paid"
                        : "Unspecified")}
                </div>
              </div>
              {opp.required_skills.length > 0 && (
                <div className="sm:col-span-2">
                  <div className="text-[#64748B] mb-1">Required Skills</div>
                  <div className="flex flex-wrap gap-1">
                    {opp.required_skills.map((s) => (
                      <Badge key={s} variant="brand">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Application Tracking Foundation */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Application Tracking &amp; Chronological Log
              </CardTitle>
              <CardDescription>
                Track your submission independent of public registration status.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={saveApplication} className="space-y-3 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="app-date">Application Date</Label>
                    <Input
                      id="app-date"
                      type="date"
                      value={appDate}
                      onChange={(e) => setAppDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-ref">Reference Number</Label>
                    <Input
                      id="app-ref"
                      value={appRef}
                      onChange={(e) => setAppRef(e.target.value)}
                      placeholder="e.g., REQ-2027-8841"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-res">Resume Version Used</Label>
                    <Input
                      id="app-res"
                      value={appResume}
                      onChange={(e) => setAppResume(e.target.value)}
                      placeholder="e.g., SWE_Resume_v3.pdf"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-fu">Follow-up Date</Label>
                    <Input
                      id="app-fu"
                      type="date"
                      value={appFollowUp}
                      onChange={(e) => setAppFollowUp(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="app-oa">Assessment Notes</Label>
                    <Input
                      id="app-oa"
                      value={appAssessment}
                      onChange={(e) => setAppAssessment(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-int">Interview Info</Label>
                    <Input
                      id="app-int"
                      value={appInterview}
                      onChange={(e) => setAppInterview(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="app-res-txt">Outcome / Result</Label>
                    <Input
                      id="app-res-txt"
                      value={appResult}
                      onChange={(e) => setAppResult(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="app-tl">Add Timeline Event</Label>
                    <Input
                      id="app-tl"
                      value={timelineEvent}
                      onChange={(e) => setTimelineEvent(e.target.value)}
                      placeholder="e.g., Completed HackerRank OA"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="app-notes">Application Notes</Label>
                  <textarea
                    id="app-notes"
                    rows={2}
                    value={appNotes}
                    onChange={(e) => setAppNotes(e.target.value)}
                    className="w-full rounded-md border border-[#E2E8F0] p-2 text-xs"
                  />
                </div>
                <Button type="submit" size="sm" disabled={appSaving}>
                  {appSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Application Tracking
                </Button>
              </form>

              {bundle.application?.timeline &&
                bundle.application.timeline.length > 0 && (
                  <div className="mt-4 border-t border-[#E2E8F0] pt-3 space-y-1.5 text-xs">
                    <div className="font-semibold text-[#0F172A]">
                      Application Timeline
                    </div>
                    {bundle.application.timeline.map((t, idx) => (
                      <div key={idx} className="flex justify-between text-[#475569]">
                        <span>{t.event}</span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {t.date}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
            </CardContent>
          </Card>

          {/* Private Personal Notes */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-[#4F46E5]" />
                Private Personal Notes
              </CardTitle>
              <CardDescription>
                Always private to your account — never exposed on public
                portfolios.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={addNote} className="space-y-2.5 text-xs">
                <div className="flex gap-2">
                  <Input
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note heading (optional)"
                  />
                  <select
                    value={noteCategory}
                    onChange={(e) => setNoteCategory(e.target.value)}
                    className="h-9 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                  >
                    <option value="general">General</option>
                    <option value="preparation">Preparation</option>
                    <option value="importance">Importance</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write a private note..."
                  className="w-full rounded-md border border-[#E2E8F0] p-2 text-xs"
                />
                <Button type="submit" size="sm" disabled={noteSaving}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Note
                </Button>
              </form>

              <div className="space-y-2">
                {bundle.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A]">
                        {n.title || "Note"} ·{" "}
                        <span className="font-normal text-[#64748B]">
                          {n.note_category}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteNote(n.id)}
                        className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                        aria-label="Delete note"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[#475569]">
                      {n.content}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right 5 Cols */}
        <div className="space-y-6 lg:col-span-5">
          {/* Private Attachments */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Paperclip className="h-4 w-4 text-[#4F46E5]" />
                Private Attachments
              </CardTitle>
              <CardDescription>
                PDFs, posters, or screenshots stored privately (max 10 MB,
                signed URL access).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-medium text-[#0F172A] hover:bg-[#F1F5F9]">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                Upload Attachment
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  className="sr-only"
                  onChange={handleUpload}
                />
              </label>

              {uploadError && (
                <p className="text-[#DC2626]">{uploadError}</p>
              )}

              {bundle.attachments.length === 0 ? (
                <p className="text-[#94A3B8]">No attachments uploaded yet.</p>
              ) : (
                <div className="space-y-2">
                  {bundle.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#0F172A]">
                          {att.file_name}
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          {Math.round(att.size_bytes / 1024)} KB
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {att.signed_url && (
                          <a
                            href={att.signed_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[#4F46E5] hover:underline"
                          >
                            Download
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteAttachment(att.id)}
                          className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                          aria-label="Delete attachment"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Source & Verification */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldQuestion className="h-4 w-4 text-[#4F46E5]" />
                Source &amp; Verification
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Verification Status</span>
                <VerificationBadge status={opp.verification_status} />
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Discovery Method</span>
                <span className="font-medium">{opp.discovery_method}</span>
              </div>
              {safeWebUrl && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Official Website</span>
                  <a
                    href={safeWebUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-[#4F46E5] hover:underline"
                  >
                    {safeWebUrl}
                  </a>
                </div>
              )}
              {safeSrcUrl && (
                <div className="flex justify-between gap-2">
                  <span className="text-[#64748B]">Original Source</span>
                  <a
                    href={safeSrcUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-[#4F46E5] hover:underline"
                  >
                    {safeSrcUrl}
                  </a>
                </div>
              )}
              <p className="rounded bg-[#F8FAFC] p-2.5 text-[11px] text-[#64748B]">
                Run <strong>Recheck Source</strong> above for Gemini-assisted
                official-domain checks. Manual records remain marked
                User-provided.
              </p>
            </CardContent>
          </Card>

          {/* Phase 4 Productivity Integration */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-[#4F46E5]" />
                Schedule, Reminders &amp; Prep Tasks
              </CardTitle>
              <CardDescription>
                Connect this opportunity directly to Calendar, Priority Reminders, and Daily Tasks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {prodNotice && (
                <div className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-indigo-900">
                  {prodNotice}
                </div>
              )}
              <div className="flex flex-col gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await fetch("/api/v1/calendar/sync-opportunities", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ opportunityId: opp.id }),
                    });
                    setProdNotice(
                      res.ok
                        ? "Synced opportunity deadlines to Smart Calendar."
                        : "Unable to sync to Smart Calendar."
                    );
                  }}
                >
                  Sync to Smart Calendar
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await fetch("/api/v1/reminders", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        entityType: "opportunity",
                        entityId: opp.id,
                        title: `Deadline Alert: ${opp.title}`,
                        category: opp.category?.name ?? "Opportunity Deadlines",
                        priority: opp.priority,
                        targetPrecision:
                          opp.deadline_precision === "datetime" && opp.deadline_at
                            ? "datetime"
                            : "date",
                        targetDate:
                          opp.deadline_date ??
                          new Date(Date.now() + 3 * 86_400_000)
                            .toISOString()
                            .slice(0, 10),
                        targetAt:
                          opp.deadline_precision === "datetime"
                            ? opp.deadline_at
                            : null,
                        offsetsMinutes: [10080, 4320, 1440, 120],
                        channels: ["in_app"],
                      }),
                    });
                    setProdNotice(
                      res.ok
                        ? "Scheduled multi-offset Priority Reminder."
                        : "Unable to create reminder."
                    );
                  }}
                >
                  Schedule Priority Reminder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await fetch("/api/v1/tasks", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        opportunityId: opp.id,
                        title: `Prepare & apply: ${opp.title}`,
                        priority: opp.priority,
                        dueDate: opp.deadline_date ?? new Date().toISOString().slice(0, 10),
                        isMyDay: true,
                        checklists: [
                          "Review eligibility & syllabus",
                          "Tailor resume / profile",
                          "Complete submission before deadline",
                        ],
                      }),
                    });
                    setProdNotice(
                      res.ok
                        ? "Created preparation task in Daily Task Tracker."
                        : "Unable to create task."
                    );
                  }}
                >
                  Create Preparation Task
                </Button>
              </div>
              <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-medium text-[#4F46E5]">
                <Link href="/calendar" className="hover:underline">
                  Calendar
                </Link>
                <Link href="/priority-reminders" className="hover:underline">
                  Reminders
                </Link>
                <Link href="/daily-tasks" className="hover:underline">
                  Daily Tasks
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Context-Aware AI Opportunity Assistant & Source Verification */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Bot className="h-4 w-4 text-[#4F46E5]" />
                    Gemini Opportunity Assistant
                  </CardTitle>
                  <CardDescription>
                    Grounded strictly in this opportunity&apos;s canonical record, evidence, and your profile.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={reanalyzing}
                  onClick={async () => {
                    setReanalyzing(true);
                    setReanalyzeNote(null);
                    try {
                      const res = await fetch(
                        `/api/v1/ai/opportunities/${opp.id}/reanalyze`,
                        { method: "POST" }
                      );
                      const json = (await res.json()) as {
                        data?: {
                          verificationStatus: string;
                          registrationStatus: string;
                          changes: Array<{ field: string }>;
                        };
                        error?: string;
                      };
                      if (!res.ok) {
                        setReanalyzeNote(
                          json.error ?? "Recheck failed. Verify Gemini config."
                        );
                      } else {
                        setReanalyzeNote(
                          `Verified: ${json.data?.verificationStatus}, Registration: ${json.data?.registrationStatus} (${json.data?.changes.length ?? 0} source change(s)).`
                        );
                        await reloadDetail();
                      }
                    } finally {
                      setReanalyzing(false);
                    }
                  }}
                >
                  {reanalyzing ? "Checking..." : "Recheck Source"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {reanalyzeNote && (
                <p className="rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-indigo-900">
                  {reanalyzeNote}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5">
                {[
                  "Explain this opportunity simply",
                  "Am I eligible based on my profile?",
                  "What skills am I missing?",
                  "Is the registration link official?",
                ].map((presetQ) => (
                  <button
                    key={presetQ}
                    type="button"
                    onClick={() => setAiQuestion(presetQ)}
                    className="rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] text-[#475569] hover:border-[#4F46E5] hover:text-[#4F46E5]"
                  >
                    {presetQ}
                  </button>
                ))}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (aiQuestion.trim().length < 2) return;
                  setAiAsking(true);
                  setAiError(null);
                  try {
                    const res = await fetch(
                      `/api/v1/ai/opportunities/${opp.id}/assistant`,
                      {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ question: aiQuestion.trim() }),
                      }
                    );
                    const json = (await res.json()) as {
                      data?: typeof aiReply;
                      error?: string;
                    };
                    if (!res.ok || !json.data) {
                      setAiError(
                        json.error ?? "Assistant unavailable right now."
                      );
                    } else {
                      setAiReply(json.data);
                    }
                  } finally {
                    setAiAsking(false);
                  }
                }}
                className="flex gap-2"
              >
                <Input
                  value={aiQuestion}
                  onChange={(e) => setAiQuestion(e.target.value)}
                  placeholder="Ask about eligibility, dates, skills, or prep..."
                  className="h-8 text-xs"
                />
                <Button type="submit" size="sm" disabled={aiAsking}>
                  {aiAsking ? "Asking..." : "Ask"}
                </Button>
              </form>

              {aiError && (
                <p className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-900">
                  {aiError}
                </p>
              )}

              {aiReply && (
                <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                  <p className="text-[#0F172A]">{aiReply.answer}</p>
                  {aiReply.factsFromRecord.length > 0 && (
                    <div>
                      <p className="font-semibold text-[#0F172A]">
                        Verified Facts
                      </p>
                      <ul className="list-disc pl-4 text-[#475569]">
                        {aiReply.factsFromRecord.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {aiReply.recommendations.length > 0 && (
                    <div>
                      <p className="font-semibold text-[#4F46E5]">
                        OppSync Recommendations
                      </p>
                      <ul className="list-disc pl-4 text-[#475569]">
                        {aiReply.recommendations.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Status & Activity History */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Activity &amp; Status History</CardTitle>
            </CardHeader>
            <CardContent className="max-h-72 space-y-2.5 overflow-y-auto text-xs">
              {bundle.activity.length === 0 ? (
                <p className="text-[#94A3B8]">No activity logged yet.</p>
              ) : (
                bundle.activity.map((act) => (
                  <div
                    key={act.id}
                    className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-2"
                  >
                    <span className="text-[#0F172A]">{act.summary}</span>
                    <span className="shrink-0 font-mono text-[10px] text-[#94A3B8]">
                      {act.created_at.slice(0, 10)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <OpportunityFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        categories={categories}
        tags={tags}
        customFields={bundle.customFieldDefinitions}
        initialData={opp}
        onSaved={() => reloadDetail()}
      />

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Opportunity?</DialogTitle>
            <DialogDescription>
              Permanently deletes &ldquo;{opp.title}&rdquo; and its private
              attachments. Choose Archive if you want to keep historical records.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await fetch(`/api/v1/opportunities/${opp.id}?permanent=true`, {
                  method: "DELETE",
                });
                router.push("/opportunities");
                router.refresh();
              }}
            >
              Permanently Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
