"use client";

import * as React from "react";
import Link from "next/link";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookmarkMinus,
  Edit3,
  ExternalLink,
  LayoutGrid,
  Link2,
  List,
  Pin,
  PinOff,
  Plus,
  Sparkles,
  Table as TableIcon,
} from "lucide-react";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  IMPORTANCE_REASON_SUGGESTIONS,
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
} from "@/lib/constants/opportunities";
import { analyzeDeadline, type DeadlineBucket } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import {
  DeadlineBadge,
  OrganizationAvatar,
  VerificationBadge,
} from "@/components/opportunities/OpportunityBadges";
import { OpportunityFormModal } from "@/components/opportunities/OpportunityFormModal";
import { OpportunityTable } from "@/components/opportunities/OpportunityTable";
import { OpportunityListView } from "@/components/opportunities/OpportunityViews";
import { QuickSaveUrlModal } from "@/components/opportunities/QuickSaveUrlModal";
import type {
  ApplicationStatus,
  CustomFieldDefinition,
  OpportunityCategory,
  OpportunityPriority,
  OpportunityRecord,
  TagRecord,
} from "@/types/opportunities";
import { cn } from "@/lib/utils";

interface ImportantOpportunitiesClientProps {
  initialItems: OpportunityRecord[];
  initialView: "card" | "table" | "list";
  categories: OpportunityCategory[];
  tags: TagRecord[];
  customFields: CustomFieldDefinition[];
  userTimezone: string;
}

type GroupMode = "none" | "priority" | "deadline";

const DEADLINE_GROUP_ORDER: Array<{ key: DeadlineBucket; label: string }> = [
  { key: "closing_today", label: "Closing Today" },
  { key: "closing_tomorrow", label: "Closing Tomorrow" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "later", label: "Later" },
  { key: "unknown", label: "Deadline Unknown" },
  { key: "passed", label: "Deadline Passed" },
];

