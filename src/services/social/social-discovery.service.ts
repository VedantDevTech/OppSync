import type { SupabaseClient } from "@supabase/supabase-js";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { computeContentFingerprint, wrapUntrustedSource } from "@/lib/ai/security";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import { getMultiApiRuntimeConfig } from "@/lib/intelligence/configuration/env-config";
import {
  checkProviderAvailabilityAndQuota,
  getCurrentPeriodKeys,
} from "@/lib/intelligence/quotas/universal-quota";
import {
  executeRoutedPageExtraction,
  executeRoutedSearch,
  executeRoutedStructuredAi,
} from "@/lib/intelligence/routing/router.service";
import {
  validatePublicHttpUrlSyntax,
} from "@/lib/security/ssrf";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { buildOpportunityExtractionPrompt } from "@/prompts/opportunity-prompts";
import { analyzeDocumentOrImageWithGemini } from "@/services/ai/document-analysis.service";
import {
  mapExtractedCategoryToSlug,
} from "@/services/ai/extraction.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import {
  classifySourceUrlType,
  hasSuspiciousUrlSignals,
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
  filterExtractedCandidateByPreferences,
  isExpiredOrClosedCandidate,
  isGenericLandingPageCandidate,
  type SourceSearchContext,
} from "@/services/discovery/relevance-filter";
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
  searchYouTubeIntelligent,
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
  "lnkd.in",
  "instagram.com",
  "t.me",
  "x.com",
  "twitter.com",
]);

