"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  Filter,
  Globe,
  History,
  LayoutGrid,
  List,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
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
import { AddCareerSourceModal } from "@/components/internships/AddCareerSourceModal";
import { CreateSearchAgentModal } from "@/components/internships/CreateSearchAgentModal";
import { InternshipResultDrawer } from "@/components/internships/InternshipResultDrawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { INTERNSHIP_ROLE_OPTIONS, INTERNSHIP_SECTIONS } from "@/lib/constants/internships";
import { cn } from "@/lib/utils";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import type { getInternshipWorkspaceBundle } from "@/services/internships/internship.service";
import type {
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  PublicationGate,
} from "@/types/internships";
import type { ApplicationStatus, OpportunityRecord } from "@/types/opportunities";

export type InternshipBundle = Awaited<ReturnType<typeof getInternshipWorkspaceBundle>>;

const SECTION_ALIAS_MAP: Record<string, (typeof INTERNSHIP_SECTIONS)[number]["id"]> = {
  overview: "overview",
  "career-sources": "career-sources",
  "ai-discovery": "ai-discovery",
  "ai-internship-discovery": "ai-discovery",
  "social-discovery": "social-discovery",
  "internship-social": "social-discovery",
  "eligibility-matching": "eligibility-matching",
  applications: "applications",
  "internship-applications": "applications",
  "target-companies": "target-companies",
  history: "history",
  "discovery-history": "history",
};

function normalizeSection(
  raw: string | null | undefined
): (typeof INTERNSHIP_SECTIONS)[number]["id"] {
  if (!raw) return "overview";
  return SECTION_ALIAS_MAP[raw] ?? "overview";
}

