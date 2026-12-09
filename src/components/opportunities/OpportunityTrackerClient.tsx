"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Archive,
  Bookmark,
  Bot,
  CalendarClock,
  Download,
  Filter,
  Kanban,
  LayoutGrid,
  Link2,
  List,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Table as TableIcon,
  Trash2,
  Upload,
  X,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  OPPORTUNITY_PRIORITIES,
  OPPORTUNITY_STATUSES,
  REGISTRATION_STATUSES,
  VERIFICATION_STATUSES,
} from "@/lib/constants/opportunities";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import { CategoryTagManagerModal } from "@/components/opportunities/CategoryTagManagerModal";
import { ImportOpportunitiesModal } from "@/components/opportunities/ImportExportModals";
import { OpportunityFormModal } from "@/components/opportunities/OpportunityFormModal";
import { OpportunityTable } from "@/components/opportunities/OpportunityTable";
import {
  OpportunityCardView,
  OpportunityKanbanView,
  OpportunityListView,
  OpportunityTimelineView,
} from "@/components/opportunities/OpportunityViews";
import { QuickSaveUrlModal } from "@/components/opportunities/QuickSaveUrlModal";
import type {
  ApplicationStatus,
  CustomFieldDefinition,
  DashboardPreferencesRecord,
  OpportunityCategory,
  OpportunityPriority,
  OpportunityRecord,
  SavedFilterPreset,
  TagRecord,
} from "@/types/opportunities";
import { cn } from "@/lib/utils";

type TrackerTab =
  | "all"
  | "active"
  | "important"
  | "applied"
  | "closing_soon"
  | "completed"
  | "expired"
  | "archived";

type ViewMode = "table" | "card" | "list" | "kanban" | "timeline";

interface OpportunityTrackerClientProps {
  initialItems: OpportunityRecord[];
  initialTotal: number;
  categories: OpportunityCategory[];
  tags: TagRecord[];
  customFields: CustomFieldDefinition[];
  preferences: DashboardPreferencesRecord;
  userTimezone: string;
}

const TABS: Array<{ id: TrackerTab; label: string }> = [
  { id: "all", label: "All Opportunities" },
  { id: "active", label: "Active" },
  { id: "important", label: "Important" },
  { id: "applied", label: "Applied" },
  { id: "closing_soon", label: "Closing Soon" },
  { id: "completed", label: "Completed" },
  { id: "expired", label: "Expired" },
  { id: "archived", label: "Archived" },
];

