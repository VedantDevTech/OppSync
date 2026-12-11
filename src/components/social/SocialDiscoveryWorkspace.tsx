"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Youtube,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  SocialDiscoveryBundle,
  SocialDiscoveryResultRecord,
  YouTubeChannelCategory,
} from "@/types/social";

interface SocialDiscoveryWorkspaceProps {
  domainFilter?: "all" | "internship" | "hackathon" | "event";
  initialBundle?: SocialDiscoveryBundle | null;
  onSaved?: () => void;
}

type ImportTab = "youtube_video" | "social_url" | "announcement_text" | "poster_image";
type WorkspaceSection =
  | "overview"
  | "discover"
  | "youtube"
  | "linkedin"
  | "instagram"
  | "followed_sources"
  | "review_queue"
  | "history"
  | "settings";

function buildSafeTimestampedVideoUrl(
  videoUrl: string | null | undefined,
  ts: string | null | undefined
): string | null {
  if (!videoUrl || !ts) return null;
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(ts.trim());
  if (!m) return null;
  const totalSec =
    Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  if (totalSec <= 0) return null;
  try {
    const u = new URL(videoUrl);
    if (!u.hostname.includes("youtube.com") && u.hostname !== "youtu.be") {
      return null;
    }
    u.searchParams.set("t", `${totalSec}s`);
    return u.toString();
  } catch {
    return null;
  }
}

