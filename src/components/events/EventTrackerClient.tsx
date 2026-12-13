"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  Filter,
  Globe,
  GraduationCap,
  History,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import { SocialDiscoveryWorkspace } from "@/components/social/SocialDiscoveryWorkspace";
import { AddEventSourceModal } from "@/components/events/AddEventSourceModal";
import { AddFlagshipEventModal } from "@/components/events/AddFlagshipEventModal";
import { CreateEventAgentModal } from "@/components/events/CreateEventAgentModal";
import { EventResultDrawer } from "@/components/events/EventResultDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  EVENT_ATTENDANCE_STAGES,
  EVENT_SECTIONS,
  EVENT_TOPICS,
} from "@/lib/constants/events";
import { EDITION_STATUS_LABELS } from "@/lib/constants/hackathons";
import { cn } from "@/lib/utils";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import type { getEventWorkspaceBundle } from "@/services/events/event-workspace.service";
import type { EventApprovalStatus, EventAttendanceStatus } from "@/types/events";
import type {
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  PublicationGate,
} from "@/types/internships";

export type EventBundle = Awaited<ReturnType<typeof getEventWorkspaceBundle>>;

const SECTION_ALIASES: Record<string, (typeof EVENT_SECTIONS)[number]["id"]> = {
  overview: "overview",
  discover: "discover",
  sources: "sources",
  "event-sources": "sources",
  nearby: "nearby",
  "nearby-events": "nearby",
  corporate: "corporate",
  flagship: "corporate",
  "flagship-events": "corporate",
  community: "community",
  "developer-communities": "community",
  university: "university",
  "university-events": "university",
  workshops: "workshops",
  organizers: "organizers",
  "followed-organizers": "organizers",
  "social-discovery": "social-discovery",
  "event-social": "social-discovery",
  "my-events": "my-events",
  "event-calendar": "event-calendar",
  history: "history",
  "discovery-history": "history",
};

function normalizeSection(
  raw: string | null | undefined
): (typeof EVENT_SECTIONS)[number]["id"] {
  if (!raw) return "overview";
  return SECTION_ALIASES[raw] ?? "overview";
}

function gateBadge(
  gate: PublicationGate | string
): "success" | "info" | "warning" | "error" | "secondary" {
  switch (gate) {
    case "verified_open":
      return "success";
    case "upcoming":
    case "approval_required":
    case "waitlist":
      return "info";
    case "review_queue":
      return "warning";
    case "suspicious":
    case "cancelled":
      return "error";
    default:
      return "secondary";
  }
}