export function OpportunityTrackerClient({
  initialItems,
  initialTotal,
  categories: initialCategories,
  tags: initialTags,
  customFields: initialCustomFields,
  preferences,
  userTimezone,
}: OpportunityTrackerClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [items, setItems] = React.useState<OpportunityRecord[]>(initialItems);
  const [total, setTotal] = React.useState<number>(initialTotal);
  const [categories, setCategories] =
    React.useState<OpportunityCategory[]>(initialCategories);
  const [tags, setTags] = React.useState<TagRecord[]>(initialTags);
  const [customFields, setCustomFields] =
    React.useState<CustomFieldDefinition[]>(initialCustomFields);

  const [tab, setTab] = React.useState<TrackerTab>(
    (searchParams.get("tab") as TrackerTab) || "all"
  );
  const [viewMode, setViewMode] = React.useState<ViewMode>("table");
  const [searchInput, setSearchInput] = React.useState(
    searchParams.get("q") ?? ""
  );
  const [debouncedQ, setDebouncedQ] = React.useState(
    searchParams.get("q") ?? ""
  );

  // Advanced Filters
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [categoryId, setCategoryId] = React.useState(
    searchParams.get("category") ?? ""
  );
  const [priority, setPriority] = React.useState(
    searchParams.get("priority") ?? ""
  );
  const [statusFilter, setStatusFilter] = React.useState(
    searchParams.get("status") ?? ""
  );
  const [verificationFilter, setVerificationFilter] = React.useState("");
  const [registrationFilter, setRegistrationFilter] = React.useState("");
  const [importSourceFilter, setImportSourceFilter] = React.useState("");
  const [eligibilityFilter, setEligibilityFilter] = React.useState("");
  const [requiresReviewOnly, setRequiresReviewOnly] = React.useState(false);
  const [modeFilter, setModeFilter] = React.useState("");
  const [feeFilter, setFeeFilter] = React.useState<"" | "free" | "paid">("");
  const [tagFilter, setTagFilter] = React.useState("");
  const [orgFilter, setOrgFilter] = React.useState("");
  const [locationFilter, setLocationFilter] = React.useState("");
  const [skillFilter, setSkillFilter] = React.useState("");
  const [deadlineFrom, setDeadlineFrom] = React.useState("");
  const [deadlineTo, setDeadlineTo] = React.useState("");

  const [page, setPage] = React.useState(1);
  const pageSize = preferences.opportunity_table_prefs?.pageSize ?? 20;

  const [loading, setLoading] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [savedPresets, setSavedPresets] = React.useState<SavedFilterPreset[]>(
    preferences.saved_filter_presets ?? []
  );
  const [presetName, setPresetName] = React.useState("");

  // Modals
  const [addModalOpen, setAddModalOpen] = React.useState(false);
  const [quickSaveOpen, setQuickSaveOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [smartImportOpen, setSmartImportOpen] = React.useState(false);
  const [taxonomyOpen, setTaxonomyOpen] = React.useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  // Debounce search query
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQ(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchList = React.useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (debouncedQ) params.set("q", debouncedQ);
    if (tab !== "all") params.set("tab", tab);
    if (categoryId) params.set("categoryId", categoryId);
    if (priority) params.set("priority", priority);
    if (statusFilter) params.set("status", statusFilter);
    if (verificationFilter) params.set("verificationStatus", verificationFilter);
    if (registrationFilter) params.set("registrationStatus", registrationFilter);
    if (importSourceFilter) params.set("importSource", importSourceFilter);
    if (eligibilityFilter) params.set("eligibilityStatus", eligibilityFilter);
    if (requiresReviewOnly) params.set("requiresReview", "true");
    if (modeFilter) params.set("mode", modeFilter);
    if (feeFilter) params.set("feeType", feeFilter);
    if (tagFilter) params.set("tagId", tagFilter);
    if (orgFilter) params.set("organization", orgFilter);
    if (locationFilter) params.set("location", locationFilter);
    if (skillFilter) params.set("skill", skillFilter);
    if (deadlineFrom) params.set("deadlineFrom", deadlineFrom);
    if (deadlineTo) params.set("deadlineTo", deadlineTo);
    params.set("page", String(page));
    params.set("pageSize", String(viewMode === "kanban" ? 100 : pageSize));

    try {
      const res = await fetch(`/api/v1/opportunities?${params.toString()}`);
      const json = (await res.json().catch(() => null)) as {
        data?: { items: OpportunityRecord[]; total: number };
      } | null;
      if (res.ok && json?.data) {
        setItems(json.data.items);
        setTotal(json.data.total);
      }
    } finally {
      setLoading(false);
    }
  }, [
    debouncedQ,
    tab,
    categoryId,
    priority,
    statusFilter,
    verificationFilter,
    registrationFilter,
    importSourceFilter,
    eligibilityFilter,
    requiresReviewOnly,
    modeFilter,
    feeFilter,
    tagFilter,
    orgFilter,
    locationFilter,
    skillFilter,
    deadlineFrom,
    deadlineTo,
    page,
    pageSize,
    viewMode,
  ]);

  const didMount = React.useRef(false);
  React.useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    fetchList();
  }, [fetchList]);

  const refreshTaxonomy = async () => {
    const [cRes, tRes, cfRes] = await Promise.all([
      fetch("/api/v1/categories"),
      fetch("/api/v1/tags"),
      fetch("/api/v1/custom-fields"),
    ]);
    const [cJ, tJ, cfJ] = await Promise.all([
      cRes.json().catch(() => null),
      tRes.json().catch(() => null),
      cfRes.json().catch(() => null),
    ]);
    if (cJ?.data) setCategories(cJ.data);
    if (tJ?.data) setTags(tJ.data);
    if (cfJ?.data) setCustomFields(cfJ.data);
    fetchList();
  };

  const activeFilterCount = [
    categoryId,
    priority,
    statusFilter,
    verificationFilter,
    registrationFilter,
    importSourceFilter,
    eligibilityFilter,
    requiresReviewOnly,
    modeFilter,
    feeFilter,
    tagFilter,
    orgFilter,
    locationFilter,
    skillFilter,
    deadlineFrom,
    deadlineTo,
  ].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearchInput("");
    setDebouncedQ("");
    setCategoryId("");
    setPriority("");
    setStatusFilter("");
    setVerificationFilter("");
    setRegistrationFilter("");
    setImportSourceFilter("");
    setEligibilityFilter("");
    setRequiresReviewOnly(false);
    setModeFilter("");
    setFeeFilter("");
    setTagFilter("");
    setOrgFilter("");
    setLocationFilter("");
    setSkillFilter("");
    setDeadlineFrom("");
    setDeadlineTo("");
    setPage(1);
    router.replace("/opportunities");
  };

  const handleChangePriority = async (id: string, next: OpportunityPriority) => {
    setItems((prev) =>
      prev.map((o) => (o.id === id ? { ...o, priority: next } : o))
    );
    await fetch(`/api/v1/opportunities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority: next }),
    });
  };

  const handleChangeStatus = async (id: string, next: ApplicationStatus) => {
    setItems((prev) =>
      prev.map((o) => (o.id === id ? { ...o, application_status: next } : o))
    );
    await fetch(`/api/v1/opportunities/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ application_status: next }),
    });
  };

  const handleToggleBookmark = async (opp: OpportunityRecord) => {
    const isBookmarked = Boolean(opp.bookmark);
    if (isBookmarked) {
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
    fetchList();
  };

  const handleTogglePin = async (opp: OpportunityRecord) => {
    const nextPin = !Boolean(opp.bookmark?.is_pinned);
    await fetch(`/api/v1/opportunities/${opp.id}/bookmark`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_pinned: nextPin }),
    });
    fetchList();
  };

  const runBulkAction = async (
    action: string,
    extra: Record<string, unknown> = {}
  ) => {
    if (selectedIds.length === 0) return;
    await fetch("/api/v1/opportunities/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: selectedIds, action, ...extra }),
    });
    setSelectedIds([]);
    fetchList();
  };

  const saveCurrentFilterPreset = async () => {
    if (!presetName.trim()) return;
    const nextPreset: SavedFilterPreset = {
      id: Date.now().toString(36),
      name: presetName.trim(),
      filters: {
        categoryId,
        priority,
        statusFilter,
        modeFilter,
        feeFilter,
        tagFilter,
      },
    };
    const nextList = [...savedPresets, nextPreset];
    setSavedPresets(nextList);
    setPresetName("");
    await fetch("/api/v1/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saved_filter_presets: nextList }),
    });
  };

  const exportUrl = (format: "csv" | "json", selectedOnly = false) => {
    const p = new URLSearchParams({ format });
    if (tab !== "all") p.set("tab", tab);
    if (categoryId) p.set("categoryId", categoryId);
    if (priority) p.set("priority", priority);
    if (statusFilter) p.set("status", statusFilter);
    if (selectedOnly && selectedIds.length > 0) {
      p.set("ids", selectedIds.join(","));
    }
    return `/api/v1/opportunities/export?${p.toString()}`;
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Opportunity Tracker
            </h1>
            <Badge variant="brand" className="tabular-nums">
              {total} Records
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Centralized canonical opportunity database across internships,
            hackathons, events, certifications, and scholarships.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setAddModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Opportunity
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setQuickSaveOpen(true)}
          >
            <Link2 className="h-3.5 w-3.5" />
            Quick Save URL
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSmartImportOpen(true)}
          >
            <Bot className="h-3.5 w-3.5 text-[#4F46E5]" />
            Smart Import
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setImportOpen(true)}
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                <Download className="h-3.5 w-3.5" />
                Export
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <a href={exportUrl("csv")}>Export Filtered CSV</a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={exportUrl("json")}>Export Filtered JSON</a>
              </DropdownMenuItem>
              {selectedIds.length > 0 && (
                <DropdownMenuItem asChild>
                  <a href={exportUrl("csv", true)}>
                    Export Selected ({selectedIds.length}) CSV
                  </a>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setTaxonomyOpen(true)}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Categories &amp; Tags
          </Button>
        </div>
      </div>

      {/* Tabs + Search + View Switcher */}
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4">
        <div className="flex flex-wrap items-center gap-1 border-b border-[#E2E8F0] pb-3">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setPage(1);
                setSelectedIds([]);
              }}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                tab === t.id
                  ? "bg-[#4F46E5] text-white"
                  : "text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setCategoryId("");
              setPage(1);
            }}
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer",
              !categoryId
                ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
            )}
          >
            All Categories
          </button>
          {categories
            .filter((c) => !c.is_archived)
            .slice(0, 12)
            .map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategoryId(categoryId === cat.id ? "" : cat.id);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer",
                  categoryId === cat.id
                    ? "border-[#4F46E5] bg-[#EEF2FF] text-[#4F46E5]"
                    : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1]"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </button>
            ))}
        </div>

        {/* Search + Filter Toggle + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 items-center gap-2 min-w-[240px]">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, organization, skills, notes, tags..."
                className="pl-9"
              />
            </div>

            <Button
              type="button"
              size="sm"
              variant={filtersOpen ? "secondary" : "outline"}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              <Filter className="h-3.5 w-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <Badge variant="brand" className="ml-1 px-1.5">
                  {activeFilterCount}
                </Badge>
              )}
            </Button>

            {(activeFilterCount > 0 || searchInput) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={clearAllFilters}
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </Button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {(
              [
                { id: "table", label: "Table", icon: TableIcon },
                { id: "card", label: "Cards", icon: LayoutGrid },
                { id: "list", label: "List", icon: List },
                { id: "kanban", label: "Kanban", icon: Kanban },
                { id: "timeline", label: "Timeline", icon: CalendarClock },
              ] as const
            ).map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer",
                    viewMode === v.id
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Multi-Facet Filter Drawer */}
        {filtersOpen && (
          <div className="space-y-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              <div className="space-y-1">
                <Label>Priority</Label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Priorities</option>
                  {OPPORTUNITY_PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Application Status</Label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Statuses</option>
                  {OPPORTUNITY_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Verification Status</Label>
                <select
                  value={verificationFilter}
                  onChange={(e) => setVerificationFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Verification</option>
                  {VERIFICATION_STATUSES.map((v) => (
                    <option key={v.value} value={v.value}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Registration Status</Label>
                <select
                  value={registrationFilter}
                  onChange={(e) => setRegistrationFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Registration</option>
                  {REGISTRATION_STATUSES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Participation Mode</Label>
                <select
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Modes</option>
                  <option value="online">Online</option>
                  <option value="offline">Offline</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Source Origin</Label>
                <select
                  value={importSourceFilter}
                  onChange={(e) => setImportSourceFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Origins</option>
                  <option value="ai">AI Smart Imported</option>
                  <option value="manual">Manual / CSV / URL</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Eligibility Fit</Label>
                <select
                  value={eligibilityFilter}
                  onChange={(e) => setEligibilityFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Eligibility</option>
                  <option value="eligible">Eligible</option>
                  <option value="potentially_eligible">Potentially Eligible</option>
                  <option value="unclear">Unclear</option>
                  <option value="not_eligible">Not Eligible</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Fee Type</Label>
                <select
                  value={feeFilter}
                  onChange={(e) =>
                    setFeeFilter(e.target.value as "" | "free" | "paid")
                  }
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">Free &amp; Paid</option>
                  <option value="free">Free Only</option>
                  <option value="paid">Paid Only</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label>Tag</Label>
                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="h-8 w-full rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                >
                  <option value="">All Tags</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <Label>Organization</Label>
                <Input
                  value={orgFilter}
                  onChange={(e) => setOrgFilter(e.target.value)}
                  placeholder="Filter org..."
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label>Location</Label>
                <Input
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
                  placeholder="City or state..."
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label>Required Skill</Label>
                <Input
                  value={skillFilter}
                  onChange={(e) => setSkillFilter(e.target.value)}
                  placeholder="Exact skill..."
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label>Deadline From</Label>
                <Input
                  type="date"
                  value={deadlineFrom}
                  onChange={(e) => setDeadlineFrom(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label>Deadline To</Label>
                <Input
                  type="date"
                  value={deadlineTo}
                  onChange={(e) => setDeadlineTo(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            {/* Saved Filter Presets */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-medium text-[#64748B]">Presets:</span>
                {savedPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      const f = p.filters;
                      if (typeof f.categoryId === "string")
                        setCategoryId(f.categoryId);
                      if (typeof f.priority === "string") setPriority(f.priority);
                      if (typeof f.statusFilter === "string")
                        setStatusFilter(f.statusFilter);
                      if (typeof f.modeFilter === "string")
                        setModeFilter(f.modeFilter);
                    }}
                    className="rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-xs text-[#0F172A] hover:border-[#4F46E5] cursor-pointer"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="h-8 w-36 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={saveCurrentFilterPreset}
                >
                  Save Preset
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bulk Operations Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#C7D2FE] bg-[#EEF2FF] px-4 py-2.5 text-xs">
          <span className="font-semibold text-[#312E81]">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk change priority"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  runBulkAction("change_priority", { priority: e.target.value });
                  e.target.value = "";
                }
              }}
              className="h-8 rounded border border-[#C7D2FE] bg-white px-2 text-xs"
            >
              <option value="">Set Priority...</option>
              {OPPORTUNITY_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Bulk change status"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  runBulkAction("change_status", {
                    application_status: e.target.value,
                  });
                  e.target.value = "";
                }
              }}
              className="h-8 rounded border border-[#C7D2FE] bg-white px-2 text-xs"
            >
              <option value="">Set Status...</option>
              {OPPORTUNITY_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>

            <Button
              size="sm"
              variant="outline"
              onClick={() => runBulkAction("bookmark")}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Bookmark
            </Button>

            {tab === "archived" ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => runBulkAction("restore")}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => runBulkAction("archive")}
              >
                <Archive className="h-3.5 w-3.5" />
                Archive
              </Button>
            )}

            <Button
              size="sm"
              variant="destructive"
              onClick={() => setDeleteConfirmOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </div>
      )}

      {/* Main Content View */}
      {loading ? (
        <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-[#F1F5F9]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-[#0F172A]">
            No opportunities match your view yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#64748B]">
            Add an opportunity manually, quick-save a URL, or import a CSV/JSON
            batch to begin tracking deadlines and applications.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button size="sm" onClick={() => setAddModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Opportunity
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setQuickSaveOpen(true)}
            >
              <Link2 className="h-3.5 w-3.5" />
              Quick Save URL
            </Button>
            {activeFilterCount > 0 && (
              <Button size="sm" variant="ghost" onClick={clearAllFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        </div>
      ) : (
        <>
          {viewMode === "table" && (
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
              onChangePriority={handleChangePriority}
              onChangeStatus={handleChangeStatus}
              onToggleBookmark={handleToggleBookmark}
              onTogglePin={handleTogglePin}
              hiddenColumns={
                preferences.opportunity_table_prefs?.hiddenColumns ?? []
              }
              onHiddenColumnsChange={(cols) => {
                fetch("/api/v1/dashboard", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    opportunity_table_prefs: {
                      ...preferences.opportunity_table_prefs,
                      hiddenColumns: cols,
                    },
                  }),
                });
              }}
            />
          )}

          {viewMode === "card" && (
            <OpportunityCardView
              items={items}
              userTimezone={userTimezone}
              selectedIds={selectedIds}
              onToggleSelect={(id) =>
                setSelectedIds((p) =>
                  p.includes(id) ? p.filter((x) => x !== id) : [...p, id]
                )
              }
              onChangePriority={handleChangePriority}
              onChangeStatus={handleChangeStatus}
              onToggleBookmark={handleToggleBookmark}
              onTogglePin={handleTogglePin}
            />
          )}

          {viewMode === "list" && (
            <OpportunityListView
              items={items}
              userTimezone={userTimezone}
              selectedIds={selectedIds}
              onToggleSelect={(id) =>
                setSelectedIds((p) =>
                  p.includes(id) ? p.filter((x) => x !== id) : [...p, id]
                )
              }
              onChangePriority={handleChangePriority}
              onChangeStatus={handleChangeStatus}
              onToggleBookmark={handleToggleBookmark}
            />
          )}

          {viewMode === "kanban" && (
            <OpportunityKanbanView
              items={items}
              userTimezone={userTimezone}
              onChangeStatus={handleChangeStatus}
            />
          )}

          {viewMode === "timeline" && (
            <OpportunityTimelineView
              items={items}
              userTimezone={userTimezone}
            />
          )}

          {/* Pagination */}
          {viewMode !== "kanban" && total > pageSize && (
            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs text-[#64748B]">
              <span>
                Page {page} of {totalPages} ({total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modals */}
      <OpportunityFormModal
        open={addModalOpen}
        onOpenChange={setAddModalOpen}
        categories={categories}
        tags={tags}
        customFields={customFields}
        onSaved={() => fetchList()}
      />

      <QuickSaveUrlModal
        open={quickSaveOpen}
        onOpenChange={setQuickSaveOpen}
        categories={categories}
        onSaved={() => fetchList()}
      />

      <ImportOpportunitiesModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={() => fetchList()}
      />

      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        categories={categories}
        onSaved={() => fetchList()}
      />

      <CategoryTagManagerModal
        open={taxonomyOpen}
        onOpenChange={setTaxonomyOpen}
        categories={categories}
        tags={tags}
        customFields={customFields}
        onRefresh={refreshTaxonomy}
      />

      <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Selected Opportunities?</DialogTitle>
            <DialogDescription>
              This permanently deletes {selectedIds.length} selected opportunity
              record(s) and their private attachments. Consider archiving
              instead if you want to preserve historical application logs.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                setDeleteConfirmOpen(false);
                await runBulkAction("delete");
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
