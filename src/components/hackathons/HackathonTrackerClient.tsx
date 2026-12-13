"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  Filter,
  Globe,
  GraduationCap,
  History,
  LayoutGrid,
  Lightbulb,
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
  Trophy,
  Users,
  Wrench,
} from "lucide-react";
import { SmartImportModal } from "@/components/ai/SmartImportModal";
import { SocialDiscoveryWorkspace } from "@/components/social/SocialDiscoveryWorkspace";
import { AddFlagshipModal } from "@/components/hackathons/AddFlagshipModal";
import { AddHackathonSourceModal } from "@/components/hackathons/AddHackathonSourceModal";
import { CreateHackathonAgentModal } from "@/components/hackathons/CreateHackathonAgentModal";
import { HackathonResultDrawer } from "@/components/hackathons/HackathonResultDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_SUBMISSION_CHECKLIST,
  EDITION_STATUS_LABELS,
  HACKATHON_PARTICIPATION_STAGES,
  HACKATHON_SECTIONS,
  HACKATHON_TEAM_ROLES,
  HACKATHON_THEMES,
  UNIVERSITY_MONITORING_TARGETS,
} from "@/lib/constants/hackathons";
import { cn } from "@/lib/utils";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { analyzeTeamSkillGap } from "@/services/hackathons/hackathon-intelligence.service";
import type { getHackathonWorkspaceBundle } from "@/services/hackathons/hackathon-workspace.service";
import type {
  HackathonParticipationStatus,
  SubmissionChecklistItem,
} from "@/types/hackathons";
import type {
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  PublicationGate,
} from "@/types/internships";

export type HackathonBundle = Awaited<ReturnType<typeof getHackathonWorkspaceBundle>>;

const SECTION_ALIASES: Record<string, (typeof HACKATHON_SECTIONS)[number]["id"]> = {
  overview: "overview",
  discover: "discover",
  sources: "sources",
  "hackathon-sources": "sources",
  corporate: "corporate",
  flagship: "flagship",
  "flagship-hackathons": "corporate",
  university: "university",
  institutional: "university",
  "college-hackathons": "university",
  nearby: "nearby",
  "social-discovery": "social-discovery",
  "hackathon-social": "social-discovery",
  "my-hackathons": "my-hackathons",
  "teams-submissions": "teams-submissions",
  preparation: "preparation",
  history: "history",
};

function normalizeSection(
  raw: string | null | undefined
): (typeof HACKATHON_SECTIONS)[number]["id"] {
  if (!raw) return "overview";
  return SECTION_ALIASES[raw] ?? "overview";
}

function gateBadge(
  gate: PublicationGate
): "success" | "info" | "warning" | "error" | "secondary" {
  switch (gate) {
    case "verified_open":
      return "success";
    case "upcoming":
      return "info";
    case "review_queue":
      return "warning";
    case "suspicious":
      return "error";
    case "closed":
      return "secondary";
  }
}

