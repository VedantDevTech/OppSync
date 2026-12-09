"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bookmark,
  ExternalLink,
  MapPin,
  Pin,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  KANBAN_STATUSES,
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
} from "@/lib/constants/opportunities";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import {
  DeadlineBadge,
  OrganizationAvatar,
  PriorityBadge,
  StatusBadge,
  VerificationBadge,
} from "@/components/opportunities/OpportunityBadges";
import type {
  ApplicationStatus,
  OpportunityPriority,
  OpportunityRecord,
} from "@/types/opportunities";

interface SharedViewProps {
  items: OpportunityRecord[];
  userTimezone?: string;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onChangePriority: (id: string, priority: OpportunityPriority) => void;
  onChangeStatus: (id: string, status: ApplicationStatus) => void;
  onToggleBookmark: (opp: OpportunityRecord) => void;
  onTogglePin?: (opp: OpportunityRecord) => void;
}

export function OpportunityCardView({
  items,
  userTimezone = "UTC",
  selectedIds,
  onToggleSelect,
  onChangePriority,
  onChangeStatus,
  onToggleBookmark,
  onTogglePin,
}: SharedViewProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((opp) => {
        const safeUrl = sanitizeExternalUrl(opp.application_url);
        const isBookmarked = Boolean(opp.bookmark);
        const isPinned = Boolean(opp.bookmark?.is_pinned);

        return (
          <div
            key={opp.id}
            className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 transition-colors hover:border-[#CBD5E1]"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Checkbox
                    aria-label={`Select ${opp.title}`}
                    checked={selectedIds.includes(opp.id)}
                    onCheckedChange={() => onToggleSelect(opp.id)}
                  />
                  <OrganizationAvatar
                    name={opp.organization ?? opp.title}
                    logoUrl={opp.organization_logo_url}
                  />
                  <div className="min-w-0">
                    <Link
                      href={`/opportunities/${opp.id}`}
                      className="block truncate text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5] hover:underline"
                    >
                      {opp.title}
                    </Link>
                    <p className="truncate text-xs text-[#64748B]">
                      {opp.organization || "Organization unspecified"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {onTogglePin && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      aria-label={isPinned ? "Unpin" : "Pin"}
                      onClick={() => onTogglePin(opp)}
                    >
                      <Pin
                        className={`h-3.5 w-3.5 ${
                          isPinned
                            ? "fill-[#D97706] text-[#D97706]"
                            : "text-[#94A3B8]"
                        }`}
                      />
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    aria-label={isBookmarked ? "Remove bookmark" : "Bookmark"}
                    onClick={() => onToggleBookmark(opp)}
                  >
                    <Bookmark
                      className={`h-3.5 w-3.5 ${
                        isBookmarked
                          ? "fill-[#4F46E5] text-[#4F46E5]"
                          : "text-[#94A3B8]"
                      }`}
                    />
                  </Button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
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
                <DeadlineBadge
                  deadlineDate={opp.deadline_date}
                  deadlineAt={opp.deadline_at}
                  deadlinePrecision={opp.deadline_precision}
                  userTimezone={userTimezone}
                />
              </div>

              {opp.short_description ? (
                <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
                  {opp.short_description}
                </p>
              ) : (
                <p className="mt-2.5 text-xs italic text-[#94A3B8]">
                  {opp.enrichment_status === "pending_enrichment"
                    ? "Saved URL — run Recheck Source to enrich with Gemini."
                    : "No description provided."}
                </p>
              )}

              {(opp.location_text || opp.participation_mode !== "unknown") && (
                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[#64748B]">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {[
                      opp.location_text,
                      opp.participation_mode !== "unknown"
                        ? opp.participation_mode
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}

              {opp.tags && opp.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {opp.tags.slice(0, 4).map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] border border-[#E2E8F0] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      />
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label={`Priority for ${opp.title}`}
                  value={opp.priority}
                  onChange={(e) =>
                    onChangePriority(opp.id, e.target.value as OpportunityPriority)
                  }
                  className="h-7 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-medium text-[#0F172A] cursor-pointer"
                >
                  {OPPORTUNITY_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Status for ${opp.title}`}
                  value={opp.application_status}
                  onChange={(e) =>
                    onChangeStatus(opp.id, e.target.value as ApplicationStatus)
                  }
                  className="h-7 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] font-medium text-[#0F172A] cursor-pointer"
                >
                  {OPPORTUNITY_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 text-xs">
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#4F46E5] hover:underline"
                  >
                    Apply
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OpportunityListView({
  items,
  userTimezone = "UTC",
  selectedIds,
  onToggleSelect,
  onToggleBookmark,
}: SharedViewProps) {
  return (
    <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] bg-white">
      {items.map((opp) => {
        const safeUrl = sanitizeExternalUrl(opp.application_url);
        return (
          <div
            key={opp.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[#F8FAFC]"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Checkbox
                checked={selectedIds.includes(opp.id)}
                onCheckedChange={() => onToggleSelect(opp.id)}
              />
              <Link
                href={`/opportunities/${opp.id}`}
                className="truncate font-semibold text-[#0F172A] hover:text-[#4F46E5]"
              >
                {opp.title}
              </Link>
              <span className="hidden text-[#64748B] sm:inline">
                · {opp.organization || "No org"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {opp.category && <Badge>{opp.category.name}</Badge>}
              <PriorityBadge priority={opp.priority} />
              <StatusBadge status={opp.application_status} />
              <DeadlineBadge
                deadlineDate={opp.deadline_date}
                deadlineAt={opp.deadline_at}
                deadlinePrecision={opp.deadline_precision}
                userTimezone={userTimezone}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => onToggleBookmark(opp)}
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${
                    opp.bookmark ? "fill-[#4F46E5] text-[#4F46E5]" : "text-[#94A3B8]"
                  }`}
                />
              </Button>
              {safeUrl && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#4F46E5] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OpportunityKanbanView({
  items,
  userTimezone = "UTC",
  onChangeStatus,
}: {
  items: OpportunityRecord[];
  userTimezone?: string;
  onChangeStatus: (id: string, status: ApplicationStatus) => void;
}) {
  const [draggedId, setDraggedId] = React.useState<string | null>(null);

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {KANBAN_STATUSES.map((statusKey) => {
        const meta = OPPORTUNITY_STATUSES.find((s) => s.value === statusKey)!;
        const colItems = items.filter((i) => i.application_status === statusKey);

        return (
          <div
            key={statusKey}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (draggedId) {
                onChangeStatus(draggedId, statusKey);
                setDraggedId(null);
              }
            }}
            className="flex w-72 shrink-0 flex-col rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
          >
            <div className="flex items-center justify-between pb-2.5">
              <span className="text-xs font-semibold text-[#0F172A]">
                {meta.label}
              </span>
              <Badge>{colItems.length}</Badge>
            </div>

            <div className="space-y-2 min-h-[120px]">
              {colItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#E2E8F0] p-4 text-center text-[11px] text-[#94A3B8]">
                  Drop or move items here
                </div>
              ) : (
                colItems.map((opp) => (
                  <div
                    key={opp.id}
                    draggable
                    onDragStart={() => setDraggedId(opp.id)}
                    className="cursor-grab rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-xs active:cursor-grabbing"
                  >
                    <Link
                      href={`/opportunities/${opp.id}`}
                      className="block text-xs font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                    >
                      {opp.title}
                    </Link>
                    <div className="mt-1 text-[11px] text-[#64748B]">
                      {opp.organization || "No org"}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                      <PriorityBadge priority={opp.priority} />
                      <DeadlineBadge
                        deadlineDate={opp.deadline_date}
                        deadlineAt={opp.deadline_at}
                        deadlinePrecision={opp.deadline_precision}
                        userTimezone={userTimezone}
                      />
                    </div>
                    <div className="mt-2.5 border-t border-[#F1F5F9] pt-2">
                      <select
                        aria-label={`Move ${opp.title} to status`}
                        value={opp.application_status}
                        onChange={(e) =>
                          onChangeStatus(
                            opp.id,
                            e.target.value as ApplicationStatus
                          )
                        }
                        className="h-7 w-full rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px] text-[#0F172A]"
                      >
                        {OPPORTUNITY_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            Move to: {s.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OpportunityTimelineView({
  items,
  userTimezone = "UTC",
}: {
  items: OpportunityRecord[];
  userTimezone?: string;
}) {
  const groups = [
    { key: "today", label: "Today" },
    { key: "this_week", label: "This Week" },
    { key: "this_month", label: "This Month" },
    { key: "future", label: "Future Months" },
    { key: "passed", label: "Deadline Passed" },
    { key: "unknown", label: "Deadline Unknown" },
  ] as const;

  const bucketed: Record<(typeof groups)[number]["key"], OpportunityRecord[]> = {
    today: [],
    this_week: [],
    this_month: [],
    future: [],
    passed: [],
    unknown: [],
  };

  for (const opp of items) {
    const a = analyzeDeadline(opp, userTimezone);
    if (a.bucket === "closing_today") bucketed.today.push(opp);
    else if (a.bucket === "closing_tomorrow" || a.bucket === "this_week")
      bucketed.this_week.push(opp);
    else if (a.bucket === "this_month") bucketed.this_month.push(opp);
    else if (a.bucket === "later") bucketed.future.push(opp);
    else if (a.bucket === "passed") bucketed.passed.push(opp);
    else bucketed.unknown.push(opp);
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const list = bucketed[g.key];
        if (list.length === 0) return null;
        return (
          <div
            key={g.key}
            className="rounded-xl border border-[#E2E8F0] bg-white p-4"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
              <h3 className="text-sm font-semibold text-[#0F172A]">{g.label}</h3>
              <Badge>{list.length}</Badge>
            </div>
            <div className="mt-3 space-y-2">
              {list.map((opp) => (
                <div
                  key={opp.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <Link
                      href={`/opportunities/${opp.id}`}
                      className="font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                    >
                      {opp.title}
                    </Link>
                    <div className="text-[11px] text-[#64748B]">
                      {opp.organization || "No org"} · {opp.category?.name ?? "Other"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={opp.application_status} />
                    <DeadlineBadge
                      deadlineDate={opp.deadline_date}
                      deadlineAt={opp.deadline_at}
                      deadlinePrecision={opp.deadline_precision}
                      userTimezone={userTimezone}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
