"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
  REGISTRATION_STATUSES,
} from "@/lib/constants/opportunities";
import type {
  ApplicationStatus,
  CustomFieldDefinition,
  DeadlinePrecision,
  DuplicateMatch,
  EligibilityStatus,
  OpportunityCategory,
  OpportunityPriority,
  OpportunityRecord,
  ParticipationMode,
  RegistrationStatus,
  TagRecord,
} from "@/types/opportunities";

interface OpportunityFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: OpportunityCategory[];
  tags: TagRecord[];
  customFields: CustomFieldDefinition[];
  initialData?: OpportunityRecord | null;
  defaultBookmark?: boolean;
  onSaved?: (record: OpportunityRecord) => void;
}

export function OpportunityFormModal(props: OpportunityFormModalProps) {
  const formKey = props.open
    ? props.initialData?.id ?? `new-${props.defaultBookmark ? "bm" : "std"}`
    : "closed";

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        {props.open ? <OpportunityFormBody key={formKey} {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function OpportunityFormBody({
  onOpenChange,
  categories,
  tags,
  customFields,
  initialData,
  defaultBookmark = false,
  onSaved,
}: OpportunityFormModalProps) {
  const isEditing = Boolean(initialData);
  const detectedTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      : "UTC";

  const [title, setTitle] = React.useState(initialData?.title ?? "");
  const [organization, setOrganization] = React.useState(
    initialData?.organization ?? ""
  );
  const [categoryId, setCategoryId] = React.useState(
    initialData?.category_id ?? categories[0]?.id ?? ""
  );
  const [subcategory, setSubcategory] = React.useState(
    initialData?.subcategory ?? ""
  );
  const [shortDescription, setShortDescription] = React.useState(
    initialData?.short_description ?? ""
  );
  const [detailedDescription, setDetailedDescription] = React.useState(
    initialData?.detailed_description ?? ""
  );
  const [officialWebsiteUrl, setOfficialWebsiteUrl] = React.useState(
    initialData?.official_website_url ?? ""
  );
  const [applicationUrl, setApplicationUrl] = React.useState(
    initialData?.application_url ?? ""
  );
  const [sourceUrl, setSourceUrl] = React.useState(
    initialData?.source_url ?? ""
  );

  // Dates
  const [deadlinePrecision, setDeadlinePrecision] =
    React.useState<DeadlinePrecision>(
      initialData?.deadline_precision ?? "unknown"
    );
  const [deadlineDate, setDeadlineDate] = React.useState(
    initialData?.deadline_date ?? ""
  );
  const [deadlineTimeLocal, setDeadlineTimeLocal] = React.useState(
    initialData?.deadline_at ? initialData.deadline_at.slice(0, 16) : ""
  );
  const [registrationOpenDate, setRegistrationOpenDate] = React.useState(
    initialData?.registration_open_date ?? ""
  );
  const [eventStartDate, setEventStartDate] = React.useState(
    initialData?.event_start_date ?? ""
  );
  const [eventEndDate, setEventEndDate] = React.useState(
    initialData?.event_end_date ?? ""
  );
  const [assessmentDate, setAssessmentDate] = React.useState(
    initialData?.assessment_date ?? ""
  );
  const [interviewDate, setInterviewDate] = React.useState(
    initialData?.interview_date ?? ""
  );
  const [timezone, setTimezone] = React.useState(
    initialData?.timezone || detectedTz
  );

  // Eligibility & Skills
  const [educationReq, setEducationReq] = React.useState(
    initialData?.education_requirements ?? ""
  );
  const [degreeReq, setDegreeReq] = React.useState(
    initialData?.degree_requirements ?? ""
  );
  const [requiredSkillsText, setRequiredSkillsText] = React.useState(
    (initialData?.required_skills ?? []).join(", ")
  );
  const [preferredSkillsText, setPreferredSkillsText] = React.useState(
    (initialData?.preferred_skills ?? []).join(", ")
  );
  const [eligibilityStatus, setEligibilityStatus] =
    React.useState<EligibilityStatus>(
      initialData?.eligibility_status ?? "unknown"
    );
  const [additionalEligibility, setAdditionalEligibility] = React.useState(
    initialData?.additional_eligibility ?? ""
  );

  // Financial & Participation
  const [stipendText, setStipendText] = React.useState(
    initialData?.stipend_text ?? ""
  );
  const [prizeText, setPrizeText] = React.useState(
    initialData?.prize_text ?? ""
  );
  const [feeText, setFeeText] = React.useState(
    initialData?.registration_fee_text ?? ""
  );
  const [isFree, setIsFree] = React.useState<string>(
    initialData?.is_free === true
      ? "free"
      : initialData?.is_free === false
        ? "paid"
        : "unknown"
  );
  const [durationText, setDurationText] = React.useState(
    initialData?.duration_text ?? ""
  );
  const [participationMode, setParticipationMode] =
    React.useState<ParticipationMode>(
      initialData?.participation_mode ?? "unknown"
    );
  const [teamSizeText, setTeamSizeText] = React.useState(
    initialData?.team_size_text ?? ""
  );
  const [locationText, setLocationText] = React.useState(
    initialData?.location_text ?? ""
  );

  // Organization & Personal
  const [priority, setPriority] = React.useState<OpportunityPriority>(
    initialData?.priority ?? "normal"
  );
  const [applicationStatus, setApplicationStatus] =
    React.useState<ApplicationStatus>(
      initialData?.application_status ?? "saved"
    );
  const [registrationStatus, setRegistrationStatus] =
    React.useState<RegistrationStatus>(
      initialData?.registration_status ?? "unknown"
    );
  const [selectedTagIds, setSelectedTagIds] = React.useState<string[]>(
    (initialData?.tags ?? []).map((t) => t.id)
  );
  const [customValues, setCustomValues] = React.useState<Record<string, unknown>>(
    initialData?.custom_fields ?? {}
  );
  const [bookmark, setBookmark] = React.useState(
    initialData ? Boolean(initialData.bookmark) : defaultBookmark
  );
  const [pin, setPin] = React.useState(
    initialData ? Boolean(initialData.bookmark?.is_pinned) : false
  );
  const [initialNote, setInitialNote] = React.useState("");
  const [additionalEvents, setAdditionalEvents] = React.useState<
    Array<{ title: string; event_date: string; event_kind: string }>
  >([]);

  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [duplicates, setDuplicates] = React.useState<DuplicateMatch[]>([]);

  const selectedCategorySlug =
    categories.find((c) => c.id === categoryId)?.slug ?? "";
  const showHackathonFields =
    !selectedCategorySlug ||
    selectedCategorySlug.includes("hackathon") ||
    selectedCategorySlug.includes("competition") ||
    selectedCategorySlug.includes("event");
  const showInternshipFields =
    !selectedCategorySlug ||
    selectedCategorySlug.includes("intern") ||
    selectedCategorySlug.includes("job") ||
    selectedCategorySlug.includes("fellowship") ||
    selectedCategorySlug.includes("research");

  const handleSubmit = async (allowDuplicate = false) => {
    setSaving(true);
    setErr(null);
    try {
      const computedDeadlineAt =
        deadlinePrecision === "datetime" && deadlineTimeLocal
          ? new Date(deadlineTimeLocal).toISOString()
          : null;
      const computedDeadlineDate =
        deadlinePrecision === "date"
          ? deadlineDate || null
          : deadlinePrecision === "datetime" && deadlineTimeLocal
            ? deadlineTimeLocal.slice(0, 10)
            : null;

      const payload = {
        title: title.trim(),
        organization: organization.trim() || null,
        category_id: categoryId || null,
        subcategory: subcategory.trim() || null,
        short_description: shortDescription.trim() || null,
        detailed_description: detailedDescription.trim() || null,
        official_website_url: officialWebsiteUrl.trim() || null,
        application_url: applicationUrl.trim() || null,
        source_url: sourceUrl.trim() || null,
        deadline_precision: deadlinePrecision,
        deadline_date: computedDeadlineDate,
        deadline_at: computedDeadlineAt,
        registration_open_date: registrationOpenDate || null,
        event_start_date: eventStartDate || null,
        event_end_date: eventEndDate || null,
        assessment_date: assessmentDate || null,
        interview_date: interviewDate || null,
        timezone,
        education_requirements: educationReq.trim() || null,
        degree_requirements: degreeReq.trim() || null,
        required_skills: requiredSkillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        preferred_skills: preferredSkillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        eligibility_status: eligibilityStatus,
        additional_eligibility: additionalEligibility.trim() || null,
        stipend_text: stipendText.trim() || null,
        prize_text: prizeText.trim() || null,
        registration_fee_text: feeText.trim() || null,
        is_free: isFree === "free" ? true : isFree === "paid" ? false : null,
        duration_text: durationText.trim() || null,
        participation_mode: participationMode,
        team_size_text: teamSizeText.trim() || null,
        location_text: locationText.trim() || null,
        priority,
        application_status: applicationStatus,
        registration_status: registrationStatus,
        tag_ids: selectedTagIds,
        custom_fields: customValues,
        bookmark,
        pin,
        initial_note: initialNote.trim() || null,
        additional_events: additionalEvents.filter((e) => e.title.trim()),
        allow_duplicate: allowDuplicate,
      };

      const endpoint = isEditing
        ? `/api/v1/opportunities/${initialData!.id}`
        : "/api/v1/opportunities";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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
        throw new Error(json?.error || "Failed to save opportunity.");
      }

      onOpenChange(false);
      onSaved?.(json.data);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isEditing ? "Edit Opportunity" : "Add Opportunity"}
        </DialogTitle>
        <DialogDescription>
          Capture structured details cleanly. Leave unknown fields blank rather
          than guessing deadlines or eligibility.
        </DialogDescription>
      </DialogHeader>

        {err && (
          <div
            role="alert"
            className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
          >
            {err}
          </div>
        )}

        {duplicates.length > 0 && (
          <div className="space-y-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
              Potential Duplicate Found
            </div>
            {duplicates.map((d) => (
              <div
                key={d.opportunity.id}
                className="flex items-center justify-between gap-2 rounded border border-[#FDE68A] bg-white px-2.5 py-2 text-[#0F172A]"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{d.opportunity.title}</div>
                  <div className="text-[11px] text-[#64748B]">
                    {d.opportunity.organization ?? "No org"} ·{" "}
                    {d.matchReason.replace(/_/g, " ")}
                  </div>
                </div>
                <Link
                  href={`/opportunities/${d.opportunity.id}`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex shrink-0 items-center gap-1 font-medium text-[#4F46E5] hover:underline"
                >
                  Open Existing
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDuplicates([])}
              >
                Review Form
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => handleSubmit(true)}
                disabled={saving}
              >
                Keep Both
              </Button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit(false);
          }}
          className="space-y-4"
        >
          <Tabs defaultValue="basic">
            <TabsList className="flex flex-wrap">
              <TabsTrigger value="basic">Basic &amp; Links</TabsTrigger>
              <TabsTrigger value="dates">Important Dates</TabsTrigger>
              <TabsTrigger value="eligibility">Eligibility &amp; Skills</TabsTrigger>
              <TabsTrigger value="participation">Financial &amp; Mode</TabsTrigger>
              <TabsTrigger value="organization">Tags &amp; Custom Fields</TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-3 pt-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="opp-title">Opportunity Title *</Label>
                  <Input
                    id="opp-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Software Engineering Intern — Summer 2027"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-org">Organization</Label>
                  <Input
                    id="opp-org"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="e.g., Atlassian"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-cat">Category</Label>
                  <select
                    id="opp-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A]"
                  >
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
                  <Label htmlFor="opp-subcat">Subcategory (optional)</Label>
                  <Input
                    id="opp-subcat"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                    placeholder="e.g., Backend Engineering"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-app-url">Application URL</Label>
                  <Input
                    id="opp-app-url"
                    type="url"
                    value={applicationUrl}
                    onChange={(e) => setApplicationUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-web-url">Official Website</Label>
                  <Input
                    id="opp-web-url"
                    type="url"
                    value={officialWebsiteUrl}
                    onChange={(e) => setOfficialWebsiteUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-src-url">Original Source URL</Label>
                  <Input
                    id="opp-src-url"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="opp-short">Short Description</Label>
                  <Input
                    id="opp-short"
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="Concise 1-2 line summary"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="opp-detail">Detailed Description</Label>
                  <textarea
                    id="opp-detail"
                    rows={3}
                    value={detailedDescription}
                    onChange={(e) => setDetailedDescription(e.target.value)}
                    placeholder="Role responsibilities, tracks, or application instructions..."
                    className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5]"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="dates" className="space-y-3 pt-2">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                <Label className="block mb-2">Application Deadline Precision</Label>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "unknown", label: "Deadline Unknown" },
                      { id: "date", label: "Date Only (No closing time published)" },
                      { id: "datetime", label: "Exact Date & Time" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDeadlinePrecision(opt.id)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        deadlinePrecision === opt.id
                          ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                          : "border-[#E2E8F0] bg-white text-[#475569]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {deadlinePrecision === "date" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="opp-dl-date">Deadline Date (Date-Only)</Label>
                    <Input
                      id="opp-dl-date"
                      type="date"
                      value={deadlineDate}
                      onChange={(e) => setDeadlineDate(e.target.value)}
                    />
                  </div>
                )}
                {deadlinePrecision === "datetime" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="opp-dl-dt">Exact Deadline Date &amp; Time</Label>
                    <Input
                      id="opp-dl-dt"
                      type="datetime-local"
                      value={deadlineTimeLocal}
                      onChange={(e) => setDeadlineTimeLocal(e.target.value)}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="opp-tz">Timezone</Label>
                  <Input
                    id="opp-tz"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-reg-open">Registration Open Date</Label>
                  <Input
                    id="opp-reg-open"
                    type="date"
                    value={registrationOpenDate}
                    onChange={(e) => setRegistrationOpenDate(e.target.value)}
                  />
                </div>
                {showHackathonFields && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="opp-ev-start">Event Start Date</Label>
                      <Input
                        id="opp-ev-start"
                        type="date"
                        value={eventStartDate}
                        onChange={(e) => setEventStartDate(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="opp-ev-end">Event End Date</Label>
                      <Input
                        id="opp-ev-end"
                        type="date"
                        value={eventEndDate}
                        onChange={(e) => setEventEndDate(e.target.value)}
                      />
                    </div>
                  </>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="opp-oa">Assessment Date</Label>
                  <Input
                    id="opp-oa"
                    type="date"
                    value={assessmentDate}
                    onChange={(e) => setAssessmentDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-int">Interview Date</Label>
                  <Input
                    id="opp-int"
                    type="date"
                    value={interviewDate}
                    onChange={(e) => setInterviewDate(e.target.value)}
                  />
                </div>
              </div>

              {!isEditing && (
                <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                  <div className="flex items-center justify-between">
                    <Label>Additional Related Dates</Label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setAdditionalEvents((p) => [
                          ...p,
                          { title: "", event_date: "", event_kind: "round" },
                        ])
                      }
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Event Date
                    </Button>
                  </div>
                  {additionalEvents.map((ev, idx) => (
                    <div key={idx} className="flex gap-2">
                      <Input
                        placeholder="Event label (e.g., Round 2 Demo)"
                        value={ev.title}
                        onChange={(e) =>
                          setAdditionalEvents((p) =>
                            p.map((x, i) =>
                              i === idx ? { ...x, title: e.target.value } : x
                            )
                          )
                        }
                      />
                      <Input
                        type="date"
                        value={ev.event_date}
                        onChange={(e) =>
                          setAdditionalEvents((p) =>
                            p.map((x, i) =>
                              i === idx
                                ? { ...x, event_date: e.target.value }
                                : x
                            )
                          )
                        }
                        className="w-40"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          setAdditionalEvents((p) =>
                            p.filter((_, i) => i !== idx)
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="eligibility" className="space-y-3 pt-2">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="opp-elig-stat">Eligibility Fit</Label>
                  <select
                    id="opp-elig-stat"
                    value={eligibilityStatus}
                    onChange={(e) =>
                      setEligibilityStatus(e.target.value as EligibilityStatus)
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="unknown">Unknown</option>
                    <option value="eligible">Eligible</option>
                    <option value="potentially_eligible">Potentially Eligible</option>
                    <option value="unclear">Unclear</option>
                    <option value="not_eligible">Not Eligible</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-edu">Education Requirements</Label>
                  <Input
                    id="opp-edu"
                    value={educationReq}
                    onChange={(e) => setEducationReq(e.target.value)}
                    placeholder="e.g., B.Tech / B.E. 2027-2028"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-deg">Degree Requirements</Label>
                  <Input
                    id="opp-deg"
                    value={degreeReq}
                    onChange={(e) => setDegreeReq(e.target.value)}
                    placeholder="CS, IT, or related engineering"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-req-skills">
                    Required Skills (comma-separated)
                  </Label>
                  <Input
                    id="opp-req-skills"
                    value={requiredSkillsText}
                    onChange={(e) => setRequiredSkillsText(e.target.value)}
                    placeholder="TypeScript, React, SQL"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-pref-skills">
                    Preferred Skills (comma-separated)
                  </Label>
                  <Input
                    id="opp-pref-skills"
                    value={preferredSkillsText}
                    onChange={(e) => setPreferredSkillsText(e.target.value)}
                    placeholder="Docker, GraphQL"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="opp-add-elig">Additional Eligibility Conditions</Label>
                  <Input
                    id="opp-add-elig"
                    value={additionalEligibility}
                    onChange={(e) => setAdditionalEligibility(e.target.value)}
                    placeholder="e.g., Must be available for 12-week full-time onsite"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="participation" className="space-y-3 pt-2">
              <div className="grid gap-3 sm:grid-cols-2">
                {showInternshipFields && (
                  <div className="space-y-1.5">
                    <Label htmlFor="opp-stipend">Stipend / Compensation</Label>
                    <Input
                      id="opp-stipend"
                      value={stipendText}
                      onChange={(e) => setStipendText(e.target.value)}
                      placeholder="e.g., 50,000 INR / month"
                    />
                  </div>
                )}
                {showHackathonFields && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="opp-prize">Prize Pool</Label>
                      <Input
                        id="opp-prize"
                        value={prizeText}
                        onChange={(e) => setPrizeText(e.target.value)}
                        placeholder="e.g., 3,00,000 INR"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="opp-team">Team Size</Label>
                      <Input
                        id="opp-team"
                        value={teamSizeText}
                        onChange={(e) => setTeamSizeText(e.target.value)}
                        placeholder="e.g., 2-4 members"
                      />
                    </div>
                  </>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="opp-mode">Participation Mode</Label>
                  <select
                    id="opp-mode"
                    value={participationMode}
                    onChange={(e) =>
                      setParticipationMode(e.target.value as ParticipationMode)
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="unknown">Unknown</option>
                    <option value="online">Online / Remote</option>
                    <option value="offline">Offline / In-Person</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-loc">Location</Label>
                  <Input
                    id="opp-loc"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    placeholder="e.g., Pune, Maharashtra"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-dur">Duration</Label>
                  <Input
                    id="opp-dur"
                    value={durationText}
                    onChange={(e) => setDurationText(e.target.value)}
                    placeholder="e.g., 12 weeks"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-fee-type">Fee Status</Label>
                  <select
                    id="opp-fee-type"
                    value={isFree}
                    onChange={(e) => setIsFree(e.target.value)}
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    <option value="unknown">Unspecified</option>
                    <option value="free">Free</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-fee-txt">Registration Fee Details</Label>
                  <Input
                    id="opp-fee-txt"
                    value={feeText}
                    onChange={(e) => setFeeText(e.target.value)}
                    placeholder="e.g., Free or 500 INR"
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="organization" className="space-y-3 pt-2">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="opp-prio">Priority</Label>
                  <select
                    id="opp-prio"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as OpportunityPriority)
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    {OPPORTUNITY_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-status">Application Status</Label>
                  <select
                    id="opp-status"
                    value={applicationStatus}
                    onChange={(e) =>
                      setApplicationStatus(e.target.value as ApplicationStatus)
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    {OPPORTUNITY_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="opp-reg-status">Registration Status</Label>
                  <select
                    id="opp-reg-status"
                    value={registrationStatus}
                    onChange={(e) =>
                      setRegistrationStatus(e.target.value as RegistrationStatus)
                    }
                    className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-sm"
                  >
                    {REGISTRATION_STATUSES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {tags.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Tags</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((tag) => {
                      const active = selectedTagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() =>
                            setSelectedTagIds((p) =>
                              active
                                ? p.filter((x) => x !== tag.id)
                                : [...p, tag.id]
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                            active
                              ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]"
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: tag.color }}
                          />
                          {tag.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {customFields.length > 0 && (
                <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                  <Label>Custom Fields</Label>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {customFields.map((cf) => {
                      const val = customValues[cf.field_key];
                      if (cf.field_type === "checkbox") {
                        return (
                          <label
                            key={cf.id}
                            className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
                          >
                            <Checkbox
                              checked={Boolean(val)}
                              onCheckedChange={(checked) =>
                                setCustomValues((p) => ({
                                  ...p,
                                  [cf.field_key]: Boolean(checked),
                                }))
                              }
                            />
                            <span>{cf.label}</span>
                          </label>
                        );
                      }
                      if (cf.field_type === "single_select") {
                        return (
                          <div key={cf.id} className="space-y-1">
                            <Label>{cf.label}</Label>
                            <select
                              value={typeof val === "string" ? val : ""}
                              onChange={(e) =>
                                setCustomValues((p) => ({
                                  ...p,
                                  [cf.field_key]: e.target.value,
                                }))
                              }
                              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-sm"
                            >
                              <option value="">Select...</option>
                              {cf.options.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      }
                      return (
                        <div key={cf.id} className="space-y-1">
                          <Label>{cf.label}</Label>
                          <Input
                            type={
                              cf.field_type === "number"
                                ? "number"
                                : cf.field_type === "date"
                                  ? "date"
                                  : cf.field_type === "url"
                                    ? "url"
                                    : "text"
                            }
                            value={
                              val === null || val === undefined ? "" : String(val)
                            }
                            onChange={(e) =>
                              setCustomValues((p) => ({
                                ...p,
                                [cf.field_key]: e.target.value,
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!isEditing && (
                <>
                  <div className="flex flex-wrap gap-4 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs">
                    <label className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={bookmark}
                        onCheckedChange={(v) => setBookmark(Boolean(v))}
                      />
                      <span>Bookmark as Important Opportunity</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={pin}
                        onCheckedChange={(v) => {
                          const b = Boolean(v);
                          setPin(b);
                          if (b) setBookmark(true);
                        }}
                      />
                      <span>Pin at top</span>
                    </label>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="opp-init-note">Personal Note (Private)</Label>
                    <textarea
                      id="opp-init-note"
                      rows={2}
                      value={initialNote}
                      onChange={(e) => setInitialNote(e.target.value)}
                      placeholder="Private preparation or importance notes..."
                      className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}
            </TabsContent>
          </Tabs>

          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-4">
            <Badge variant="default">Verification: User-provided (manual)</Badge>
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
                {isEditing ? "Save Changes" : "Create Opportunity"}
              </Button>
            </div>
          </div>
        </form>
    </>
  );
}