export function HackathonTrackerClient({
  initialBundle,
  initialSection,
}: {
  initialBundle: HackathonBundle;
  initialSection: string | null;
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState<HackathonBundle>(initialBundle);
  const [activeSection, setActiveSection] = useState<(typeof HACKATHON_SECTIONS)[number]["id"]>(
    () => normalizeSection(initialSection)
  );
  const [viewMode, setViewMode] = useState<"cards" | "table" | "list">("cards");
  const [partViewMode, setPartViewMode] = useState<"table" | "kanban" | "timeline" | "list">(
    "table"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [gateFilter, setGateFilter] = useState<string>("all");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [customFocus, setCustomFocus] = useState("");
  const [focusCategory, setFocusCategory] = useState<
    "all" | "corporate" | "university" | "nearby" | "online"
  >("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Modals / Drawers
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceDefaults, setSourceDefaults] = useState<{ url?: string; org?: string }>({});
  const [flagshipModalOpen, setFlagshipModalOpen] = useState(false);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<DiscoveryResultRecord | null>(null);

  // Location & Preference Form
  const [currentCity, setCurrentCity] = useState(bundle.preferences.current_city ?? "");
  const [preferredCities, setPreferredCities] = useState(
    bundle.preferences.preferred_cities.join(", ")
  );
  const [preferredStates, setPreferredStates] = useState(
    bundle.preferences.preferred_states.join(", ")
  );
  const [preferredCountries, setPreferredCountries] = useState(
    bundle.preferences.preferred_countries.join(", ")
  );
  const [maxDistance, setMaxDistance] = useState(
    String(bundle.preferences.max_travel_distance_km)
  );
  const [willingToTravel, setWillingToTravel] = useState(bundle.preferences.willing_to_travel);
  const [allowOnline, setAllowOnline] = useState(bundle.preferences.allow_online);
  const [allowOffline, setAllowOffline] = useState(bundle.preferences.allow_offline);
  const [allowHybrid, setAllowHybrid] = useState(bundle.preferences.allow_hybrid);
  const [freeOnly, setFreeOnly] = useState(bundle.preferences.free_only);
  const [includeNationalOutside, setIncludeNationalOutside] = useState(
    bundle.preferences.include_national_flagship_outside_radius
  );
  const [preferredThemes, setPreferredThemes] = useState<string[]>(
    bundle.preferences.preferred_themes
  );

  // Participation / Team / Rounds / Submissions / Problem Statements State
  const [activePartId, setActivePartId] = useState<string>(
    bundle.participations[0]?.id ?? ""
  );
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<string>(HACKATHON_TEAM_ROLES[2]);
  const [memberSkills, setMemberSkills] = useState("");
  const [roundTitle, setRoundTitle] = useState("");
  const [roundDeadline, setRoundDeadline] = useState("");
  const [subGithub, setSubGithub] = useState("");
  const [subDemo, setSubDemo] = useState("");
  const [subVideo, setSubVideo] = useState("");
  const [subDeck, setSubDeck] = useState("");
  const [subNotes, setSubNotes] = useState("");
  const [checklist, setChecklist] = useState<SubmissionChecklistItem[]>(
    DEFAULT_SUBMISSION_CHECKLIST
  );
  const [psTitle, setPsTitle] = useState("");
  const [psCode, setPsCode] = useState("");
  const [psText, setPsText] = useState("");

  async function refreshBundle() {
    try {
      const res = await fetch("/api/v1/hackathons", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: HackathonBundle };
      if (json.data) {
        setBundle(json.data);
        if (!activePartId && json.data.participations[0]) {
          setActivePartId(json.data.participations[0].id);
        }
      }
    } catch {
      // Keep local snapshot
    }
  }

  function changeSection(id: (typeof HACKATHON_SECTIONS)[number]["id"]) {
    setActiveSection(id);
    router.replace(`/hackathons?section=${id}`, { scroll: false });
  }

  async function runDiscovery(categoryOverride?: "all" | "corporate" | "university" | "nearby" | "online", agentId?: string) {
    setBusyKey(agentId ? `ag_run_${agentId}` : "discover");
    setBanner(null);
    try {
      const res = await fetch("/api/v1/hackathons/discover", {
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
          text: json.error ?? `Discovery failed (HTTP ${res.status}). Check provider status in API Control Center.`,
        });
        return;
      }
      await refreshBundle();
      const note = json.data?.limitationNote ? ` (${json.data.limitationNote})` : "";
      setBanner({
        tone: "success",
        text: `Hackathon discovery evaluated ${json.data?.candidatesEvaluated ?? 0} candidates (${json.data?.verifiedOpenAdded ?? 0} verified open, ${json.data?.reviewQueueAdded ?? 0} in Review Queue).${note}`,
      });
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
      setBanner({
        tone: "error",
        text: isTimeout
          ? "Hackathon discovery timed out before completion. Try again or scan an individual source."
          : "Network error during hackathon discovery. Please confirm the OppSync server is running.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function generateReport() {
    setBusyKey("report");
    try {
      const res = await fetch("/api/v1/hackathons", { method: "POST" });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Generated Daily Hackathon Intelligence Report." });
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
          ? await fetch(`/api/v1/hackathons/sources/${src.id}`, { method: "DELETE" })
          : await fetch(`/api/v1/hackathons/sources/${src.id}`, {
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
              ? `Removed source "${src.organization_name}". Saved competitions and participation records remain intact.`
              : `Updated ${src.organization_name} (${action.replace(/_/g, " ")}).`,
        });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFollowSuggestedFlagship(item: (typeof bundle.suggestedFlagships)[number]) {
    setBusyKey(`fl_${item.name}`);
    try {
      const res = await fetch("/api/v1/hackathons/flagships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          competitionName: item.name,
          organizerName: item.organizer,
          competitionKind: item.kind,
          officialWebsite: item.officialWebsite,
          typicalAnnouncementPeriod: item.typicalPeriod,
          initialEditionYear: 2027,
          initialEditionStatus: "awaiting_announcement",
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: `Followed ${item.name}.` });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFlagshipAction(id: string, action: "check_now" | "pause" | "resume" | "delete") {
    setBusyKey(`fl_act_${id}`);
    try {
      const res =
        action === "delete"
          ? await fetch(`/api/v1/hackathons/flagships/${id}`, { method: "DELETE" })
          : await fetch(`/api/v1/hackathons/flagships/${id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action }),
            });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBanner({ tone: "error", text: json.error ?? "Flagship check failed." });
        return;
      }
      await refreshBundle();
      setBanner({ tone: "success", text: `Flagship watchlist updated (${action.replace(/_/g, " ")}).` });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("save_prefs");
    try {
      const splitList = (s: string) =>
        s
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean);
      const res = await fetch("/api/v1/hackathons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentCity: currentCity.trim() || null,
          preferredCities: splitList(preferredCities),
          preferredStates: splitList(preferredStates),
          preferredCountries: splitList(preferredCountries),
          maxTravelDistanceKm: Number(maxDistance) || 150,
          willingToTravel,
          allowOnline,
          allowOffline,
          allowHybrid,
          freeOnly,
          includeNationalFlagshipOutsideRadius: includeNationalOutside,
          preferredThemes,
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Saved Location & Hackathon Discovery preferences." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuickResultAction(
    resultId: string,
    action: "save" | "save_important" | "track_application" | "dismiss"
  ) {
    setBusyKey(`r_${action}_${resultId}`);
    try {
      const res = await fetch(`/api/v1/hackathons/results/${resultId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Updated hackathon record cleanly." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleParticipationAction(payload: Record<string, unknown>) {
    if (!activePartId) return;
    setBusyKey(`part_${String(payload.action)}`);
    try {
      const res = await fetch(`/api/v1/hackathons/participations/${activePartId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        await refreshBundle();
        setBanner({ tone: "success", text: "Participation workspace updated." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleProblemStatementAction(payload: Record<string, unknown>) {
    setBusyKey(`ps_${String(payload.action)}`);
    try {
      const res = await fetch("/api/v1/hackathons/problem-statements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBanner({ tone: "error", text: json.error ?? "Problem statement request failed." });
        return;
      }
      if (payload.action === "import_text") {
        setPsTitle("");
        setPsCode("");
        setPsText("");
      }
      await refreshBundle();
      setBanner({ tone: "success", text: "Problem statement intelligence updated." });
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
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.company_name.toLowerCase().includes(q) ||
        (r.location_text ?? "").toLowerCase().includes(q) ||
        (r.short_summary ?? "").toLowerCase().includes(q)
      );
    });
  }, [bundle.results, searchQuery, gateFilter, modeFilter]);

  const verifiedResults = useMemo(
    () =>
      filteredResults.filter(
        (r) => r.publication_gate === "verified_open" || r.publication_gate === "upcoming"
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
      bundle.results.filter((r) => {
        const fg = (r.extracted_details as { focusCategory?: string })?.focusCategory;
        return (
          fg === "corporate" ||
          /microsoft|google|aws|nvidia|ey|kpit|flipkart|salesforce|ibm|adobe|intel|tata|walmart/i.test(
            `${r.company_name} ${r.title}`
          )
        );
      }),
    [bundle.results]
  );

  const universityResults = useMemo(
    () =>
      bundle.results.filter((r) => {
        const fg = (r.extracted_details as { focusCategory?: string })?.focusCategory;
        return (
          fg === "university" ||
          /\b(iit|nit|iiit|bits|iisc|vit|techfest|shaastra|university|college Fest)\b/i.test(
            `${r.company_name} ${r.title} ${r.canonical_url}`
          )
        );
      }),
    [bundle.results]
  );

  const nearbyResults = useMemo(() => {
    const cities = [
      bundle.preferences.current_city,
      ...bundle.preferences.preferred_cities,
      ...bundle.preferences.preferred_states,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.toLowerCase());

    return bundle.results.filter((r) => {
      if (r.work_mode !== "offline" && r.work_mode !== "hybrid") return false;
      if (cities.length === 0) return true;
      const loc = (r.location_text ?? "").toLowerCase();
      return cities.some((c) => loc.includes(c));
    });
  }, [bundle.results, bundle.preferences]);

  const activeParticipation = useMemo(
    () => bundle.participations.find((p) => p.id === activePartId) ?? bundle.participations[0] ?? null,
    [bundle.participations, activePartId]
  );

  const teamGap = useMemo(() => {
    if (!activeParticipation) return null;
    return analyzeTeamSkillGap({
      team: activeParticipation.team ?? null,
      members: activeParticipation.team?.members ?? [],
      requiredTechnologies: activeParticipation.tech_stack,
    });
  }, [activeParticipation]);

  const followedFlagshipSet = useMemo(
    () => new Set(bundle.flagships.map((f) => f.competition_name.toLowerCase())),
    [bundle.flagships]
  );

  return (
    <div className="space-y-6">
      {/* Top Workspace Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
              <Trophy className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Hackathon Tracker
            </h1>
            <Badge variant="brand">Phase 7 Active</Badge>
          </div>
          <p className="text-xs text-[#64748B]">
            Competition intelligence across corporate flagships, IIT/NIT/university fests,
            nearby offline hackathons, team preparation, and submissions.
          </p>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5]" />
            Automatic recurring monitoring requires an active cloud scheduler trigger; manual scans,
            Test Scan, Flagship checks, and AI Discovery execute live on demand.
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
            Add Hackathon Source
          </Button>
          <Button size="sm" variant="outline" onClick={() => setFlagshipModalOpen(true)}>
            <Trophy className="mr-1.5 h-3.5 w-3.5" />
            Add Flagship
          </Button>
          <Button size="sm" variant="outline" onClick={() => setAgentModalOpen(true)}>
            <Bot className="mr-1.5 h-3.5 w-3.5" />
            Create AI Agent
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSmartImportOpen(true)}>
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Import URL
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
            Discover Hackathons Now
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
          { label: "Corporate / Univ", value: `${bundle.metrics.corporateCount} / ${bundle.metrics.universityCount}` },
          { label: "Nearby Offline", value: bundle.metrics.nearbyCount },
          { label: "Closing Soon", value: bundle.metrics.closingSoon },
          { label: "Registered / Active", value: bundle.metrics.registeredCount },
          { label: "Upcoming Rounds", value: bundle.metrics.upcomingRounds },
        ].map((kpi) => (
          <Card key={kpi.label} className="border-[#E2E8F0] bg-white shadow-none">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#64748B]">{kpi.label}</p>
              <p className="mt-1 text-xl font-semibold text-[#0F172A]">{kpi.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E2E8F0] pb-2">
        {HACKATHON_SECTIONS.map((tab) => (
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
                    placeholder="Filter hackathons, organizers, themes, or cities..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#64748B]" />
                  <select
                    aria-label="Filter publication gate"
                    value={gateFilter}
                    onChange={(e) => setGateFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                  >
                    <option value="all">All Gates</option>
                    <option value="verified_open">Verified Open</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="review_queue">Needs Review</option>
                    <option value="closed">Closed</option>
                  </select>
                  <select
                    aria-label="Filter participation mode"
                    value={modeFilter}
                    onChange={(e) => setModeFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                  >
                    <option value="all">All Modes</option>
                    <option value="online">Online</option>
                    <option value="offline">Offline</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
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
                  <Trophy className="h-8 w-8 text-[#94A3B8]" />
                  <p className="text-sm font-medium text-[#0F172A]">
                    No hackathons discovered yet
                  </p>
                  <p className="max-w-md text-xs text-[#64748B]">
                    Add a hackathon platform URL or click Discover Hackathons Now to retrieve
                    verified competitions matched to your skills and location preferences.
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
                      Add Hackathon Source
                    </Button>
                    <Button size="sm" onClick={() => void runDiscovery()}>
                      Discover Hackathons Now
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : viewMode === "table" ? (
              <Card className="overflow-x-auto border-[#E2E8F0] bg-white shadow-none">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Competition</th>
                      <th className="px-3 py-2.5 font-medium">Mode / City</th>
                      <th className="px-3 py-2.5 font-medium">Deadline</th>
                      <th className="px-3 py-2.5 font-medium">Gate</th>
                      <th className="px-3 py-2.5 font-medium">Fit</th>
                      <th className="px-3 py-2.5 font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredResults.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedResult(item)}
                            className="font-medium text-[#0F172A] hover:underline"
                          >
                            {item.title}
                          </button>
                          <div className="text-[11px] text-[#64748B]">{item.company_name}</div>
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {item.location_text ?? item.work_mode}
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {item.deadline_date ?? "Not stated"}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={gateBadge(item.publication_gate)}>
                            {item.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 font-medium">
                          {item.relevance_score ?? "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => void handleQuickResultAction(item.id, "track_application")}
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
                {filteredResults.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.application_url ?? item.canonical_url);
                  const ext = item.extracted_details as { teamSize?: string | null; isFree?: boolean | null };
                  return (
                    <Card key={item.id} className="border-[#E2E8F0] bg-white shadow-none">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <button
                              type="button"
                              onClick={() => setSelectedResult(item)}
                              className="text-left text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5]"
                            >
                              {item.title}
                            </button>
                            <p className="text-xs text-[#475569]">
                              {item.company_name} · {item.location_text ?? item.work_mode}
                            </p>
                          </div>
                          <Badge variant={gateBadge(item.publication_gate)}>
                            {item.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </div>

                        {item.short_summary ? (
                          <p className="line-clamp-2 text-xs text-[#64748B]">{item.short_summary}</p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge variant="outline">
                            {item.eligibility_status.replace(/_/g, " ")}
                          </Badge>
                          {item.relevance_score !== null ? (
                            <Badge variant="brand">Fit {item.relevance_score}/100</Badge>
                          ) : null}
                          {item.stipend_text ? (
                            <Badge variant="secondary">Prize: {item.stipend_text}</Badge>
                          ) : null}
                          {ext.teamSize ? (
                            <Badge variant="secondary">Team: {ext.teamSize}</Badge>
                          ) : null}
                          <span className="text-[#64748B]">
                            Deadline: {item.deadline_date ?? "Unknown"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() =>
                                void handleQuickResultAction(item.id, "track_application")
                              }
                            >
                              Track Participation
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setSelectedResult(item)}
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
                              Register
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
                  <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                    <FileSpreadsheet className="h-4 w-4 text-[#4F46E5]" />
                    Daily Hackathon Briefing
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
                    Generate a live briefing snapshot from your actual hackathon &amp; flagship
                    records.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                  <MapPin className="h-4 w-4 text-[#2563EB]" />
                  Your Location Intelligence
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs text-[#475569]">
                <p>
                  <strong>Current City:</strong>{" "}
                  {bundle.preferences.current_city ?? "Not configured"}
                </p>
                <p>
                  <strong>Preferred Cities:</strong>{" "}
                  {bundle.preferences.preferred_cities.join(", ") || "All"}
                </p>
                <p>
                  <strong>Max Travel Radius:</strong> {bundle.preferences.max_travel_distance_km} km
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 h-7 text-[11px]"
                  onClick={() => changeSection("nearby")}
                >
                  Configure Cities &amp; Distance
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION: DISCOVER HACKATHONS + AI SEARCH AGENTS */}
      {activeSection === "discover" ? (
        <div className="space-y-5">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#0F172A]">
                Autonomous Search-Grounded Hackathon Discovery
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Searches official organizer portals and authorized registration platforms beyond
                your manually saved websites, routing uncertain items separately into Needs Review.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <select
                value={focusCategory}
                onChange={(e) =>
                  setFocusCategory(
                    e.target.value as "all" | "corporate" | "university" | "nearby" | "online"
                  )
                }
                className="h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs"
              >
                <option value="all">All Categories</option>
                <option value="corporate">Corporate Flagships</option>
                <option value="university">IIT / NIT / University</option>
                <option value="nearby">Nearby Offline</option>
                <option value="online">National / International Online</option>
              </select>
              <Input
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="Optional prompt focus (e.g., Generative AI student hackathons)"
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
                Hackathon AI Search Agents ({bundle.agents.length})
              </h3>
              <Button size="sm" variant="outline" onClick={() => setAgentModalOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Create Search Agent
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
                          void fetch(`/api/v1/hackathons/agents/${ag.id}`, {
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
                          void fetch(`/api/v1/hackathons/agents/${ag.id}`, {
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
                  Verified Open Hackathons ({verifiedResults.length})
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
                      <p className="text-[11px] text-[#64748B]">{r.company_name}</p>
                    </div>
                    <Button size="sm" variant="outline" className="h-7" onClick={() => setSelectedResult(r)}>
                      Inspect
                    </Button>
                  </div>
                ))}
                {verifiedResults.length === 0 ? (
                  <p className="text-[#64748B]">No verified open hackathons yet.</p>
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

      {/* SECTION: MY HACKATHON SOURCES */}
      {activeSection === "sources" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Dynamic Hackathon Source Manager
              </h2>
              <p className="text-xs text-[#64748B]">
                Reuses Phase 6 source configuration, versioning, health monitoring, and adapters
                extended for Devpost, Devfolio, Unstop, Hack2skill, HackerEarth, MLH, HackerRank,
                and IIT/NIT portals.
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
              Add Hackathon Website
            </Button>
          </div>

          <Card className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none">
            <CardContent className="flex flex-wrap items-center gap-2 p-3 text-xs">
              <span className="font-medium text-[#475569]">Quick-add popular platforms:</span>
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
                  No hackathon websites configured yet. Pick a platform above or add any URL.
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* SECTION: CORPORATE HACKATHONS */}
      {activeSection === "corporate" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Corporate Innovation &amp; Developer Hackathons
              </h2>
              <p className="text-xs text-[#64748B]">
                Discover verified active editions from Microsoft, Google, AWS, KPIT, EY, NVIDIA,
                Salesforce, IBM, Adobe, Intel, Flipkart, Tata, and beyond.
              </p>
            </div>
            <Button size="sm" onClick={() => void runDiscovery("corporate")}>
              <Building2 className="mr-1.5 h-3.5 w-3.5" />
              Discover Corporate Hackathons
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {corporateResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between">
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelectedResult(r)}
                        className="font-semibold text-[#0F172A] hover:underline"
                      >
                        {r.title}
                      </button>
                      <p className="text-[#64748B]">{r.company_name}</p>
                    </div>
                    <Badge variant={gateBadge(r.publication_gate)}>
                      {r.publication_gate.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="text-[#475569]">{r.short_summary}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* SECTION: IIT, NIT & UNIVERSITY HACKATHONS */}
      {activeSection === "university" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                IIT, NIT, IIIT &amp; University Hackathons
              </h2>
              <p className="text-xs text-[#64748B]">
                Checks official festival &amp; campus portals and explicitly verifies external
                student eligibility before marking competitions eligible.
              </p>
            </div>
            <Button size="sm" onClick={() => void runDiscovery("university")}>
              <GraduationCap className="mr-1.5 h-3.5 w-3.5" />
              Discover University Hackathons
            </Button>
          </div>

          <Card className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none">
            <CardContent className="flex flex-wrap gap-1.5 p-3 text-[11px]">
              {UNIVERSITY_MONITORING_TARGETS.map((u) => (
                <Badge key={u} variant="outline" className="bg-white">
                  {u}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {universityResults.map((r) => (
              <Card key={r.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between">
                    <button
                      type="button"
                      onClick={() => setSelectedResult(r)}
                      className="font-semibold text-[#0F172A] hover:underline"
                    >
                      {r.title}
                    </button>
                    <Badge variant={gateBadge(r.publication_gate)}>
                      {r.publication_gate.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="text-[#64748B]">
                    {r.company_name} · {r.eligibility_status.replace(/_/g, " ")}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* SECTION: NEARBY HACKATHONS + LOCATION INTELLIGENCE */}
      {activeSection === "nearby" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm">Configurable Location Intelligence</CardTitle>
              <CardDescription className="text-xs">
                Prioritizes your configured cities/states while letting prestigious national
                flagships appear even outside your travel radius.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePreferences} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="hc-city">Current City</Label>
                    <Input
                      id="hc-city"
                      value={currentCity}
                      onChange={(e) => setCurrentCity(e.target.value)}
                      placeholder="e.g., Pune"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="hc-dist">Max Travel Distance (km)</Label>
                    <Input
                      id="hc-dist"
                      type="number"
                      min={5}
                      value={maxDistance}
                      onChange={(e) => setMaxDistance(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="hc-cities">Preferred Cities (Comma separated)</Label>
                  <Input
                    id="hc-cities"
                    value={preferredCities}
                    onChange={(e) => setPreferredCities(e.target.value)}
                    placeholder="e.g., Pune, Mumbai, Bengaluru"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="hc-states">Preferred States</Label>
                    <Input
                      id="hc-states"
                      value={preferredStates}
                      onChange={(e) => setPreferredStates(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="hc-countries">Preferred Countries</Label>
                    <Input
                      id="hc-countries"
                      value={preferredCountries}
                      onChange={(e) => setPreferredCountries(e.target.value)}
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
                    <Checkbox
                      checked={willingToTravel}
                      onCheckedChange={(v) => setWillingToTravel(Boolean(v))}
                    />
                    Willing to travel
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox checked={freeOnly} onCheckedChange={(v) => setFreeOnly(Boolean(v))} />
                    Free registration only
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={includeNationalOutside}
                      onCheckedChange={(v) => setIncludeNationalOutside(Boolean(v))}
                    />
                    Include national flagships outside radius
                  </label>
                </div>
                <div className="space-y-1">
                  <Label>Preferred Themes</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {HACKATHON_THEMES.slice(0, 10).map((t) => {
                      const active = preferredThemes.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() =>
                            setPreferredThemes((prev) =>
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
                  Save Location &amp; Theme Preferences
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Nearby &amp; Offline Hackathons ({nearbyResults.length})</CardTitle>
                <CardDescription className="text-xs">
                  Displays verified venues/cities without fabricating distances.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => void runDiscovery("nearby")}>
                Search Nearby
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
                    {r.company_name} · Venue/City: {r.location_text ?? "City TBD"} · Mode:{" "}
                    {r.work_mode}
                  </p>
                </div>
              ))}
              {nearbyResults.length === 0 ? (
                <p className="text-[#64748B]">
                  No nearby offline competitions discovered yet for your configured cities.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: FLAGSHIP WATCHLIST & EDITIONS */}
      {activeSection === "flagship" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Flagship Competition Watchlist &amp; Independent Editions
              </h2>
              <p className="text-xs text-[#64748B]">
                Tracks recurring competitions by name (preserving 2026, 2027, 2028 separately).
                Estimated future editions are never placed in Verified Open feeds.
              </p>
            </div>
            <Button size="sm" onClick={() => setFlagshipModalOpen(true)}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              Follow Competition
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {bundle.flagships.map((fl) => (
              <Card key={fl.id} className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="space-y-3 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#0F172A]">{fl.competition_name}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {fl.organizer_name} · {fl.competition_kind}
                      </p>
                    </div>
                    <Badge variant={fl.monitoring_enabled ? "success" : "secondary"}>
                      {fl.monitoring_enabled ? "Monitoring" : "Paused"}
                    </Badge>
                  </div>

                  {fl.typical_announcement_period ? (
                    <p className="text-[11px] text-[#475569]">
                      Historical pattern: {fl.typical_announcement_period}
                    </p>
                  ) : null}

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-[#0F172A]">
                      Tracked Editions ({fl.editions?.length ?? 0})
                    </p>
                    {(fl.editions ?? []).map((ed) => (
                      <div
                        key={ed.id}
                        className="flex items-center justify-between rounded border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5"
                      >
                        <div>
                          <span className="font-medium text-[#0F172A]">
                            {ed.edition_identifier}
                          </span>
                          {ed.is_estimated_prediction ? (
                            <span className="ml-1.5 text-[10px] text-[#B45309]">
                              (Estimated — not verified open)
                            </span>
                          ) : null}
                        </div>
                        <Badge variant="outline">
                          {EDITION_STATUS_LABELS[ed.edition_status]}
                        </Badge>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => void handleFlagshipAction(fl.id, "check_now")}
                    >
                      Check New Edition Now
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px]"
                      onClick={() =>
                        void handleFlagshipAction(
                          fl.id,
                          fl.monitoring_enabled ? "pause" : "resume"
                        )
                      }
                    >
                      {fl.monitoring_enabled ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-[#DC2626]"
                      onClick={() => void handleFlagshipAction(fl.id, "delete")}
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
              <CardTitle className="text-sm">Suggested Flagship Competitions to Follow</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              {bundle.suggestedFlagships.map((item) => {
                const followed = followedFlagshipSet.has(item.name.toLowerCase());
                return (
                  <div
                    key={item.name}
                    className="flex flex-col justify-between rounded border border-[#E2E8F0] p-3"
                  >
                    <div>
                      <p className="font-semibold text-[#0F172A]">{item.name}</p>
                      <p className="text-[11px] text-[#64748B]">{item.organizer}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={followed ? "secondary" : "outline"}
                      disabled={followed}
                      className="mt-2 h-7 text-[11px]"
                      onClick={() => void handleFollowSuggestedFlagship(item)}
                    >
                      {followed ? "Followed" : "+ Follow Flagship"}
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: SOCIAL MEDIA DISCOVERY (PHASE 9) */}
      {activeSection === "social-discovery" ? (
        <SocialDiscoveryWorkspace
          domainFilter="hackathon"
          onSaved={() => router.refresh()}
        />
      ) : null}

      {/* SECTION: MY HACKATHONS PARTICIPATION TRACKER */}
      {activeSection === "my-hackathons" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                My Hackathons Participation Tracker ({bundle.participations.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Tracks granular competition status separately from official organizer registration
                status, synchronized with canonical Opportunity Tracker.
              </p>
            </div>
            <div className="flex gap-1">
              {(["table", "kanban", "timeline", "list"] as const).map((m) => (
                <Button
                  key={m}
                  size="sm"
                  variant={partViewMode === m ? "default" : "outline"}
                  onClick={() => setPartViewMode(m)}
                  className="capitalize"
                >
                  {m}
                </Button>
              ))}
            </div>
          </div>

          {partViewMode === "kanban" ? (
            <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-6">
              {HACKATHON_PARTICIPATION_STAGES.slice(0, 12).map((st) => {
                const items = bundle.participations.filter(
                  (p) => p.participation_status === st.id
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
                          <p className="font-medium text-[#0F172A]">
                            {p.opportunity?.title ?? "Hackathon"}
                          </p>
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
                    <th className="px-3 py-2.5 font-medium">Competition</th>
                    <th className="px-3 py-2.5 font-medium">Deadline</th>
                    <th className="px-3 py-2.5 font-medium">Feasibility</th>
                    <th className="px-3 py-2.5 font-medium">Participation Status</th>
                    <th className="px-3 py-2.5 font-medium">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {bundle.participations.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#0F172A]">
                          {p.opportunity?.title ?? "Tracked Hackathon"}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {p.opportunity?.organization ?? ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-[#475569]">
                        {p.opportunity?.deadline_date ?? "Not stated"}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline">
                          {p.feasibility_status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Status for ${p.opportunity?.title ?? p.id}`}
                          value={p.participation_status}
                          onChange={(e) => {
                            setActivePartId(p.id);
                            void fetch(`/api/v1/hackathons/participations/${p.id}`, {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                action: "update_status",
                                participationStatus: e.target.value as HackathonParticipationStatus,
                              }),
                            }).then(() => refreshBundle());
                          }}
                          className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        >
                          {HACKATHON_PARTICIPATION_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className="text-[#4F46E5] hover:underline"
                            onClick={() => {
                              setActivePartId(p.id);
                              changeSection("teams-submissions");
                            }}
                          >
                            Team &amp; Submit
                          </button>
                          <Link
                            href={`/opportunities/${p.opportunity_id}`}
                            className="text-[#2563EB] hover:underline"
                          >
                            Record
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {bundle.participations.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-[#64748B]">
                        No hackathons tracked yet. Click Track Participation on any hackathon.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      ) : null}

      {/* SECTION: TEAMS, ROUNDS & SUBMISSIONS */}
      {activeSection === "teams-submissions" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs">
            <Label htmlFor="active-part-select">Select Tracked Hackathon:</Label>
            <select
              id="active-part-select"
              value={activeParticipation?.id ?? ""}
              onChange={(e) => setActivePartId(e.target.value)}
              className="h-8 rounded border border-[#E2E8F0] bg-white px-2.5 text-xs"
            >
              {bundle.participations.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.opportunity?.title ?? p.id}
                </option>
              ))}
            </select>
          </div>

          {activeParticipation ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader>
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Users className="h-4 w-4 text-[#4F46E5]" />
                    Team Management &amp; Skill Gap Analysis
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {teamGap ? (
                    <div className="rounded bg-[#F8FAFC] p-3 text-[11px]">
                      <p className="font-medium text-[#0F172A]">{teamGap.sizeNote}</p>
                      <p className="text-[#64748B]">
                        Unassigned core roles: {teamGap.unassignedRoles.join(", ") || "All covered"}
                      </p>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    {(activeParticipation.team?.members ?? []).map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded border border-[#E2E8F0] px-2.5 py-2"
                      >
                        <div>
                          <span className="font-medium text-[#0F172A]">{m.member_name}</span> ·{" "}
                          <span className="text-[#4F46E5]">{m.role_name}</span>
                          {m.skills.length > 0 ? (
                            <p className="text-[11px] text-[#64748B]">
                              Skills: {m.skills.join(", ")}
                            </p>
                          ) : null}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 px-1.5 text-[#DC2626]"
                          onClick={() =>
                            void handleParticipationAction({
                              action: "delete_team_member",
                              memberId: m.id,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[#E2E8F0] pt-3">
                    <Input
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                      placeholder="Member name"
                      className="h-8 text-xs"
                    />
                    <select
                      value={memberRole}
                      onChange={(e) => setMemberRole(e.target.value)}
                      className="h-8 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                    >
                      {HACKATHON_TEAM_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <Input
                      value={memberSkills}
                      onChange={(e) => setMemberSkills(e.target.value)}
                      placeholder="Skills (comma separated)"
                      className="col-span-2 h-8 text-xs"
                    />
                    <Button
                      size="sm"
                      disabled={!memberName.trim()}
                      onClick={() => {
                        void handleParticipationAction({
                          action: "add_team_member",
                          memberName: memberName.trim(),
                          memberRole,
                          memberSkills: memberSkills
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        });
                        setMemberName("");
                        setMemberSkills("");
                      }}
                    >
                      Add Team Member
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader>
                  <CardTitle className="text-sm">
                    Competition Rounds &amp; Submission Readiness
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-medium text-[#0F172A]">Rounds</p>
                    {(activeParticipation.rounds ?? []).map((rd) => (
                      <div
                        key={rd.id}
                        className="flex items-center justify-between rounded border border-[#E2E8F0] px-2.5 py-1.5"
                      >
                        <span>
                          #{rd.round_order} {rd.title} ({rd.deadline_date ?? "Date TBD"})
                        </span>
                        <Badge variant="outline">{rd.status}</Badge>
                      </div>
                    ))}
                    <div className="flex gap-2 pt-1">
                      <Input
                        value={roundTitle}
                        onChange={(e) => setRoundTitle(e.target.value)}
                        placeholder="e.g., Idea Submission Round"
                        className="h-8 text-xs"
                      />
                      <Input
                        type="date"
                        value={roundDeadline}
                        onChange={(e) => setRoundDeadline(e.target.value)}
                        className="h-8 w-36 text-xs"
                      />
                      <Button
                        size="sm"
                        disabled={!roundTitle.trim()}
                        onClick={() => {
                          void handleParticipationAction({
                            action: "upsert_round",
                            roundTitle: roundTitle.trim(),
                            roundDeadlineDate: roundDeadline || null,
                            roundOrder: (activeParticipation.rounds?.length ?? 0) + 1,
                          });
                          setRoundTitle("");
                          setRoundDeadline("");
                        }}
                      >
                        Add Round
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                    <p className="font-medium text-[#0F172A]">
                      Submission Links &amp; Readiness Checklist (
                      {Math.round(
                        (checklist.filter((c) => c.completed).length / checklist.length) * 100
                      )}
                      %)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={subGithub}
                        onChange={(e) => setSubGithub(e.target.value)}
                        placeholder="GitHub repository URL"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={subDemo}
                        onChange={(e) => setSubDemo(e.target.value)}
                        placeholder="Live demo URL"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={subVideo}
                        onChange={(e) => setSubVideo(e.target.value)}
                        placeholder="Video demo URL"
                        className="h-8 text-xs"
                      />
                      <Input
                        value={subDeck}
                        onChange={(e) => setSubDeck(e.target.value)}
                        placeholder="Presentation deck URL"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="grid gap-1 sm:grid-cols-2">
                      {checklist.map((item) => (
                        <label key={item.id} className="flex items-center gap-1.5 text-[11px]">
                          <Checkbox
                            checked={item.completed}
                            onCheckedChange={(v) =>
                              setChecklist((prev) =>
                                prev.map((c) =>
                                  c.id === item.id ? { ...c, completed: Boolean(v) } : c
                                )
                              )
                            }
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                    <Input
                      value={subNotes}
                      onChange={(e) => setSubNotes(e.target.value)}
                      placeholder="Submission reference number or confirmation note"
                      className="h-8 text-xs"
                    />
                    <Button
                      size="sm"
                      onClick={() =>
                        void handleParticipationAction({
                          action: "save_submission",
                          githubUrl: subGithub || null,
                          liveDemoUrl: subDemo || null,
                          videoDemoUrl: subVideo || null,
                          presentationUrl: subDeck || null,
                          checklist,
                          notes: subNotes || null,
                        })
                      }
                    >
                      Save Submission Version
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="py-10 text-center text-xs text-[#64748B]">
                Track a hackathon first to manage teams, competition rounds, and submissions.
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}

      {/* SECTION: PREPARATION WORKSPACE & PROBLEM STATEMENT INTELLIGENCE */}
      {activeSection === "preparation" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <Lightbulb className="h-4 w-4 text-[#4F46E5]" />
                Problem Statement Intelligence &amp; AI Ideation
              </CardTitle>
              <CardDescription className="text-xs">
                Preserves exact official problem statements separately from Gemini analyses and
                MVP solution concepts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <Input
                  value={psCode}
                  onChange={(e) => setPsCode(e.target.value)}
                  placeholder="PS ID (e.g., SIH-102)"
                  className="h-8 text-xs"
                />
                <Input
                  value={psTitle}
                  onChange={(e) => setPsTitle(e.target.value)}
                  placeholder="Problem Statement Title"
                  className="col-span-2 h-8 text-xs"
                />
              </div>
              <textarea
                rows={4}
                value={psText}
                onChange={(e) => setPsText(e.target.value)}
                placeholder="Paste official problem statement text or requirements here..."
                className="w-full rounded-md border border-[#E2E8F0] p-2.5 text-xs"
              />
              <Button
                size="sm"
                disabled={psText.trim().length < 10 || busyKey === "ps_import_text"}
                onClick={() =>
                  void handleProblemStatementAction({
                    action: "import_text",
                    psCode: psCode.trim() || null,
                    title: psTitle.trim() || undefined,
                    officialDescription: psText.trim(),
                    opportunityId: activeParticipation?.opportunity_id ?? null,
                  })
                }
              >
                Import Problem Statement
              </Button>

              <div className="space-y-2 pt-2">
                {bundle.problemStatements.map((ps) => (
                  <div key={ps.id} className="space-y-2 rounded border border-[#E2E8F0] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0F172A]">
                          {ps.ps_code ? `[${ps.ps_code}] ` : ""}
                          {ps.title}
                        </p>
                        <p className="line-clamp-2 text-[11px] text-[#64748B]">
                          {ps.official_description}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            void handleProblemStatementAction({
                              action: "analyze",
                              problemStatementId: ps.id,
                            })
                          }
                        >
                          Analyze
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            void handleProblemStatementAction({
                              action: "ideate",
                              problemStatementId: ps.id,
                              participationId: activeParticipation?.id ?? null,
                            })
                          }
                        >
                          Ideate MVP
                        </Button>
                      </div>
                    </div>
                    {ps.ai_analysis ? (
                      <div className="rounded bg-[#F8FAFC] p-2 text-[11px]">
                        <p className="font-medium text-[#0F172A]">
                          AI Analysis ({ps.ai_analysis.complexityEstimate} complexity):{" "}
                          {ps.ai_analysis.simpleExplanation}
                        </p>
                        <p className="mt-1 text-[#64748B]">{ps.ai_analysis.aiDisclaimer}</p>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm">
                Approval-Gated Preparation Plan &amp; Saved Ideas
              </CardTitle>
              <CardDescription className="text-xs">
                Review AI preparation tasks before approving sync into Daily Task Tracker.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {activeParticipation ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyKey === "part_generate_prep_plan"}
                    onClick={() =>
                      void handleParticipationAction({ action: "generate_prep_plan" })
                    }
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    Generate Preparation Plan for {activeParticipation.opportunity?.title}
                  </Button>

                  {activeParticipation.prep_plan ? (
                    <div className="space-y-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <p className="font-medium text-[#0F172A]">
                        {activeParticipation.prep_plan.summary}
                      </p>
                      <ul className="space-y-1 text-[11px] text-[#334155]">
                        {activeParticipation.prep_plan.tasks.map((t, idx) => (
                          <li key={idx}>
                            • [{t.stage}] {t.title}
                          </li>
                        ))}
                      </ul>
                      <Button
                        size="sm"
                        onClick={() =>
                          void handleParticipationAction({
                            action: "approve_prep_tasks",
                            approvedTasks: activeParticipation.prep_plan!.tasks.map((t) => ({
                              title: t.title,
                              priority: t.priority,
                            })),
                          })
                        }
                      >
                        Approve &amp; Add All to Daily Task Tracker
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="text-[#64748B]">
                  Track a hackathon first to build an approved preparation plan.
                </p>
              )}

              <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                <p className="font-semibold text-[#0F172A]">
                  Saved AI Solution Concepts ({bundle.ideas.length})
                </p>
                {bundle.ideas.map((idea) => (
                  <div key={idea.id} className="rounded border border-[#E2E8F0] p-2.5">
                    <p className="font-medium text-[#0F172A]">{idea.title}</p>
                    <p className="text-[11px] text-[#475569]">{idea.summary}</p>
                    {idea.tech_stack.length > 0 ? (
                      <p className="mt-1 text-[11px] text-[#4F46E5]">
                        Stack: {idea.tech_stack.join(", ")}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: DISCOVERY HISTORY */}
      {activeSection === "history" ? (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5 text-sm">
              <History className="h-4 w-4 text-[#4F46E5]" />
              Hackathon Source Scan History ({bundle.scanRuns.length})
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
                      No hackathon source scan runs recorded yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}

      {/* Modals */}
      <AddHackathonSourceModal
        open={sourceModalOpen}
        onOpenChange={setSourceModalOpen}
        defaultUrl={sourceDefaults.url}
        defaultOrgName={sourceDefaults.org}
        onCreated={() => void refreshBundle()}
      />
      <AddFlagshipModal
        open={flagshipModalOpen}
        onOpenChange={setFlagshipModalOpen}
        onCreated={() => void refreshBundle()}
      />
      <CreateHackathonAgentModal
        open={agentModalOpen}
        onOpenChange={setAgentModalOpen}
        onCreated={() => void refreshBundle()}
      />
      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        onSaved={() => void refreshBundle()}
      />
      <HackathonResultDrawer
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
