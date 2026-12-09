import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { generateSearchGroundedTextWithGemini } from "@/lib/ai/gemini-client";
import { computeContentFingerprint, wrapUntrustedSource } from "@/lib/ai/security";
import {
  extractReadableTextFromHtml,
  safeFetchPublicWebPage,
  validatePublicHttpUrlSyntax,
} from "@/lib/security/ssrf";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { analyzeDocumentOrImageWithGemini } from "@/services/ai/document-analysis.service";
import {
  extractOpportunitiesFromTextOrUrl,
  mapExtractedCategoryToSlug,
} from "@/services/ai/extraction.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import {
  classifySourceUrlType,
  verifyExtractedOpportunity,
} from "@/services/ai/verification.service";
import {
  computeNextScheduledScanAt,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import {
  detectPortalAdapter,
  isSocialOpportunityCandidateTitle,
  probeCareerSourceWithAdapter,
} from "@/services/discovery/adapters.service";
import {
  extractOpportunitiesFromYouTubeVideo,
  extractUrlsFromText,
  extractYouTubeVideoId,
  fetchSingleYouTubeVideoMetadata,
  fetchYouTubeChannelRecentVideos,
  filterOfficialCandidateUrls,
  getYouTubeAccessStatusNote,
  isYouTubeApiConfigured,
  resolveYouTubeChannelIdentity,
  scoreYouTubeMetadataRelevance,
} from "@/services/social/youtube.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";
import type {
  DiscoveryAgentRecord,
  DiscoveryReportRecord,
  DiscoverySourceRecord,
  ScanFrequency,
  SourceScanRunRecord,
} from "@/types/internships";
import {
  SUGGESTED_YOUTUBE_CHANNELS,
  type SocialDiscoveryBundle,
  type SocialDiscoveryResultRecord,
  type SocialMonitoringPreferencesRecord,
  type SocialPlatform,
  type YouTubeChannelCategory,
  type YouTubeChannelRecord,
  type YouTubeVideoProcessedRecord,
} from "@/types/social";

const SOCIAL_DEFAULT_CATEGORIES = [
  "Internships",
  "Hackathons",
  "Competitions",
  "Events",
  "Scholarships",
  "Fellowships",
  "Workshops",
  "Certifications",
  "Research Opportunities",
];

function toScanFrequency(
  freq: YouTubeChannelRecord["scan_frequency"]
): ScanFrequency {
  if (freq === "hourly" || freq === "every_6h") return "6h";
  if (freq === "every_12h") return "12h";
  return freq;
}

const SOCIAL_ONLY_HOSTS = new Set([
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "instagram.com",
  "t.me",
  "x.com",
  "twitter.com",
]);

function inferDomainFocusFromCandidate(
  candidate: ExtractedOpportunityCandidate,
  hint?: string
): "internship" | "hackathon" | "event" | "other" {
  if (hint === "internship" || hint === "hackathon" || hint === "event") {
    return hint;
  }
  const text = `${candidate.category} ${candidate.subcategory ?? ""} ${candidate.title}`.toLowerCase();
  if (/\b(intern|internship|co-op|summer analyst|apprentice|student researcher)\b/i.test(text)) {
    return "internship";
  }
  if (/\b(hackathon|hack|ideathon|datathon|buildathon|imagine cup|sparkle|techathon|competition|contest)\b/i.test(text)) {
    return "hackathon";
  }
  if (/\b(event|conference|summit|meetup|workshop|webinar|bootcamp|devfest|seminar|community day|symposium)\b/i.test(text)) {
    return "event";
  }
  return "other";
}

export function detectSocialPlatformFromUrl(url: string | null | undefined): SocialPlatform {
  if (!url) return "text";
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    if (host.includes("youtube.com") || host === "youtu.be") return "youtube";
    if (host.includes("linkedin.com")) return "linkedin";
    if (host.includes("instagram.com")) return "instagram";
    if (host === "t.me" || host.endsWith(".t.me")) return "telegram";
    if (host === "x.com" || host === "twitter.com") return "x";
    return "community";
  } catch {
    return "text";
  }
}