function gateBadgeVariant(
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

function healthBadgeVariant(
  status: DiscoverySourceRecord["status"]
): "success" | "warning" | "error" | "secondary" | "info" {
  if (status === "active" || status === "healthy") return "success";
  if (status === "paused") return "secondary";
  if (status === "limited_access" || status === "rate_limited" || status === "requires_review") {
    return "warning";
  }
  if (status === "temporarily_unavailable" || status === "outdated") return "info";
  return "error";
}

function formatDateLabel(val: string | null | undefined): string {
  if (!val) return "Not stated";
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) return val;
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const APPLICATION_STAGES: Array<{ id: ApplicationStatus; label: string }> = [
  { id: "saved", label: "Saved" },
  { id: "preparing", label: "Preparing" },
  { id: "applied", label: "Applied" },
  { id: "assessment", label: "Assessment" },
  { id: "interview", label: "Interview" },
  { id: "shortlisted", label: "Shortlisted" },
  { id: "selected", label: "Offer / Selected" },
  { id: "rejected", label: "Rejected" },
];

export function InternshipTrackerClient({
  initialBundle,
  initialSection,
}: {
  initialBundle: InternshipBundle;
  initialSection: string | null;
}) {
  const router = useRouter();
  const [bundle, setBundle] = useState<InternshipBundle>(initialBundle);
  const [activeSection, setActiveSection] = useState<(typeof INTERNSHIP_SECTIONS)[number]["id"]>(
    () => normalizeSection(initialSection)
  );
  const [viewMode, setViewMode] = useState<"cards" | "table" | "list">("cards");
  const [appViewMode, setAppViewMode] = useState<"table" | "kanban">("table");
  const [searchQuery, setSearchQuery] = useState("");
  const [gateFilter, setGateFilter] = useState<string>("all");
  const [eligibilityFilter, setEligibilityFilter] = useState<string>("all");
  const [customFocus, setCustomFocus] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<{
    tone: "info" | "success" | "error";
    text: string;
  } | null>(null);

  // Modals & Drawers
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [sourceDefaults, setSourceDefaults] = useState<{ url?: string; company?: string }>({});
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [smartImportOpen, setSmartImportOpen] = useState(false);
  const [selectedResult, setSelectedResult] = useState<DiscoveryResultRecord | null>(null);

  // Search Preferences Form State
  const [prefsRoles, setPrefsRoles] = useState<string[]>(
    initialBundle.searchPreferences.preferred_roles
  );
  const [prefsLocations, setPrefsLocations] = useState<string>(
    initialBundle.searchPreferences.preferred_locations.join(", ")
  );
  const [allowRemote, setAllowRemote] = useState(initialBundle.searchPreferences.allow_remote);
  const [allowHybrid, setAllowHybrid] = useState(initialBundle.searchPreferences.allow_hybrid);
  const [allowOnsite, setAllowOnsite] = useState(initialBundle.searchPreferences.allow_onsite);
  const [paidOnly, setPaidOnly] = useState(initialBundle.searchPreferences.paid_only);
  const [minStipend, setMinStipend] = useState(
    initialBundle.searchPreferences.min_stipend_numeric?.toString() ?? ""
  );
  const [notifyMode, setNotifyMode] = useState(initialBundle.searchPreferences.notify_mode);
  const [minRelevance, setMinRelevance] = useState(
    initialBundle.searchPreferences.min_relevance_threshold
  );

  // Referral Form State
  const [refCompany, setRefCompany] = useState("");
  const [refRole, setRefRole] = useState("");
  const [refContact, setRefContact] = useState("");
  const [refContactRole, setRefContactRole] = useState("");
  const [refGenerateDraft, setRefGenerateDraft] = useState(true);

  async function refreshBundle() {
    try {
      const res = await fetch("/api/v1/internships", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { data?: InternshipBundle };
      if (json.data) {
        setBundle(json.data);
      }
    } catch {
      // Keep current snapshot on transient refresh failure
    }
  }

  function handleSectionChange(sectionId: (typeof INTERNSHIP_SECTIONS)[number]["id"]) {
    setActiveSection(sectionId);
    router.replace(`/internships?section=${sectionId}`, { scroll: false });
  }

  async function handleRunAutonomousDiscovery(
    agentId?: string,
    mode: "my_sources" | "autonomous" | "all" = "autonomous"
  ) {
    setBusyKey(
      agentId
        ? `agent_run_${agentId}`
        : mode === "my_sources"
        ? "scan_my_sources"
        : "discover_now"
    );
    setBannerMessage(null);
    try {
      const res = await fetch("/api/v1/internships/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: agentId ?? null,
          customFocus: customFocus.trim() || undefined,
          mode,
        }),
        signal: AbortSignal.timeout(95_000),
      });
      const rawText = await res.text();
      let json: {
        data?: {
          savedNewCount?: number;
          verifiedCount?: number;
          reviewQueueCount?: number;
          verifiedOpenAdded?: number;
          reviewQueueAdded?: number;
          candidatesEvaluated?: number;
          limitationNote?: string | null;
        };
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        // Non-JSON error body
      }
      if (!res.ok) {
        setBannerMessage({
          tone: "error",
          text:
            json.error ??
            `Discovery could not be completed (HTTP ${res.status}). Check provider status in API Control Center.`,
        });
        return;
      }
      await refreshBundle();
      const savedNew =
        json.data?.savedNewCount ??
        ((json.data?.verifiedOpenAdded ?? 0) + (json.data?.reviewQueueAdded ?? 0));
      const verified = json.data?.verifiedCount ?? json.data?.verifiedOpenAdded ?? 0;
      const reviewQueue = json.data?.reviewQueueCount ?? json.data?.reviewQueueAdded ?? 0;
      const note = json.data?.limitationNote ? ` (${json.data.limitationNote})` : "";
      setBannerMessage({
        tone: "success",
        text:
          savedNew > 0
            ? `Autonomous discovery finished: ${savedNew} new results (${verified} verified, ${reviewQueue} sent to review queue).${note}`
            : `Discovery completed with 0 new internships matching right now (evaluated ${json.data?.candidatesEvaluated ?? 0} candidates).${note}`,
      });
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
      setBannerMessage({
        tone: "error",
        text: isTimeout
          ? "Discovery request timed out before completion. Please try again or scan an individual source."
          : "Network error during discovery. Please confirm the OppSync server is running.",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleGenerateReport() {
    setBusyKey("generate_report");
    setBannerMessage(null);
    try {
      const res = await fetch("/api/v1/internships", { method: "POST" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBannerMessage({ tone: "error", text: json.error ?? "Could not generate daily report." });
        return;
      }
      await refreshBundle();
      setBannerMessage({ tone: "success", text: "Daily Internship Report generated." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSourceAction(
    source: DiscoverySourceRecord,
    action: "scan_now" | "test_scan" | "repair" | "rollback" | "pause" | "resume"
  ) {
    setBusyKey(`src_${action}_${source.id}`);
    setBannerMessage(null);
    try {
      const res = await fetch(`/api/v1/internships/sources/${source.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          rollbackVersion:
            action === "rollback" ? Math.max(1, source.active_version - 1) : undefined,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setBannerMessage({ tone: "error", text: json.error ?? `Action "${action}" failed.` });
        return;
      }
      await refreshBundle();
      setBannerMessage({
        tone: "success",
        text: `Updated ${source.organization_name} (${action.replace(/_/g, " ")}).`,
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteSource(source: DiscoverySourceRecord) {
    setBusyKey(`src_del_${source.id}`);
    try {
      const res = await fetch(`/api/v1/internships/sources/${source.id}`, { method: "DELETE" });
      if (res.ok) {
        await refreshBundle();
        setBannerMessage({
          tone: "info",
          text: `Removed source "${source.organization_name}". Previously saved opportunities remain in Opportunity Tracker.`,
        });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAgentAction(
    agentId: string,
    action: "activate" | "pause" | "duplicate" | "delete"
  ) {
    setBusyKey(`agent_${action}_${agentId}`);
    try {
      const res =
        action === "delete"
          ? await fetch(`/api/v1/internships/agents/${agentId}`, { method: "DELETE" })
          : await fetch(`/api/v1/internships/agents/${agentId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action }),
            });
      if (res.ok) {
        await refreshBundle();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuickResultAction(
    resultId: string,
    action: "save" | "save_important" | "track_application" | "dismiss" | "feedback",
    feedbackType?: "interested" | "not_interested" | "duplicate"
  ) {
    setBusyKey(`res_${action}_${resultId}`);
    try {
      const res = await fetch(`/api/v1/internships/results/${resultId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, feedbackType }),
      });
      if (res.ok) {
        await refreshBundle();
        setBannerMessage({
          tone: "success",
          text: `Action "${action.replace(/_/g, " ")}" applied.`,
        });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleFollowCompany(company: {
    name: string;
    officialWebsite: string;
    careerWebsite: string;
    group: string;
  }) {
    setBusyKey(`follow_${company.name}`);
    try {
      const res = await fetch("/api/v1/internships/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationName: company.name,
          groupName: company.group,
          officialWebsite: company.officialWebsite,
          careerWebsite: company.careerWebsite,
          priority: "high",
          monitoringEnabled: true,
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBannerMessage({ tone: "success", text: `Added ${company.name} to Target Companies.` });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUnfollowCompany(id: string) {
    setBusyKey(`unfollow_${id}`);
    try {
      const res = await fetch(`/api/v1/internships/watchlist?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshBundle();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("save_prefs");
    try {
      const parsedLocations = prefsLocations
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
      const res = await fetch("/api/v1/internships", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredRoles: prefsRoles,
          preferredLocations: parsedLocations,
          allowRemote,
          allowHybrid,
          allowOnsite,
          paidOnly,
          minStipendNumeric: minStipend.trim() ? Number(minStipend) : null,
          notifyMode,
          minRelevanceThreshold: minRelevance,
        }),
      });
      if (res.ok) {
        await refreshBundle();
        setBannerMessage({ tone: "success", text: "Saved internship search preferences." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleUpdateAppStatus(opportunityId: string, nextStatus: ApplicationStatus) {
    setBusyKey(`app_${opportunityId}`);
    try {
      const res = await fetch(`/api/v1/opportunities/${opportunityId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ application_status: nextStatus }),
      });
      if (res.ok) {
        await refreshBundle();
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateReferral(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("create_referral");
    try {
      const res = await fetch("/api/v1/internships/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: refCompany.trim(),
          roleTitle: refRole.trim() || null,
          contactName: refContact.trim(),
          contactRole: refContactRole.trim() || null,
          generateDraft: refGenerateDraft,
        }),
      });
      if (res.ok) {
        setRefCompany("");
        setRefRole("");
        setRefContact("");
        setRefContactRole("");
        await refreshBundle();
        setBannerMessage({ tone: "success", text: "Saved referral contact." });
      }
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteReferral(id: string) {
    setBusyKey(`del_ref_${id}`);
    try {
      const res = await fetch(`/api/v1/internships/referrals?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshBundle();
      }
    } finally {
      setBusyKey(null);
    }
  }

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bundle.results.filter((item) => {
      if (gateFilter === "all") {
        if (item.publication_gate === "closed") return false;
      } else if (item.publication_gate !== gateFilter) {
        return false;
      }
      if (eligibilityFilter === "all") {
        if (gateFilter === "all" && item.eligibility_status === "not_eligible") return false;
      } else if (item.eligibility_status !== eligibilityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.company_name.toLowerCase().includes(q) ||
        (item.location_text ?? "").toLowerCase().includes(q) ||
        (item.role_category ?? "").toLowerCase().includes(q)
      );
    });
  }, [bundle.results, searchQuery, gateFilter, eligibilityFilter]);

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
          (gateFilter === "closed" && r.publication_gate === "closed")
      ),
    [filteredResults, gateFilter]
  );

  const watchlistNameSet = useMemo(
    () => new Set(bundle.watchlist.map((w) => w.organization_name.toLowerCase())),
    [bundle.watchlist]
  );

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#4F46E5]">
              <Briefcase className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Internship Tracker
            </h1>
            <Badge variant="brand">Phase 6 Active</Badge>
          </div>
          <p className="text-xs text-[#64748B]">
            Monitor dynamic career websites, run Gemini search-grounded discovery, verify
            official application links, and track eligibility.
          </p>
          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <Clock className="h-3.5 w-3.5 text-[#4F46E5]" />
            Automatic monitoring requires an active cloud scheduler & database worker; manual scans,
            Test Scan, and AI Discovery run live on demand.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSourceDefaults({});
              setSourceModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Add Career Source
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAgentModalOpen(true)}
          >
            <Bot className="mr-1.5 h-3.5 w-3.5" />
            New Search Agent
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSmartImportOpen(true)}
          >
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Smart Import
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRunAutonomousDiscovery(undefined, "my_sources")}
            disabled={busyKey === "scan_my_sources" || busyKey === "discover_now"}
          >
            {busyKey === "scan_my_sources" ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Globe className="mr-1.5 h-3.5 w-3.5" />
            )}
            Scan My Sources
          </Button>
          <Button
            size="sm"
            onClick={() => void handleRunAutonomousDiscovery(undefined, "autonomous")}
            disabled={busyKey === "discover_now" || busyKey === "scan_my_sources"}
          >
            {busyKey === "discover_now" ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="mr-1.5 h-3.5 w-3.5" />
            )}
            Discover Internships
          </Button>
        </div>
      </div>

      {bannerMessage ? (
        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs",
            bannerMessage.tone === "success" && "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
            bannerMessage.tone === "error" && "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
            bannerMessage.tone === "info" && "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
          )}
        >
          <span className="flex items-center gap-2">
            {bannerMessage.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            {bannerMessage.text}
          </span>
          <button
            type="button"
            className="text-[11px] font-medium underline"
            onClick={() => setBannerMessage(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Newly Discovered", value: bundle.metrics.newlyDiscovered },
          { label: "Verified Open", value: bundle.metrics.verifiedOpen },
          { label: "Eligible Matches", value: bundle.metrics.eligible },
          { label: "Needs Review", value: bundle.metrics.needsReview },
          { label: "Active Sources", value: bundle.metrics.activeSources },
          { label: "Applications Tracked", value: bundle.internshipApplications.length },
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
        {INTERNSHIP_SECTIONS.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSectionChange(tab.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-[#4F46E5] text-white"
                  : "bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* SECTION: OVERVIEW */}
      {activeSection === "overview" ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Search & View Toolbar */}
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter by role, company, or location..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#64748B]" />
                  <select
                    aria-label="Filter publication status"
                    value={gateFilter}
                    onChange={(e) => setGateFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
                  >
                    <option value="all">All Gates</option>
                    <option value="verified_open">Verified Open</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="review_queue">Review Queue</option>
                    <option value="closed">Archived / Closed</option>
                  </select>
                  <select
                    aria-label="Filter eligibility"
                    value={eligibilityFilter}
                    onChange={(e) => setEligibilityFilter(e.target.value)}
                    className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
                  >
                    <option value="all">All Eligibility</option>
                    <option value="eligible">Eligible</option>
                    <option value="potentially_eligible">Potentially Eligible</option>
                    <option value="not_eligible">Not Eligible</option>
                  </select>
                </div>
                <div className="flex items-center rounded-md border border-[#E2E8F0] p-0.5">
                  {(
                    [
                      { id: "cards", icon: LayoutGrid, label: "Cards" },
                      { id: "table", icon: Table2, label: "Table" },
                      { id: "list", icon: List, label: "List" },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        aria-label={`${mode.label} view`}
                        onClick={() => setViewMode(mode.id)}
                        className={cn(
                          "rounded px-2 py-1 text-xs",
                          viewMode === mode.id
                            ? "bg-[#EEF2FF] text-[#4F46E5]"
                            : "text-[#64748B] hover:text-[#0F172A]"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            {/* Discovered Feed */}
            {filteredResults.length === 0 ? (
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="flex flex-col items-center justify-center space-y-2 py-12 text-center">
                  <Briefcase className="h-8 w-8 text-[#94A3B8]" />
                  <p className="text-sm font-medium text-[#0F172A]">
                    No discovered internships yet
                  </p>
                  <p className="max-w-md text-xs text-[#64748B]">
                    Add a company career source or click Discover Internships to search verified
                    public sources matched to your profile.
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
                      Add Career Source
                    </Button>
                    <Button size="sm" onClick={() => void handleRunAutonomousDiscovery()}>
                      Discover Internships
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : viewMode === "table" ? (
              <Card className="overflow-x-auto border-[#E2E8F0] bg-white shadow-none">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Role & Company</th>
                      <th className="px-3 py-2.5 font-medium">Location</th>
                      <th className="px-3 py-2.5 font-medium">Deadline</th>
                      <th className="px-3 py-2.5 font-medium">Status</th>
                      <th className="px-3 py-2.5 font-medium">Match</th>
                      <th className="px-3 py-2.5 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredResults.map((item) => (
                      <tr key={item.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedResult(item)}
                            className="font-medium text-[#0F172A] hover:text-[#4F46E5] hover:underline"
                          >
                            {item.title}
                          </button>
                          <div className="text-[11px] text-[#64748B]">{item.company_name}</div>
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {item.location_text ?? item.work_mode}
                        </td>
                        <td className="px-3 py-2.5 text-[#475569]">
                          {formatDateLabel(item.deadline_date)}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant={gateBadgeVariant(item.publication_gate)}>
                            {item.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#0F172A]">
                          {item.relevance_score ?? "—"}%
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => void handleQuickResultAction(item.id, "save")}
                            >
                              Save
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
                          <Badge variant={gateBadgeVariant(item.publication_gate)}>
                            {item.publication_gate.replace(/_/g, " ")}
                          </Badge>
                        </div>

                        {item.short_summary ? (
                          <p className="line-clamp-2 text-xs text-[#64748B]">{item.short_summary}</p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge variant="outline">{item.eligibility_status.replace(/_/g, " ")}</Badge>
                          {item.relevance_score !== null ? (
                            <Badge variant="brand">Match {item.relevance_score}%</Badge>
                          ) : null}
                          {item.stipend_text ? (
                            <Badge variant="secondary">{item.stipend_text}</Badge>
                          ) : null}
                          <span className="text-[#64748B]">
                            Deadline: {formatDateLabel(item.deadline_date)}
                          </span>
                        </div>

                        {item.relevance_explanation ? (
                          <p className="rounded bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] text-[#475569]">
                            {item.relevance_explanation}
                          </p>
                        ) : null}

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => void handleQuickResultAction(item.id, "save")}
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() =>
                                void handleQuickResultAction(item.id, "track_application")
                              }
                            >
                              Track App
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setSelectedResult(item)}
                            >
                              Prep & Details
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

          {/* Right Column: Daily Report & Source Health */}
          <div className="space-y-4">
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                    <FileSpreadsheet className="h-4 w-4 text-[#4F46E5]" />
                    Daily Internship Report
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-[11px]"
                    onClick={() => void handleGenerateReport()}
                    disabled={busyKey === "generate_report"}
                  >
                    <RefreshCw
                      className={cn("mr-1 h-3 w-3", busyKey === "generate_report" && "animate-spin")}
                    />
                    Refresh
                  </Button>
                </div>
                <CardDescription className="text-[11px] text-[#64748B]">
                  {bundle.latestReport
                    ? `Latest brief (${bundle.latestReport.report_date})`
                    : "Generate an on-demand internship discovery summary"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {bundle.latestReport ? (
                  <>
                    <p className="text-[#334155]">{bundle.latestReport.report_payload.summary}</p>
                    <div className="grid grid-cols-2 gap-2 rounded-md bg-[#F8FAFC] p-2.5 text-[11px]">
                      <div>New: {bundle.latestReport.new_count}</div>
                      <div>Verified Open: {bundle.latestReport.verified_open_count}</div>
                      <div>Eligible: {bundle.latestReport.eligible_count}</div>
                      <div>Sources Scanned: {bundle.latestReport.sources_scanned}</div>
                    </div>
                  </>
                ) : (
                  <p className="text-[#64748B]">
                    No report generated yet. Click Refresh to compile a current snapshot.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                    <Radio className="h-4 w-4 text-[#2563EB]" />
                    Monitored Sources ({bundle.sources.length})
                  </CardTitle>
                  <button
                    type="button"
                    className="text-[11px] font-medium text-[#4F46E5] hover:underline"
                    onClick={() => handleSectionChange("career-sources")}
                  >
                    Manage
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {bundle.sources.length === 0 ? (
                  <p className="text-[#64748B]">
                    No career pages monitored yet. Add any company career URL dynamically.
                  </p>
                ) : (
                  bundle.sources.slice(0, 5).map((src) => (
                    <div
                      key={src.id}
                      className="flex items-center justify-between rounded-md border border-[#F1F5F9] px-2.5 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#0F172A]">
                          {src.organization_name}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {src.adapter_name} · {src.scan_frequency}
                        </p>
                      </div>
                      <Badge variant={healthBadgeVariant(src.status)}>
                        {src.status.replace(/_/g, " ")}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION: MY CAREER SOURCES */}
      {activeSection === "career-sources" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Dynamic Career Source Manager
              </h2>
              <p className="text-xs text-[#64748B]">
                Add any official company career page, Greenhouse/Lever board, RSS feed, or
                university portal at runtime with zero code changes.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setSourceDefaults({});
                setSourceModalOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Career Website
            </Button>
          </div>

          {bundle.sources.length === 0 ? (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="py-10 text-center text-xs text-[#64748B]">
                No custom career websites configured yet. Click Add Career Website to begin.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3">
              {bundle.sources.map((src) => {
                const safeSourceUrl = sanitizeExternalUrl(src.canonical_url);
                return (
                  <Card key={src.id} className="border-[#E2E8F0] bg-white shadow-none">
                    <CardContent className="space-y-3 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Globe className="h-4 w-4 text-[#4F46E5]" />
                            <span className="text-sm font-semibold text-[#0F172A]">
                              {src.organization_name}
                            </span>
                            <Badge variant={healthBadgeVariant(src.status)}>
                              {src.status.replace(/_/g, " ")}
                            </Badge>
                            <Badge variant="outline">v{src.active_version}</Badge>
                          </div>
                          {safeSourceUrl ? (
                            <a
                              href={safeSourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#2563EB] hover:underline"
                            >
                              {src.canonical_url}
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          ) : null}
                          <p className="text-[11px] text-[#64748B]">
                            Adapter: <span className="font-mono">{src.adapter_name}</span> · Method:{" "}
                            {src.retrieval_method} · Schedule: {src.scan_frequency} · Discoveries:{" "}
                            {src.total_discoveries} ({src.new_discoveries} new)
                          </p>
                          {src.last_error ? (
                            <p className="rounded bg-[#FEF2F2] px-2.5 py-1 text-[11px] text-[#B91C1C]">
                              {src.last_error}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            disabled={busyKey === `src_scan_now_${src.id}`}
                            onClick={() => void handleSourceAction(src, "scan_now")}
                          >
                            <RefreshCw className="mr-1 h-3 w-3" />
                            Scan Now
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-[11px]"
                            disabled={busyKey === `src_test_scan_${src.id}`}
                            onClick={() => void handleSourceAction(src, "test_scan")}
                          >
                            Test Scan
                          </Button>
                          {src.status !== "healthy" && src.status !== "active" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => void handleSourceAction(src, "repair")}
                            >
                              <Wrench className="mr-1 h-3 w-3" />
                              Repair
                            </Button>
                          ) : null}
                          {src.active_version > 1 ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-[11px]"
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
                              void handleSourceAction(
                                src,
                                src.status === "paused" ? "resume" : "pause"
                              )
                            }
                          >
                            {src.status === "paused" ? (
                              <Play className="h-3.5 w-3.5" />
                            ) : (
                              <Pause className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-[#DC2626]"
                            onClick={() => void handleDeleteSource(src)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* SECTION: AI INTERNSHIP DISCOVERY */}
      {activeSection === "ai-discovery" ? (
        <div className="space-y-5">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
                <Bot className="h-4 w-4 text-[#4F46E5]" />
                Autonomous Search-Grounded Internship Discovery
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Run Gemini with Google Search Grounding against official company portals and
                separately quarantine uncertain findings into the Review Queue.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Input
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="Optional search focus (e.g., Summer 2026 Backend Internships in Bengaluru or Remote)"
                className="min-w-[260px] flex-1 text-xs"
              />
              <Button
                size="sm"
                onClick={() => void handleRunAutonomousDiscovery()}
                disabled={busyKey === "discover_now"}
              >
                {busyKey === "discover_now" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="mr-1.5 h-3.5 w-3.5" />
                )}
                Run Discovery Now
              </Button>
            </CardContent>
          </Card>

          {/* AI Search Agents */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                AI Search Agents ({bundle.agents.length})
              </h3>
              <Button size="sm" variant="outline" onClick={() => setAgentModalOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" />
                Create Search Agent
              </Button>
            </div>
            {bundle.agents.length === 0 ? (
              <Card className="border-[#E2E8F0] bg-white shadow-none">
                <CardContent className="py-6 text-center text-xs text-[#64748B]">
                  No AI Search Agents created yet. Describe your target roles in natural language.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {bundle.agents.map((agent) => (
                  <Card key={agent.id} className="border-[#E2E8F0] bg-white shadow-none">
                    <CardContent className="space-y-2.5 p-4 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#0F172A]">{agent.name}</p>
                          <p className="text-[11px] text-[#64748B]">
                            Frequency: {agent.frequency} · Max results: {agent.max_results}
                          </p>
                        </div>
                        <Badge variant={agent.status === "active" ? "success" : "secondary"}>
                          {agent.status}
                        </Badge>
                      </div>
                      <p className="rounded bg-[#F8FAFC] p-2 text-[11px] text-[#334155]">
                        {agent.natural_language_prompt}
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleRunAutonomousDiscovery(agent.id)}
                          disabled={busyKey === `agent_run_${agent.id}`}
                        >
                          Run Now
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            void handleAgentAction(
                              agent.id,
                              agent.status === "active" ? "pause" : "activate"
                            )
                          }
                        >
                          {agent.status === "active" ? "Pause" : "Activate"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleAgentAction(agent.id, "duplicate")}
                        >
                          <Copy className="mr-1 h-3 w-3" />
                          Duplicate
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-[#DC2626]"
                          onClick={() => void handleAgentAction(agent.id, "delete")}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Strict Gate Separation: Verified Feed vs Review Queue */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                  <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
                  Verified Open Feed ({verifiedResults.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {verifiedResults.length === 0 ? (
                  <p className="text-[#64748B]">No verified open discoveries in this view.</p>
                ) : (
                  verifiedResults.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-md border border-[#E2E8F0] p-2.5"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedResult(item)}
                          className="truncate font-medium text-[#0F172A] hover:underline"
                        >
                          {item.title}
                        </button>
                        <p className="text-[11px] text-[#64748B]">
                          {item.company_name} · Match {item.relevance_score ?? "—"}%
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => setSelectedResult(item)}
                      >
                        Inspect
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                  <ShieldAlert className="h-4 w-4 text-[#D97706]" />
                  Verification & Review Queue ({reviewQueueResults.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {reviewQueueResults.length === 0 ? (
                  <p className="text-[#64748B]">
                    No unverified, closed, or suspicious items quarantined.
                  </p>
                ) : (
                  reviewQueueResults.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-2.5"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setSelectedResult(item)}
                          className="truncate font-medium text-[#0F172A] hover:underline"
                        >
                          {item.title}
                        </button>
                        <p className="text-[11px] text-[#92400E]">
                          {item.company_name} · {item.publication_gate.replace(/_/g, " ")}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => setSelectedResult(item)}
                        >
                          Verify
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => void handleQuickResultAction(item.id, "dismiss")}
                        >
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION: SOCIAL MEDIA DISCOVERY (PHASE 9) */}
      {activeSection === "social-discovery" ? (
        <SocialDiscoveryWorkspace
          domainFilter="internship"
          onSaved={() => router.refresh()}
        />
      ) : null}

      {/* SECTION: ELIGIBILITY & SKILL MATCHING + SEARCH PREFERENCES */}
      {activeSection === "eligibility-matching" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm text-[#0F172A]">
                Search, Location & Notification Preferences
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Powers explainable relevance scoring (skills, role, location, target company — never
                opaque hiring probabilities).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePreferences} className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <Label className="text-xs">Preferred Roles</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {INTERNSHIP_ROLE_OPTIONS.map((role) => {
                      const active = prefsRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          onClick={() =>
                            setPrefsRoles((prev) =>
                              prev.includes(role) ? prev.filter((x) => x !== role) : [...prev, role]
                            )
                          }
                          className={cn(
                            "rounded-md border px-2 py-1 text-[11px] transition-colors",
                            active
                              ? "border-[#4F46E5] bg-[#EEF2FF] font-medium text-[#4F46E5]"
                              : "border-[#E2E8F0] bg-white text-[#475569]"
                          )}
                        >
                          {role}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pref-locations" className="text-xs">
                    Preferred Locations (comma-separated)
                  </Label>
                  <Input
                    id="pref-locations"
                    value={prefsLocations}
                    onChange={(e) => setPrefsLocations(e.target.value)}
                    placeholder="e.g., Bengaluru, Remote, Hyderabad, San Francisco"
                    className="text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={allowRemote}
                      onCheckedChange={(v) => setAllowRemote(Boolean(v))}
                    />
                    Remote
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={allowHybrid}
                      onCheckedChange={(v) => setAllowHybrid(Boolean(v))}
                    />
                    Hybrid
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={allowOnsite}
                      onCheckedChange={(v) => setAllowOnsite(Boolean(v))}
                    />
                    Onsite
                  </label>
                  <label className="flex items-center gap-1.5">
                    <Checkbox
                      checked={paidOnly}
                      onCheckedChange={(v) => setPaidOnly(Boolean(v))}
                    />
                    Paid Only
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="min-stipend" className="text-[11px]">
                      Min Stipend
                    </Label>
                    <Input
                      id="min-stipend"
                      type="number"
                      min={0}
                      value={minStipend}
                      onChange={(e) => setMinStipend(e.target.value)}
                      placeholder="Optional"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="min-rel" className="text-[11px]">
                      Min Match %
                    </Label>
                    <Input
                      id="min-rel"
                      type="number"
                      min={0}
                      max={100}
                      value={minRelevance}
                      onChange={(e) => setMinRelevance(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="notify-mode" className="text-[11px]">
                      Notify Mode
                    </Label>
                    <select
                      id="notify-mode"
                      value={notifyMode}
                      onChange={(e) =>
                        setNotifyMode(e.target.value as "immediate" | "daily_digest" | "weekly_digest")
                      }
                      className="h-8 w-full rounded-md border border-[#E2E8F0] bg-white px-2 text-xs"
                    >
                      <option value="immediate">Immediate</option>
                      <option value="daily_digest">Daily Digest</option>
                      <option value="weekly_digest">Weekly Digest</option>
                    </select>
                  </div>
                </div>

                <Button type="submit" size="sm" disabled={busyKey === "save_prefs"}>
                  {busyKey === "save_prefs" ? "Saving..." : "Save Search Preferences"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="text-sm text-[#0F172A]">
                Eligibility & Skill Match Breakdown
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Inspect matching skills and skill gaps across discovered roles.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {bundle.results.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="space-y-1.5 rounded-lg border border-[#E2E8F0] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedResult(item)}
                      className="font-semibold text-[#0F172A] hover:underline"
                    >
                      {item.title} — {item.company_name}
                    </button>
                    <Badge variant="brand">{item.relevance_score ?? 0}% match</Badge>
                  </div>
                  <p className="text-[11px] text-[#64748B]">
                    {item.relevance_explanation ?? "Evaluate against your skills in details view."}
                  </p>
                  {item.skill_match?.missingRequired?.length ? (
                    <p className="text-[11px] text-[#B45309]">
                      Missing required skills: {item.skill_match.missingRequired.slice(0, 5).join(", ")}
                    </p>
                  ) : null}
                </div>
              ))}
              {bundle.results.length === 0 ? (
                <p className="text-[#64748B]">
                  Discover or scan an internship source to view skill matching explanations.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: APPLICATION TRACKER + REFERRALS */}
      {activeSection === "applications" ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Internship Application Pipeline ({bundle.internshipApplications.length})
              </h2>
              <p className="text-xs text-[#64748B]">
                Synchronized directly with your canonical Opportunity Tracker pipeline.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={appViewMode === "table" ? "default" : "outline"}
                onClick={() => setAppViewMode("table")}
              >
                Table
              </Button>
              <Button
                size="sm"
                variant={appViewMode === "kanban" ? "default" : "outline"}
                onClick={() => setAppViewMode("kanban")}
              >
                Kanban
              </Button>
            </div>
          </div>

          {appViewMode === "table" ? (
            <Card className="overflow-x-auto border-[#E2E8F0] bg-white shadow-none">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Role & Organization</th>
                    <th className="px-3 py-2.5 font-medium">Deadline</th>
                    <th className="px-3 py-2.5 font-medium">Priority</th>
                    <th className="px-3 py-2.5 font-medium">Stage</th>
                    <th className="px-3 py-2.5 font-medium">Workspace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {bundle.internshipApplications.map((opp: OpportunityRecord) => (
                    <tr key={opp.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#0F172A]">{opp.title}</p>
                        <p className="text-[11px] text-[#64748B]">{opp.organization}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[#475569]">
                        {formatDateLabel(opp.deadline_date)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline">{opp.priority}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Stage for ${opp.title}`}
                          value={opp.application_status}
                          disabled={busyKey === `app_${opp.id}`}
                          onChange={(e) =>
                            void handleUpdateAppStatus(opp.id, e.target.value as ApplicationStatus)
                          }
                          className="h-7 rounded border border-[#E2E8F0] bg-white px-2 text-xs"
                        >
                          {APPLICATION_STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/opportunities/${opp.id}`}
                          className="text-[#4F46E5] hover:underline"
                        >
                          Open Record
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {bundle.internshipApplications.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-[#64748B]">
                        No internship applications tracked yet. Save any discovered internship or use
                        Track App to begin.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-4 xl:grid-cols-7">
              {APPLICATION_STAGES.map((stage) => {
                const items = bundle.internshipApplications.filter(
                  (o) => o.application_status === stage.id
                );
                return (
                  <Card key={stage.id} className="border-[#E2E8F0] bg-[#F8FAFC] shadow-none">
                    <CardHeader className="p-3 pb-1.5">
                      <CardTitle className="flex items-center justify-between text-xs text-[#0F172A]">
                        <span>{stage.label}</span>
                        <Badge variant="secondary">{items.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 p-2.5">
                      {items.map((opp) => (
                        <div
                          key={opp.id}
                          className="rounded-md border border-[#E2E8F0] bg-white p-2 text-[11px]"
                        >
                          <Link
                            href={`/opportunities/${opp.id}`}
                            className="font-medium text-[#0F172A] hover:underline"
                          >
                            {opp.title}
                          </Link>
                          <p className="text-[#64748B]">{opp.organization}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Referral & Outreach Assistant */}
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                <Users className="h-4 w-4 text-[#4F46E5]" />
                Referral & Outreach Contacts ({bundle.referrals.length})
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Track referral contacts and optionally draft polite, profile-tailored outreach notes
                with Gemini.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <form onSubmit={handleCreateReferral} className="grid gap-2.5 sm:grid-cols-4">
                <Input
                  required
                  value={refCompany}
                  onChange={(e) => setRefCompany(e.target.value)}
                  placeholder="Company name"
                  className="h-8 text-xs"
                />
                <Input
                  value={refRole}
                  onChange={(e) => setRefRole(e.target.value)}
                  placeholder="Role title (optional)"
                  className="h-8 text-xs"
                />
                <Input
                  required
                  value={refContact}
                  onChange={(e) => setRefContact(e.target.value)}
                  placeholder="Contact name"
                  className="h-8 text-xs"
                />
                <Input
                  value={refContactRole}
                  onChange={(e) => setRefContactRole(e.target.value)}
                  placeholder="Contact role"
                  className="h-8 text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-4">
                  <label className="flex items-center gap-2 text-xs text-[#475569]">
                    <Checkbox
                      checked={refGenerateDraft}
                      onCheckedChange={(v) => setRefGenerateDraft(Boolean(v))}
                    />
                    Generate personalized outreach draft with Gemini
                  </label>
                  <Button type="submit" size="sm" disabled={busyKey === "create_referral"}>
                    Add Referral Contact
                  </Button>
                </div>
              </form>

              {bundle.referrals.length > 0 ? (
                <div className="space-y-2">
                  {bundle.referrals.map((ref) => (
                    <div
                      key={ref.id}
                      className="space-y-1.5 rounded-lg border border-[#E2E8F0] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-semibold text-[#0F172A]">{ref.contact_name}</span>{" "}
                          <span className="text-[#64748B]">
                            at {ref.company_name}
                            {ref.role_title ? ` (${ref.role_title})` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">
                            {ref.referral_status.replace(/_/g, " ")}
                          </Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-1.5 text-[#DC2626]"
                            onClick={() => void handleDeleteReferral(ref.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      {ref.draft_message ? (
                        <p className="whitespace-pre-wrap rounded bg-[#F8FAFC] p-2 text-[11px] text-[#334155]">
                          {ref.draft_message}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* SECTION: TARGET COMPANIES */}
      {activeSection === "target-companies" ? (
        <div className="space-y-5">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                <Building2 className="h-4 w-4 text-[#4F46E5]" />
                Your Followed Organizations ({bundle.watchlist.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {bundle.watchlist.length === 0 ? (
                <p className="text-[#64748B]">
                  No organizations followed yet. Pick from the catalog below or add any career site.
                </p>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {bundle.watchlist.map((org) => (
                    <div
                      key={org.id}
                      className="flex items-center justify-between rounded-lg border border-[#E2E8F0] p-3"
                    >
                      <div>
                        <p className="font-semibold text-[#0F172A]">{org.organization_name}</p>
                        <p className="text-[11px] text-[#64748B]">{org.group_name}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {org.career_website ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              setSourceDefaults({
                                company: org.organization_name,
                                url: org.career_website ?? "",
                              });
                              setSourceModalOpen(true);
                            }}
                          >
                            Monitor Careers
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px] text-[#DC2626]"
                          onClick={() => void handleUnfollowCompany(org.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2">
            {bundle.suggestedCompanies.map((grp) => (
              <Card key={grp.group} className="border-[#E2E8F0] bg-white shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-[#0F172A]">{grp.group}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {grp.companies.map((c) => {
                    const followed = watchlistNameSet.has(c.name.toLowerCase());
                    return (
                      <div
                        key={c.name}
                        className="flex items-center justify-between rounded border border-[#F1F5F9] px-2.5 py-2"
                      >
                        <div>
                          <p className="font-medium text-[#0F172A]">{c.name}</p>
                          <p className="truncate text-[11px] text-[#64748B]">{c.careerWebsite}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant={followed ? "secondary" : "outline"}
                            disabled={followed || busyKey === `follow_${c.name}`}
                            className="h-7 px-2 text-[11px]"
                            onClick={() =>
                              void handleFollowCompany({
                                name: c.name,
                                officialWebsite: c.officialWebsite,
                                careerWebsite: c.careerWebsite,
                                group: grp.group,
                              })
                            }
                          >
                            {followed ? "Followed" : "+ Follow"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              setSourceDefaults({ company: c.name, url: c.careerWebsite });
                              setSourceModalOpen(true);
                            }}
                          >
                            Monitor
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* SECTION: DISCOVERY HISTORY */}
      {activeSection === "history" ? (
        <div className="space-y-4">
          <Card className="border-[#E2E8F0] bg-white shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-sm text-[#0F172A]">
                <History className="h-4 w-4 text-[#4F46E5]" />
                Source Scan Runs ({bundle.scanRuns.length})
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Immutable audit log of baseline test scans, incremental source updates, and errors.
              </CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-y border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                  <tr>
                    <th className="px-3 py-2 font-medium">Started</th>
                    <th className="px-3 py-2 font-medium">Mode</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Candidates</th>
                    <th className="px-3 py-2 font-medium">New</th>
                    <th className="px-3 py-2 font-medium">Verified / Review</th>
                    <th className="px-3 py-2 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {bundle.scanRuns.map((run) => (
                    <tr key={run.id}>
                      <td className="px-3 py-2 text-[#475569]">
                        {formatDateLabel(run.started_at)}
                      </td>
                      <td className="px-3 py-2 text-[#0F172A]">
                        {run.is_test_scan ? "Test Scan" : run.is_baseline ? "Baseline" : "Incremental"}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            run.status === "completed"
                              ? "success"
                              : run.status === "limited"
                                ? "warning"
                                : "error"
                          }
                        >
                          {run.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2">{run.candidates_found}</td>
                      <td className="px-3 py-2">{run.new_count}</td>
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
                      <td colSpan={7} className="px-3 py-8 text-center text-[#64748B]">
                        No source scan runs recorded yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Modals & Detail Drawer */}
      <AddCareerSourceModal
        open={sourceModalOpen}
        onOpenChange={setSourceModalOpen}
        defaultUrl={sourceDefaults.url}
        defaultCompanyName={sourceDefaults.company}
        onCreated={() => void refreshBundle()}
      />
      <CreateSearchAgentModal
        open={agentModalOpen}
        onOpenChange={setAgentModalOpen}
        onCreated={() => void refreshBundle()}
      />
      <SmartImportModal
        open={smartImportOpen}
        onOpenChange={setSmartImportOpen}
        onSaved={() => void refreshBundle()}
      />
      <InternshipResultDrawer
        result={selectedResult}
        open={Boolean(selectedResult)}
        onOpenChange={(open) => {
          if (!open) setSelectedResult(null);
        }}
        onActionDone={() => void refreshBundle()}
      />
    </div>
  );
}