export function SocialDiscoveryWorkspace({
  domainFilter = "all",
  initialBundle = null,
  onSaved,
}: SocialDiscoveryWorkspaceProps) {
  const [bundle, setBundle] = useState<SocialDiscoveryBundle | null>(initialBundle);
  const [section, setSection] = useState<WorkspaceSection>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Import state
  const [importTab, setImportTab] = useState<ImportTab>("youtube_video");
  const [importUrl, setImportUrl] = useState("");
  const [importText, setImportText] = useState("");
  const [preferVideoAi, setPreferVideoAi] = useState(true);
  const [posterBase64, setPosterBase64] = useState<string | null>(null);
  const [posterMime, setPosterMime] = useState<string | null>(null);
  const [posterName, setPosterName] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // YouTube Channel Watchlist form
  const [channelUrl, setChannelUrl] = useState("");
  const [channelCategory, setChannelCategory] =
    useState<YouTubeChannelCategory>("mixed");
  const [channelPriority, setChannelPriority] = useState<number>(5);
  const [channelKeywords, setChannelKeywords] = useState("");
  const [addingChannel, setAddingChannel] = useState(false);

  // Intelligent YouTube Search
  const [ytQuery, setYtQuery] = useState("");
  const [ytSearchType, setYtSearchType] = useState<"video" | "channel">("video");
  const [ytSearchLoading, setYtSearchLoading] = useState(false);
  const [ytSearchResults, setYtSearchResults] = useState<{
    source: string;
    unitsConsumed: number;
    note: string | null;
    items: Array<{
      title: string;
      url: string;
      snippet: string;
      publishedDate: string | null;
    }>;
  } | null>(null);

  // Social source form (Telegram/Community/Public URLs)
  const [socialSourceUrl, setSocialSourceUrl] = useState("");
  const [socialSourceOrg, setSocialSourceOrg] = useState("");
  const [addingSource, setAddingSource] = useState(false);

  // Settings form state
  const [prefEnableYt, setPrefEnableYt] = useState(
    initialBundle?.preferences.enable_youtube_discovery ?? true
  );
  const [prefEnableSocial, setPrefEnableSocial] = useState(
    initialBundle?.preferences.enable_public_social_signals ?? true
  );
  const [prefMetadataFilter, setPrefMetadataFilter] = useState(
    initialBundle?.preferences.youtube_metadata_prefilter ?? true
  );
  const [prefCrossVerify, setPrefCrossVerify] = useState(
    initialBundle?.preferences.auto_cross_verify_official ?? true
  );
  const [prefMultimodal, setPrefMultimodal] = useState(
    initialBundle?.preferences.prefer_multimodal_video ?? true
  );
  const [prefNotifyMode, setPrefNotifyMode] = useState<
    "instant" | "daily_digest" | "weekly" | "muted"
  >(initialBundle?.preferences.notify_mode ?? "daily_digest");
  const [prefThreshold, setPrefThreshold] = useState(
    initialBundle?.preferences.min_relevance_threshold ?? 35
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [discovering, setDiscovering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeDomainFilter, setActiveDomainFilter] = useState<
    "all" | "internship" | "hackathon" | "event"
  >(domainFilter);

  const syncPrefsFromBundle = useCallback((b: SocialDiscoveryBundle) => {
    setPrefEnableYt(b.preferences.enable_youtube_discovery);
    setPrefEnableSocial(b.preferences.enable_public_social_signals);
    setPrefMetadataFilter(b.preferences.youtube_metadata_prefilter);
    setPrefCrossVerify(b.preferences.auto_cross_verify_official);
    setPrefMultimodal(b.preferences.prefer_multimodal_video);
    setPrefNotifyMode(b.preferences.notify_mode);
    setPrefThreshold(b.preferences.min_relevance_threshold);
  }, []);

  const loadBundle = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/social");
      if (!res.ok) return;
      const json = (await res.json()) as { data?: SocialDiscoveryBundle };
      if (json?.data) {
        setBundle(json.data);
        syncPrefsFromBundle(json.data);
      }
    } catch {
      // Non-blocking
    }
  }, [syncPrefsFromBundle]);

  useEffect(() => {
    if (initialBundle) {
      return;
    }
    let active = true;
    fetch("/api/v1/social")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: SocialDiscoveryBundle } | null) => {
        if (active && json?.data) {
          setBundle(json.data);
          syncPrefsFromBundle(json.data);
        }
      })
      .catch(() => {
        // Ignore silent load error
      });
    return () => {
      active = false;
    };
  }, [initialBundle, syncPrefsFromBundle]);

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inputType: importTab,
          url:
            importTab === "youtube_video" || importTab === "social_url"
              ? importUrl.trim() || null
              : null,
          rawText:
            importTab === "announcement_text" ||
            importTab === "social_url" ||
            importTab === "youtube_video"
              ? importText.trim() || null
              : null,
          imageBase64: importTab === "poster_image" ? posterBase64 : null,
          imageMimeType: importTab === "poster_image" ? posterMime : null,
          imageFileName: importTab === "poster_image" ? posterName : null,
          targetDomainHint: domainFilter === "all" ? "auto" : domainFilter,
          preferMultimodalVideo: preferVideoAi,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          savedResults: SocialDiscoveryResultRecord[];
          accessLimitationNote: string | null;
          analysisMode: string;
        };
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to import social signal.");
      }

      const count = json.data?.savedResults?.length ?? 0;
      const modeLabel = json.data?.analysisMode ?? "complete";
      const limitNote = json.data?.accessLimitationNote
        ? ` (${json.data.accessLimitationNote})`
        : "";
      setNotice(
        `Extracted and cross-verified ${count} candidate item(s) via ${modeLabel}${limitNote}`
      );
      setImportUrl("");
      setImportText("");
      await loadBundle();
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Social import failed.");
    } finally {
      setImporting(false);
    }
  }

  async function handlePosterFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("Poster image exceeds the 10 MB limit.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      setPosterBase64(res);
      setPosterMime(file.type || "image/png");
      setPosterName(file.name);
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  }

  async function handleAddChannel(
    urlToAdd: string,
    nameToAdd?: string,
    cat: YouTubeChannelCategory = channelCategory,
    scanNow = true
  ) {
    setAddingChannel(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const parsedKeywords = channelKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await fetch("/api/v1/social/youtube/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelUrl: urlToAdd.trim(),
          channelName: nameToAdd,
          category: cat,
          targetDomainScope:
            domainFilter === "all"
              ? ["internship", "hackathon", "event"]
              : [domainFilter],
          scanFrequency: "daily",
          priorityLevel: channelPriority,
          customKeywords: parsedKeywords,
          preferVideoAi,
          runInitialScan: scanNow,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          channel: { channel_name: string };
          initialScan?: {
            videosFetched: number;
            skippedPrefilter: number;
            analyzed: number;
            opportunitiesFound: number;
            note: string | null;
          } | null;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Failed to follow channel.");
      const scanInfo = json.data?.initialScan;
      setNotice(
        scanInfo
          ? `Added "${json.data?.channel.channel_name}": fetched ${scanInfo.videosFetched} videos, skipped ${scanInfo.skippedPrefilter} irrelevant via pre-filter, analyzed ${scanInfo.analyzed}, extracted ${scanInfo.opportunitiesFound} items.${scanInfo.note ? ` ${scanInfo.note}` : ""}`
          : `Added YouTube channel "${json.data?.channel.channel_name}" to watchlist.`
      );
      setChannelUrl("");
      setChannelKeywords("");
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Channel add failed.");
    } finally {
      setAddingChannel(false);
    }
  }

  async function handleChannelAction(
    id: string,
    action: "scan_now" | "pause" | "resume" | "delete"
  ) {
    setBusyId(id);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/social/youtube/channels/${id}`, {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers:
          action === "delete" ? undefined : { "Content-Type": "application/json" },
        body: action === "delete" ? undefined : JSON.stringify({ action }),
      });
      const json = (await res.json()) as {
        data?: {
          videosFetched?: number;
          skippedPrefilter?: number;
          analyzed?: number;
          opportunitiesFound?: number;
          note?: string | null;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Channel update failed.");
      if (action === "scan_now") {
        setNotice(
          `Channel scan complete: ${json.data?.videosFetched ?? 0} fetched, ${json.data?.skippedPrefilter ?? 0} skipped by metadata pre-filter, ${json.data?.opportunitiesFound ?? 0} opportunities saved.${json.data?.note ? ` ${json.data.note}` : ""}`
        );
      } else {
        setNotice(`YouTube channel updated (${action}).`);
      }
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Channel update failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleYouTubeSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!ytQuery.trim()) return;
    setYtSearchLoading(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social/youtube/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: ytQuery.trim(),
          type: ytSearchType,
          maxResults: 6,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          source: string;
          unitsConsumed: number;
          note: string | null;
          items: Array<{
            title: string;
            url: string;
            snippet: string;
            publishedDate: string | null;
          }>;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "YouTube search failed.");
      setYtSearchResults(json.data ?? null);
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "YouTube search failed.");
    } finally {
      setYtSearchLoading(false);
    }
  }

  async function handleAddSocialSource(e: React.FormEvent) {
    e.preventDefault();
    if (!socialSourceUrl.trim()) return;
    setAddingSource(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: socialSourceUrl.trim(),
          organizationName: socialSourceOrg.trim() || "Public Social Source",
          scanFrequency: "daily",
          runTestScan: false,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Failed to add social source.");
      setNotice("Added public social source to monitoring watchlist.");
      setSocialSourceUrl("");
      setSocialSourceOrg("");
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add source.");
    } finally {
      setAddingSource(false);
    }
  }

  async function handleSocialSourceAction(id: string, action: "delete" | "pause" | "resume") {
    setBusyId(id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/social/sources/${id}`, {
        method: action === "delete" ? "DELETE" : "PATCH",
        headers: action === "delete" ? undefined : { "Content-Type": "application/json" },
        body: action === "delete" ? undefined : JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("Could not update social source.");
      setNotice(`Social source updated (${action}).`);
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enableYouTubeDiscovery: prefEnableYt,
          enablePublicSocialSignals: prefEnableSocial,
          youtubeMetadataPrefilter: prefMetadataFilter,
          autoCrossVerifyOfficial: prefCrossVerify,
          preferMultimodalVideo: prefMultimodal,
          notifyMode: prefNotifyMode,
          minRelevanceThreshold: prefThreshold,
        }),
      });
      if (!res.ok) throw new Error("Failed to save monitoring preferences.");
      setNotice("Saved Social & YouTube monitoring settings.");
      await loadBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleAutonomousSocialDiscover() {
    setDiscovering(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = (await res.json()) as {
        data?: {
          youtubeChannelsScanned: number;
          youtubeVideosAnalyzed: number;
          itemsSaved: number;
          searchMode: string;
          providersUsed?: string[];
          limitationNote: string | null;
          transparency?: {
            youtube?: { searchResultsRetrieved: number; opportunitiesExtracted: number; officiallyVerified: number };
            linkedin?: { searchResultsRetrieved: number; opportunitiesExtracted: number; officiallyVerified: number };
            instagram?: { searchResultsRetrieved: number; opportunitiesExtracted: number; officiallyVerified: number };
          };
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Discovery failed.");
      const provText =
        json.data?.providersUsed && json.data.providersUsed.length > 0
          ? ` via ${json.data.providersUsed.join(", ")}`
          : "";
      const yt = json.data?.transparency?.youtube;
      const li = json.data?.transparency?.linkedin;
      const ig = json.data?.transparency?.instagram;
      const breakdown =
        yt || li || ig
          ? ` [YouTube: ${yt?.opportunitiesExtracted ?? 0} from ${yt?.searchResultsRetrieved ?? 0} videos | LinkedIn: ${li?.opportunitiesExtracted ?? 0} from ${li?.searchResultsRetrieved ?? 0} posts | Instagram: ${ig?.opportunitiesExtracted ?? 0} from ${ig?.searchResultsRetrieved ?? 0} posts]`
          : "";
      setNotice(
        `Analyzed ${json.data?.youtubeVideosAnalyzed ?? 0} YouTube video(s) + ${json.data?.youtubeChannelsScanned ?? 0} followed channel(s)${provText} -> ${json.data?.itemsSaved ?? 0} deduplicated candidates recorded.${breakdown}${json.data?.limitationNote ? ` ${json.data.limitationNote}` : ""}`
      );
      await loadBundle();
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Discovery sweep failed.");
    } finally {
      setDiscovering(false);
    }
  }

  async function handleResultAction(
    resultId: string,
    action: "save_to_tracker" | "dismiss" | "reverify"
  ) {
    setBusyId(resultId);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/social/results/${resultId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          alsoCreateCalendar: action === "save_to_tracker",
          alsoCreateReminders: action === "save_to_tracker",
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Result update failed.");
      setNotice(
        action === "save_to_tracker"
          ? "Saved candidate cleanly into canonical Opportunity Tracker."
          : action === "dismiss"
          ? "Dismissed item from social feed."
          : "Marked verification timestamp cleanly."
      );
      await loadBundle();
      onSaved?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  const filteredResults = useMemo(() => {
    const items = bundle?.results ?? [];
    if (activeDomainFilter === "all") return items;
    return items.filter((item) => {
      const focus = String(item.extracted_details?.domainFocus ?? "");
      return focus === activeDomainFilter || focus === "other" || !focus;
    });
  }, [bundle?.results, activeDomainFilter]);

  const verifiedItems = filteredResults.filter(
    (r) =>
      (r.publication_gate === "verified_open" || r.publication_gate === "upcoming") &&
      r.fee_classification !== "mandatory_paid"
  );
  const reviewItems = filteredResults.filter(
    (r) =>
      r.publication_gate === "review_queue" ||
      r.publication_gate === "suspicious" ||
      r.fee_classification === "mandatory_paid"
  );
  const linkedinItems = filteredResults.filter((r) => r.social_platform === "linkedin");
  const instagramItems = filteredResults.filter((r) => r.social_platform === "instagram");

  const subsections: Array<{
    id: WorkspaceSection;
    label: string;
    icon: typeof Layers;
    count?: number;
  }> = [
    { id: "overview", label: "Overview", icon: Layers },
    { id: "discover", label: "Discover", icon: Search },
    {
      id: "youtube",
      label: "YouTube",
      icon: Youtube,
      count: bundle?.youtubeChannels.length,
    },
    { id: "linkedin", label: "LinkedIn", icon: Share2, count: linkedinItems.length },
    { id: "instagram", label: "Instagram", icon: ImageIcon, count: instagramItems.length },
    {
      id: "followed_sources",
      label: "Followed Sources",
      icon: Plus,
      count: bundle?.sources.length,
    },
    {
      id: "review_queue",
      label: "Review Queue",
      icon: ShieldAlert,
      count: reviewItems.length,
    },
    {
      id: "history",
      label: "Discovery History",
      icon: History,
      count: bundle?.recentJobs?.length,
    },
    { id: "settings", label: "Monitoring Settings", icon: Settings2 },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Honest Status Banner */}
      <Card className="border-[#E2E8F0] bg-white shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base text-[#0F172A]">
                <Share2 className="h-4 w-4 text-[#4F46E5]" />
                YouTube &amp; Public Social Media Discovery (Phase 9 Active)
              </CardTitle>
              <CardDescription className="mt-1 text-xs text-[#64748B]">
                Multi-API intelligence powered by RSS-first YouTube polling, Serper/Tavily/Exa
                indexed discovery, Groq/Gemini extraction, and mandatory official verification.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={
                  bundle?.youtubeApiConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }
              >
                {bundle?.youtubeApiConfigured
                  ? `YouTube Data API v3 (${bundle.youtubeQuota?.unitsUsedToday ?? 0}/${bundle.youtubeQuota?.dailyLimitUnits ?? 10000} units)`
                  : "Public Atom / oEmbed Pre-Filter Active"}
              </Badge>
              <Button
                size="sm"
                onClick={() => void handleAutonomousSocialDiscover()}
                disabled={discovering}
              >
                {discovering ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Scan Channels &amp; Social Feeds
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pt-0 text-xs">
          {/* Subsection Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pb-3">
            {subsections.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={section === tab.id ? "default" : "outline"}
                  onClick={() => setSection(tab.id)}
                  className="h-7 gap-1.5 px-2.5 text-[11px]"
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                  {typeof tab.count === "number" ? (
                    <span className="rounded bg-black/10 px-1 text-[10px]">{tab.count}</span>
                  ) : null}
                </Button>
              );
            })}
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[#475569]">
            <p>
              <strong className="text-[#0F172A]">Official Verification Boundary:</strong>{" "}
              Social announcements or YouTube mentions never unlock{" "}
              <span className="font-medium text-[#0F172A]">Verified Open</span> alone —
              uncorroborated posts, mandatory-fee promos, or suspicious links stay quarantined inside{" "}
              <span className="font-medium text-[#0F172A]">Review Queue</span>.{" "}
              {bundle?.youtubeAccessNote}
            </p>
          </div>

          {notice ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          ) : null}
          {errorMsg ? (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Metrics Row */}
      {section === "overview" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Followed YouTube Channels",
              value: bundle?.summary.totalYouTubeChannels ?? 0,
              sub: `${bundle?.summary.activeYouTubeChannels ?? 0} active monitors`,
            },
            {
              label: "Pre-Filter Token Savings",
              value: `${bundle?.summary.videosSkippedByPrefilter ?? 0} skipped`,
              sub: `${bundle?.summary.videosAnalyzedWithAi ?? 0} relevant analyzed`,
            },
            {
              label: "Verified Free Leads",
              value: verifiedItems.length,
              sub: "Official organizer corroborated",
            },
            {
              label: "Quarantined Review Queue",
              value: reviewItems.length,
              sub: "Social-only / fee / risk flagged",
            },
          ].map((kpi) => (
            <Card key={kpi.label} className="border-[#E2E8F0] bg-white shadow-none">
              <CardContent className="p-4">
                <p className="text-[11px] font-medium text-[#64748B]">{kpi.label}</p>
                <p className="mt-1 text-xl font-semibold text-[#0F172A]">{kpi.value}</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{kpi.sub}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {/* Discover / Manual Smart Import + YouTube Channel Manager */}
      {(section === "overview" || section === "discover" || section === "youtube") && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Import YouTube Video / Social Post / Poster */}
          {(section === "overview" || section === "discover") && (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
                  <Sparkles className="h-4 w-4 text-[#4F46E5]" />
                  Smart Import: YouTube, Social URL, Text or Poster
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Supports multi-opportunity YouTube roundups with verified timestamps, public Telegram{" "}
                  <code className="text-[11px]">t.me/s/</code>, LinkedIn/Instagram pasted announcements, and posters.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "youtube_video", label: "YouTube Video", icon: Youtube },
                      { id: "social_url", label: "Social Post URL", icon: Share2 },
                      { id: "announcement_text", label: "Paste Text", icon: Sparkles },
                      { id: "poster_image", label: "Poster / Screenshot", icon: ImageIcon },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <Button
                        key={t.id}
                        type="button"
                        size="sm"
                        variant={importTab === t.id ? "default" : "outline"}
                        onClick={() => setImportTab(t.id)}
                      >
                        <Icon className="mr-1.5 h-3.5 w-3.5" />
                        {t.label}
                      </Button>
                    );
                  })}
                </div>

                <form onSubmit={handleImport} className="space-y-3">
                  {importTab === "youtube_video" || importTab === "social_url" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor={`social-url-${domainFilter}`}>
                        {importTab === "youtube_video"
                          ? "Public YouTube Video, Shorts, or Live URL"
                          : "Public Social Post / Telegram Channel URL"}
                      </Label>
                      <Input
                        id={`social-url-${domainFilter}`}
                        placeholder={
                          importTab === "youtube_video"
                            ? "https://www.youtube.com/watch?v=... or youtu.be/..."
                            : "https://t.me/s/channelname or public LinkedIn/Instagram URL"
                        }
                        value={importUrl}
                        onChange={(e) => setImportUrl(e.target.value)}
                        required
                      />
                    </div>
                  ) : null}

                  {importTab === "social_url" ||
                  importTab === "announcement_text" ||
                  importTab === "youtube_video" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor={`social-text-${domainFilter}`}>
                        {importTab === "youtube_video"
                          ? "Optional Manual Transcript / Notes (recommended if video captions are restricted)"
                          : importTab === "social_url"
                          ? "Optional Announcement Text Fallback (for login-walled LinkedIn / Instagram posts)"
                          : "Announcement Text"}
                      </Label>
                      <textarea
                        id={`social-text-${domainFilter}`}
                        rows={3}
                        placeholder="Paste announcement caption, transcript, official links, deadlines, and fee notes..."
                        value={importText}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setImportText(e.target.value)
                        }
                        className="w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
                        required={importTab === "announcement_text"}
                      />
                    </div>
                  ) : null}

                  {importTab === "poster_image" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor={`poster-file-${domainFilter}`}>
                        Hackathon / Event Poster or Screenshot (PNG, JPEG, WebP · max 10 MB)
                      </Label>
                      <Input
                        id={`poster-file-${domainFilter}`}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePosterFileChange}
                        required={!posterBase64}
                      />
                      {posterName ? (
                        <p className="text-[11px] text-[#475569]">Loaded: {posterName}</p>
                      ) : null}
                    </div>
                  ) : null}

                  {importTab === "youtube_video" ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id={`pref-vid-${domainFilter}`}
                        checked={preferVideoAi}
                        onChange={(e) => setPreferVideoAi(e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1] text-[#4F46E5] focus:ring-[#4F46E5]"
                      />
                      <Label
                        htmlFor={`pref-vid-${domainFilter}`}
                        className="text-[11px] text-[#475569]"
                      >
                        Try multimodal Gemini Video AI first (auto-falls back to captions + Groq/Gemini text router)
                      </Label>
                    </div>
                  ) : null}

                  <Button type="submit" size="sm" disabled={importing}>
                    {importing ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Video className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Extract &amp; Cross-Verify Official Links
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* Bounded YouTube Intelligent Search (Discover Tab) */}
          {section === "discover" && (
            <Card className="border-[#E2E8F0] bg-white shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
                  <Search className="h-4 w-4 text-[#4F46E5]" />
                  Bounded YouTube Intelligent Search
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Uses search_cache first (0 units). Intentional live <code>search.list</code> costs 100 units and automatically falls back to Serper/Tavily above 85% budget.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <form onSubmit={handleYouTubeSearch} className="flex flex-wrap gap-2">
                  <Input
                    placeholder="Google Summer of Code 2026 OR AI hackathon..."
                    value={ytQuery}
                    onChange={(e) => setYtQuery(e.target.value)}
                    className="min-w-[180px] flex-1"
                  />
                  <select
                    value={ytSearchType}
                    onChange={(e) => setYtSearchType(e.target.value as "video" | "channel")}
                    className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs text-[#0F172A]"
                    aria-label="YouTube search type"
                  >
                    <option value="video">Videos</option>
                    <option value="channel">Channels</option>
                  </select>
                  <Button type="submit" size="sm" disabled={ytSearchLoading || !ytQuery.trim()}>
                    {ytSearchLoading ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Search
                  </Button>
                </form>

                {ytSearchResults ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    <p className="text-[11px] text-[#64748B]">
                      Source: <strong>{ytSearchResults.source}</strong> ({ytSearchResults.unitsConsumed} units)
                      {ytSearchResults.note ? ` · ${ytSearchResults.note}` : ""}
                    </p>
                    {ytSearchResults.items.map((item) => (
                      <div
                        key={item.url}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[#0F172A] hover:underline"
                          >
                            {item.title}
                          </a>
                          <p className="truncate text-[11px] text-[#64748B]">{item.snippet}</p>
                        </div>
                        {ytSearchType === "channel" ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() =>
                              void handleAddChannel(item.url, item.title, "mixed", false)
                            }
                          >
                            Follow
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              setImportTab("youtube_video");
                              setImportUrl(item.url);
                            }}
                          >
                            Import
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          )}

          {/* YouTube Channels Watchlist */}
          {(section === "overview" || section === "youtube") && (
            <Card className={`border-[#E2E8F0] bg-white shadow-none ${section === "youtube" ? "lg:col-span-2" : ""}`}>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
                  <Youtube className="h-4 w-4 text-rose-600" />
                  YouTube Channels &amp; RSS-First Watchlist
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Polls zero-unit public Atom XML feeds first, batches 1-unit metadata only for new uploads, and filters irrelevant clips before invoking AI.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid gap-2 sm:grid-cols-12">
                  <Input
                    placeholder="https://www.youtube.com/@GoogleDevelopers or @handle or UC..."
                    value={channelUrl}
                    onChange={(e) => setChannelUrl(e.target.value)}
                    className="sm:col-span-5"
                  />
                  <select
                    value={channelCategory}
                    onChange={(e) => setChannelCategory(e.target.value as YouTubeChannelCategory)}
                    className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] sm:col-span-3"
                    aria-label="YouTube channel category"
                  >
                    <option value="mixed">All Topics</option>
                    <option value="internships">Internships</option>
                    <option value="hackathons">Hackathons</option>
                    <option value="events">Tech Events</option>
                    <option value="official_company">Official Company</option>
                    <option value="career_creator">Career Creator</option>
                  </select>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={channelPriority}
                    onChange={(e) => setChannelPriority(Number(e.target.value) || 5)}
                    title="Priority (1-10)"
                    aria-label="Channel priority"
                    className="sm:col-span-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={addingChannel || !channelUrl.trim()}
                    onClick={() => void handleAddChannel(channelUrl, undefined, channelCategory, true)}
                    className="sm:col-span-3"
                  >
                    {addingChannel ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Add Channel
                  </Button>
                </div>

                <Input
                  placeholder="Optional custom keywords (comma-separated, e.g. GSoC, intern, cloud)"
                  value={channelKeywords}
                  onChange={(e) => setChannelKeywords(e.target.value)}
                />

                {/* Suggested Official Channels */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Suggested Official Developer Channels (click to follow)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(bundle?.suggestedYouTubeChannels ?? []).map((sug) => {
                      const already = (bundle?.youtubeChannels ?? []).some(
                        (c) =>
                          c.channel_handle?.toLowerCase() === sug.channelHandle.toLowerCase() ||
                          c.channel_name.toLowerCase() === sug.channelName.toLowerCase()
                      );
                      return (
                        <Button
                          key={sug.channelHandle}
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={already || addingChannel}
                          onClick={() =>
                            void handleAddChannel(sug.channelUrl, sug.channelName, sug.category, false)
                          }
                          className="h-7 text-[11px]"
                        >
                          {already ? "Following" : `+ ${sug.channelName}`}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Saved Channels */}
                {(bundle?.youtubeChannels ?? []).length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center text-[#64748B]">
                    No YouTube channels added yet. Follow an official developer or career channel above.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {(bundle?.youtubeChannels ?? []).map((ch) => (
                      <div
                        key={ch.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#0F172A]">{ch.channel_name}</span>
                            <Badge variant="outline" className="text-[10px]">
                              {ch.status}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              P{ch.priority_level ?? 5}
                            </Badge>
                            <span className="text-[10px] text-[#64748B]">{ch.scan_frequency}</span>
                          </div>
                          <p className="text-[11px] text-[#64748B]">
                            Evaluated {ch.videos_evaluated_count} · Extracted{" "}
                            {ch.opportunities_extracted_count}
                            {ch.last_successful_scan_at
                              ? ` · Last OK: ${new Date(ch.last_successful_scan_at).toLocaleDateString()}`
                              : ""}
                          </p>
                          {ch.last_error ? (
                            <p className="text-[10px] text-rose-600">Health note: {ch.last_error}</p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === ch.id}
                            onClick={() => void handleChannelAction(ch.id, "scan_now")}
                            className="h-7 px-2 text-[11px]"
                          >
                            {busyId === ch.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              "Scan"
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === ch.id}
                            onClick={() =>
                              void handleChannelAction(
                                ch.id,
                                ch.status === "paused" ? "resume" : "pause"
                              )
                            }
                            className="h-7 px-2 text-[11px]"
                            title={ch.status === "paused" ? "Resume" : "Pause"}
                          >
                            {ch.status === "paused" ? (
                              <Play className="h-3 w-3" />
                            ) : (
                              <Pause className="h-3 w-3" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyId === ch.id}
                            onClick={() => void handleChannelAction(ch.id, "delete")}
                            className="h-7 px-2 text-[11px] text-rose-600"
                            title="Remove channel"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Followed Public Social Sources Tab */}
      {section === "followed_sources" ? (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-[#0F172A]">
              Followed Public Social Sources ({bundle?.sources.length ?? 0})
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Monitor public Telegram channel previews (<code>t.me/s/...</code>), RSS/Atom announcement feeds, and public community pages without login bypasses.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <form onSubmit={handleAddSocialSource} className="grid gap-2 sm:grid-cols-12">
              <Input
                placeholder="https://t.me/s/yourchannel or public feed URL"
                value={socialSourceUrl}
                onChange={(e) => setSocialSourceUrl(e.target.value)}
                required
                className="sm:col-span-6"
              />
              <Input
                placeholder="Organization / Community Name"
                value={socialSourceOrg}
                onChange={(e) => setSocialSourceOrg(e.target.value)}
                className="sm:col-span-4"
              />
              <Button type="submit" size="sm" disabled={addingSource} className="sm:col-span-2">
                {addingSource ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Add Source"}
              </Button>
            </form>

            {(bundle?.sources ?? []).length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center text-[#64748B]">
                No custom social feeds added yet.
              </p>
            ) : (
              <div className="space-y-2">
                {(bundle?.sources ?? []).map((src) => (
                  <div
                    key={src.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[#0F172A]">{src.organization_name}</p>
                      <p className="truncate text-[11px] text-[#64748B]">{src.canonical_url}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[10px]">
                        {src.status}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === src.id}
                        onClick={() =>
                          void handleSocialSourceAction(
                            src.id,
                            src.status === "paused" ? "resume" : "pause"
                          )
                        }
                        className="h-7 px-2 text-[11px]"
                      >
                        {src.status === "paused" ? "Resume" : "Pause"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === src.id}
                        onClick={() => void handleSocialSourceAction(src.id, "delete")}
                        className="h-7 px-2 text-[11px] text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* LinkedIn / Instagram Dedicated Subsections */}
      {(section === "linkedin" || section === "instagram") && (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm capitalize text-[#0F172A]">
              {section} Public Signal Feed (
              {section === "linkedin" ? linkedinItems.length : instagramItems.length})
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              {section === "linkedin"
                ? "Publicly indexed LinkedIn posts via Serper/Tavily/Exa and manual pastes. Auth-walled profile or session scraping is strictly disabled."
                : "Publicly indexed Instagram posts/reels and poster uploads. Private accounts or incomplete captions are explicitly marked."}
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            {(section === "linkedin" ? linkedinItems : instagramItems).length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center text-[#64748B]">
                No {section} signals collected yet. Click &ldquo;Scan Channels &amp; Social Feeds&rdquo; or paste a post/poster under Discover.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {(section === "linkedin" ? linkedinItems : instagramItems).map((item) => (
                  <SocialResultCard
                    key={item.id}
                    item={item}
                    busy={busyId === item.id}
                    onSave={() => void handleResultAction(item.id, "save_to_tracker")}
                    onDismiss={() => void handleResultAction(item.id, "dismiss")}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Discovery History Tab */}
      {section === "history" && (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <Clock className="h-4 w-4 text-[#4F46E5]" />
              Social &amp; YouTube Discovery History
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Execution history for autonomous multi-API sweeps and YouTube pre-filter runs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {bundle?.latestReport ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                <p className="font-semibold text-[#0F172A]">
                  Latest Social Intelligence Report ({bundle.latestReport.report_date})
                </p>
                <p className="mt-1 text-[#475569]">
                  {String(
                    (bundle.latestReport.report_payload as { summary?: string })?.summary ??
                      `Scanned ${bundle.latestReport.sources_scanned} source(s).`
                  )}
                </p>
              </div>
            ) : null}

            {(bundle?.recentJobs ?? []).length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-center text-[#64748B]">
                No discovery jobs logged yet.
              </p>
            ) : (
              <div className="space-y-2">
                {(bundle?.recentJobs ?? []).map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]"
                  >
                    <div>
                      <span className="font-medium text-[#0F172A]">{job.job_type}</span>
                      <span className="ml-2 text-[#64748B]">
                        Results: {job.results_count} · {new Date(job.created_at).toLocaleString()}
                      </span>
                      {job.error_detail ? (
                        <p className="text-[10px] text-amber-700">{job.error_detail}</p>
                      ) : null}
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      {job.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Monitoring Settings Tab */}
      {section === "settings" && (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <Settings2 className="h-4 w-4 text-[#4F46E5]" />
              Social &amp; YouTube Monitoring Preferences
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Control RSS pre-filtering, official verification enforcement, multimodal YouTube AI usage, and notification alerts.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            <form onSubmit={handleSavePreferences} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    id: "pref-yt",
                    checked: prefEnableYt,
                    onChange: setPrefEnableYt,
                    label: "Enable YouTube Channel & Video Discovery",
                  },
                  {
                    id: "pref-soc",
                    checked: prefEnableSocial,
                    onChange: setPrefEnableSocial,
                    label: "Enable Public Indexed LinkedIn/Instagram Signals",
                  },
                  {
                    id: "pref-meta",
                    checked: prefMetadataFilter,
                    onChange: setPrefMetadataFilter,
                    label: "Apply Zero-Token Metadata Pre-Filter Before AI",
                  },
                  {
                    id: "pref-verify",
                    checked: prefCrossVerify,
                    onChange: setPrefCrossVerify,
                    label: "Require Official Organizer Cross-Verification",
                  },
                  {
                    id: "pref-mm",
                    checked: prefMultimodal,
                    onChange: setPrefMultimodal,
                    label: "Prefer Multimodal Gemini Video AI When Quota Allows",
                  },
                ].map((opt) => (
                  <label key={opt.id} className="flex items-center gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
                    <input
                      type="checkbox"
                      checked={opt.checked}
                      onChange={(e) => opt.onChange(e.target.checked)}
                      className="h-4 w-4 rounded border-[#CBD5E1] text-[#4F46E5]"
                    />
                    <span className="text-[#0F172A]">{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="pref-notify-mode">Notification Mode (verified discoveries by default)</Label>
                  <select
                    id="pref-notify-mode"
                    value={prefNotifyMode}
                    onChange={(e) =>
                      setPrefNotifyMode(
                        e.target.value as "instant" | "daily_digest" | "weekly" | "muted"
                      )
                    }
                    className="w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                  >
                    <option value="instant">Instant (verified high-relevance only)</option>
                    <option value="daily_digest">Daily Digest</option>
                    <option value="weekly">Weekly Summary</option>
                    <option value="muted">Muted</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pref-threshold">Minimum Relevance Pre-Filter Score (0–100)</Label>
                  <Input
                    id="pref-threshold"
                    type="number"
                    min={0}
                    max={100}
                    value={prefThreshold}
                    onChange={(e) => setPrefThreshold(Number(e.target.value) || 35)}
                  />
                </div>
              </div>

              <Button type="submit" size="sm" disabled={savingPrefs}>
                {savingPrefs ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : null}
                Save Preferences
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Discovery Results Feed: Verified vs Quarantined */}
      {(section === "overview" || section === "discover" || section === "youtube" || section === "review_queue") && (
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm text-[#0F172A]">
                  Social &amp; YouTube Discovery Inbox ({filteredResults.length})
                </CardTitle>
                <CardDescription className="text-xs text-[#64748B]">
                  Separates officially corroborated free leads from social-only, mandatory-fee, or risk-flagged items.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1">
                {(["all", "internship", "hackathon", "event"] as const).map((f) => (
                  <Button
                    key={f}
                    type="button"
                    size="sm"
                    variant={activeDomainFilter === f ? "default" : "outline"}
                    onClick={() => setActiveDomainFilter(f)}
                    className="h-7 px-2.5 text-[11px] capitalize"
                  >
                    {f}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 text-xs">
            {/* Verified Open Feed */}
            {section !== "review_queue" ? (
              <div className="space-y-2.5">
                <h3 className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Verified From Official Corroboration ({verifiedItems.length})
                </h3>
                {verifiedItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[#64748B]">
                    No social leads have confirmed official organizer corroboration yet.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {verifiedItems.map((item) => (
                      <SocialResultCard
                        key={item.id}
                        item={item}
                        busy={busyId === item.id}
                        onSave={() => void handleResultAction(item.id, "save_to_tracker")}
                        onDismiss={() => void handleResultAction(item.id, "dismiss")}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {/* Review Queue Feed */}
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                Quarantined Review Queue — Awaiting Official Verification ({reviewItems.length})
              </h3>
              {reviewItems.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[#64748B]">
                  Review Queue is clear. Unverified social claims, mandatory paid fees, and suspicious links are isolated here before reaching your verified feed.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {reviewItems.map((item) => (
                    <SocialResultCard
                      key={item.id}
                      item={item}
                      busy={busyId === item.id}
                      onSave={() => void handleResultAction(item.id, "save_to_tracker")}
                      onDismiss={() => void handleResultAction(item.id, "dismiss")}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Video Pre-Filter History */}
            {(bundle?.videosProcessed ?? []).length > 0 && section !== "review_queue" ? (
              <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
                <p className="font-semibold text-[#0F172A]">
                  Recent YouTube Metadata Pre-Filter Audit ({bundle?.videosProcessed.length})
                </p>
                <div className="space-y-1.5">
                  {bundle?.videosProcessed.slice(0, 6).map((v) => (
                    <div
                      key={v.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-medium text-[#0F172A]">{v.title}</span>
                        <span className="ml-2 text-[#64748B]">
                          Score {v.prefilter_score}/100 · {v.analysis_method ?? v.analysis_mode}
                          {v.model_used ? ` (${v.model_used})` : ""}
                        </span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {v.prefilter_status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function SocialResultCard({
  item,
  busy,
  onSave,
  onDismiss,
}: {
  item: SocialDiscoveryResultRecord;
  busy: boolean;
  onSave: () => void;
  onDismiss: () => void;
}) {
  const isVerified =
    (item.publication_gate === "verified_open" || item.publication_gate === "upcoming") &&
    item.fee_classification !== "mandatory_paid";
  const isSuspicious =
    item.publication_gate === "suspicious" ||
    item.verification_status === "suspicious";
  const jumpUrl = buildSafeTimestampedVideoUrl(
    item.social_post_url,
    item.source_video_timestamp
  );

  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-[#0F172A]">{item.title}</p>
          <p className="text-[11px] text-[#475569]">{item.company_name}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {item.social_platform ? (
            <Badge variant="outline" className="text-[10px] uppercase">
              {item.social_platform}
            </Badge>
          ) : null}
          {item.fee_classification && item.fee_classification !== "unknown" ? (
            <Badge
              variant="outline"
              className={
                item.fee_classification === "mandatory_paid"
                  ? "border-rose-200 bg-rose-50 text-rose-700 text-[10px]"
                  : "border-slate-200 bg-white text-[#475569] text-[10px]"
              }
            >
              {item.fee_classification === "free"
                ? "Free"
                : item.fee_classification === "optional_paid"
                ? "Optional Paid"
                : "Mandatory Fee"}
            </Badge>
          ) : null}
          {item.source_video_timestamp ? (
            <Badge variant="outline" className="text-[10px]">
              @ {item.source_video_timestamp}
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className={
              isSuspicious
                ? "border-rose-200 bg-rose-50 text-rose-700 text-[10px]"
                : isVerified
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                : "border-amber-200 bg-amber-50 text-amber-800 text-[10px]"
            }
          >
            {isSuspicious
              ? "Risk Flagged"
              : isVerified
              ? "Verified Official"
              : "Review Queue"}
          </Badge>
        </div>
      </div>

      {item.short_summary ? (
        <p className="text-[11px] text-[#475569] line-clamp-2">{item.short_summary}</p>
      ) : null}

      {(item.risk_flags ?? []).length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {(item.risk_flags ?? []).map((flag) => (
            <Badge
              key={flag}
              variant="outline"
              className="border-rose-200 bg-rose-50 text-[10px] text-rose-700"
            >
              {flag.replace(/_/g, " ")}
            </Badge>
          ))}
        </div>
      ) : null}

      <p className="text-[11px] text-[#64748B]">
        {item.deadline_date ? `Deadline: ${item.deadline_date}` : "Deadline: Unknown"} ·{" "}
        Eligibility: {item.eligibility_status} · Relevance: {item.relevance_score ?? "N/A"}/100
      </p>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {item.saved_opportunity_id ? (
          <Link
            href={`/opportunities/${item.saved_opportunity_id}`}
            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700"
          >
            Saved in Tracker <ExternalLink className="h-3 w-3" />
          </Link>
        ) : (
          <Button size="sm" onClick={onSave} disabled={busy} className="h-7 px-2.5 text-[11px]">
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Save to Tracker"}
          </Button>
        )}
        {item.application_url ? (
          <a
            href={item.application_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F46E5] hover:underline"
          >
            Official Link <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
        {jumpUrl ? (
          <a
            href={jumpUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 hover:underline"
          >
            Jump @ {item.source_video_timestamp} <ExternalLink className="h-3 w-3" />
          </a>
        ) : item.social_post_url ? (
          <a
            href={item.social_post_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:underline"
          >
            Original Post <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
        {!item.saved_opportunity_id ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={onDismiss}
            disabled={busy}
            className="ml-auto h-7 px-2 text-[11px] text-[#64748B]"
          >
            Dismiss
          </Button>
        ) : null}
      </div>
    </div>
  );
}