export async function getOrCreateSocialPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<SocialMonitoringPreferencesRecord> {
  const { data } = await supabase
    .from("social_monitoring_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) return data as SocialMonitoringPreferencesRecord;

  const { data: created } = await supabase
    .from("social_monitoring_preferences")
    .upsert({ user_id: userId }, { onConflict: "user_id" })
    .select("*")
    .single();

  return (
    (created as SocialMonitoringPreferencesRecord) ?? {
      user_id: userId,
      enable_youtube_discovery: true,
      enable_public_social_signals: true,
      youtube_metadata_prefilter: true,
      auto_cross_verify_official: true,
      prefer_multimodal_video: true,
      target_domains: ["internship", "hackathon", "event"],
      preferred_channels: [],
      excluded_keywords: ["vlog", "podcast drama", "reaction", "clickbait"],
      min_video_duration_sec: 30,
      max_video_duration_sec: 3600,
      notify_mode: "daily_digest",
      min_relevance_threshold: 35,
    }
  );
}

async function fetchUserProfileAndCareer(
  supabase: SupabaseClient,
  userId: string
): Promise<{ profile: UserProfile | null; career: CareerProfile | null }> {
  const [pRes, cRes] = await Promise.all([
    supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("career_profiles").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  return {
    profile: (pRes.data as UserProfile | null) ?? null,
    career: (cRes.data as CareerProfile | null) ?? null,
  };
}

async function persistCrossVerifiedSocialCandidate(params: {
  supabase: SupabaseClient;
  userId: string;
  candidate: ExtractedOpportunityCandidate;
  socialPlatform: SocialPlatform;
  socialPostUrl: string | null;
  sourceId?: string | null;
  sourceVideoId?: string | null;
  sourceTimestamp?: string | null;
  domainHint?: string;
  profile: UserProfile | null;
  career: CareerProfile | null;
}): Promise<SocialDiscoveryResultRecord | null> {
  const verification = await verifyExtractedOpportunity({
    supabase: params.supabase,
    userId: params.userId,
    candidate: params.candidate,
    submittedUrl:
      params.candidate.applicationUrl ??
      params.candidate.officialWebsite ??
      params.socialPostUrl,
    enableGroundingSearch: false,
  });

  const primaryUrl =
    sanitizeExternalUrl(params.candidate.applicationUrl) ??
    sanitizeExternalUrl(params.candidate.officialWebsite) ??
    sanitizeExternalUrl(params.socialPostUrl);

  let hostType = classifySourceUrlType(primaryUrl, params.candidate.organization);
  const host = (() => {
    try {
      return primaryUrl ? new URL(primaryUrl).hostname.toLowerCase().replace(/^www\./, "") : "";
    } catch {
      return "";
    }
  })();

  const isSocialOnlyUrl = !primaryUrl || SOCIAL_ONLY_HOSTS.has(host);

  // If outbound non-social official candidate URL exists, perform quick HTTP reachability check
  if (!isSocialOnlyUrl && primaryUrl && verification.status !== "officially_verified") {
    try {
      const check = await safeFetchPublicWebPage(primaryUrl, 5000);
      if (check.statusCode < 400 && hostType === "official") {
        verification.status = "officially_verified";
        verification.evidence.push({
          field: "officialCrossVerification",
          value: check.finalUrl,
          sourceUrl: check.finalUrl,
          sourceType: "official",
          evidenceExcerpt: `Cross-verified official page reachable (HTTP ${check.statusCode}).`,
          retrievedAt: new Date().toISOString(),
          verificationStatus: "verified",
        });
      }
    } catch {
      // Keep verification status honest if official link unreachable
    }
  }

  // Mandatory strict boundary: social/YouTube URLs alone NEVER grant verified_open
  if (isSocialOnlyUrl && verification.status === "officially_verified") {
    verification.status = "partially_verified";
    hostType = "third_party";
  }

  const deadlineItem = params.candidate.importantDates.find(
    (d) =>
      d.kind === "application_deadline" || d.kind === "submission_deadline"
  );
  const announcementItem = params.candidate.importantDates.find(
    (d) => d.kind === "announcement"
  );
  const regOpenItem = params.candidate.importantDates.find(
    (d) => d.kind === "registration_open"
  );

  let gate = determinePublicationGate({
    verificationStatus: verification.status,
    registrationStatus: verification.registrationStatus,
    deadlineDate: deadlineItem?.date ?? null,
  });

  if (isSocialOnlyUrl && (gate === "verified_open" || gate === "upcoming")) {
    gate = "review_queue";
  }

  const eligibility = evaluateEligibilityAgainstProfile(
    params.candidate,
    params.profile,
    params.career
  );

  const skillMatch = evaluateSkillMatch(params.candidate, params.career);

  const domainFocus = inferDomainFocusFromCandidate(
    params.candidate,
    params.domainHint
  );

  const safeTitle = params.candidate.title ?? "Untitled Discovery";
  const canonicalUrl =
    primaryUrl ??
    `social://${params.socialPlatform}/${computeContentFingerprint(
      `${params.candidate.organization ?? ""}:${safeTitle}`
    ).slice(0, 16)}`;

  const relevanceScore = Math.max(
    15,
    Math.min(
      100,
      Math.round(
        (skillMatch.relevanceScore ?? 45) * 0.65 +
          (verification.status === "officially_verified" ? 30 : 12)
      )
    )
  );

  const explanationParts = [
    `Discovered via ${params.socialPlatform.toUpperCase()}`,
    isSocialOnlyUrl
      ? "Social signal only (awaiting official organizer confirmation)"
      : verification.status === "officially_verified"
      ? "Cross-verified against official source"
      : "Queued for official review",
  ];
  if (params.sourceTimestamp) {
    explanationParts.push(`Timestamp ${params.sourceTimestamp}`);
  }

  const { data: savedRow, error: upsertErr } = await params.supabase
    .from("discovery_results")
    .upsert(
      {
        user_id: params.userId,
        domain_type: "social",
        source_id: params.sourceId ?? null,
        canonical_url: canonicalUrl,
        application_url:
          sanitizeExternalUrl(params.candidate.applicationUrl) ??
          (isSocialOnlyUrl ? null : primaryUrl),
        title: safeTitle,
        company_name: params.candidate.organization ?? "Organizer Pending Verification",
        role_category: params.candidate.category,
        short_summary: params.candidate.shortDescription,
        detailed_brief: params.candidate.detailedBrief,
        location_text: params.candidate.location,
        country: null,
        city: null,
        work_mode: params.candidate.participationMode ?? "unknown",
        duration_text: params.candidate.duration,
        stipend_text: params.candidate.stipend ?? params.candidate.prize,
        currency: params.candidate.currency,
        is_paid: !(params.candidate.isFree ?? true),
        posting_date: announcementItem?.date ?? null,
        opening_date: regOpenItem?.date ?? null,
        deadline_date: deadlineItem?.date ?? null,
        deadline_precision: deadlineItem?.precision ?? "unknown",
        verification_status: verification.status,
        registration_status: verification.registrationStatus,
        publication_gate: gate,
        eligibility_status: eligibility.status,
        eligibility_reasons: eligibility.reasons,
        skill_match: skillMatch,
        relevance_score: relevanceScore,
        relevance_explanation: explanationParts.join(" · "),
        extracted_details: {
          domainFocus,
          socialPlatform: params.socialPlatform,
          officialWebsite: sanitizeExternalUrl(params.candidate.officialWebsite),
          sourceUrls: params.candidate.sourceUrls,
          hostType,
          verificationNotes: verification.summary,
        },
        verification_evidence: verification.evidence,
        change_classification:
          gate === "review_queue" ? "requires_review" : "newly_discovered",
        social_platform: params.socialPlatform,
        social_post_url: sanitizeExternalUrl(params.socialPostUrl),
        source_video_id: params.sourceVideoId ?? null,
        source_video_timestamp: params.sourceTimestamp ?? null,
        last_verified_at: new Date().toISOString(),
      },
      { onConflict: "user_id,domain_type,canonical_url" }
    )
    .select("*")
    .single();

  if (upsertErr) {
    throw new Error(`Failed to persist social discovery result: ${upsertErr.message}`);
  }

  return (savedRow as SocialDiscoveryResultRecord) ?? null;
}

export async function addYouTubeChannelWatchlist(
  supabase: SupabaseClient,
  userId: string,
  input: {
    channelUrl: string;
    channelName?: string;
    category: YouTubeChannelCategory;
    targetDomainScope: string[];
    scanFrequency: YouTubeChannelRecord["scan_frequency"];
    preferVideoAi: boolean;
    runInitialScan: boolean;
  }
): Promise<{
  channel: YouTubeChannelRecord;
  initialScan: {
    videosFetched: number;
    skippedPrefilter: number;
    analyzed: number;
    opportunitiesFound: number;
    note: string | null;
  } | null;
}> {
  const resolved = await resolveYouTubeChannelIdentity(input.channelUrl);

  const { data: row, error } = await supabase
    .from("youtube_channels")
    .upsert(
      {
        user_id: userId,
        channel_id: resolved.channelId,
        channel_handle: resolved.channelHandle,
        channel_name: input.channelName?.trim() || resolved.channelName,
        channel_url: resolved.canonicalChannelUrl,
        rss_feed_url: resolved.rssFeedUrl,
        category: input.category,
        target_domain_scope: input.targetDomainScope,
        scan_frequency: input.scanFrequency,
        status: resolved.rssFeedUrl || isYouTubeApiConfigured() ? "active" : "limited_access",
        prefer_video_ai: input.preferVideoAi,
        next_scheduled_scan_at: computeNextScheduledScanAt(
          toScanFrequency(input.scanFrequency)
        ),
        source_health_notes: resolved.rssFeedUrl
          ? null
          : "Channel UC... ID could not be resolved yet; set YOUTUBE_API_KEY or paste a channel/UC... URL.",
      },
      { onConflict: "user_id,channel_url" }
    )
    .select("*")
    .single();

  if (error || !row) {
    throw new Error(error?.message ?? "Failed to save YouTube channel watchlist.");
  }

  const channel = row as YouTubeChannelRecord;

  if (!input.runInitialScan) {
    return { channel, initialScan: null };
  }

  const scan = await scanYouTubeChannelById(supabase, userId, channel.id);
  const { data: refreshed } = await supabase
    .from("youtube_channels")
    .select("*")
    .eq("id", channel.id)
    .single();

  return {
    channel: (refreshed as YouTubeChannelRecord) ?? channel,
    initialScan: scan,
  };
}

export async function scanYouTubeChannelById(
  supabase: SupabaseClient,
  userId: string,
  channelRowId: string
): Promise<{
  videosFetched: number;
  skippedPrefilter: number;
  analyzed: number;
  opportunitiesFound: number;
  note: string | null;
}> {
  const { data: chRow } = await supabase
    .from("youtube_channels")
    .select("*")
    .eq("id", channelRowId)
    .eq("user_id", userId)
    .single();

  if (!chRow) throw new Error("YouTube channel not found.");
  const channel = chRow as YouTubeChannelRecord;
  const prefs = await getOrCreateSocialPreferences(supabase, userId);

  const fetched = await fetchYouTubeChannelRecentVideos(channel, 6);
  if (fetched.videos.length === 0) {
    await supabase
      .from("youtube_channels")
      .update({
        last_scanned_at: new Date().toISOString(),
        next_scheduled_scan_at: computeNextScheduledScanAt(
          toScanFrequency(channel.scan_frequency)
        ),
        source_health_notes: fetched.note,
      })
      .eq("id", channel.id);
    return {
      videosFetched: 0,
      skippedPrefilter: 0,
      analyzed: 0,
      opportunitiesFound: 0,
      note: fetched.note,
    };
  }

  const videoIds = fetched.videos.map((v) => v.videoId);
  const { data: existingProcessed } = await supabase
    .from("youtube_videos_processed")
    .select("video_id")
    .eq("user_id", userId)
    .in("video_id", videoIds);
  const seenIds = new Set(
    (existingProcessed ?? []).map((r) => String((r as { video_id: string }).video_id))
  );

  const { profile, career } = await fetchUserProfileAndCareer(supabase, userId);

  let skippedPrefilter = 0;
  let analyzed = 0;
  let opportunitiesFound = 0;
  let quotaNote = fetched.note;

  // Analyze at most 2 new relevant videos per manual channel scan to protect free-tier quotas
  for (const vid of fetched.videos) {
    if (seenIds.has(vid.videoId)) continue;

    const evalRes = scoreYouTubeMetadataRelevance(vid, prefs);
    if (prefs.youtube_metadata_prefilter && !evalRes.relevant) {
      skippedPrefilter += 1;
      await supabase.from("youtube_videos_processed").upsert(
        {
          user_id: userId,
          channel_ref_id: channel.id,
          video_id: vid.videoId,
          video_url: vid.videoUrl,
          title: vid.title,
          channel_title: vid.channelTitle,
          published_at: vid.publishedAt,
          duration_seconds: vid.durationSeconds,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "skipped_irrelevant",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: "none",
          official_urls_found: filterOfficialCandidateUrls(evalRes.outboundUrls),
        },
        { onConflict: "user_id,video_id" }
      );
      continue;
    }

    if (analyzed >= 2) {
      await supabase.from("youtube_videos_processed").upsert(
        {
          user_id: userId,
          channel_ref_id: channel.id,
          video_id: vid.videoId,
          video_url: vid.videoUrl,
          title: vid.title,
          channel_title: vid.channelTitle,
          published_at: vid.publishedAt,
          duration_seconds: vid.durationSeconds,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "quota_deferred",
          prefilter_score: evalRes.score,
          prefilter_reason: "Deferred after per-scan cap (2 videos/scan) to protect quota.",
          analysis_mode: "none",
          official_urls_found: filterOfficialCandidateUrls(evalRes.outboundUrls),
        },
        { onConflict: "user_id,video_id" }
      );
      continue;
    }

    try {
      const ext = await extractOpportunitiesFromYouTubeVideo({
        supabase,
        userId,
        candidate: vid,
        availableCategories: SOCIAL_DEFAULT_CATEGORIES,
        preferMultimodalVideo: prefs.prefer_multimodal_video && channel.prefer_video_ai,
        channelRefId: channel.id,
      });

      analyzed += 1;
      let savedFromVid = 0;

      for (let i = 0; i < ext.opportunities.length; i += 1) {
        const opp = ext.opportunities[i]!;
        const tsEntry = ext.timestamps[i]?.timestamp ?? null;
        const saved = await persistCrossVerifiedSocialCandidate({
          supabase,
          userId,
          candidate: opp,
          socialPlatform: "youtube",
          socialPostUrl: vid.videoUrl,
          sourceVideoId: vid.videoId,
          sourceTimestamp: tsEntry,
          profile,
          career,
        });
        if (saved) savedFromVid += 1;
      }

      opportunitiesFound += savedFromVid;

      await supabase.from("youtube_videos_processed").upsert(
        {
          user_id: userId,
          channel_ref_id: channel.id,
          video_id: vid.videoId,
          video_url: vid.videoUrl,
          title: vid.title,
          channel_title: vid.channelTitle,
          published_at: vid.publishedAt,
          duration_seconds: vid.durationSeconds,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "analyzed",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: ext.analysisMode,
          model_used: ext.modelId,
          extracted_count: savedFromVid,
          timestamps_extracted: ext.timestamps,
          official_urls_found: ext.officialCandidateUrls,
          analyzed_at: new Date().toISOString(),
        },
        { onConflict: "user_id,video_id" }
      );
    } catch (err) {
      const safe = err instanceof AiError ? err : toSafeAiError(err);
      const isQuota = isQuotaExhaustionCode(safe.code);
      quotaNote = safe.message;
      await supabase.from("youtube_videos_processed").upsert(
        {
          user_id: userId,
          channel_ref_id: channel.id,
          video_id: vid.videoId,
          video_url: vid.videoUrl,
          title: vid.title,
          channel_title: vid.channelTitle,
          published_at: vid.publishedAt,
          duration_seconds: vid.durationSeconds,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: isQuota ? "quota_deferred" : "error",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: "none",
          error_detail: safe.message,
        },
        { onConflict: "user_id,video_id" }
      );
      if (isQuota) break;
    }
  }

  await supabase
    .from("youtube_channels")
    .update({
      last_video_id: fetched.videos[0]?.videoId ?? channel.last_video_id,
      last_scanned_at: new Date().toISOString(),
      next_scheduled_scan_at: computeNextScheduledScanAt(
        toScanFrequency(channel.scan_frequency)
      ),
      videos_evaluated_count:
        channel.videos_evaluated_count + skippedPrefilter + analyzed,
      opportunities_extracted_count:
        channel.opportunities_extracted_count + opportunitiesFound,
      source_health_notes: quotaNote,
    })
    .eq("id", channel.id);

  return {
    videosFetched: fetched.videos.length,
    skippedPrefilter,
    analyzed,
    opportunitiesFound,
    note: quotaNote,
  };
}

export async function importFromSocialOrYouTube(
  supabase: SupabaseClient,
  userId: string,
  input: {
    inputType: "youtube_video" | "social_url" | "announcement_text" | "poster_image";
    url?: string | null;
    platformHint?: SocialPlatform;
    targetDomainHint?: string;
    rawText?: string | null;
    imageBase64?: string | null;
    imageMimeType?: string | null;
    imageFileName?: string | null;
    preferMultimodalVideo?: boolean;
  }
): Promise<{
  savedResults: SocialDiscoveryResultRecord[];
  accessLimitationNote: string | null;
  analysisMode: string;
  modelUsed: string | null;
}> {
  const { profile, career } = await fetchUserProfileAndCareer(supabase, userId);

  if (input.inputType === "youtube_video") {
    if (!input.url) throw new AiError("URL_INACCESSIBLE", "YouTube URL is required.", 400);
    const meta = await fetchSingleYouTubeVideoMetadata(input.url);
    const prefs = await getOrCreateSocialPreferences(supabase, userId);
    const evalRes = scoreYouTubeMetadataRelevance(meta, prefs);

    const ext = await extractOpportunitiesFromYouTubeVideo({
      supabase,
      userId,
      candidate: meta,
      availableCategories: SOCIAL_DEFAULT_CATEGORIES,
      preferMultimodalVideo:
        input.preferMultimodalVideo ?? prefs.prefer_multimodal_video,
    });

    const savedResults: SocialDiscoveryResultRecord[] = [];
    for (let i = 0; i < ext.opportunities.length; i += 1) {
      const opp = ext.opportunities[i]!;
      const saved = await persistCrossVerifiedSocialCandidate({
        supabase,
        userId,
        candidate: opp,
        socialPlatform: "youtube",
        socialPostUrl: meta.videoUrl,
        sourceVideoId: meta.videoId,
        sourceTimestamp: ext.timestamps[i]?.timestamp ?? null,
        domainHint: input.targetDomainHint,
        profile,
        career,
      });
      if (saved) savedResults.push(saved);
    }

    await supabase.from("youtube_videos_processed").upsert(
      {
        user_id: userId,
        video_id: meta.videoId,
        video_url: meta.videoUrl,
        title: meta.title,
        channel_title: meta.channelTitle,
        published_at: meta.publishedAt,
        duration_seconds: meta.durationSeconds,
        description_excerpt: meta.description.slice(0, 500),
        prefilter_status: "analyzed",
        prefilter_score: evalRes.score,
        prefilter_reason: "Direct user YouTube import",
        analysis_mode: ext.analysisMode,
        model_used: ext.modelId,
        extracted_count: savedResults.length,
        timestamps_extracted: ext.timestamps,
        official_urls_found: ext.officialCandidateUrls,
        analyzed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,video_id" }
    );

    return {
      savedResults,
      accessLimitationNote: getYouTubeAccessStatusNote(),
      analysisMode: ext.analysisMode,
      modelUsed: ext.modelId,
    };
  }

  if (input.inputType === "poster_image") {
    if (!input.imageBase64 || !input.imageMimeType) {
      throw new AiError("UNSUPPORTED_FILE_TYPE", "Poster image file payload is required.", 400);
    }
    const imgRes = await analyzeDocumentOrImageWithGemini({
      supabase,
      userId,
      inputType: "image",
      fileName: input.imageFileName || "social-poster.png",
      mimeType: input.imageMimeType,
      fileBase64: input.imageBase64,
      availableCategories: SOCIAL_DEFAULT_CATEGORIES,
    });

    const savedResults: SocialDiscoveryResultRecord[] = [];
    for (const opp of imgRes.extracted.opportunities) {
      const saved = await persistCrossVerifiedSocialCandidate({
        supabase,
        userId,
        candidate: opp,
        socialPlatform: input.platformHint ?? "poster",
        socialPostUrl: input.url ?? null,
        domainHint: input.targetDomainHint,
        profile,
        career,
      });
      if (saved) savedResults.push(saved);
    }
    return {
      savedResults,
      accessLimitationNote: null,
      analysisMode: "multimodal_poster",
      modelUsed: imgRes.modelId,
    };
  }

  // announcement_text or social_url
  let textToAnalyze = (input.rawText ?? "").trim();
  const socialPlatform =
    input.platformHint ?? detectSocialPlatformFromUrl(input.url);
  let accessLimitationNote: string | null = null;

  if (input.inputType === "social_url") {
    if (!input.url) throw new AiError("URL_INACCESSIBLE", "Social post URL is required.", 400);
    validatePublicHttpUrlSyntax(input.url);

    // If user pasted a YouTube video link inside social_url tab, handle cleanly!
    if (extractYouTubeVideoId(input.url)) {
      return importFromSocialOrYouTube(supabase, userId, {
        ...input,
        inputType: "youtube_video",
      });
    }

    const adapter = detectPortalAdapter(input.url);
    if (
      adapter.adapterName === "linkedin_limited_portal" ||
      adapter.adapterName === "instagram_limited_portal" ||
      adapter.adapterName === "x_limited_portal"
    ) {
      accessLimitationNote =
        `${socialPlatform.toUpperCase()} restricts automated scraping without login. If no announcement text was provided, paste the post text or upload a poster screenshot so OppSync can extract & cross-verify official links cleanly.`;
      if (textToAnalyze.length < 15) {
        return {
          savedResults: [],
          accessLimitationNote,
          analysisMode: "limited_access_paste_required",
          modelUsed: null,
        };
      }
    } else {
      // Support Telegram /s/ public web channel preview or public community blog/announcement pages safely
      let fetchUrl = input.url;
      if (
        (socialPlatform === "telegram" || input.url.includes("t.me/")) &&
        !input.url.includes("/s/")
      ) {
        try {
          const parsed = new URL(input.url);
          fetchUrl = `https://t.me/s${parsed.pathname}`;
        } catch {
          // keep original URL
        }
      }

      try {
        const fetched = await safeFetchPublicWebPage(fetchUrl, 8000);
        if (fetched.statusCode < 400 && fetched.bodyText) {
          const readable = extractReadableTextFromHtml(fetched.bodyText, 12000);
          const candidateOfficialLinks = filterOfficialCandidateUrls([
            ...extractUrlsFromText(readable.text),
            ...readable.candidateLinks,
          ]).slice(0, 5);
          textToAnalyze = `${textToAnalyze}\n\nPublic Source (${fetched.finalUrl}):\nTitle: ${readable.title ?? ""}\n${readable.text.slice(0, 7000)}\nCandidate Outbound URLs: ${candidateOfficialLinks.join(", ")}`.trim();
        } else {
          accessLimitationNote = `Public endpoint returned HTTP ${fetched.statusCode}. Paste announcement text or upload a screenshot if login is required.`;
        }
      } catch (err) {
        accessLimitationNote =
          err instanceof Error
            ? `${err.message} Paste the announcement text or upload a poster screenshot to verify offline from scraping.`
            : "Could not retrieve URL directly.";
      }
    }
  }

  if (textToAnalyze.length < 15) {
    return {
      savedResults: [],
      accessLimitationNote:
        accessLimitationNote ??
        "Not enough accessible public text retrieved. Paste the announcement text or upload a screenshot/poster.",
      analysisMode: "insufficient_public_text",
      modelUsed: null,
    };
  }

  const ext = await extractOpportunitiesFromTextOrUrl({
    supabase,
    userId,
    sourceLabel: `social_${socialPlatform}_import`,
    content: wrapUntrustedSource("social_announcement", textToAnalyze, 12000),
    sourceUrl: input.url ?? null,
    availableCategories: SOCIAL_DEFAULT_CATEGORIES,
    allowUrlContextTool: false,
  });

  const savedResults: SocialDiscoveryResultRecord[] = [];
  for (const opp of ext.opportunities) {
    const saved = await persistCrossVerifiedSocialCandidate({
      supabase,
      userId,
      candidate: opp,
      socialPlatform,
      socialPostUrl: input.url ?? null,
      domainHint: input.targetDomainHint,
      profile,
      career,
    });
    if (saved) savedResults.push(saved);
  }

  return {
    savedResults,
    accessLimitationNote,
    analysisMode: "structured_social_extraction",
    modelUsed: ext.modelId,
  };
}

export async function runAutonomousSocialDiscovery(
  supabase: SupabaseClient,
  userId: string,
  options?: { customFocus?: string }
): Promise<{
  youtubeChannelsScanned: number;
  youtubeVideosAnalyzed: number;
  socialSourcesScanned: number;
  searchMode: "search_grounded" | "official_channels_fallback";
  itemsSaved: number;
  limitationNote: string | null;
}> {
  const { data: channels } = await supabase
    .from("youtube_channels")
    .select("id, status")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(4);

  let youtubeChannelsScanned = 0;
  let youtubeVideosAnalyzed = 0;
  let itemsSaved = 0;
  const notes: string[] = [];

  for (const ch of channels ?? []) {
    youtubeChannelsScanned += 1;
    const scan = await scanYouTubeChannelById(
      supabase,
      userId,
      (ch as { id: string }).id
    );
    youtubeVideosAnalyzed += scan.analyzed;
    itemsSaved += scan.opportunitiesFound;
    if (scan.note) notes.push(scan.note);
  }

  const { data: socialSources } = await supabase
    .from("discovery_sources")
    .select("*")
    .eq("user_id", userId)
    .eq("domain_type", "social")
    .in("status", ["active", "healthy"])
    .limit(3);

  const { profile, career } = await fetchUserProfileAndCareer(supabase, userId);
  let socialSourcesScanned = 0;

  for (const src of (socialSources ?? []) as DiscoverySourceRecord[]) {
    socialSourcesScanned += 1;
    try {
      const probe = await probeCareerSourceWithAdapter(
        src.canonical_url,
        src.organization_name
      );
      for (const item of probe.listings.slice(0, 6)) {
        const kw = src.role_keywords ?? [];
        const ex = src.excluded_keywords ?? [];
        if (!isSocialOpportunityCandidateTitle(item.title, kw, ex)) {
          continue;
        }
        const saved = await persistCrossVerifiedSocialCandidate({
          supabase,
          userId,
          candidate: {
            title: item.title,
            organization: item.companyName || src.organization_name,
            category: "Events",
            subcategory: null,
            shortDescription: item.descriptionSnippet || item.title,
            detailedBrief: {
              overview: item.descriptionSnippet || item.title,
              eligibilitySummary: null,
              requiredSkillsSummary: null,
              benefitsSummary: null,
              importantDatesSummary: item.deadlineDate,
              applicationProcessSummary: null,
              importantInstructions: [],
              recommendedNextAction: "Confirm official registration page before applying.",
            },
            detailedDescription: item.descriptionSnippet,
            officialWebsite: item.applicationUrl ?? item.url,
            applicationUrl: item.applicationUrl ?? item.url,
            sourceUrls: [item.url, src.canonical_url],
            eligibility: {
              education: [],
              degrees: [],
              graduationYears: [],
              academicYears: [],
              eligibleBranches: [],
              academicScoreRequirement: null,
              requiredSkills: [],
              preferredSkills: [],
              experience: null,
              locationRestrictions: item.locationText,
              workAuthorization: null,
              ageRequirement: null,
              additionalRequirements: [],
            },
            importantDates: item.deadlineDate
              ? [
                  {
                    kind: "application_deadline",
                    label: "Deadline",
                    date: item.deadlineDate,
                    dateTimeIso: null,
                    precision: "date",
                    timezone: null,
                    confidence: "medium",
                    evidenceExcerpt: null,
                  },
                ]
              : [],
            location: item.locationText,
            participationMode: "unknown",
            stipend: null,
            salary: null,
            prize: null,
            registrationFee: null,
            isFree: true,
            currency: null,
            travelSupport: null,
            accommodationSupport: null,
            duration: null,
            teamSize: null,
            rounds: [],
            applicationInstructions: [],
            submissionRequirements: [],
            contactInfo: null,
            tags: [],
            missingFields: [],
            warnings: [],
            aiRecommendations: [],
          },
          socialPlatform: detectSocialPlatformFromUrl(src.canonical_url),
          socialPostUrl: item.url,
          sourceId: src.id,
          profile,
          career,
        });
        if (saved) itemsSaved += 1;
      }
    } catch {
      // Ignore unreachable feed
    }
  }

  let searchMode: "search_grounded" | "official_channels_fallback" = "search_grounded";
  const focus = options?.customFocus?.trim() || "tech internships hackathons developer events";

  try {
    const grounded = await generateSearchGroundedTextWithGemini({
      supabase,
      userId,
      feature: "autonomous_social_discovery_search",
      searchModule: "social",
      prompt: `Find recent public YouTube videos or official social announcements mentioning open ${focus} and list ONLY verified titles + official outbound registration links.`,
    });

    if (grounded.text.trim().length > 40) {
      const ext = await extractOpportunitiesFromTextOrUrl({
        supabase,
        userId,
        sourceLabel: "autonomous_social_search_stage2",
        content: wrapUntrustedSource("social_grounded_notes", grounded.text, 8000),
        sourceUrl: grounded.groundingUrls[0] ?? null,
        availableCategories: SOCIAL_DEFAULT_CATEGORIES,
        allowUrlContextTool: false,
      });

      for (const opp of ext.opportunities.slice(0, 5)) {
        const saved = await persistCrossVerifiedSocialCandidate({
          supabase,
          userId,
          candidate: opp,
          socialPlatform: "youtube",
          socialPostUrl: grounded.groundingUrls[0] ?? null,
          profile,
          career,
        });
        if (saved) itemsSaved += 1;
      }
    }
  } catch (err) {
    searchMode = "official_channels_fallback";
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    notes.push(safe.message);
  }

  return {
    youtubeChannelsScanned,
    youtubeVideosAnalyzed,
    socialSourcesScanned,
    searchMode,
    itemsSaved,
    limitationNote: notes.length > 0 ? [...new Set(notes)].join(" | ") : null,
  };
}

export async function promoteSocialResultToOpportunity(
  supabase: SupabaseClient,
  userId: string,
  resultId: string,
  options?: { alsoCreateCalendar?: boolean; alsoCreateReminders?: boolean }
): Promise<{ opportunityId: string; calendarCreated: boolean; reminderCreated: boolean }> {
  const { data: resRow } = await supabase
    .from("discovery_results")
    .select("*")
    .eq("id", resultId)
    .eq("user_id", userId)
    .single();

  if (!resRow) throw new Error("Discovery result not found.");
  const item = resRow as SocialDiscoveryResultRecord;

  if (item.saved_opportunity_id) {
    return {
      opportunityId: item.saved_opportunity_id,
      calendarCreated: false,
      reminderCreated: false,
    };
  }

  const targetSlug = mapExtractedCategoryToSlug(item.role_category);
  const { data: catRow } = await supabase
    .from("opportunity_categories")
    .select("id")
    .eq("slug", targetSlug)
    .limit(1)
    .maybeSingle();

  let categoryId = (catRow as { id: string } | null)?.id ?? null;
  if (!categoryId) {
    const { data: fallbackCat } = await supabase
      .from("opportunity_categories")
      .select("id")
      .limit(1)
      .maybeSingle();
    categoryId = (fallbackCat as { id: string } | null)?.id ?? null;
  }

  const officialSite =
    (item.extracted_details?.officialWebsite as string | null) ??
    item.application_url ??
    null;

  const { data: oppRow, error: oppErr } = await supabase
    .from("opportunities")
    .insert({
      user_id: userId,
      created_by_user_id: userId,
      category_id: categoryId,
      title: item.title,
      organization: item.company_name,
      short_description: item.short_summary,
      official_website_url: officialSite,
      application_url: item.application_url ?? item.canonical_url,
      source_url: item.social_post_url ?? item.canonical_url,
      discovery_source: item.social_platform
        ? `${item.social_platform.toUpperCase()} Social Signal`
        : "Social Discovery",
      discovery_method: "social",
      location_restrictions: item.location_text,
      eligibility_status: item.eligibility_status,
      deadline_date: item.deadline_date,
      deadline_precision: item.deadline_precision,
      stipend_text: item.stipend_text,
      is_free: !item.is_paid,
      participation_mode: item.work_mode,
      location_text: item.location_text,
      priority: item.publication_gate === "verified_open" ? "high" : "medium",
      application_status: "saved",
      verification_status: item.verification_status,
      registration_status: item.registration_status,
      last_verified_at: item.last_verified_at,
      ai_summary: item.short_summary,
      relevance_score: item.relevance_score,
      eligibility_reasoning: item.eligibility_reasons,
      skill_match_details: item.skill_match,
      requires_review: item.publication_gate === "review_queue",
    })
    .select("id")
    .single();

  if (oppErr || !oppRow) {
    throw new Error(oppErr?.message ?? "Failed to save opportunity to tracker.");
  }

  const opportunityId = (oppRow as { id: string }).id;
  await supabase
    .from("discovery_results")
    .update({ saved_opportunity_id: opportunityId, is_viewed: true })
    .eq("id", resultId)
    .eq("user_id", userId);

  let calendarCreated = false;
  let reminderCreated = false;

  if (options?.alsoCreateCalendar && item.deadline_date) {
    const { error: calErr } = await supabase.from("calendar_events").upsert(
      {
        user_id: userId,
        opportunity_id: opportunityId,
        title: `${item.title} Deadline`,
        event_kind: "opportunity_deadline",
        date_precision: item.deadline_precision === "date" ? "date" : "all_day",
        start_date: item.deadline_date,
        end_date: item.deadline_date,
        is_source_controlled: true,
        source_key: `social:${opportunityId}:deadline`,
      },
      { onConflict: "user_id,source_key" }
    );
    calendarCreated = !calErr;
  }

  if (options?.alsoCreateReminders && item.deadline_date) {
    const targetMs = Date.parse(`${item.deadline_date}T09:00:00Z`);
    if (!Number.isNaN(targetMs) && targetMs > Date.now()) {
      const { error: remErr } = await supabase.from("reminders").insert({
        user_id: userId,
        entity_type: "opportunity",
        entity_id: opportunityId,
        title: `Verify & Apply: ${item.title}`,
        category: item.role_category ?? "Social Discovery",
        priority: "high",
        target_date: item.deadline_date,
        target_precision: "date",
        status: "active",
      });
      reminderCreated = !remErr;
    }
  }

  return { opportunityId, calendarCreated, reminderCreated };
}

export async function getSocialDiscoveryBundle(
  supabase: SupabaseClient,
  userId: string
): Promise<SocialDiscoveryBundle> {
  const [
    preferences,
    channelsRes,
    videosRes,
    sourcesRes,
    agentsRes,
    resultsRes,
    runsRes,
    reportsRes,
  ] = await Promise.all([
    getOrCreateSocialPreferences(supabase, userId),
    supabase
      .from("youtube_channels")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("youtube_videos_processed")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .order("created_at", { ascending: false }),
    supabase
      .from("discovery_agents")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .order("created_at", { ascending: false }),
    supabase
      .from("discovery_results")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .eq("is_dismissed", false)
      .order("discovered_at", { ascending: false })
      .limit(80),
    supabase
      .from("source_scan_runs")
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(20),
    supabase
      .from("discovery_reports")
      .select("*")
      .eq("user_id", userId)
      .order("generated_at", { ascending: false })
      .limit(1),
  ]);

  const youtubeChannels = (channelsRes.data ?? []) as YouTubeChannelRecord[];
  const videosProcessed = (videosRes.data ?? []) as YouTubeVideoProcessedRecord[];
  const sources = (sourcesRes.data ?? []) as DiscoverySourceRecord[];
  const agents = (agentsRes.data ?? []) as DiscoveryAgentRecord[];
  const results = (resultsRes.data ?? []) as SocialDiscoveryResultRecord[];
  const scanRuns = (runsRes.data ?? []) as SourceScanRunRecord[];
  const latestReport = ((reportsRes.data ?? [])[0] as DiscoveryReportRecord) ?? null;

  return {
    youtubeApiConfigured: isYouTubeApiConfigured(),
    youtubeAccessNote: getYouTubeAccessStatusNote(),
    preferences,
    youtubeChannels,
    videosProcessed,
    sources,
    agents,
    results,
    scanRuns,
    latestReport,
    suggestedYouTubeChannels: SUGGESTED_YOUTUBE_CHANNELS,
    summary: {
      totalYouTubeChannels: youtubeChannels.length,
      activeYouTubeChannels: youtubeChannels.filter((c) => c.status === "active").length,
      videosEvaluated: videosProcessed.length,
      videosSkippedByPrefilter: videosProcessed.filter(
        (v) => v.prefilter_status === "skipped_irrelevant"
      ).length,
      videosAnalyzedWithAi: videosProcessed.filter(
        (v) => v.prefilter_status === "analyzed"
      ).length,
      verifiedFromSocial: results.filter(
        (r) => r.publication_gate === "verified_open" || r.publication_gate === "upcoming"
      ).length,
      needsOfficialVerification: results.filter(
        (r) => r.publication_gate === "review_queue"
      ).length,
      activeSocialSources: sources.filter(
        (s) => s.status === "active" || s.status === "healthy"
      ).length,
    },
  };
}