function normalizeTitleOrgKey(org: string | null | undefined, title: string | null | undefined): string {
  const clean = (s: string | null | undefined) =>
    (s ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${clean(org)}::${clean(title)}`;
}

export function assessFeeAndRiskSignals(params: {
  candidate: ExtractedOpportunityCandidate;
  primaryUrl: string | null;
  socialPostUrl?: string | null;
}): {
  feeClassification: "free" | "optional_paid" | "mandatory_paid" | "unknown";
  riskFlags: string[];
  isSuspicious: boolean;
} {
  const combined = [
    params.candidate.title,
    params.candidate.shortDescription,
    params.candidate.registrationFee,
    params.candidate.detailedBrief.overview,
    params.candidate.detailedBrief.benefitsSummary,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  const riskFlags: string[] = [];

  if (params.primaryUrl && hasSuspiciousUrlSignals(params.primaryUrl)) {
    riskFlags.push("suspicious_url_pattern");
  }
  if (
    /\b(whatsapp only|pay via upi|send screenshot after payment|dm for registration fee|pay now to book seat|pay to get certificate)\b/i.test(
      combined
    )
  ) {
    riskFlags.push("urgent_payment_or_scam_language");
  }

  let feeClassification: "free" | "optional_paid" | "mandatory_paid" | "unknown" =
    "unknown";

  const feeText = (params.candidate.registrationFee ?? "").toLowerCase();
  const hasExplicitFree =
    params.candidate.isFree === true ||
    /\b(free entry|no registration fee|free to attend|zero fee|100% free|completely free|free of cost)\b/i.test(
      combined
    );
  const hasOptionalAddon =
    /\b(optional certificate|optional workshop|vip pass|optional add-on|upgrade optional)\b/i.test(
      combined
    );
  const hasExplicitPaidFee =
    params.candidate.isFree === false ||
    (/\b(mandatory fee|registration fee|entry fee|ticket price|charges apply|paid event|paid course)\b/i.test(
      combined
    ) &&
      /(rs\.?|₹|\$|inr|usd|eur)\s*\d+/i.test(`${feeText} ${combined}`));

  if (hasExplicitFree && hasOptionalAddon) {
    feeClassification = "optional_paid";
  } else if (hasExplicitPaidFee && !hasExplicitFree) {
    feeClassification = "mandatory_paid";
    riskFlags.push("mandatory_fee_detected");
  } else if (hasExplicitFree) {
    feeClassification = "free";
  }

  const isSuspicious = riskFlags.some(
    (f) =>
      f === "suspicious_url_pattern" ||
      f === "urgent_payment_or_scam_language"
  );

  return {
    feeClassification,
    riskFlags,
    isSuspicious,
  };
}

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

export async function persistCrossVerifiedSocialCandidate(params: {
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
  searchContext?: SourceSearchContext;
}): Promise<SocialDiscoveryResultRecord | null> {
  const nowIso = new Date().toISOString();
  const initialUrl =
    sanitizeExternalUrl(params.candidate.applicationUrl) ??
    sanitizeExternalUrl(params.candidate.officialWebsite) ??
    sanitizeExternalUrl(params.socialPostUrl);

  if (isGenericLandingPageCandidate(params.candidate.title, initialUrl)) {
    return null;
  }

  if (params.searchContext) {
    const inferred = inferDomainFocusFromCandidate(params.candidate, params.domainHint);
    const domainForFilter: "internship" | "hackathon" | "event" =
      inferred === "hackathon" ? "hackathon" : inferred === "event" ? "event" : "internship";
    const prefCheck = filterExtractedCandidateByPreferences(
      params.candidate,
      params.searchContext,
      domainForFilter
    );
    if (!prefCheck.accepted) {
      return null;
    }
  }

  // If social post lacks an external official application link, run a bounded official-link lookup
  const initialHost = (() => {
    try {
      return initialUrl ? new URL(initialUrl).hostname.toLowerCase().replace(/^www\./, "") : "";
    } catch {
      return "";
    }
  })();

  if ((!initialUrl || SOCIAL_ONLY_HOSTS.has(initialHost)) && params.candidate.title) {
    try {
      const lookupQuery = `${params.candidate.title} ${params.candidate.organization ?? ""} official apply registration`.trim();
      const officialLookup = await executeRoutedSearch({
        supabase: params.supabase,
        userId: params.userId,
        query: lookupQuery,
        intent: "targeted",
        module: "social",
        maxResults: 2,
      });
      const nonSocialHit = officialLookup.items.find((item) => {
        try {
          const h = new URL(item.url).hostname.toLowerCase().replace(/^www\./, "");
          return !SOCIAL_ONLY_HOSTS.has(h);
        } catch {
          return false;
        }
      });
      if (nonSocialHit) {
        params.candidate.applicationUrl = nonSocialHit.url;
        params.candidate.officialWebsite = nonSocialHit.url;
        if (!params.candidate.sourceUrls.includes(nonSocialHit.url)) {
          params.candidate.sourceUrls.push(nonSocialHit.url);
        }
      }
    } catch {
      // Non-fatal: social candidate still preserved in review_queue
    }
  }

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

  if (
    isExpiredOrClosedCandidate({
      title: params.candidate.title,
      shortDescription: params.candidate.shortDescription,
      detailedDescription: params.candidate.detailedDescription,
      deadlineDate:
        params.candidate.importantDates.find(
          (d) => d.kind === "application_deadline" || d.kind === "submission_deadline"
        )?.date ?? null,
    })
  ) {
    verification.registrationStatus = "closed";
  }

  const primaryUrl =
    sanitizeExternalUrl(params.candidate.applicationUrl) ??
    sanitizeExternalUrl(params.candidate.officialWebsite) ??
    sanitizeExternalUrl(params.socialPostUrl);

  const feeAndRisk = assessFeeAndRiskSignals({
    candidate: params.candidate,
    primaryUrl,
    socialPostUrl: params.socialPostUrl,
  });

  if (feeAndRisk.isSuspicious) {
    verification.status = "suspicious";
  }

  let hostType = classifySourceUrlType(primaryUrl, params.candidate.organization);
  const host = (() => {
    try {
      return primaryUrl ? new URL(primaryUrl).hostname.toLowerCase().replace(/^www\./, "") : "";
    } catch {
      return "";
    }
  })();

  const isSocialOnlyUrl = !primaryUrl || SOCIAL_ONLY_HOSTS.has(host);

  // If outbound non-social official candidate URL exists, verify reachability cleanly
  if (!isSocialOnlyUrl && primaryUrl && verification.status !== "officially_verified" && !feeAndRisk.isSuspicious) {
    try {
      const ext = await executeRoutedPageExtraction({
        supabase: params.supabase,
        userId: params.userId,
        url: primaryUrl,
        moduleName: "social",
      });
      if (ext.ok && ext.data && (hostType === "official" || hostType === "partner")) {
        const lowerContent = `${ext.data.title ?? ""} ${ext.data.contentText}`.toLowerCase();
        const isClosedOrSoft404 =
          /\b(page not found|404 not found|we couldn'?t find|no longer available|position has been filled|job is closed|applications are closed|registration closed|no longer accepting|expired)\b/i.test(
            lowerContent
          );
        const titleTokens = (params.candidate.title ?? "")
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, " ")
          .split(/\s+/)
          .filter((t) => t.length >= 4);
        const hasTitleMatch =
          titleTokens.length > 0 &&
          titleTokens.filter((t) => lowerContent.includes(t)).length >= Math.min(2, titleTokens.length);
        const hasApplySignals =
          /\b(apply|register|submit|qualifications|responsibilities|eligibility|hackathon|schedule|agenda)\b/i.test(
            lowerContent
          );

        if (isClosedOrSoft404) {
          verification.registrationStatus = "closed";
          verification.status = "partially_verified";
        } else if (hasTitleMatch && hasApplySignals && !/\/(signin|login)\b|accounts\.google\.com/i.test(ext.data.finalUrl)) {
          verification.status = "officially_verified";
          verification.registrationStatus = "open";
          verification.evidence.push({
            field: "officialCrossVerification",
            value: ext.data.finalUrl,
            sourceUrl: ext.data.finalUrl,
            sourceType: hostType === "official" ? "official" : "partner",
            evidenceExcerpt: `Cross-verified active listing on official page via ${ext.providerUsed}.`,
            retrievedAt: nowIso,
            verificationStatus: "verified",
          });
        }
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

  if (feeAndRisk.isSuspicious) {
    gate = "suspicious";
  } else if (isSocialOnlyUrl && (gate === "verified_open" || gate === "upcoming")) {
    gate = "review_queue";
  } else if (feeAndRisk.feeClassification === "mandatory_paid" && gate === "verified_open") {
    // Keep mandatory-paid offerings out of default free verified feed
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
  const safeOrg = params.candidate.organization ?? "Organizer Pending Verification";
  const canonicalUrl =
    primaryUrl ??
    `social://${params.socialPlatform}/${computeContentFingerprint(
      `${params.candidate.organization ?? ""}:${safeTitle}`
    ).slice(0, 16)}`;

  // Cross-platform deduplication: check existing social discovery_results by application_url or normalized org+title
  const { data: existingCandidates } = await params.supabase
    .from("discovery_results")
    .select("id, canonical_url, application_url, title, company_name, extracted_details, verification_status, publication_gate")
    .eq("user_id", params.userId)
    .eq("domain_type", "social")
    .limit(200);

  const targetTitleOrgKey = normalizeTitleOrgKey(safeOrg, safeTitle);
  const duplicateRow = (existingCandidates ?? []).find((row) => {
    const r = row as {
      canonical_url: string;
      application_url: string | null;
      title: string;
      company_name: string;
    };
    if (r.canonical_url === canonicalUrl) return true;
    if (primaryUrl && !isSocialOnlyUrl && (r.application_url === primaryUrl || r.canonical_url === primaryUrl)) {
      return true;
    }
    return normalizeTitleOrgKey(r.company_name, r.title) === targetTitleOrgKey;
  }) as SocialDiscoveryResultRecord | undefined;

  if (duplicateRow) {
    const mergedEvidenceUrl = sanitizeExternalUrl(params.socialPostUrl) ?? canonicalUrl;
    await params.supabase.from("discovery_result_sources").upsert(
      {
        user_id: params.userId,
        result_id: duplicateRow.id,
        source_kind: params.socialPlatform,
        source_label: `Cross-platform signal (${params.socialPlatform.toUpperCase()})`,
        source_url: mergedEvidenceUrl,
      },
      { onConflict: "result_id,source_url" }
    );

    const prevDetails = (duplicateRow.extracted_details ?? {}) as Record<string, unknown>;
    const prevSecondary = Array.isArray(prevDetails.secondarySources)
      ? (prevDetails.secondarySources as string[])
      : [];
    const nextSecondary = [...new Set([...prevSecondary, mergedEvidenceUrl])].slice(0, 8);

    const { data: mergedRow } = await params.supabase
      .from("discovery_results")
      .update({
        extracted_details: {
          ...prevDetails,
          secondarySources: nextSecondary,
        },
        evidence_freshness_at: nowIso,
        last_verified_at: nowIso,
        change_classification: "updated",
      })
      .eq("id", duplicateRow.id)
      .select("*")
      .single();

    return (mergedRow as SocialDiscoveryResultRecord) ?? duplicateRow;
  }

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
      : feeAndRisk.isSuspicious
      ? "Flagged for safety review"
      : "Queued for official review",
  ];
  if (params.sourceTimestamp) {
    explanationParts.push(`Timestamp ${params.sourceTimestamp}`);
  }
  if (feeAndRisk.feeClassification === "mandatory_paid") {
    explanationParts.push("Mandatory fee detected (excluded from default free feed)");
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
        company_name: safeOrg,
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
        is_paid: feeAndRisk.feeClassification === "mandatory_paid" || feeAndRisk.feeClassification === "optional_paid",
        fee_classification: feeAndRisk.feeClassification,
        risk_flags: feeAndRisk.riskFlags,
        evidence_freshness_at: nowIso,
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
          feeClassification: feeAndRisk.feeClassification,
          riskFlags: feeAndRisk.riskFlags,
        },
        verification_evidence: verification.evidence,
        change_classification:
          gate === "review_queue" ? "requires_review" : "newly_discovered",
        social_platform: params.socialPlatform,
        social_post_url: sanitizeExternalUrl(params.socialPostUrl),
        source_video_id: params.sourceVideoId ?? null,
        source_video_timestamp: params.sourceTimestamp ?? null,
        last_verified_at: nowIso,
      },
      { onConflict: "user_id,domain_type,canonical_url" }
    )
    .select("*")
    .single();

  if (upsertErr) {
    throw new Error(`Failed to persist social discovery result: ${upsertErr.message}`);
  }

  const saved = savedRow as SocialDiscoveryResultRecord;
  const sourceRef = sanitizeExternalUrl(params.socialPostUrl) ?? canonicalUrl;
  await params.supabase.from("discovery_result_sources").upsert(
    {
      user_id: params.userId,
      result_id: saved.id,
      source_kind: params.socialPlatform,
      source_label: `${params.socialPlatform.toUpperCase()} Discovery`,
      source_url: sourceRef,
    },
    { onConflict: "result_id,source_url" }
  );

  return saved;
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
    priorityLevel?: number;
    customKeywords?: string[];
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
  const resolved = await resolveYouTubeChannelIdentity(input.channelUrl, {
    supabase,
    userId,
  });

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
        uploads_playlist_id: resolved.uploadsPlaylistId,
        thumbnail_url: resolved.thumbnailUrl,
        category: input.category,
        target_domain_scope: input.targetDomainScope,
        scan_frequency: input.scanFrequency,
        priority_level: input.priorityLevel ?? 5,
        custom_keywords: input.customKeywords ?? [],
        status:
          resolved.rssFeedUrl || isYouTubeApiConfigured() ? "active" : "limited_access",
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

  // Load previously processed video IDs BEFORE polling so RSS-first skips videos.list on unchanged feeds
  const { data: priorRows } = await supabase
    .from("youtube_videos_processed")
    .select("video_id")
    .eq("user_id", userId)
    .eq("channel_ref_id", channel.id)
    .limit(100);
  const priorSeenIds = new Set(
    (priorRows ?? []).map((r) => String((r as { video_id: string }).video_id))
  );

  const fetched = await fetchYouTubeChannelRecentVideos(channel, 6, {
    supabase,
    userId,
    seenVideoIds: priorSeenIds,
  });

  if (fetched.retrievalMethod === "unavailable" || fetched.videos.length === 0) {
    const failed = fetched.retrievalMethod === "unavailable";
    await supabase
      .from("youtube_channels")
      .update({
        last_scanned_at: new Date().toISOString(),
        ...(failed
          ? { last_error: fetched.note ?? "Unable to reach YouTube feed." }
          : { last_successful_scan_at: new Date().toISOString(), last_error: null }),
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
  let aiAttempted = 0;
  let opportunitiesFound = 0;
  let quotaNote = fetched.note;
  let lastProcessedVid = channel.last_processed_video_id ?? null;

  // Analyze at most 1 new relevant video per interactive channel scan to stay responsive & protect quota
  for (const vid of fetched.videos) {
    if (seenIds.has(vid.videoId)) continue;

    const evalRes = scoreYouTubeMetadataRelevance(
      vid,
      prefs,
      channel.custom_keywords
    );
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
          thumbnail_url: vid.thumbnailUrl ?? null,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "skipped_irrelevant",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: "none",
          analysis_method: "none",
          official_urls_found: filterOfficialCandidateUrls(evalRes.outboundUrls),
        },
        { onConflict: "user_id,video_id" }
      );
      lastProcessedVid = vid.videoId;
      continue;
    }

    if (aiAttempted >= 1) {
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
          thumbnail_url: vid.thumbnailUrl ?? null,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "quota_deferred",
          prefilter_score: evalRes.score,
          prefilter_reason: "Deferred after per-scan cap (1 video/interactive scan) to protect quota.",
          analysis_mode: "none",
          analysis_method: "none",
          official_urls_found: filterOfficialCandidateUrls(evalRes.outboundUrls),
        },
        { onConflict: "user_id,video_id" }
      );
      continue;
    }

    aiAttempted += 1;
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
      lastProcessedVid = vid.videoId;
      if (ext.multimodalNote) quotaNote = ext.multimodalNote;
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
          thumbnail_url: vid.thumbnailUrl ?? null,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: "analyzed",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: ext.analysisMode,
          analysis_method: ext.analysisMethod,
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
          thumbnail_url: vid.thumbnailUrl ?? null,
          description_excerpt: vid.description.slice(0, 500),
          prefilter_status: isQuota ? "quota_deferred" : "error",
          prefilter_score: evalRes.score,
          prefilter_reason: evalRes.reason,
          analysis_mode: "none",
          analysis_method: "none",
          error_detail: safe.message,
        },
        { onConflict: "user_id,video_id" }
      );
      if (isQuota) break;
    }
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from("youtube_channels")
    .update({
      last_video_id: fetched.videos[0]?.videoId ?? channel.last_video_id,
      last_processed_video_id: lastProcessedVid,
      last_scanned_at: nowIso,
      last_successful_scan_at: nowIso,
      last_error: null,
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
    const parsedVidId = extractYouTubeVideoId(input.url);
    if (parsedVidId && !input.rawText?.trim()) {
      const [{ data: prevVideo }, { data: prevResults }] = await Promise.all([
        supabase
          .from("youtube_videos_processed")
          .select("prefilter_status, analysis_mode, model_used")
          .eq("user_id", userId)
          .eq("video_id", parsedVidId)
          .maybeSingle(),
        supabase
          .from("discovery_results")
          .select("*")
          .eq("user_id", userId)
          .eq("domain_type", "social")
          .eq("source_video_id", parsedVidId)
          .eq("is_dismissed", false)
          .limit(10),
      ]);
      if (
        prevVideo &&
        (prevVideo as { prefilter_status?: string }).prefilter_status === "analyzed" &&
        (prevResults ?? []).length > 0
      ) {
        return {
          savedResults: (prevResults ?? []) as SocialDiscoveryResultRecord[],
          accessLimitationNote:
            "Served from previously analyzed YouTube video cache (0 AI tokens consumed).",
          analysisMode: "cached_video_analysis",
          modelUsed: (prevVideo as { model_used?: string | null }).model_used ?? null,
        };
      }
    }

    const meta = await fetchSingleYouTubeVideoMetadata(input.url, {
      supabase,
      userId,
    });
    const prefs = await getOrCreateSocialPreferences(supabase, userId);
    const evalRes = scoreYouTubeMetadataRelevance(meta, prefs);

    const ext = await extractOpportunitiesFromYouTubeVideo({
      supabase,
      userId,
      candidate: meta,
      availableCategories: SOCIAL_DEFAULT_CATEGORIES,
      preferMultimodalVideo:
        input.preferMultimodalVideo ?? prefs.prefer_multimodal_video,
      manualTranscript: input.rawText ?? null,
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
        thumbnail_url: meta.thumbnailUrl ?? null,
        description_excerpt: meta.description.slice(0, 500),
        prefilter_status: "analyzed",
        prefilter_score: evalRes.score,
        prefilter_reason: "Direct user YouTube import",
        analysis_mode: ext.analysisMode,
        analysis_method: ext.analysisMethod,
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
      accessLimitationNote: ext.multimodalNote ?? getYouTubeAccessStatusNote(),
      analysisMode: ext.analysisMethod,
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
        `${socialPlatform.toUpperCase()} restricts automated scraping without login. Paste the post caption/transcript or upload a poster screenshot so OppSync can extract & cross-verify official links cleanly.`;
      if (textToAnalyze.length < 15) {
        return {
          savedResults: [],
          accessLimitationNote,
          analysisMode: "limited_access_paste_required",
          modelUsed: null,
        };
      }
    } else {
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
        const extRes = await executeRoutedPageExtraction({
          supabase,
          userId,
          url: fetchUrl,
          moduleName: "social",
        });
        if (extRes.ok && extRes.data && extRes.data.contentText) {
          const candidateOfficialLinks = filterOfficialCandidateUrls(
            extractUrlsFromText(extRes.data.contentText)
          ).slice(0, 5);
          textToAnalyze = `${textToAnalyze}\n\nPublic Source (${extRes.data.finalUrl} via ${extRes.providerUsed}):\nTitle: ${extRes.data.title ?? ""}\n${extRes.data.contentText.slice(0, 7000)}\nCandidate Outbound URLs: ${candidateOfficialLinks.join(", ")}`.trim();
        } else {
          accessLimitationNote =
            extRes.errorMessage ??
            "Could not extract enough public text. Paste the announcement text or upload a screenshot.";
        }
      } catch (err) {
        accessLimitationNote =
          err instanceof Error
            ? `${err.message} Paste the announcement text or upload a poster screenshot.`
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

  const prompt = buildOpportunityExtractionPrompt({
    sourceLabel: `social_${socialPlatform}_import`,
    content: wrapUntrustedSource("social_announcement", textToAnalyze, 12000),
    sourceUrl: input.url ?? null,
    availableCategories: SOCIAL_DEFAULT_CATEGORIES,
  });

  const aiRes = await executeRoutedStructuredAi({
    supabase,
    userId,
    feature: `social_${socialPlatform}_import`,
    operation: "structured_ai",
    moduleName: "social",
    prompt,
    schema: multiOpportunityExtractionSchema,
    complexity: "routine",
    preferredGeminiTier: "balanced",
  });

  if (aiRes.status !== "success" || !aiRes.data) {
    throw new AiError(
      "AI_PROVIDER_ERROR",
      aiRes.errorMessage ?? "Unable to extract opportunity details from announcement.",
      aiRes.httpStatus ?? 503
    );
  }

  const savedResults: SocialDiscoveryResultRecord[] = [];
  for (const opp of aiRes.data.opportunities) {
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
    analysisMode: `structured_social_extraction (${aiRes.provider})`,
    modelUsed: `${aiRes.provider}:${aiRes.modelId ?? "default"}`,
  };
}

export interface SocialPlatformTransparency {
  queriesExecuted: string[];
  providersUsed: string[];
  searchResultsRetrieved: number;
  relevantIdentified: number;
  opportunitiesExtracted: number;
  officiallyVerified: number;
  reviewQueueCount: number;
  rejectedCandidates: Array<{ title: string; url: string | null; reason: string }>;
  errorsAndLimitations: string[];
}

export async function runAutonomousSocialDiscovery(
  supabase: SupabaseClient,
  userId: string,
  options?: { customFocus?: string; freshnessDays?: number }
): Promise<{
  youtubeChannelsScanned: number;
  youtubeVideosAnalyzed: number;
  socialSourcesScanned: number;
  searchMode: "multi_api_routed" | "official_channels_fallback";
  providersUsed: string[];
  itemsSaved: number;
  limitationNote: string | null;
  transparency: {
    followed_channels: SocialPlatformTransparency;
    youtube: SocialPlatformTransparency;
    linkedin: SocialPlatformTransparency;
    instagram: SocialPlatformTransparency;
  };
}> {
  const { data: jobRow } = await supabase
    .from("discovery_jobs")
    .insert({
      user_id: userId,
      domain_type: "social",
      job_type: "autonomous_social_discovery",
      status: "processing",
      current_stage: "scanning_channels_and_public_signals",
      started_at: new Date().toISOString(),
    })
    .select("id")
    .maybeSingle();

  const jobId = (jobRow as { id: string } | null)?.id ?? null;

  const emptyPlatformReport = (): SocialPlatformTransparency => ({
    queriesExecuted: [],
    providersUsed: [],
    searchResultsRetrieved: 0,
    relevantIdentified: 0,
    opportunitiesExtracted: 0,
    officiallyVerified: 0,
    reviewQueueCount: 0,
    rejectedCandidates: [],
    errorsAndLimitations: [],
  });

  const transparency = {
    followed_channels: emptyPlatformReport(),
    youtube: emptyPlatformReport(),
    linkedin: emptyPlatformReport(),
    instagram: emptyPlatformReport(),
  };

  try {
    const [{ profile, career }, prefs, searchPrefsRes] = await Promise.all([
      fetchUserProfileAndCareer(supabase, userId),
      getOrCreateSocialPreferences(supabase, userId),
      supabase
        .from("internship_search_preferences")
        .select("preferred_locations, preferred_roles")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    const searchPrefsData = (searchPrefsRes.data as {
      preferred_locations?: string[];
      preferred_roles?: string[];
    } | null) ?? null;

    const locHint =
      searchPrefsData?.preferred_locations?.[0] ??
      profile?.country ??
      profile?.city ??
      "India";
    const roleHint =
      searchPrefsData?.preferred_roles?.slice(0, 2).join(" ") ||
      career?.career_interests?.slice(0, 2).join(" ") ||
      "software engineering";

    const socialSearchContext: SourceSearchContext = {
      preferredLocations:
        searchPrefsData?.preferred_locations && searchPrefsData.preferred_locations.length > 0
          ? searchPrefsData.preferred_locations
          : [profile?.city, profile?.country].filter((v): v is string => Boolean(v)),
      preferredRoles:
        searchPrefsData?.preferred_roles && searchPrefsData.preferred_roles.length > 0
          ? searchPrefsData.preferred_roles
          : career?.career_interests ?? [],
      allowRemote: true,
    };

    const { data: channels } = await supabase
      .from("youtube_channels")
      .select("id, status, priority_level")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("priority_level", { ascending: false })
      .limit(4);

    let youtubeChannelsScanned = 0;
    let youtubeVideosAnalyzed = 0;
    let itemsSaved = 0;
    const notes: string[] = [];
    const providersUsed = new Set<string>();

    if (prefs.enable_youtube_discovery) {
      // A. Followed YouTube channels (RSS-first polling preserved)
      for (const ch of channels ?? []) {
        youtubeChannelsScanned += 1;
        const scan = await scanYouTubeChannelById(
          supabase,
          userId,
          (ch as { id: string }).id
        );
        youtubeVideosAnalyzed += scan.analyzed;
        itemsSaved += scan.opportunitiesFound;
        transparency.followed_channels.opportunitiesExtracted += scan.opportunitiesFound;
        if (scan.note) {
          notes.push(scan.note);
          transparency.followed_channels.errorsAndLimitations.push(scan.note);
        }
      }

      // B. Autonomous YouTube discovery via YouTube Data API v3 search.list (works even with 0 followed channels!)
      const freshnessDays = Math.min(90, Math.max(7, options?.freshnessDays ?? 30));
      const publishedAfter = new Date(Date.now() - freshnessDays * 86400_000).toISOString();
      const ytQueries = options?.customFocus?.trim()
        ? [`${options.customFocus.trim()} ${locHint} 2026`]
        : [
            `${roleHint} internship ${locHint} 2026 hiring apply`,
            `hackathon ${locHint} 2026 coding competition student`,
          ];

      const { data: processedRows } = await supabase
        .from("youtube_videos_processed")
        .select("video_id")
        .eq("user_id", userId)
        .limit(400);
      const processedIds = new Set(
        (processedRows ?? []).map((r) => String((r as { video_id: string }).video_id))
      );

      const discoveredVideos = new Map<string, { title: string; url: string; snippet: string; publishedDate: string | null }>();

      for (const q of ytQueries) {
        transparency.youtube.queriesExecuted.push(q);
        const ytRes = await searchYouTubeIntelligent({
          supabase,
          userId,
          query: q,
          type: "video",
          maxResults: 5,
          publishedAfter,
        });
        transparency.youtube.providersUsed.push(ytRes.source);
        providersUsed.add(ytRes.source === "youtube_data_api" ? "youtube" : ytRes.source);
        transparency.youtube.searchResultsRetrieved += ytRes.items.length;
        if (ytRes.note) transparency.youtube.errorsAndLimitations.push(ytRes.note);

        for (const item of ytRes.items) {
          const vid = extractYouTubeVideoId(item.url);
          if (!vid || processedIds.has(vid) || discoveredVideos.has(vid)) continue;
          discoveredVideos.set(vid, item);
        }
      }

      for (const [vid, item] of [...discoveredVideos.entries()].slice(0, 3)) {
        const meta = await fetchSingleYouTubeVideoMetadata(vid).catch(() => null);
        const ytCandidate = meta ?? {
          videoId: vid,
          videoUrl: item.url,
          title: item.title,
          description: item.snippet,
          channelId: null,
          channelTitle: "YouTube Creator",
          publishedAt: item.publishedDate,
          durationSeconds: null,
          thumbnailUrl: null,
          outboundUrls: extractUrlsFromText(item.snippet),
          isShort: item.url.includes("/shorts/"),
          isLiveRecording: false,
        };

        const rel = scoreYouTubeMetadataRelevance(ytCandidate, prefs);

        if (prefs.youtube_metadata_prefilter && !rel.relevant) {
          transparency.youtube.rejectedCandidates.push({
            title: ytCandidate.title,
            url: ytCandidate.videoUrl,
            reason: `Metadata relevance score ${rel.score}/100 (${rel.reason}).`,
          });
          continue;
        }

        transparency.youtube.relevantIdentified += 1;
        youtubeVideosAnalyzed += 1;

        const extracted = await extractOpportunitiesFromYouTubeVideo({
          supabase,
          userId,
          candidate: ytCandidate,
          availableCategories: SOCIAL_DEFAULT_CATEGORIES,
          preferMultimodalVideo: prefs.prefer_multimodal_video,
        });

        await supabase.from("youtube_videos_processed").upsert(
          {
            user_id: userId,
            video_id: vid,
            channel_id: null,
            video_url: ytCandidate.videoUrl,
            title: ytCandidate.title,
            published_at: ytCandidate.publishedAt,
            duration_seconds: ytCandidate.durationSeconds,
            metadata_relevance_score: rel.score,
            processing_status: extracted.opportunities.length > 0 ? "processed" : "ignored_irrelevant",
            opportunities_found: extracted.opportunities.length,
          },
          { onConflict: "user_id,video_id" }
        );

        for (const opp of extracted.opportunities.slice(0, 5)) {
          transparency.youtube.opportunitiesExtracted += 1;
          const saved = await persistCrossVerifiedSocialCandidate({
            supabase,
            userId,
            candidate: opp,
            socialPlatform: "youtube",
            socialPostUrl: ytCandidate.videoUrl,
            sourceVideoId: vid,
            sourceTimestamp: opp.sourceUrls[0] ?? null,
            profile,
            career,
            searchContext: socialSearchContext,
          });
          if (saved) {
            itemsSaved += 1;
            if (saved.publication_gate === "verified_open") {
              transparency.youtube.officiallyVerified += 1;
            } else {
              transparency.youtube.reviewQueueCount += 1;
            }
          } else {
            transparency.youtube.rejectedCandidates.push({
              title: opp.title ?? ytCandidate.title,
              url: opp.applicationUrl ?? opp.officialWebsite ?? ytCandidate.videoUrl,
              reason: "Generic career landing page or duplicate.",
            });
          }
        }
      }

      if (isYouTubeApiConfigured()) providersUsed.add("youtube");
    }

    const { data: socialSources } = await supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .in("status", ["active", "healthy"])
      .limit(3);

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
            searchContext: socialSearchContext,
          });
          if (saved) itemsSaved += 1;
        }
      } catch {
        // Ignore unreachable feed safely
      }
    }

    let searchMode: "multi_api_routed" | "official_channels_fallback" =
      "multi_api_routed";

    if (prefs.enable_public_social_signals) {
      const custom = options?.customFocus?.trim();
      const liQuery = custom
        ? `site:linkedin.com/posts ${custom} ${locHint} 2026`
        : `site:linkedin.com/posts ${locHint} software internship OR hackathon 2026`;
      const igQuery = custom
        ? `site:instagram.com ${custom} ${locHint} 2026`
        : `site:instagram.com ${locHint} hackathon OR internship 2026`;

      transparency.linkedin.queriesExecuted.push(liQuery);
      transparency.instagram.queriesExecuted.push(igQuery);

      // 1) Targeted public indexed LinkedIn discovery (Serper primary -> Tavily/Exa fallback)
      const linkedinSearch = await executeRoutedSearch({
        supabase,
        userId,
        query: liQuery,
        intent: "social_indexed",
        module: "social",
        maxResults: 5,
      });

      // 2) Targeted public indexed Instagram discovery (Serper/Tavily)
      const instagramSearch = await executeRoutedSearch({
        supabase,
        userId,
        query: igQuery,
        intent: "social_indexed",
        module: "social",
        maxResults: 4,
      });

      transparency.linkedin.searchResultsRetrieved = linkedinSearch.items.length;
      transparency.instagram.searchResultsRetrieved = instagramSearch.items.length;
      if (linkedinSearch.items.length > 0) {
        providersUsed.add(linkedinSearch.providerUsed);
        transparency.linkedin.providersUsed.push(String(linkedinSearch.providerUsed));
      }
      if (instagramSearch.items.length > 0) {
        providersUsed.add(instagramSearch.providerUsed);
        transparency.instagram.providersUsed.push(String(instagramSearch.providerUsed));
      }
      for (const e of linkedinSearch.errors) {
        transparency.linkedin.errorsAndLimitations.push(`${e.provider}: ${e.message}`);
      }
      for (const e of instagramSearch.errors) {
        transparency.instagram.errorsAndLimitations.push(`${e.provider}: ${e.message}`);
      }
      if (instagramSearch.items.length === 0) {
        transparency.instagram.errorsAndLimitations.push(
          "Limited public search indexing on Instagram posts/reels without authenticated access."
        );
      }

      const allSnippets = [
        ...linkedinSearch.items.map((i) => ({ ...i, platform: "linkedin" as SocialPlatform })),
        ...instagramSearch.items.map((i) => ({ ...i, platform: "instagram" as SocialPlatform })),
      ];

      if (allSnippets.length > 0) {
        const snippetBlock = allSnippets
          .map(
            (item, idx) =>
              `[${idx + 1}] (${item.platform.toUpperCase()} indexed snippet via ${item.provider})\nTitle: ${item.title}\nURL: ${item.url}\nSnippet: ${item.snippet}`
          )
          .join("\n\n");

        const extractPrompt = buildOpportunityExtractionPrompt({
          sourceLabel: "multi_api_public_social_signals",
          content: wrapUntrustedSource(
            "public_indexed_social_results",
            `Note: These are publicly indexed search snippets from LinkedIn and Instagram (never full private posts). Extract ALL distinct verifiable internship, hackathon, competition, and tech event opportunities across every snippet (do not stop after 1-2 items). Preserve exact post URLs inside sourceUrls[], extract any official external registration link if stated, and leave unknown deadlines as null.\n\n${snippetBlock}`,
            12000
          ),
          sourceUrl: allSnippets[0]?.url ?? null,
          availableCategories: SOCIAL_DEFAULT_CATEGORIES,
        });

        const aiRes = await executeRoutedStructuredAi({
          supabase,
          userId,
          feature: "autonomous_social_discovery_extraction",
          operation: "structured_ai",
          moduleName: "social",
          prompt: extractPrompt,
          schema: multiOpportunityExtractionSchema,
          complexity: "routine",
          preferredGeminiTier: "balanced",
        });

        if (aiRes.status === "success" && aiRes.data) {
          providersUsed.add(aiRes.provider);
          for (const opp of aiRes.data.opportunities.slice(0, 8)) {
            const matchedUrl =
              opp.sourceUrls[0] ??
              allSnippets.find((s) =>
                s.title.toLowerCase().includes((opp.title ?? "").toLowerCase().slice(0, 12))
              )?.url ??
              allSnippets[0]?.url ??
              null;
            const plat = detectSocialPlatformFromUrl(matchedUrl);
            const targetBucket =
              plat === "instagram" ? transparency.instagram : transparency.linkedin;
            targetBucket.relevantIdentified += 1;
            targetBucket.opportunitiesExtracted += 1;

            const saved = await persistCrossVerifiedSocialCandidate({
              supabase,
              userId,
              candidate: opp,
              socialPlatform: plat === "text" ? "linkedin" : plat,
              socialPostUrl: matchedUrl,
              profile,
              career,
            });
            if (saved) {
              itemsSaved += 1;
              if (saved.publication_gate === "verified_open") {
                targetBucket.officiallyVerified += 1;
              } else {
                targetBucket.reviewQueueCount += 1;
              }
            } else {
              targetBucket.rejectedCandidates.push({
                title: opp.title ?? "Untitled Opportunity",
                url: matchedUrl,
                reason: "Generic landing page or invalid candidate.",
              });
            }
          }
        } else if (aiRes.errorMessage) {
          notes.push(aiRes.errorMessage);
          transparency.linkedin.errorsAndLimitations.push(aiRes.errorMessage);
        }
      } else {
        searchMode = "official_channels_fallback";
        const errMsgs = [...linkedinSearch.errors, ...instagramSearch.errors].map(
          (e) => `${e.provider}: ${e.message}`
        );
        if (errMsgs.length > 0) notes.push(errMsgs[0]!);
      }
    }

    const totalSourcesScanned = youtubeChannelsScanned + socialSourcesScanned;
    const isPartial = notes.length > 0 && itemsSaved === 0 && totalSourcesScanned === 0;

    await supabase.from("discovery_reports").insert({
      user_id: userId,
      domain_type: "social",
      sources_scanned: totalSourcesScanned,
      sources_succeeded: totalSourcesScanned,
      sources_failed: 0,
      new_count: itemsSaved,
      verified_open_count:
        transparency.youtube.officiallyVerified +
        transparency.linkedin.officiallyVerified +
        transparency.instagram.officiallyVerified,
      report_payload: {
        summary: `Scanned ${youtubeChannelsScanned} YouTube channel(s) (${youtubeVideosAnalyzed} videos analyzed across followed + autonomous YouTube search) + ${socialSourcesScanned} social source(s) via ${[...providersUsed].join(", ") || "RSS/Atom"}; saved ${itemsSaved} deduplicated candidate(s).`,
        providersUsed: [...providersUsed],
        transparency,
        notes,
      },
    });

    if (jobId) {
      await supabase
        .from("discovery_jobs")
        .update({
          status: isPartial ? "partially_completed" : "completed",
          current_stage: "completed",
          results_count: itemsSaved,
          completed_at: new Date().toISOString(),
          error_detail: notes.length > 0 ? notes.slice(0, 2).join(" | ") : null,
        })
        .eq("id", jobId);
    }

    return {
      youtubeChannelsScanned,
      youtubeVideosAnalyzed,
      socialSourcesScanned,
      searchMode,
      providersUsed: [...providersUsed],
      itemsSaved,
      limitationNote: notes.length > 0 ? [...new Set(notes)].join(" | ") : null,
      transparency,
    };
  } catch (err) {
    const safe = err instanceof AiError ? err : toSafeAiError(err);
    if (jobId) {
      await supabase
        .from("discovery_jobs")
        .update({
          status: "failed",
          current_stage: "failed",
          completed_at: new Date().toISOString(),
          error_detail: safe.message,
        })
        .eq("id", jobId);
    }
    throw safe;
  }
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
      is_free: item.fee_classification !== "mandatory_paid" && !item.is_paid,
      participation_mode: item.work_mode,
      location_text: item.location_text,
      priority:
        item.publication_gate === "verified_open"
          ? "high"
          : item.publication_gate === "suspicious"
          ? "low"
          : "medium",
      application_status: "saved",
      verification_status: item.verification_status,
      registration_status: item.registration_status,
      last_verified_at: item.last_verified_at,
      ai_summary: item.short_summary,
      relevance_score: item.relevance_score,
      eligibility_reasoning: item.eligibility_reasons,
      skill_match_details: item.skill_match,
      requires_review:
        item.publication_gate !== "verified_open" ||
        item.verification_status !== "officially_verified",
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
  const keys = getCurrentPeriodKeys();
  const runtime = getMultiApiRuntimeConfig();

  const [
    preferences,
    channelsRes,
    videosRes,
    sourcesRes,
    agentsRes,
    resultsRes,
    runsRes,
    reportsRes,
    ytCountersRes,
    jobsRes,
  ] = await Promise.all([
    getOrCreateSocialPreferences(supabase, userId),
    supabase
      .from("youtube_channels")
      .select("*")
      .eq("user_id", userId)
      .order("priority_level", { ascending: false })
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
      .eq("domain_type", "social")
      .order("generated_at", { ascending: false })
      .limit(1),
    supabase
      .from("provider_quota_counters")
      .select("credits_used")
      .eq("user_id", userId)
      .eq("provider_name", "youtube")
      .eq("period_scope", "daily")
      .eq("period_key", keys.daily),
    supabase
      .from("discovery_jobs")
      .select("id, job_type, status, current_stage, results_count, error_detail, created_at, completed_at")
      .eq("user_id", userId)
      .eq("domain_type", "social")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const ytUnitsUsed = (ytCountersRes.data ?? []).reduce(
    (sum, r) => sum + Number((r as { credits_used: number }).credits_used || 0),
    0
  );
  const ytLimit = runtime.youtubeDailyQuotaUnits;
  const ytPct = Math.min(100, Math.round((ytUnitsUsed / Math.max(1, ytLimit)) * 100));

  // Verify live YouTube availability cleanly without spending API units
  const ytQuotaState = await checkProviderAvailabilityAndQuota({
    supabase,
    userId,
    provider: "youtube",
  });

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
    youtubeQuota: {
      unitsUsedToday: ytUnitsUsed,
      dailyLimitUnits: ytLimit,
      pctUsed: ytPct,
      status: ytQuotaState.status,
    },
    recentJobs: (jobsRes.data ?? []) as SocialDiscoveryBundle["recentJobs"],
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
        (r) =>
          (r.publication_gate === "verified_open" || r.publication_gate === "upcoming") &&
          r.fee_classification !== "mandatory_paid"
      ).length,
      needsOfficialVerification: results.filter(
        (r) => r.publication_gate === "review_queue" || r.publication_gate === "suspicious"
      ).length,
      activeSocialSources: sources.filter(
        (s) => s.status === "active" || s.status === "healthy"
      ).length,
    },
  };
}