export function ImportantOpportunitiesClient({
  initialItems,
  initialView,
  categories,
  tags,
  customFields,
  userTimezone,
}: ImportantOpportunitiesClientProps) {
  const [items, setItems] = React.useState<OpportunityRecord[]>(initialItems);
  const [view, setView] = React.useState<"card" | "table" | "list">(initialView);
  const [groupMode, setGroupMode] = React.useState<GroupMode>("none");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [addOpen, setAddOpen] = React.useState(false);
  const [quickSaveOpen, setQuickSaveOpen] = React.useState(false);
  const [smartImportOpen, setSmartImportOpen] = React.useState(false);
  const [editingOpp, setEditingOpp] = React.useState<OpportunityRecord | null>(
    null
  );
  const [reasonDrafts, setReasonDrafts] = React.useState<Record<string, string>>(
    {}
  );

  const reload = React.useCallback(async () => {
    const res = await fetch("/api/v1/opportunities?tab=important&pageSize=100");
    const json = (await res.json().catch(() => null)) as {
      data?: { items: OpportunityRecord[] };
    } | null;
    if (res.ok && json?.data) {
      setItems(json.data.items);
    }
  }, []);

  const switchView = async (next: "card" | "table" | "list") => {
    setView(next);
    await fetch("/api/v1/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ important_view_pref: next }),
    });
  };

  const changePriority = async (id: string, priority: OpportunityPriority) => {
    setItems((p) => p.map((o) => (o.id === id ? { ...o, priority } : o)));
    await fetch(`/api/v1/opportunities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority }),
    });
  };

  const changeStatus = async (id: string, application_status: ApplicationStatus) => {
    setItems((p) =>
      p.map((o) => (o.id === id ? { ...o, application_status } : o))
    );
    await fetch(`/api/v1/opportunities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ application_status }),
    });
  };

  const togglePin = async (opp: OpportunityRecord) => {
    await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_pinned: !opp.bookmark?.is_pinned }),
    });
    reload();
  };

  const removeBookmark = async (opp: OpportunityRecord) => {
    await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
      method: "DELETE",
    });
    setItems((p) => p.filter((o) => o.id !== opp.id));
  };

  const archiveOpp = async (id: string) => {
    await fetch(`/api/v1/opportunities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _action: "archive" }),
    });
    setItems((p) => p.filter((o) => o.id !== id));
  };

  const saveReason = async (oppId: string, reason: string) => {
    await fetch(`/api/v1/opportunities/${oppId}/bookmark`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ importance_reason: reason.trim() || null }),
    });
    reload();
  };

  const pinned = React.useMemo(
    () =>
      items
        .filter((i) => i.bookmark?.is_pinned)
        .sort(
          (a, b) =>
            (a.bookmark?.pin_order ?? 0) - (b.bookmark?.pin_order ?? 0)
        ),
    [items]
  );

  const regular = React.useMemo(
    () => items.filter((i) => !i.bookmark?.is_pinned),
    [items]
  );

  const movePinned = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= pinned.length) return;
    const copy = [...pinned];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved!);
    await fetch("/api/v1/bookmarks/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderedOpportunityIds: copy.map((c) => c.id),
      }),
    });
    reload();
  };

  // Summary Metrics
  const stats = React.useMemo(() => {
    const now = new Date();
    const sevenDaysAgo = now.getTime() - 7 * 86_400_000;
    let critical = 0;
    let high = 0;
    let closingSoon = 0;
    let pendingApps = 0;
    let recentBookmarks = 0;

    for (const o of items) {
      if (o.priority === "critical") critical++;
      if (o.priority === "high") high++;
      const dl = analyzeDeadline(o, userTimezone, now);
      if (!dl.isPassed && dl.daysRemaining !== null && dl.daysRemaining <= 7) {
        closingSoon++;
      }
      if (["discovered", "saved", "interested", "preparing"].includes(o.application_status)) {
        pendingApps++;
      }
      if (
        o.bookmark?.created_at &&
        new Date(o.bookmark.created_at).getTime() >= sevenDaysAgo
      ) {
        recentBookmarks++;
      }
    }
    return {
      total: items.length,
      critical,
      high,
      closingSoon,
      pendingApps,
      recentBookmarks,
    };
  }, [items, userTimezone]);

  const renderImportantCard = (opp: OpportunityRecord, pinnedIdx?: number) => {
    const safeUrl = sanitizeExternalUrl(opp.application_url);
    const reasonValue =
      reasonDrafts[opp.id] ?? opp.bookmark?.importance_reason ?? "";

    return (
      <div
        key={opp.id}
        className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <OrganizationAvatar
                name={opp.organization ?? opp.title}
                logoUrl={opp.organization_logo_url}
              />
              <div className="min-w-0">
                <Link
                  href={`/opportunities/${opp.id}`}
                  className="block truncate text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                >
                  {opp.title}
                </Link>
                <div className="truncate text-xs text-[#64748B]">
                  {opp.organization || "No organization"} ·{" "}
                  {opp.category?.name ?? "Other"}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-0.5 shrink-0">
              {pinnedIdx !== undefined && (
                <>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    disabled={pinnedIdx === 0}
                    onClick={() => movePinned(pinnedIdx, -1)}
                    aria-label="Move pinned up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7"
                    disabled={pinnedIdx === pinned.length - 1}
                    onClick={() => movePinned(pinnedIdx, 1)}
                    aria-label="Move pinned down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </>
              )}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => togglePin(opp)}
                aria-label={opp.bookmark?.is_pinned ? "Unpin" : "Pin"}
              >
                {opp.bookmark?.is_pinned ? (
                  <PinOff className="h-3.5 w-3.5 text-[#D97706]" />
                ) : (
                  <Pin className="h-3.5 w-3.5 text-[#64748B]" />
                )}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => setEditingOpp(opp)}
                aria-label="Edit"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#64748B]" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => removeBookmark(opp)}
                aria-label="Remove bookmark"
              >
                <BookmarkMinus className="h-3.5 w-3.5 text-[#64748B]" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => archiveOpp(opp.id)}
                aria-label="Archive"
              >
                <Archive className="h-3.5 w-3.5 text-[#64748B]" />
              </Button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <DeadlineBadge
              deadlineDate={opp.deadline_date}
              deadlineAt={opp.deadline_at}
              deadlinePrecision={opp.deadline_precision}
              userTimezone={userTimezone}
            />
            <VerificationBadge status={opp.verification_status} />
          </div>

          {opp.short_description && (
            <p className="mt-2 line-clamp-2 text-xs text-[#475569]">
              {opp.short_description}
            </p>
          )}

          {/* Private Importance Reason */}
          <div className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-xs">
            <div className="flex flex-wrap gap-1 mb-1.5">
              {IMPORTANCE_REASON_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setReasonDrafts((p) => ({ ...p, [opp.id]: s }));
                    saveReason(opp.id, s);
                  }}
                  className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 text-[10px] text-[#475569] hover:border-[#4F46E5] cursor-pointer"
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              <Input
                value={reasonValue}
                onChange={(e) =>
                  setReasonDrafts((p) => ({ ...p, [opp.id]: e.target.value }))
                }
                placeholder="Private note: why is this important?"
                className="h-7 text-xs bg-white"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px]"
                onClick={() => saveReason(opp.id, reasonValue)}
              >
                Save
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-xs">
          <div className="flex gap-1.5">
            <select
              value={opp.priority}
              onChange={(e) =>
                changePriority(opp.id, e.target.value as OpportunityPriority)
              }
              className="h-7 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px]"
            >
              {OPPORTUNITY_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <select
              value={opp.application_status}
              onChange={(e) =>
                changeStatus(opp.id, e.target.value as ApplicationStatus)
              }
              className="h-7 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2 text-[11px]"
            >
              {OPPORTUNITY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/opportunities/${opp.id}`}
              className="font-medium text-[#4F46E5] hover:underline"
            >
              Details
            </Link>
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
              >
                Official Link
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Quick Save */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
            Important Opportunities
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            High-priority bookmarked and pinned opportunities referencing your
            canonical Opportunity Tracker records.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setSmartImportOpen(true)}>
            <Sparkles className="h-3.5 w-3.5" />
            Smart Import with Gemini
          </Button>
          <Button size="sm" variant="outline" onClick={() => setQuickSaveOpen(true)}>
            <Link2 className="h-3.5 w-3.5" />
            Quick Save &amp; Bookmark
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Important
          </Button>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Important", value: stats.total },
          { label: "Critical", value: stats.critical },
          { label: "High Priority", value: stats.high },
          { label: "Closing Soon (7d)", value: stats.closingSoon },
          { label: "Pending Apply", value: stats.pendingApps },
          { label: "Recently Bookmarked", value: stats.recentBookmarks },
        ].map((s) => (
          <div
            key={s.label}
            className="rounded-lg border border-[#E2E8F0] bg-white p-3.5"
          >
            <div className="text-[11px] font-medium text-[#64748B]">
              {s.label}
            </div>
            <div className="mt-1 text-xl font-semibold tabular-nums text-[#0F172A]">
              {s.value}
            </div>
          </div>
        ))}
      </div>

      {/* Controls: View Switcher + Grouping */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-[#64748B]">Group by:</span>
          {(
            [
              { id: "none", label: "Pinned + Bookmarked" },
              { id: "priority", label: "Priority" },
              { id: "deadline", label: "Deadline" },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupMode(g.id)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium cursor-pointer",
                groupMode === g.id
                  ? "bg-[#EEF2FF] text-[#4F46E5]"
                  : "text-[#64748B] hover:bg-[#F8FAFC]"
              )}
            >
              {g.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          {(
            [
              { id: "card", label: "Cards", icon: LayoutGrid },
              { id: "table", label: "Table", icon: TableIcon },
              { id: "list", label: "Compact", icon: List },
            ] as const
          ).map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => switchView(v.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer",
                  view === v.id
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B]"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {v.label}
              </button>
            );
          })}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-[#0F172A]">
            No bookmarked important opportunities yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#64748B]">
            Bookmark opportunities from the Opportunity Tracker or quick-save an
            important URL directly into this workspace.
          </p>
        </div>
      ) : view === "table" ? (
        <OpportunityTable
          items={items}
          userTimezone={userTimezone}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((p) =>
              p.includes(id) ? p.filter((x) => x !== id) : [...p, id]
            )
          }
          onToggleSelectAll={(checked) =>
            setSelectedIds(checked ? items.map((i) => i.id) : [])
          }
          onChangePriority={changePriority}
          onChangeStatus={changeStatus}
          onToggleBookmark={(o) => removeBookmark(o)}
          onTogglePin={togglePin}
        />
      ) : view === "list" ? (
        <OpportunityListView
          items={items}
          userTimezone={userTimezone}
          selectedIds={selectedIds}
          onToggleSelect={(id) =>
            setSelectedIds((p) =>
              p.includes(id) ? p.filter((x) => x !== id) : [...p, id]
            )
          }
          onChangePriority={changePriority}
          onChangeStatus={changeStatus}
          onToggleBookmark={(o) => removeBookmark(o)}
        />
      ) : groupMode === "priority" ? (
        <div className="space-y-6">
          {OPPORTUNITY_PRIORITIES.map((p) => {
            const list = items.filter((o) => o.priority === p.value);
            if (list.length === 0) return null;
            return (
              <section key={p.value} className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    {p.label} Priority
                  </h2>
                  <Badge variant={p.tone}>{list.length}</Badge>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list.map((o) => renderImportantCard(o))}
                </div>
              </section>
            );
          })}
        </div>
      ) : groupMode === "deadline" ? (
        <div className="space-y-6">
          {DEADLINE_GROUP_ORDER.map((g) => {
            const list = items.filter(
              (o) => analyzeDeadline(o, userTimezone).bucket === g.key
            );
            if (list.length === 0) return null;
            return (
              <section key={g.key} className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    {g.label}
                  </h2>
                  <Badge>{list.length}</Badge>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {list.map((o) => renderImportantCard(o))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          {pinned.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Pin className="h-4 w-4 text-[#D97706]" />
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Pinned Opportunities
                </h2>
                <Badge variant="warning">{pinned.length}</Badge>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {pinned.map((o, idx) => renderImportantCard(o, idx))}
              </div>
            </section>
          )}

          {regular.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Bookmarked Opportunities ({regular.length})
              </h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {regular.map((o) => renderImportantCard(o))}
              </div>
            </section>
          )}
        </div>
      )}

      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        categories={categories}
        defaultSaveImportant
        onSaved={() => reload()}
      />

      <QuickSaveUrlModal
        open={quickSaveOpen}
        onOpenChange={setQuickSaveOpen}
        categories={categories}
        defaultBookmark
        onSaved={() => reload()}
      />

      <OpportunityFormModal
        open={addOpen || Boolean(editingOpp)}
        onOpenChange={(v) => {
          if (!v) {
            setAddOpen(false);
            setEditingOpp(null);
          }
        }}
        categories={categories}
        tags={tags}
        customFields={customFields}
        initialData={editingOpp}
        defaultBookmark
        onSaved={() => reload()}
      />
    </div>
  );
}
