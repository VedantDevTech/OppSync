"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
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

export function SocialDiscoveryWorkspace({
  domainFilter = "all",
  initialBundle = null,
  onSaved,
}: SocialDiscoveryWorkspaceProps) {
  const [bundle, setBundle] = useState<SocialDiscoveryBundle | null>(initialBundle);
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

  // Channel watchlist form
  const [channelUrl, setChannelUrl] = useState("");
  const [channelCategory, setChannelCategory] =
    useState<YouTubeChannelCategory>("mixed");
  const [addingChannel, setAddingChannel] = useState(false);
  const [discovering, setDiscovering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [activeDomainFilter, setActiveDomainFilter] = useState<
    "all" | "internship" | "hackathon" | "event"
  >(domainFilter);

  const loadBundle = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/social");
      if (!res.ok) return;
      const json = (await res.json()) as { data?: SocialDiscoveryBundle };
      if (json?.data) {
        setBundle(json.data);
      }
    } catch {
      // Non-blocking error
    }
  }, []);

  useEffect(() => {
    if (initialBundle) return;
    let active = true;
    fetch("/api/v1/social")
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { data?: SocialDiscoveryBundle } | null) => {
        if (active && json?.data) {
          setBundle(json.data);
        }
      })
      .catch(() => {
        // Ignore silent fetch issue
      });
    return () => {
      active = false;
    };
  }, [initialBundle]);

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
            importTab === "announcement_text" || importTab === "social_url"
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
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Channel action failed.");
      if (action === "scan_now") {
        setNotice(
          `Channel scan complete: ${json.data?.videosFetched ?? 0} fetched, ${json.data?.skippedPrefilter ?? 0} skipped by metadata pre-filter, ${json.data?.opportunitiesFound ?? 0} opportunities saved.`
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

  async function handleAutonomousSocialDiscover() {
    setDiscovering(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/social/discover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customFocus:
            domainFilter === "all"
              ? "tech internships hackathons developer conferences"
              : `${domainFilter} official announcements`,
        }),
      });
      const json = (await res.json()) as {
        data?: {
          youtubeChannelsScanned: number;
          youtubeVideosAnalyzed: number;
          itemsSaved: number;
          searchMode: string;
          limitationNote: string | null;
        };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Discovery failed.");
      setNotice(
        `Scanned ${json.data?.youtubeChannelsScanned ?? 0} YouTube channel(s) (${json.data?.youtubeVideosAnalyzed ?? 0} analyzed) in ${json.data?.searchMode} mode -> ${json.data?.itemsSaved ?? 0} candidates recorded.${json.data?.limitationNote ? ` ${json.data.limitationNote}` : ""}`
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
    action: "save_to_tracker" | "dismiss"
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
      const json = (await res.json()) as {
        data?: { opportunityId?: string };
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Result update failed.");
      setNotice(
        action === "save_to_tracker"
          ? "Saved candidate cleanly into canonical Opportunity Tracker."
          : "Dismissed item from social feed."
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
    (r) => r.publication_gate === "verified_open" || r.publication_gate === "upcoming"
  );
  const reviewItems = filteredResults.filter(
    (r) => r.publication_gate === "review_queue"
  );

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
                Discover opportunities across public YouTube channels/roundup videos,
                Telegram public channels, event posters, and shared social posts with
                mandatory official organizer cross-verification before entering Verified Open.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={
                  bundle?.youtubeApiConfigured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }
              >
                {bundle?.youtubeApiConfigured
                  ? "YouTube Data API v3 Active"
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
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[#475569]">
            <p>
              <strong className="text-[#0F172A]">Official Cross-Verification Gate:</strong>{" "}
              Social announcements or YouTube mentions never unlock{" "}
              <span className="font-medium text-[#0F172A]">Verified Open</span> on their own —
              candidates without corroborating official URLs remain quarantined inside Review Queue.
              {" "}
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
            label: "Verified Social Leads",
            value: verifiedItems.length,
            sub: "Official organizer corroborated",
          },
          {
            label: "Needs Official Verification",
            value: reviewItems.length,
            sub: "Quarantined social-only signals",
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

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Import YouTube Video / Social Post / Poster */}
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <Sparkles className="h-4 w-4 text-[#4F46E5]" />
              Import YouTube Video, Social Post, Text or Poster
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Supports multi-opportunity YouTube roundups with timestamps, public Telegram{" "}
              <code className="text-[11px]">t.me/s/</code> feeds, pasted LinkedIn/Instagram announcements, and poster images.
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
                      ? "Public YouTube Video or Shorts URL"
                      : "Public Social Post / Telegram Channel URL"}
                  </Label>
                  <Input
                    id={`social-url-${domainFilter}`}
                    placeholder={
                      importTab === "youtube_video"
                        ? "https://www.youtube.com/watch?v=..."
                        : "https://t.me/s/channelname or public LinkedIn/post URL"
                    }
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    required
                  />
                </div>
              ) : null}

              {importTab === "social_url" || importTab === "announcement_text" ? (
                <div className="space-y-1.5">
                  <Label htmlFor={`social-text-${domainFilter}`}>
                    {importTab === "social_url"
                      ? "Optional Announcement Text Fallback (for login-walled LinkedIn / Instagram posts)"
                      : "Announcement Text"}
                  </Label>
                  <textarea
                    id={`social-text-${domainFilter}`}
                    rows={4}
                    placeholder="Paste announcement caption, official registration links, deadline, and eligibility details..."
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
                    Hackathon / Event Poster or Social Screenshot (PNG, JPEG, WebP · max 10 MB)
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
                    Use multimodal Gemini Video AI when 20 RPD quota allows (auto-falls back to metadata text extraction)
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

        {/* YouTube Channels Watchlist */}
        <Card className="border-[#E2E8F0] bg-white shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm text-[#0F172A]">
              <Youtube className="h-4 w-4 text-rose-600" />
              YouTube Channels &amp; Metadata Pre-Filter Watchlist
            </CardTitle>
            <CardDescription className="text-xs text-[#64748B]">
              Channels are checked via metadata pre-filtering before invoking Gemini so irrelevant videos cost zero AI tokens.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="https://www.youtube.com/@GoogleDevelopers"
                value={channelUrl}
                onChange={(e) => setChannelUrl(e.target.value)}
                className="min-w-[210px] flex-1"
              />
              <select
                value={channelCategory}
                onChange={(e) => setChannelCategory(e.target.value as YouTubeChannelCategory)}
                className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A]"
                aria-label="YouTube channel category"
              >
                <option value="mixed">All Topics</option>
                <option value="internships">Internships</option>
                <option value="hackathons">Hackathons</option>
                <option value="events">Tech Events</option>
                <option value="official_company">Official Company</option>
                <option value="career_creator">Career Creator</option>
              </select>
              <Button
                type="button"
                size="sm"
                disabled={addingChannel || !channelUrl.trim()}
                onClick={() => void handleAddChannel(channelUrl, undefined, channelCategory, true)}
              >
                {addingChannel ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                )}
                Add Channel
              </Button>
            </div>

            {/* Suggested Official Channels */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[#64748B]">
                Suggested Official Developer Channels (review &amp; click to follow)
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
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {(bundle?.youtubeChannels ?? []).map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#0F172A]">{ch.channel_name}</span>
                        <Badge variant="outline" className="text-[10px]">
                          {ch.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        Evaluated {ch.videos_evaluated_count} · Extracted{" "}
                        {ch.opportunities_extracted_count}
                      </p>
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
      </div>

      {/* Discovery Results Feed: Verified vs Quarantined */}
      <Card className="border-[#E2E8F0] bg-white shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm text-[#0F172A]">
                Social &amp; YouTube Discovery Inbox ({filteredResults.length})
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B]">
                Separates official-link verified candidates from unverified social-only signals cleanly.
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

          {/* Review Queue Feed */}
          <div className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Quarantined Review Queue — Awaiting Official Verification ({reviewItems.length})
            </h3>
            {reviewItems.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-3 text-[#64748B]">
                Review Queue is clear. Any social-only rumor without an official registration link is isolated here before reaching your active feed.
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
          {(bundle?.videosProcessed ?? []).length > 0 ? (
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
                        Score {v.prefilter_score}/100 · {v.analysis_mode}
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
    item.publication_gate === "verified_open" || item.publication_gate === "upcoming";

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
          {item.source_video_timestamp ? (
            <Badge variant="outline" className="text-[10px]">
              @ {item.source_video_timestamp}
            </Badge>
          ) : null}
          <Badge
            variant="outline"
            className={
              isVerified
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px]"
                : "border-amber-200 bg-amber-50 text-amber-800 text-[10px]"
            }
          >
            {isVerified ? "Verified Official" : "Review Queue"}
          </Badge>
        </div>
      </div>

      {item.short_summary ? (
        <p className="text-[11px] text-[#475569] line-clamp-2">{item.short_summary}</p>
      ) : null}

      <p className="text-[11px] text-[#64748B]">
        {item.deadline_date ? `Deadline: ${item.deadline_date}` : "Deadline: Unknown"} ·{" "}
        Relevance: {item.relevance_score ?? "N/A"}/100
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
        {item.social_post_url ? (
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