export function EventTrackerClient({
  initialBundle,
  initialSection,
}: {
  initialBundle: EventBundle;
  initialSection: string | null;
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState<EventBundle>(initialBundle);
  const [activeSection, setActiveSection] = useState<(typeof EVENT_SECTIONS)[number]["id"]>(
    () => normalizeSection(initialSection)
  );
  const [viewMode, setViewMode] = useState<"cards" | "table" | "list">("cards");
  const [myEventsView, setMyEventsView] = useState<"table" | "kanban" | "timeline" | "list">(
    "table"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [gateFilter, setGateFilter] = useState<string>("all");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [freeFilter, setFreeFilter] = useState(false);
  const [customFocus, setCustomFocus] = useState("");
  const [focusCategory, setFocusCategory] = useState<
    "all" | "nearby" | "corporate" | "community" | "university" | "workshops"
  >("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Modals / Drawers
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceDefaults, setSourceDefaults] = useState<{ url?: string; org?: string }>({});
  const [seriesModalOpen, setSeriesModalOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<DiscoveryResultRecord | null>(null);

  // Location & Discovery Profile Preferences
  const [currentCity, setCurrentCity] = useState(bundle.preferences.current_city ?? "");
  const [preferredCities, setPreferredCities] = useState(
    bundle.preferences.preferred_cities.join(", ")
  );
  const [regionalCities, setRegionalCities] = useState(
    bundle.preferences.regional_cities.join(", ")
  );
  const [nationalCities, setNationalCities] = useState(
    bundle.preferences.national_cities.join(", ")
  );
  const [maxDistance, setMaxDistance] = useState(
    String(bundle.preferences.max_travel_distance_km)
  );
  const [allowOnline, setAllowOnline] = useState(bundle.preferences.allow_online);
  const [allowOffline, setAllowOffline] = useState(bundle.preferences.allow_offline);
  const [allowHybrid, setAllowHybrid] = useState(bundle.preferences.allow_hybrid);
  const [freeOnly, setFreeOnly] = useState(bundle.preferences.free_only);
  const [weekendOnly, setWeekendOnly] = useState(bundle.preferences.weekend_only);
  const [preferredTopics, setPreferredTopics] = useState<string[]>(
    bundle.preferences.preferred_topics
  );

  // Follow Organizer Form
  const [orgName, setOrgName] = useState("");
  const [orgCity, setOrgCity] = useState("");
  const [orgWeb, setOrgWeb] = useState("");

  // Attendance / Registration / Sessions / Journals
  const [activePartId, setActivePartId] = useState<string>(
    bundle.participations[0]?.id ?? ""
  );
  const [regRef, setRegRef] = useState("");
  const [ticketLabel, setTicketLabel] = useState("");
  const [sessionTitle, setSessionTitle] = useState("");
  const [sessionSpeaker, setSessionSpeaker] = useState("");
  const [journalNotes, setJournalNotes] = useState("");

  async function refreshBundle() {
    try {
      const res = await fetch("/api/v1/events", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: EventBundle };
      if (json.data) {
        setBundle(json.data);
        if (!activePartId && json.data.participations[0]) {
          setActivePartId(json.data.participations[0].id);
        }
      }
    } catch {
      // Preserve UI snapshot
    }
  }

  function changeSection(id: (typeof EVENT_SECTIONS)[number]["id"]) {
    setActiveSection(id);
    router.replace(`/events?section=${id}`, { scroll: false });
  }

  async function runDiscovery(
    categoryOverride?: "all" | "nearby" | "corporate" | "community" | "university" | "workshops",
    agentId?: string
  ) {
    setBusyKey(agentId ? `ag_run_${agentId}` : "discover");
    setBanner(null);
    try {
      const res = await fetch("/api/v1/events/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: agentId ?? null,
          customFocus: customFocus.trim() || undefined,
          focusCategory: categoryOverride ?? focusCategory,
        }),
        signal: AbortSignal.timeout(95_000),
      });
      const rawText = await res.text();
      let json: {
        data?: { candidatesEvaluated?: number; verifiedOpenAdded?: number; reviewQueueAdded?: number; limitationNote?: string | null };
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        // Non-JSON error body
      }
      if (!res.ok) {
        setBanner({
          tone: "error",
          text: json.error ?? `Event discovery failed (HTTP ${res.status}). Check provider status in API Control Center.`,
        });
        return;
      }
      await refreshBundle();
      const note = json.data?.limitationNote ? ` (${json.data.limitationNote})` : "";
      setBanner({
        tone: "success",
        text: `Event discovery evaluated ${json.data?.candidatesEvaluated ?? 0} candidates (${json.data?.verifiedOpenAdded ?? 0} verified open, ${json.data?.reviewQueueAdded ?? 0} in Review Queue).${note}`,
      });
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
      setBanner({
        tone: "error",
        text: isTimeout
          ? "Event discovery timed out before completion. Try again or scan an individual source."
          : "Network error during event discovery. Please confirm the OppSync server is running.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function generateReport() {
    setBusyKey("report");
    try {
      const res = await fetch("/api/v1/events", { method: "POST" });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Generated Daily Event Intelligence Report." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSourceAction(
    src: DiscoverySourceRecord,
    action: "scan_now" | "test_scan" | "repair" | "rollback" | "pause" | "resume" | "delete"
  ) {
    setBusyKey(`src_${action}_${src.id}`);
    try {
      const res =
        action === "delete"
          ? await fetch(`/api/v1/events/sources/${src.id}`, { method: "DELETE" })
          : await fetch(`/api/v1/events/sources/${src.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action,
                rollbackVersion:
                  action === "rollback" ? Math.max(1, src.active_version - 1) : undefined,
              }),
            });
      if (res.ok) {
        await refreshBundle();
        setBanner({
          tone: "info",
          text:
            action === "delete"
              ? `Removed event source "${src.organization_name}". Saved events and attendance records remain intact.`
              : `Updated ${src.organization_name} (${action.replace(/_/g, " ")}).`,
        });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("save_prefs");
    try {
      const split = (v: string) =>
        v
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
      const res = await fetch("/api/v1/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentCity: currentCity.trim() || null,
          preferredCities: split(preferredCities),
          regionalCities: split(regionalCities),
          nationalCities: split(nationalCities),
          maxTravelDistanceKm: Number(maxDistance) || 120,
          allowOnline,
          allowOffline,
          allowHybrid,
          freeOnly,
          weekendOnly,
          preferredTopics,
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Saved Location & Event Discovery preferences." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFollowOrganizer(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("follow_org");
    try {
      const res = await fetch("/api/v1/events/organizers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: orgName.trim(),
          entityKind: "community",
          groupName: "Developer Communities",
          officialWebsite: orgWeb.trim() || null,
          preferredLocations: orgCity.trim() ? [orgCity.trim()] : [],
        }),
      });
      if (res.ok) {
        setOrgName("");
        setOrgCity("");
        setOrgWeb("");
        await refreshBundle();
        setBanner({ tone: "success", text: "Added community/organizer to watchlist." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFollowSuggestedSeries(
    item: (typeof bundle.suggestedFlagshipEvents)[number]
  ) {
    setBusyKey(`series_${item.name}`);
    try {
      const res = await fetch("/api/v1/events/series", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seriesName: item.name,
          organizerName: item.organizer,
          officialWebsite: item.officialWebsite,
          typicalAnnouncementPeriod: item.typicalPeriod,
          initialEditionYear: 2027,
          initialEditionStatus: "awaiting_announcement",
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: `Followed flagship event series "${item.name}".` });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuickResultAction(
    resultId: string,
    action: "save" | "save_important" | "track_application" | "dismiss"
  ) {
    setBusyKey(`ev_${action}_${resultId}`);
    try {
      const res = await fetch(`/api/v1/events/results/${resultId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Updated event record cleanly." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleParticipationAction(payload: Record<string, unknown>) {
    if (!activePartId) return;
    setBusyKey(`ep_${String(payload.action)}`);
    try {
      const res = await fetch(`/api/v1/events/participations/${activePartId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Updated event workspace." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.results.filter((r) => {
      if (gateFilter === "all") {
        if (r.publication_gate === "closed" || r.eligibility_status === "not_eligible") return false;
      } else if (r.publication_gate !== gateFilter) {
        return false;
      }
      if (modeFilter !== "all" && r.work_mode !== modeFilter) return false;
      if (freeFilter && r.is_paid !== false) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.company_name.toLowerCase().includes(q) ||
        (r.location_text ?? "").toLowerCase().includes(q) ||
        (r.short_summary ?? "").toLowerCase().includes(q)
      );
    });
  }, [bundle.results, searchQuery, gateFilter, modeFilter, freeFilter]);

  const verifiedResults = useMemo(
    () =>
      filteredResults.filter(
        (r) =>
          r.publication_gate === "verified_open" ||
          r.publication_gate === "upcoming" ||
          (r.publication_gate as string) === "approval_required" ||
          (r.publication_gate as string) === "waitlist"
      ),
    [filteredResults]
  );

  const reviewQueueResults = useMemo(
    () =>
      filteredResults.filter(
        (r) =>
          r.publication_gate === "review_queue" ||
          r.publication_gate === "suspicious" ||
          r.publication_gate === "closed"
      ),
    [filteredResults]
  );

  const corporateResults = useMemo(
    () =>
      bundle.results.filter(
        (r) =>
          (r.extracted_details as { focusCategory?: string })?.focusCategory === "corporate" ||
          /\b(google|microsoft|aws|amazon|nvidia|salesforce|oracle|ibm|adobe|intel|cisco|sap|github)\b/i.test(
            `${r.company_name} ${r.title}`
          )
      ),
    [bundle.results]
  );

  const communityResults = useMemo(
    () =>
      bundle.results.filter(
        (r) =>
          (r.extracted_details as { focusCategory?: string })?.focusCategory === "community" ||
          /\b(gdg|devfest|user group|cloud club|cncf|meetup|python|react|open source)\b/i.test(
            `${r.company_name} ${r.title}`
          )
      ),
    [bundle.results]
  );

  const universityResults = useMemo(
    () =>
      bundle.results.filter(
        (r) =>
          (r.extracted_details as { focusCategory?: string })?.focusCategory === "university" ||
          /\b(iit|nit|iiit|iisc|bits|university|college)\b/i.test(
            `${r.company_name} ${r.title} ${r.canonical_url}`
          )
      ),
    [bundle.results]
  );

  const workshopResults = useMemo(
    () =>
      bundle.results.filter((r) =>
        /\b(workshop|webinar|bootcamp|hands-on|lab|seminar|training)\b/i.test(
          `${r.title} ${r.role_category ?? ""}`
        )
      ),
    [bundle.results]
  );

  const nearbyResults = useMemo(() => {
    const localSet = [
      bundle.preferences.current_city,
      ...bundle.preferences.preferred_cities,
      ...bundle.preferences.regional_cities,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase());
    return bundle.results.filter((r) => {
      if (r.work_mode !== "offline" && r.work_mode !== "hybrid") return false;
      if (localSet.length === 0) return true;
      const loc = (r.location_text ?? "").toLowerCase();
      return localSet.some((c) => loc.includes(c));
    });
  }, [bundle.results, bundle.preferences]);

  const activeParticipation = useMemo(
    () =>
      bundle.participations.find((p) => p.id === activePartId) ??
      bundle.participations[0] ??
      null,
    [bundle.participations, activePartId]
  );

  const followedSeriesSet = useMemo(
    () => new Set(bundle.flagshipSeries.map((s) => s.competition_name.toLowerCase())),
    [bundle.flagshipSeries]
  );

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
              <Sparkles className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Event Tracker
            </h1>
            <Badge variant="brand">Phase 8 Active</Badge>
          </div>
          <p className="text-xs text-[#64748B]">
            Technology conference, developer community, workshop, webinar, and location-based
            event intelligence with agenda planning and attendance tracking.
          </p>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5]" />
            Automatic recurring monitoring requires an active cloud scheduler trigger; manual
            scans, Test Scan, series checks, and AI Discovery execute live on demand.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setSourceDefaults({});
              setSourceModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Event Source
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSeriesModalOpen(true)}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Follow Flagship Event
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAgentModalOpen(true)}>
            <Bot className="mr-1.5 h-3.5 w-3.5" />
            Create AI Search Agent
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSmartImportOpen(true)}>
            Import Event URL
          </Button>
          <Button
            size="sm"
            onClick={() => void runDiscovery()}
            disabled={busyKey === "discover"}
          >
            {busyKey === "discover" ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="mr-1.5 h-3.5 w-3.5" />
            )}
            Discover Events Now
          </Button>
        </div>
      </div>

      {banner ? (
        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs",
            banner.tone === "success" && "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
            banner.tone === "error" && "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
            banner.tone === "info" && "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
          )}
        >
          <span className="flex items-center gap-2">
            {banner.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            {banner.text}
          </span>
          <button
            type="button"
            className="text-[11px] font-medium underline"
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Verified Open", value: bundle.metrics.verifiedOpen },
          { label: "Nearby Offline", value: bundle.metrics.nearbyCount },
          { label: "Free Events", value: bundle.metrics.freeCount },
          { label: "Corporate / Comm", value: `${bundle.metrics.corporateCount} / ${bundle.metrics.communityCount}` },
          { label: "Active Sources", value: bundle.metrics.activeSources },
          { label: "Registered Events", value: bundle.metrics.registeredCount },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-[#E2E8F0] bg-white shadow-none">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">{kpi.label}</p>
              <p className="mt-1 text-xl font-semibold text-[#0F172A]">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-2">
        {EVENT_SECTIONS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => changeSection(tab.id)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              activeSection === tab.id
                ? "bg-[#4F46E5] text-white"
                : "bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SECTION: OVERVIEW */}
      {activeSection === "overview" ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tech events, organizers, communities, or cities..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#64748B]" />
                  <select
                    aria-label="Filter publication gate"
                    value={gateFilter}
                    onChange={(e) => setGateFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                  >
                    <option value="all">All Gates</option>
                    <option value="verified_open">Verified Open</option>
                    <option value="approval_required">Approval Required</option>
                    <option value="waitlist">Waitlist</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="review_queue">Needs Review</option>
                    <option value="closed">Closed</option>
                  </select>
                  <select
                    aria-label="Filter format"
                    value={modeFilter}
                    onChange={(e) => setModeFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                  >
                    <option value="all">All Formats</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                  <label className="flex items-center gap-1 text-xs text-[#475569]">
                    <Checkbox
                      checked={freeFilter}
                      onCheckedChange={(v) => setFreeFilter(Boolean(v))}
                    />
                    Free Only
                  </label>
                </div>
                <div className="flex items-center rounded-md border border-[#E2E8F0] p-0.5">
                  {(
                    [
                      { id: "cards", icon: LayoutGrid },
                      { id: "table", icon: Table2 },
                      { id: "list", icon: List },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-label={`${m.id} view`}
                        onClick={() => setViewMode(m.id)}
                        className={cn(
                          "rounded px-2 py-1 text-xs",
                          viewMode === m.id ? "bg-[#EEF2FF] text-[#4F46E5]" : "text-[#64748B]"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {filteredResults.length === 0 ? (
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="flex flex-col items-center space-y-2 py-12 text-center">
                  <Sparkles className="h-8 w-8 text-[#94A3B8]" />
                  <p className="text-sm font-medium text-[#0F172A]">
                    No events discovered yet
                  </p>
                  <p className="max-w-md text-xs text-[#64748B]">
                    Add Meetup, Luma, Eventbrite, GDG, AWS, or university event URLs or run
                    Discover Events Now.
                  </p>
                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSourceDefaults({});
                        setSourceModalOpen(true);
                      }}
                    >
                      Add Event Source
                    </Button>
                    <Button size="sm" onClick={() => void runDiscovery()}>
                      Discover Events Now
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : viewMode === "table" ? (
              <Card className="overflow-x-auto border-[#E2E8F0] bg-white shadow-none">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Event &amp; Organizer</th>
                      <th className="px-3 py-2.5 font-medium">Format / City</th>
                      <th className="px-3 py-2.5 font-medium">Date</th>
                      <th className="px-3 py-2.5 font-medium">Fee</th>
                      <th className="px-3 py-2.5 font-medium">Gate</th>
                      <th className="px-3 py-2.5 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredResults.map((ev) => (
                      <tr key={ev.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedResult(ev)}
                            className="font-medium text-[#0F172A] hover:underline"
                          >
                            {ev.title}
                          </button>
                          <div className="text-[11px] text-[#64748B]">{ev.company_name}</div>
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {ev.location_text ?? ev.work_mode}
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {ev.deadline_date ?? "Not stated"}
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {ev.is_paid === false ? "Free" : ev.stipend_text ?? "Unknown"}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={gateBadge(ev.publication_gate)}>
                            {ev.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => void handleQuickResultAction(ev.id, "track_application")}
                          >
                            Track
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : (
              <div className={cn("grid gap-3", viewMode === "cards" ? "md:grid-cols-2" : "")}>
                {filteredResults.map((ev) => {
                  const safeUrl = sanitizeExternalUrl(ev.application_url ?? ev.canonical_url);
                  return (
                    <Card key={ev.id} className="border-[#E2E8F0] bg-white shadow-none">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => setSelectedResult(ev)}
                              className="text-left text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                            >
                              {ev.title}
                            </button>
                            <p className="text-xs text-[#475569]">
                              {ev.company_name} · {ev.location_text ?? ev.work_mode}
                            </p>
                          </div>
                          <Badge variant={gateBadge(ev.publication_gate)}>
                            {ev.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </div>

                        {ev.short_summary ? (
                          <p className="line-clamp-2 text-xs text-[#64748B]">{ev.short_summary}</p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge variant="outline">
                            {ev.eligibility_status.replace(/_/g, " ")}
                          </Badge>
                          {ev.relevance_score !== null ? (
                            <Badge variant="brand">Fit {ev.relevance_score}/100</Badge>
                          ) : null}
                          <Badge variant="secondary">
                            {ev.is_paid === false
                              ? "Free"
                              : ev.stipend_text ?? "Fee unknown"}
                          </Badge>
                          <span className="text-[#64748B]">
                            Date/Deadline: {ev.deadline_date ?? "Unknown"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => void handleQuickResultAction(ev.id, "track_application")}
                            >
                              Track Attendance
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setSelectedResult(ev)}
                            >
                              Details
                            </Button>
                          </div>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2563EB] hover:underline"
                            >
                              Official Link
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <FileSpreadsheet className="h-4 w-4 text-[#4F46E5]" />
                    Daily Event Intelligence Report
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => void generateReport()}
                    disabled={busyKey === "report"}
                  >
                    <RefreshCw className="mr-1 h-3 w-3" />
                    Refresh
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {bundle.latestReport ? (
                  <>
                    <p className="text-[#334155]">{bundle.latestReport.report_payload.summary}</p>
                    <div className="grid grid-cols-2 gap-2 rounded bg-[#F8FAFC] p-2.5 text-[11px]">
                      <div>New: {bundle.latestReport.new_count}</div>
                      <div>Verified Open: {bundle.latestReport.verified_open_count}</div>
                      <div>Eligible: {bundle.latestReport.eligible_count}</div>
                      <div>Sources Scanned: {bundle.latestReport.sources_scanned}</div>
                    </div>
                  </>
                ) : (
                  <p className="text-[#64748B]">
                    Click Refresh to generate a live Event Intelligence briefing from stored
                    sources and attendance records.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <MapPin className="h-4 w-4 text-[#2563EB]" />
                  Location Priority Tiers
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs text-[#475569]">
                <p>
                  <strong>Priority 1 (Local):</strong>{" "}
                  {bundle.preferences.preferred_cities.join(", ") ||
                    bundle.preferences.current_city ||
                    "Not configured"}
                </p>
                <p>
                  <strong>Priority 2 (Regional):</strong>{" "}
                  {bundle.preferences.regional_cities.join(", ") || "All"}
                </p>
                <p>
                  <strong>Priority 3 (National):</strong>{" "}
                  {bundle.preferences.national_cities.join(", ") || "Flagship cities"}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 h-7 text-[11px]"
                  onClick={() => changeSection("nearby")}
                >
                  Edit Location Priorities
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION: DISCOVER EVENTS + AI SEARCH AGENTS */}
      {activeSection === "discover" ? (
        <div className="space-y-5">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Autonomous Search-Grounded Event Discovery</CardTitle>
              <CardDescription className="text-xs">
                Searches beyond manually saved URLs for verified conferences, developer meetups,
                workshops, webinars, and student technology events.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <select
                value={focusCategory}
                onChange={(e) =>
                  setFocusCategory(
                    e.target.value as
                      | "all"
                      | "nearby"
                      | "corporate"
                      | "community"
                      | "university"
                      | "workshops"
                  )
                }
                className="h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs"
              >
                <option value="all">All Event Categories</option>
                <option value="nearby">Nearby Offline Meetups &amp; Conferences</option>
                <option value="corporate">Corporate Flagships (Google, MS, AWS, NVIDIA)</option>
                <option value="community">Developer Communities (GDG, AWS UG, CNCF)</option>
                <option value="university">IIT, NIT &amp; University Events</option>
                <option value="workshops">Free Workshops &amp; Webinars</option>
              </select>
              <Input
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="Optional search focus (e.g., Power BI, SQL, and Cloud AI workshops)"
                className="min-w-[240px] flex-1 text-xs"
              />
              <Button size="sm" onClick={() => void runDiscovery()} disabled={busyKey === "discover"}>
                Run Discovery Now
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Event AI Search Agents ({bundle.agents.length})
              </h3>
              <Button size="sm" variant="outline" onClick={() => setAgentModalOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Create Event Search Agent
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {bundle.agents.map((ag) => (
                <Card key={ag.id} className="border-[#E2E8F0] bg-white shadow-none">
                  <CardContent className="space-y-2 p-4 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A]">{ag.name}</span>
                      <Badge variant={ag.status === "active" ? "success" : "secondary"}>
                        {ag.status}
                      </Badge>
                    </div>
                    <p className="rounded bg-[#F8FAFC] p-2 text-[11px] text-[#334155]">
                      {ag.natural_language_prompt}
                    </p>
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => void runDiscovery(undefined, ag.id)}
                      >
                        Run Now
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px]"
                        onClick={() =>
                          void fetch(`/api/v1/events/agents/${ag.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "duplicate" }),
                          }).then(() => refreshBundle())
                        }
                      >
                        <Copy className="mr-1 h-3 w-3" />
                        Duplicate
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-[#DC2626]"
                        onClick={() =>
                          void fetch(`/api/v1/events/agents/${ag.id}`, {
                            method: "DELETE",
                          }).then(() => refreshBundle())
                        }
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
                  Verified Open &amp; Approval Events ({verifiedResults.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {verifiedResults.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded border border-[#E2E8F0] p-2.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedResult(r)}
                        className="font-medium text-[#0F172A] hover:underline"
                      >
                        {r.title}
                      </button>
                      <p className="text-[11px] text-[#64748B]">
                        {r.company_name} · {r.publication_gate.replace(/_/g, " ")}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" className="h-7" onClick={() => setSelectedResult(r)}>
                      Inspect
                    </Button>
                  </div>
                ))}
                {verifiedResults.length === 0 ? (
                  <p className="text-[#64748B]">No verified events discovered in this filter yet.</p>
                ) : null}
              </CardContent>
            </Card>

            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <ShieldAlert className="h-4 w-4 text-[#D97706]" />
                  Needs Review / Quarantined ({reviewQueueResults.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {reviewQueueResults.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded border border-[#FDE68A] bg-[#FFFBEB] p-2.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedResult(r)}
                        className="font-medium text-[#0F172A] hover:underline"
                      >
                        {r.title}
                      </button>
                      <p className="text-[11px] text-[#92400E]">
                        {r.company_name} · {r.publication_gate.replace(/_/g, " ")}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-[11px]"
                      onClick={() => void handleQuickResultAction(r.id, "dismiss")}
                    >
                      Dismiss
                    </Button>
                  </div>
                ))}
                {reviewQueueResults.length === 0 ? (
                  <p className="text-[#64748B]">No unverified items quarantined.</p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION: MY EVENT SOURCES */}
      {activeSection === "sources" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Dynamic Event Source Manager
              </h2>
              <p className="text-xs text-[#64748B]">
                Reuses Phase 6/7 source configuration, versioning, health monitoring, and adapters
                extended for Meetup, Luma, Eventbrite, Townscript, GDG, AWS Events, Microsoft
                Reactor, and `.ics` calendars.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setSourceDefaults({});
                setSourceModalOpen(true);
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add Event Website
            </Button>
          </div>

          <Card className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none">
            <CardContent className="flex flex-wrap items-center gap-2 p-3 text-xs">
              <span className="font-medium text-[#475569]">Suggested Event Platforms:</span>
              {bundle.suggestedPlatforms.map((plat) => (
                <Button
                  key={plat.name}
                  size="sm"
                  variant="outline"
                  className="h-7 bg-white px-2.5 text-[11px]"
                  onClick={() => {
                    setSourceDefaults({ url: plat.url, org: plat.name });
                    setSourceModalOpen(true);
                  }}
                >
                  + {plat.name}
                </Button>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-3">
            {bundle.sources.map((src) => (
              <Card key={src.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="flex flex-wrap items-start justify-between gap-3 p-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-[#4F46E5]" />
                      <span className="text-sm font-semibold text-[#0F172A]">
                        {src.organization_name}
                      </span>
                      <Badge variant="outline">{src.adapter_name}</Badge>
                      <Badge variant={src.status === "healthy" ? "success" : "warning"}>
                        {src.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                    <p className="text-[#2563EB]">{src.canonical_url}</p>
                    <p className="text-[11px] text-[#64748B]">
                      Method: {src.retrieval_method} · Frequency: {src.scan_frequency} ·
                      Discoveries: {src.total_discoveries} ({src.new_discoveries} new)
                    </p>
                    {src.last_error ? (
                      <p className="rounded bg-[#FFFBEB] px-2 py-1 text-[11px] text-[#92400E]">
                        {src.last_error}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void handleSourceAction(src, "scan_now")}
                    >
                      <RefreshCw className="mr-1 h-3 w-3" />
                      Scan Now
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void handleSourceAction(src, "test_scan")}
                    >
                      Test Scan
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void handleSourceAction(src, "repair")}
                    >
                      <Wrench className="mr-1 h-3 w-3" />
                      Repair
                    </Button>
                    {src.active_version > 1 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => void handleSourceAction(src, "rollback")}
                      >
                        <RotateCcw className="mr-1 h-3 w-3" />
                        Rollback
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px]"
                      onClick={() =>
                        void handleSourceAction(src, src.status === "paused" ? "resume" : "pause")
                      }
                    >
                      {src.status === "paused" ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-[#DC2626]"
                      onClick={() => void handleSourceAction(src, "delete")}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {bundle.sources.length === 0 ? (
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="py-10 text-center text-xs text-[#64748B]">
                  No dynamic event websites configured yet. Click any suggested platform above or
                  Add Event Website.
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* SECTION: NEARBY EVENTS & LOCATION INTELLIGENCE */}
      {activeSection === "nearby" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm">Configurable Location &amp; Format Profile</CardTitle>
              <CardDescription className="text-xs">
                Uses Priority 1 (Local), Priority 2 (Regional), and Priority 3 (National) groups
                entered by you — never fabricates GPS coordinates or travel times.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePreferences} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="ev-city">Current City</Label>
                    <Input
                      id="ev-city"
                      value={currentCity}
                      onChange={(e) => setCurrentCity(e.target.value)}
                      placeholder="e.g., Pune"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-dist">Max Travel Distance (km)</Label>
                    <Input
                      id="ev-dist"
                      type="number"
                      min={5}
                      value={maxDistance}
                      onChange={(e) => setMaxDistance(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ev-p1">Priority 1 — Local Cities</Label>
                  <Input
                    id="ev-p1"
                    value={preferredCities}
                    onChange={(e) => setPreferredCities(e.target.value)}
                    placeholder="e.g., Pune, Hadapsar, Hinjawadi, Pimpri-Chinchwad"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="ev-p2">Priority 2 — Regional Cities</Label>
                    <Input
                      id="ev-p2"
                      value={regionalCities}
                      onChange={(e) => setRegionalCities(e.target.value)}
                      placeholder="e.g., Mumbai, Navi Mumbai"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ev-p3">Priority 3 — National Hubs</Label>
                    <Input
                      id="ev-p3"
                      value={nationalCities}
                      onChange={(e) => setNationalCities(e.target.value)}
                      placeholder="e.g., Bengaluru, Hyderabad, Delhi NCR"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={allowOnline} onCheckedChange={(v) => setAllowOnline(Boolean(v))} />
                    Online
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={allowOffline} onCheckedChange={(v) => setAllowOffline(Boolean(v))} />
                    Offline
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={allowHybrid} onCheckedChange={(v) => setAllowHybrid(Boolean(v))} />
                    Hybrid
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={freeOnly} onCheckedChange={(v) => setFreeOnly(Boolean(v))} />
                    Free only
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={weekendOnly} onCheckedChange={(v) => setWeekendOnly(Boolean(v))} />
                    Weekend availability
                  </label>
                </div>
                <div className="space-y-1">
                  <Label>Technical Event Interests</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {EVENT_TOPICS.slice(0, 12).map((t) => {
                      const active = preferredTopics.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            setPreferredTopics((prev) =>
                              prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]
                            )
                          }
                          className={cn(
                            "rounded border px-2 py-1 text-[11px]",
                            active
                              ? "border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#4F46E5]"
                              : "border-[#E2E8F0] bg-white text-[#475569]"
                          )}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Button type="submit" size="sm" disabled={busyKey === "save_prefs"}>
                  Save Location &amp; Interest Preferences
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Nearby &amp; Offline Events ({nearbyResults.length})</CardTitle>
                <CardDescription className="text-xs">
                  Displays verified venues and organizer cities cleanly.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => void runDiscovery("nearby")}>
                Discover Nearby Events
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {nearbyResults.map((r) => (
                <div key={r.id} className="rounded border border-[#E2E8F0] p-3">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(r)}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    {r.title}
                  </button>
                  <p className="text-[11px] text-[#64748B]">
                    {r.company_name} · Venue/City: {r.location_text ?? "City TBD"} ·{" "}
                    {r.is_paid === false ? "Free" : r.stipend_text ?? "Fee TBD"}
                  </p>
                </div>
              ))}
              {nearbyResults.length === 0 ? (
                <p className="text-[#64748B]">
                  No nearby offline events found yet for your configured Priority 1–2 cities.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: CORPORATE & FLAGSHIP EVENTS */}
      {activeSection === "corporate" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Corporate Conferences &amp; Flagship Event Watchlist
              </h2>
              <p className="text-xs text-[#64748B]">
                Tracks recurring series (Google I/O, AWS re:Invent, Microsoft Build, NVIDIA GTC,
                GDG DevFest, AWS Community Day) across independent annual editions.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setSeriesModalOpen(true)}>
                + Follow Flagship Series
              </Button>
              <Button size="sm" onClick={() => void runDiscovery("corporate")}>
                <Building2 className="mr-1.5 h-3.5 w-3.5" />
                Discover Corporate Events
              </Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {bundle.flagshipSeries.map((s) => (
              <Card key={s.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{s.competition_name}</p>
                      <p className="text-[11px] text-[#64748B]">{s.organizer_name}</p>
                    </div>
                    <Badge variant={s.monitoring_enabled ? "success" : "secondary"}>
                      {s.monitoring_enabled ? "Monitoring" : "Paused"}
                    </Badge>
                  </div>
                  {(s.editions ?? []).map((ed) => (
                    <div
                      key={ed.id}
                      className="flex items-center justify-between rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5"
                    >
                      <span>{ed.edition_identifier}</span>
                      <Badge variant="outline">{EDITION_STATUS_LABELS[ed.edition_status]}</Badge>
                    </div>
                  ))}
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() =>
                        void fetch(`/api/v1/events/series/${s.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "check_now" }),
                        }).then(() => refreshBundle())
                      }
                    >
                      Check New Edition
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-[#DC2626]"
                      onClick={() =>
                        void fetch(`/api/v1/events/series/${s.id}`, {
                          method: "DELETE",
                        }).then(() => refreshBundle())
                      }
                    >
                      Unfollow
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Suggested Flagship Event Series</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {bundle.suggestedFlagshipEvents.map((item) => {
                const followed = followedSeriesSet.has(item.name.toLowerCase());
                return (
                  <div key={item.name} className="flex flex-col justify-between rounded border border-[#E2E8F0] p-3">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{item.name}</p>
                      <p className="text-[11px] text-[#64748B]">{item.organizer}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={followed ? "secondary" : "outline"}
                      disabled={followed}
                      className="mt-2 h-7 text-[11px]"
                      onClick={() => void handleFollowSuggestedSeries(item)}
                    >
                      {followed ? "Followed" : "+ Follow Series"}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {corporateResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="p-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(r)}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    {r.title}
                  </button>
                  <p className="text-[#64748B]">{r.company_name}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* SECTION: DEVELOPER COMMUNITIES / UNIVERSITY / WORKSHOPS / ORGANIZERS / SOCIAL */}
      {activeSection === "community" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Developer Community Events
              </h2>
              <p className="text-xs text-[#64748B]">
                GDG, AWS User Groups, Cloud Clubs, CNCF/Kubernetes, Python, React, and open-source
                communities — preserving community-organized vs. company-sponsored distinction.
              </p>
            </div>
            <Button size="sm" onClick={() => void runDiscovery("community")}>
              <Users className="mr-1.5 h-3.5 w-3.5" />
              Discover Community Events
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {communityResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="p-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(r)}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    {r.title}
                  </button>
                  <p className="text-[#64748B]">{r.company_name}</p>
                </CardContent>
              </Card>
            ))}
            {communityResults.length === 0 ? (
              <Card className="border-[#E2E8F0] bg-white shadow-none md:col-span-2">
                <CardContent className="py-8 text-center text-xs text-[#64748B]">
                  No community events loaded yet. Click Discover Community Events or follow local
                  chapters in Followed Organizers.
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {activeSection === "university" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                IIT, NIT &amp; University Technology Events
              </h2>
              <p className="text-xs text-[#64748B]">
                Verifies external student access cleanly instead of assuming every campus seminar is
                public.
              </p>
            </div>
            <Button size="sm" onClick={() => void runDiscovery("university")}>
              <GraduationCap className="mr-1.5 h-3.5 w-3.5" />
              Discover University Events
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {universityResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="p-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(r)}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    {r.title}
                  </button>
                  <p className="text-[#64748B]">{r.company_name}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {activeSection === "workshops" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Workshops &amp; Webinars</h2>
              <p className="text-xs text-[#64748B]">
                Hands-on labs, certification prep webinars, and free developer training sessions.
              </p>
            </div>
            <Button size="sm" onClick={() => void runDiscovery("workshops")}>
              Discover Workshops &amp; Webinars
            </Button>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {workshopResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="p-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedResult(r)}
                    className="font-semibold text-[#0F172A] hover:underline"
                  >
                    {r.title}
                  </button>
                  <p className="text-[#64748B]">
                    {r.company_name} · {r.is_paid === false ? "Free" : r.stipend_text ?? "Check site"}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {activeSection === "organizers" ? (
        <div className="space-y-4">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm">Follow Developer Community or Organizer</CardTitle>
              <CardDescription className="text-xs">
                Reuses shared `followed_organizations` watchlist across companies, communities, and
                universities.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleFollowOrganizer} className="grid gap-2.5 sm:grid-cols-4 text-xs">
                <Input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Community name (e.g., GDG Pune)"
                />
                <Input
                  value={orgCity}
                  onChange={(e) => setOrgCity(e.target.value)}
                  placeholder="City (e.g., Pune)"
                />
                <Input
                  type="url"
                  value={orgWeb}
                  onChange={(e) => setOrgWeb(e.target.value)}
                  placeholder="Official event URL"
                />
                <Button type="submit" size="sm" disabled={busyKey === "follow_org"}>
                  + Follow Organizer
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {bundle.organizers.map((o) => (
              <Card key={o.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="flex items-center justify-between p-3.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#0F172A]">{o.organization_name}</p>
                    <p className="text-[11px] text-[#64748B]">{o.group_name}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-[#DC2626]"
                    onClick={() =>
                      void fetch(`/api/v1/events/organizers?id=${encodeURIComponent(o.id)}`, {
                        method: "DELETE",
                      }).then(() => refreshBundle())
                    }
                  >
                    Remove
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {activeSection === "social-discovery" ? (
        <SocialDiscoveryWorkspace
          domainFilter="event"
          onSaved={() => router.refresh()}
        />
      ) : null}

      {/* SECTION: MY EVENTS ATTENDANCE TRACKER */}
      {activeSection === "my-events" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                My Events Attendance, Approval &amp; Learning Workspace ({bundle.participations.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Tracks registration, organizer approval status, private ticket notes, agenda
                sessions, and learning journals separately from official event status.
              </p>
            </div>
            <div className="flex gap-1">
              {(["table", "kanban", "timeline", "list"] as const).map((m) => (
                <Button
                  key={m}
                  size="sm"
                  variant={myEventsView === m ? "default" : "outline"}
                  onClick={() => setMyEventsView(m)}
                  className="capitalize"
                >
                  {m}
                </Button>
              ))}
            </div>
          </div>

          {myEventsView === "kanban" ? (
            <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-6">
              {EVENT_ATTENDANCE_STAGES.slice(0, 12).map((st) => {
                const items = bundle.participations.filter(
                  (p) => p.attendance_status === st.id
                );
                return (
                  <Card key={st.id} className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none">
                    <CardHeader className="p-2.5 pb-1">
                      <CardTitle className="flex items-center justify-between text-[11px]">
                        <span>{st.label}</span>
                        <Badge variant="secondary">{items.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-1.5 p-2">
                      {items.map((p) => (
                        <div key={p.id} className="rounded border border-[#E2E8F0] bg-white p-2 text-[11px]">
                          {p.opportunity?.title ?? "Event"}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-x-auto border-[#E2E8F0] bg-white shadow-none">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Event</th>
                    <th className="px-3 py-2.5 font-medium">Approval Status</th>
                    <th className="px-3 py-2.5 font-medium">Attendance Stage</th>
                    <th className="px-3 py-2.5 font-medium">Record</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {bundle.participations.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => setActivePartId(p.id)}
                          className="font-medium text-[#0F172A] hover:underline"
                        >
                          {p.opportunity?.title ?? "Event"}
                        </button>
                        <p className="text-[11px] text-[#64748B]">
                          {p.opportunity?.organization ?? ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Approval for ${p.opportunity?.title ?? p.id}`}
                          value={p.approval_status}
                          onChange={(e) =>
                            void fetch(`/api/v1/events/participations/${p.id}`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "update_registration",
                                approvalStatus: e.target.value as EventApprovalStatus,
                              }),
                            }).then(() => refreshBundle())
                          }
                          className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        >
                          <option value="not_required">Not Required</option>
                          <option value="submitted">Registration Submitted</option>
                          <option value="approval_pending">Approval Pending</option>
                          <option value="approved">Approved</option>
                          <option value="waitlisted">Waitlisted</option>
                          <option value="rejected">Rejected</option>
                          <option value="invitation_received">Invitation Received</option>
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Attendance for ${p.opportunity?.title ?? p.id}`}
                          value={p.attendance_status}
                          onChange={(e) =>
                            void fetch(`/api/v1/events/participations/${p.id}`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "update_status",
                                attendanceStatus: e.target.value as EventAttendanceStatus,
                              }),
                            }).then(() => refreshBundle())
                          }
                          className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        >
                          {EVENT_ATTENDANCE_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/opportunities/${p.opportunity_id}`}
                          className="text-[#2563EB] hover:underline"
                        >
                          Open Opportunity
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {bundle.participations.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-3 py-8 text-center text-[#64748B]">
                        No tracked events yet. Click Track Attendance on any discovered event.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </Card>
          )}

          {activeParticipation ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader>
                  <CardTitle className="text-sm">
                    Agenda Sessions &amp; AI Planner — {activeParticipation.opportunity?.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={sessionTitle}
                      onChange={(e) => setSessionTitle(e.target.value)}
                      placeholder="Session title"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={sessionSpeaker}
                      onChange={(e) => setSessionSpeaker(e.target.value)}
                      placeholder="Speaker (if announced)"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={!sessionTitle.trim()}
                      onClick={() => {
                        void handleParticipationAction({
                          action: "add_session",
                          sessionTitle: sessionTitle.trim(),
                          speakerName: sessionSpeaker.trim() || null,
                        });
                        setSessionTitle("");
                        setSessionSpeaker("");
                      }}
                    >
                      Add Session
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleParticipationAction({ action: "plan_agenda" })}
                    >
                      AI Recommend Sessions
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void handleParticipationAction({ action: "sync_sessions_calendar" })
                      }
                    >
                      Sync Selected to Calendar
                    </Button>
                  </div>
                  <div className="space-y-1.5">
                    {(activeParticipation.sessions ?? []).map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded border border-[#E2E8F0] px-2.5 py-2"
                      >
                        <div>
                          <p className="font-medium text-[#0F172A]">{s.title}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {s.speaker_name ?? "Speaker TBD"} {s.ai_reason ? `· ${s.ai_reason}` : ""}
                          </p>
                        </div>
                        <Badge variant={s.is_selected ? "success" : "secondary"}>
                          {s.is_selected ? "Selected" : "Optional"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <BookOpen className="h-4 w-4 text-[#4F46E5]" />
                    Private Registration &amp; Learning Journal
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      value={regRef}
                      onChange={(e) => setRegRef(e.target.value)}
                      placeholder="Private confirmation / reg ID"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={ticketLabel}
                      onChange={(e) => setTicketLabel(e.target.value)}
                      placeholder="Ticket pass / check-in note"
                      className="h-8 text-xs"
                    />
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void handleParticipationAction({
                        action: "update_registration",
                        registrationRef: regRef.trim() || null,
                        ticketLabel: ticketLabel.trim() || null,
                      })
                    }
                  >
                    Save Private Registration Details
                  </Button>

                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <textarea
                      rows={3}
                      value={journalNotes}
                      onChange={(e) => setJournalNotes(e.target.value)}
                      placeholder="Record topics learned, key concepts, and follow-up project ideas..."
                      className="w-full rounded-md border border-[#E2E8F0] p-2 text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={journalNotes.trim().length < 3}
                      onClick={() => {
                        void handleParticipationAction({
                          action: "add_journal",
                          technicalNotes: journalNotes.trim(),
                        });
                        setJournalNotes("");
                      }}
                    >
                      Save Learning Journal Entry
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* SECTION: EVENT CALENDAR LINK */}
      {activeSection === "event-calendar" ? (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-[#4F46E5]" />
              Unified Event Calendar Integration
            </CardTitle>
            <CardDescription className="text-xs">
              Approved event deadlines, start dates, and selected conference sessions synchronize
              directly with OppSync Smart Calendar and conflict detection without duplicate entries.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            <Link
              href="/calendar"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#4F46E5] px-3 font-medium text-white hover:bg-[#4338CA]"
            >
              Open Full Smart Calendar
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      ) : null}

      {/* SECTION: DISCOVERY HISTORY */}
      {activeSection === "history" ? (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <History className="h-4 w-4 text-[#4F46E5]" />
              Event Source Scan History ({bundle.scanRuns.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                <tr>
                  <th className="px-3 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 font-medium">Mode</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Candidates</th>
                  <th className="px-3 py-2 font-medium">Verified / Review</th>
                  <th className="px-3 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {bundle.scanRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="px-3 py-2 text-[#475569]">
                      {new Date(run.started_at).toLocaleDateString()}
                    </td>
                    <td className="px-3 py-2">
                      {run.is_test_scan ? "Test Scan" : run.is_baseline ? "Baseline" : "Incremental"}
                    </td>
                    <td className="px-3 py-2">
                      <Badge variant={run.status === "completed" ? "success" : "warning"}>
                        {run.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{run.candidates_found}</td>
                    <td className="px-3 py-2">
                      {run.verified_count} / {run.review_count}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#64748B]">
                      {run.error_detail ?? "OK"}
                    </td>
                  </tr>
                ))}
                {bundle.scanRuns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-[#64748B]">
                      No event source scan runs recorded yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      {/* Modals */}
      <AddEventSourceModal
        open={sourceModalOpen}
        onOpenChange={setSourceModalOpen}
        defaultUrl={sourceDefaults.url}
        defaultOrgName={sourceDefaults.org}
        onCreated={() => void refreshBundle()}
      />
      <AddFlagshipEventModal
        open={seriesModalOpen}
        onOpenChange={setSeriesModalOpen}
        onCreated={() => void refreshBundle()}
      />
      <CreateEventAgentModal
        open={agentModalOpen}
        onOpenChange={setAgentModalOpen}
        onCreated={() => void refreshBundle()}
      />
      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        onSaved={() => void refreshBundle()}
      />
      <EventResultDrawer
        result={selectedResult}
        open={Boolean(selectedResult)}
        onOpenChange={(o) => {
          if (!o) setSelectedResult(null);
        }}
        onActionDone={() => void refreshBundle()}
      />
    </div>
  );
}
