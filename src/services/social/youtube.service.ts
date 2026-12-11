import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
import {
  getCachedSearchResults,
  saveSearchCache,
} from "@/lib/intelligence/caching/multi-cache";
import {
  fetchYouTubeChannelViaDataApi,
  fetchYouTubePlaylistItemsViaDataApi,
  fetchYouTubeVideosBatchViaDataApi,
  searchYouTubeViaDataApi,
} from "@/lib/intelligence/providers/youtube";
import {
  checkProviderAvailabilityAndQuota,
  checkYouTubeEndpointQuota,
  recordMultiProviderTelemetry,
} from "@/lib/intelligence/quotas/universal-quota";
import {
  executeRoutedPageExtraction,
  executeRoutedSearch,
  executeRoutedStructuredAi,
} from "@/lib/intelligence/routing/router.service";
import {
  extractReadableTextFromHtml,
  safeFetchPublicWebPage,
  validatePublicHttpUrlSyntax,
} from "@/lib/security/ssrf";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type {
  SocialMonitoringPreferencesRecord,
  YouTubeChannelRecord,
} from "@/types/social";

export interface YouTubeVideoCandidate {
  videoId: string;
  videoUrl: string;
  title: string;
  channelTitle: string | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  thumbnailUrl?: string | null;
  description: string;
  outboundUrls: string[];
}

export interface YouTubePrefilterEvaluation {
  relevant: boolean;
  score: number;
  reason: string;
  outboundUrls: string[];
  inferredDomains: Array<"internship" | "hackathon" | "event">;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

const DEFAULT_EXCLUDED_SOCIAL_KEYWORDS = [
  "vlog",
  "podcast drama",
  "reaction",
  "clickbait",
  "roast",
  "unboxing",
];

const IGNORE_OUTBOUND_HOSTS = [
  "youtube.com",
  "youtu.be",
  "instagram.com",
  "twitter.com",
  "x.com",
  "t.me",
  "linkedin.com",
  "discord.gg",
  "discord.com",
  "bit.ly",
  "tinyurl.com",
  "rb.gy",
];

const youtubeTimestampItemSchema = z.object({
  timestamp: z.string().max(24).nullable().catch(null),
  title: z.string().min(2).max(200),
  officialUrl: z.string().max(1000).nullable().catch(null),
});

const youtubeVideoExtractionSchema = z.object({
  opportunities: multiOpportunityExtractionSchema.shape.opportunities,
  timestamps: z.array(youtubeTimestampItemSchema).max(15).catch([]),
});

export function isYouTubeApiConfigured(): boolean {
  return Boolean(process.env.YOUTUBE_API_KEY?.trim());
}

export function getYouTubeAccessStatusNote(): string {
  return isYouTubeApiConfigured()
    ? "YouTube Data API v3 is active with Atom RSS-first polling (0 units when unchanged, 1 unit batch metadata for new videos, 10,000 units/day planning cap)."
    : "YOUTUBE_API_KEY is unset — OppSync uses public YouTube Atom XML feeds and oEmbed metadata pre-filtering safely without bypassing private restrictions.";
}

export function extractYouTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url.trim());
    const host = u.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;

    if (host.includes("youtu.be")) {
      const seg = u.pathname.split("/").filter(Boolean)[0];
      return seg && /^[A-Za-z0-9_-]{8,16}$/.test(seg) ? seg : null;
    }

    const vParam = u.searchParams.get("v");
    if (vParam && /^[A-Za-z0-9_-]{8,16}$/.test(vParam)) {
      return vParam;
    }

    const parts = u.pathname.split("/").filter(Boolean);
    if (
      (parts[0] === "shorts" || parts[0] === "live" || parts[0] === "embed") &&
      parts[1] &&
      /^[A-Za-z0-9_-]{8,16}$/.test(parts[1])
    ) {
      return parts[1];
    }

    return null;
  } catch {
    return null;
  }
}

export function normalizeYouTubeVideoUrl(url: string): string | null {
  const id = extractYouTubeVideoId(url);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
}

export function parseYouTubeTimestampToSeconds(
  timestamp: string | null | undefined
): number | null {
  if (!timestamp) return null;
  const clean = timestamp.trim();
  const match = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(clean);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : null;
}

export function buildTimestampedYouTubeUrl(
  videoUrl: string | null | undefined,
  timestamp: string | null | undefined
): string | null {
  if (!videoUrl) return null;
  const seconds = parseYouTubeTimestampToSeconds(timestamp);
  if (seconds === null) return null;
  try {
    const u = new URL(videoUrl);
    u.searchParams.set("t", `${seconds}s`);
    return u.toString();
  } catch {
    return null;
  }
}

export function parseIso8601DurationSeconds(
  isoDuration: string | null | undefined
): number | null {
  if (!isoDuration) return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(isoDuration.trim());
  if (!match) return null;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

export function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? [];
  const cleaned: string[] = [];
  for (const m of matches) {
    const stripped = m.replace(/[.,;:!?]+$/, "");
    const safe = sanitizeExternalUrl(stripped);
    if (safe) cleaned.push(safe);
  }
  return [...new Set(cleaned)];
}

export function filterOfficialCandidateUrls(urls: string[]): string[] {
  return urls.filter((u) => {
    try {
      const host = new URL(u).hostname.toLowerCase().replace(/^www\./, "");
      return !IGNORE_OUTBOUND_HOSTS.some(
        (blocked) => host === blocked || host.endsWith(`.${blocked}`)
      );
    } catch {
      return false;
    }
  });
}

export function scoreYouTubeMetadataRelevance(
  candidate: Pick<
    YouTubeVideoCandidate,
    "title" | "description" | "durationSeconds" | "publishedAt" | "outboundUrls"
  >,
  prefs?: Partial<SocialMonitoringPreferencesRecord> | null,
  channelKeywords?: string[]
): YouTubePrefilterEvaluation {
  const combined = `${candidate.title} ${candidate.description}`.toLowerCase();
  const excluded =
    prefs?.excluded_keywords && prefs.excluded_keywords.length > 0
      ? prefs.excluded_keywords
      : DEFAULT_EXCLUDED_SOCIAL_KEYWORDS;

  for (const ex of excluded) {
    if (ex && combined.includes(ex.toLowerCase())) {
      return {
        relevant: false,
        score: 0,
        reason: `Skipped by excluded keyword filter (${ex}).`,
        outboundUrls: candidate.outboundUrls,
        inferredDomains: [],
      };
    }
  }

  const minDur = prefs?.min_video_duration_sec ?? 30;
  const maxDur = prefs?.max_video_duration_sec ?? 3600;
  if (candidate.durationSeconds !== null) {
    if (candidate.durationSeconds < minDur || candidate.durationSeconds > maxDur) {
      return {
        relevant: false,
        score: 10,
        reason: `Skipped due to video duration (${candidate.durationSeconds}s outside ${minDur}s–${maxDur}s).`,
        outboundUrls: candidate.outboundUrls,
        inferredDomains: [],
      };
    }
  }

  let score = 0;
  const reasons: string[] = [];
  const inferredDomains: Array<"internship" | "hackathon" | "event"> = [];

  if (
    /\b(intern|internship|off[\s-]?campus|summer analyst|co-op|apprenticeship|fellowship|hiring)\b/i.test(
      combined
    )
  ) {
    score += 35;
    inferredDomains.push("internship");
    reasons.push("Internship/hiring keywords matched");
  }
  if (
    /\b(hackathon|datathon|ideathon|buildathon|imagine cup|sparkle|smart india hackathon|techfest|competition)\b/i.test(
      combined
    )
  ) {
    score += 35;
    inferredDomains.push("hackathon");
    reasons.push("Hackathon/competition keywords matched");
  }
  if (
    /\b(conference|summit|meetup|workshop|webinar|bootcamp|devfest|community day|cloud next|re:invent|ignite|i\/o)\b/i.test(
      combined
    )
  ) {
    score += 30;
    inferredDomains.push("event");
    reasons.push("Tech event/workshop keywords matched");
  }
  if (
    /\b(2026|2027|apply|registration|deadline|eligibility|stipend|prize|gsoc|scholarship|voucher)\b/i.test(
      combined
    )
  ) {
    score += 18;
    reasons.push("Actionable program & timeline signals");
  }

  if (channelKeywords && channelKeywords.length > 0) {
    const matchedCustom = channelKeywords.filter(
      (kw) => kw.trim().length > 1 && combined.includes(kw.trim().toLowerCase())
    );
    if (matchedCustom.length > 0) {
      score += 18;
      reasons.push(`Custom keywords matched (${matchedCustom.slice(0, 3).join(", ")})`);
    }
  }

  const officialOutbound = filterOfficialCandidateUrls(candidate.outboundUrls);
  if (officialOutbound.length > 0) {
    score += 20;
    reasons.push(`${officialOutbound.length} outbound candidate link(s) detected`);
  }

  const clamped = Math.min(100, score);
  const threshold = Math.max(20, prefs?.min_relevance_threshold ?? 35);
  return {
    relevant: clamped >= threshold,
    score: clamped,
    reason:
      reasons.length > 0
        ? reasons.join(" · ")
        : "No career, hackathon, or tech event keywords found in metadata.",
    outboundUrls: candidate.outboundUrls,
    inferredDomains,
  };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseYouTubeAtomFeed(
  xmlText: string,
  fallbackChannelTitle: string
): YouTubeVideoCandidate[] {
  const entries = xmlText.split(/<entry>/i).slice(1);
  const items: YouTubeVideoCandidate[] = [];

  for (const entry of entries.slice(0, 12)) {
    const videoId = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(entry)?.[1]?.trim();
    const titleRaw = /<title>([^<]+)<\/title>/i.exec(entry)?.[1]?.trim();
    const publishedAt =
      /<published>([^<]+)<\/published>/i.exec(entry)?.[1]?.trim() ?? null;
    const descRaw =
      /<media:description>([\s\S]*?)<\/media:description>/i.exec(entry)?.[1]?.trim() ??
      "";
    const thumbRaw =
      /<media:thumbnail[^>]+url=["']([^"']+)["']/i.exec(entry)?.[1]?.trim() ?? null;
    const authorName =
      /<author>\s*<name>([^<]+)<\/name>/i.exec(entry)?.[1]?.trim() ??
      fallbackChannelTitle;

    if (!videoId || !titleRaw) continue;
    const title = decodeXmlEntities(titleRaw);
    const description = decodeXmlEntities(descRaw);
    const outboundUrls = extractUrlsFromText(description);

    items.push({
      videoId,
      videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
      title,
      channelTitle: decodeXmlEntities(authorName),
      publishedAt,
      durationSeconds: null,
      thumbnailUrl: sanitizeExternalUrl(thumbRaw) ?? null,
      description,
      outboundUrls,
    });
  }

  return items;
}

function normalizeYouTubeChannelInput(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^UC[A-Za-z0-9_-]{10,}$/.test(trimmed)) {
    return `https://www.youtube.com/channel/${trimmed}`;
  }
  if (trimmed.startsWith("@")) {
    return `https://www.youtube.com/${trimmed}`;
  }
  return `https://www.youtube.com/@${trimmed.replace(/\s+/g, "")}`;
}

export async function resolveYouTubeChannelIdentity(
  rawUrlOrHandle: string,
  context?: { supabase?: SupabaseClient; userId?: string }
): Promise<{
  channelId: string | null;
  channelHandle: string | null;
  channelName: string;
  canonicalChannelUrl: string;
  rssFeedUrl: string | null;
  uploadsPlaylistId: string | null;
  thumbnailUrl: string | null;
}> {
  const normalizedUrl = normalizeYouTubeChannelInput(rawUrlOrHandle);
  validatePublicHttpUrlSyntax(normalizedUrl);
  const parsed = new URL(normalizedUrl);
  const parts = parsed.pathname.split("/").filter(Boolean);
  let channelId: string | null = null;
  let channelHandle: string | null = null;
  let channelName = parsed.hostname;
  let uploadsPlaylistId: string | null = null;
  let thumbnailUrl: string | null = null;

  if (parsed.pathname.includes("feeds/videos.xml")) {
    const cid = parsed.searchParams.get("channel_id");
    if (cid && /^UC[A-Za-z0-9_-]{10,}$/.test(cid)) {
      channelId = cid;
    }
  } else if (parts[0] === "channel" && parts[1]) {
    channelId = parts[1];
  } else if (parts[0]?.startsWith("@")) {
    channelHandle = parts[0];
    channelName = parts[0];
  }

  if (isYouTubeApiConfigured() && (channelHandle || channelId)) {
    const quotaOk = await checkYouTubeEndpointQuota({
      supabase: context?.supabase,
      userId: context?.userId,
      endpoint: "channels.list",
      isHighPriorityOrManual: true,
    });

    if (quotaOk.allowed) {
      const apiRes = await fetchYouTubeChannelViaDataApi({
        channelId: channelId ?? undefined,
        handle: channelHandle ?? undefined,
      });
      if (context?.supabase && context?.userId) {
        await recordMultiProviderTelemetry({
          supabase: context.supabase,
          userId: context.userId,
          response: apiRes,
          moduleName: "social",
          resultsCount: apiRes.data ? 1 : 0,
        });
      }
      if (apiRes.status === "success" && apiRes.data) {
        channelId = apiRes.data.channelId;
        channelName = apiRes.data.title;
        channelHandle = apiRes.data.customUrl ?? channelHandle;
        uploadsPlaylistId = apiRes.data.uploadsPlaylistId;
        thumbnailUrl = apiRes.data.thumbnailUrl;
      }
    }
  }

  if (!channelId) {
    try {
      const page = await safeFetchPublicWebPage(normalizedUrl, 8000);
      if (page.statusCode < 400 && page.bodyText) {
        const rssMatch =
          /href=["'](https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=([^"']+))["']/i.exec(
            page.bodyText
          );
        if (rssMatch?.[2]) {
          channelId = rssMatch[2];
        } else {
          const cidMatch = /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{10,})"/i.exec(
            page.bodyText
          );
          if (cidMatch?.[1]) channelId = cidMatch[1];
        }
        const titleTag =
          /<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i.exec(
            page.bodyText
          );
        if (titleTag?.[1]) channelName = decodeXmlEntities(titleTag[1]);
        const imgTag =
          /<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i.exec(
            page.bodyText
          );
        if (imgTag?.[1] && !thumbnailUrl) {
          thumbnailUrl = sanitizeExternalUrl(imgTag[1]) ?? null;
        }
      }
    } catch {
      // Preserve handle-based metadata safely if page fetch is blocked
    }
  }

  const canonicalChannelUrl = channelId
    ? `https://www.youtube.com/channel/${channelId}`
    : channelHandle
    ? `https://www.youtube.com/${channelHandle}`
    : normalizedUrl;
  const rssFeedUrl = channelId
    ? `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
    : null;

  return {
    channelId,
    channelHandle,
    channelName,
    canonicalChannelUrl,
    rssFeedUrl,
    uploadsPlaylistId:
      uploadsPlaylistId ??
      (channelId?.startsWith("UC") ? `UU${channelId.slice(2)}` : null),
    thumbnailUrl,
  };
}

/**
 * Strictly RSS-first channel polling:
 * 1) Poll Atom XML (0 YouTube API units)
 * 2) Compare IDs with seenVideoIds -> skip unchanged videos cleanly
 * 3) Batch videos.list (ONLY 1 unit) ONLY for genuinely new unseen videos
 * 4) Fallback to playlistItems.list + videos.list ONLY when Atom RSS fails/missing
 */
export async function fetchYouTubeChannelRecentVideos(
  channel: Pick<
    YouTubeChannelRecord,
    "channel_id" | "channel_name" | "rss_feed_url" | "uploads_playlist_id"
  >,
  maxVideos = 8,
  options?: {
    supabase?: SupabaseClient;
    userId?: string;
    seenVideoIds?: Set<string>;
  }
): Promise<{
  videos: YouTubeVideoCandidate[];
  retrievalMethod: "youtube_data_api_v3" | "youtube_public_atom_feed" | "unavailable";
  note: string | null;
  unitsConsumed: number;
}> {
  let unitsConsumed = 0;

  // Step 1: Zero-unit Public Atom RSS feed FIRST
  if (channel.rss_feed_url) {
    try {
      const feed = await safeFetchPublicWebPage(channel.rss_feed_url, 8000);
      if (feed.statusCode < 400 && feed.bodyText) {
        const rssVideos = parseYouTubeAtomFeed(
          feed.bodyText,
          channel.channel_name
        ).slice(0, maxVideos);

        if (rssVideos.length > 0) {
          const unseen = options?.seenVideoIds
            ? rssVideos.filter((v) => !options.seenVideoIds!.has(v.videoId))
            : rssVideos;

          // Only invoke batched 1-unit videos.list if unseen videos exist and API quota permits
          if (unseen.length > 0 && isYouTubeApiConfigured()) {
            const quotaOk = await checkYouTubeEndpointQuota({
              supabase: options?.supabase,
              userId: options?.userId,
              endpoint: "videos.list",
            });
            if (quotaOk.allowed) {
              const batchRes = await fetchYouTubeVideosBatchViaDataApi(
                unseen.map((u) => u.videoId)
              );
              if (options?.supabase && options?.userId) {
                await recordMultiProviderTelemetry({
                  supabase: options.supabase,
                  userId: options.userId,
                  response: batchRes,
                  moduleName: "social",
                  resultsCount: batchRes.data?.length ?? 0,
                });
              }
              if (batchRes.status === "success" && batchRes.data) {
                unitsConsumed += batchRes.usage.creditsUsed;
                const byId = new Map(batchRes.data.map((m) => [m.videoId, m]));
                const enriched = rssVideos.map((v) => {
                  const full = byId.get(v.videoId);
                  if (!full) return v;
                  const fullDesc = full.description || v.description;
                  return {
                    ...v,
                    title: full.title || v.title,
                    description: fullDesc,
                    durationSeconds: full.durationSeconds,
                    thumbnailUrl: full.thumbnailUrl ?? v.thumbnailUrl,
                    publishedAt: full.publishedAt ?? v.publishedAt,
                    outboundUrls: extractUrlsFromText(fullDesc),
                  };
                });
                return {
                  videos: enriched,
                  retrievalMethod: "youtube_public_atom_feed",
                  note:
                    unseen.length > 0
                      ? `Atom RSS-first check (0 units) + batched videos.list enrichment (1 unit for ${unseen.length} new video(s)).`
                      : null,
                  unitsConsumed,
                };
              }
            }
          }

          return {
            videos: rssVideos,
            retrievalMethod: "youtube_public_atom_feed",
            note:
              unseen.length === 0
                ? "Atom RSS-first check: 0 unseen videos (0 YouTube API units consumed)."
                : isYouTubeApiConfigured()
                ? null
                : "Fetched via public YouTube Atom feed (YOUTUBE_API_KEY not configured).",
            unitsConsumed: 0,
          };
        }
      }
    } catch {
      // Fall through cleanly to playlistItems.list fallback if RSS unavailable/malformed
    }
  }

  // Step 2: Fallback to uploads playlist (playlistItems.list + videos.list) ONLY if RSS failed/missing
  if (isYouTubeApiConfigured() && channel.channel_id) {
    let uploadsId =
      channel.uploads_playlist_id ??
      (channel.channel_id.startsWith("UC")
        ? `UU${channel.channel_id.slice(2)}`
        : null);

    if (!uploadsId) {
      const chQuota = await checkYouTubeEndpointQuota({
        supabase: options?.supabase,
        userId: options?.userId,
        endpoint: "channels.list",
      });
      if (chQuota.allowed) {
        const chRes = await fetchYouTubeChannelViaDataApi({
          channelId: channel.channel_id,
        });
        if (options?.supabase && options?.userId) {
          await recordMultiProviderTelemetry({
            supabase: options.supabase,
            userId: options.userId,
            response: chRes,
            moduleName: "social",
            resultsCount: chRes.data ? 1 : 0,
          });
        }
        unitsConsumed += chRes.usage.creditsUsed;
        uploadsId = chRes.data?.uploadsPlaylistId ?? null;
      }
    }

    if (uploadsId) {
      const plQuota = await checkYouTubeEndpointQuota({
        supabase: options?.supabase,
        userId: options?.userId,
        endpoint: "playlistItems.list",
      });
      if (plQuota.allowed) {
        const plRes = await fetchYouTubePlaylistItemsViaDataApi({
          playlistId: uploadsId,
          maxResults: Math.min(12, maxVideos),
        });
        if (options?.supabase && options?.userId) {
          await recordMultiProviderTelemetry({
            supabase: options.supabase,
            userId: options.userId,
            response: plRes,
            moduleName: "social",
            resultsCount: plRes.data?.length ?? 0,
          });
        }
        unitsConsumed += plRes.usage.creditsUsed;

        if (plRes.status === "success" && plRes.data && plRes.data.length > 0) {
          const unseenIds = options?.seenVideoIds
            ? plRes.data.filter((id) => !options.seenVideoIds!.has(id))
            : plRes.data;

          if (unseenIds.length === 0) {
            return {
              videos: [],
              retrievalMethod: "youtube_data_api_v3",
              note: "No new uploads found in channel playlist.",
              unitsConsumed,
            };
          }

          const vidQuota = await checkYouTubeEndpointQuota({
            supabase: options?.supabase,
            userId: options?.userId,
            endpoint: "videos.list",
          });
          if (vidQuota.allowed) {
            const vidRes = await fetchYouTubeVideosBatchViaDataApi(
              unseenIds.slice(0, maxVideos)
            );
            if (options?.supabase && options?.userId) {
              await recordMultiProviderTelemetry({
                supabase: options.supabase,
                userId: options.userId,
                response: vidRes,
                moduleName: "social",
                resultsCount: vidRes.data?.length ?? 0,
              });
            }
            unitsConsumed += vidRes.usage.creditsUsed;

            if (vidRes.status === "success" && vidRes.data) {
              const videos: YouTubeVideoCandidate[] = vidRes.data.map((m) => ({
                videoId: m.videoId,
                videoUrl: m.videoUrl,
                title: m.title,
                channelTitle: m.channelTitle ?? channel.channel_name,
                publishedAt: m.publishedAt,
                durationSeconds: m.durationSeconds,
                thumbnailUrl: m.thumbnailUrl,
                description: m.description,
                outboundUrls: extractUrlsFromText(m.description),
              }));
              return {
                videos,
                retrievalMethod: "youtube_data_api_v3",
                note: `Retrieved via YouTube playlistItems fallback (${unitsConsumed} unit(s)).`,
                unitsConsumed,
              };
            }
          }
        }
      }
    }
  }

  return {
    videos: [],
    retrievalMethod: "unavailable",
    note: "Could not retrieve channel videos via public Atom feed or YouTube Data API.",
    unitsConsumed,
  };
}

export async function fetchSingleYouTubeVideoMetadata(
  videoUrl: string,
  context?: { supabase?: SupabaseClient; userId?: string }
): Promise<YouTubeVideoCandidate> {
  validatePublicHttpUrlSyntax(videoUrl);
  const videoId = extractYouTubeVideoId(videoUrl);
  if (!videoId) {
    throw new AiError(
      "URL_INACCESSIBLE",
      "Please enter a valid public YouTube video, Shorts, or live URL.",
      400
    );
  }
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  if (isYouTubeApiConfigured()) {
    const quotaOk = await checkYouTubeEndpointQuota({
      supabase: context?.supabase,
      userId: context?.userId,
      endpoint: "videos.list",
      isHighPriorityOrManual: true,
    });
    if (quotaOk.allowed) {
      const apiRes = await fetchYouTubeVideosBatchViaDataApi([videoId]);
      if (context?.supabase && context?.userId) {
        await recordMultiProviderTelemetry({
          supabase: context.supabase,
          userId: context.userId,
          response: apiRes,
          moduleName: "social",
          resultsCount: apiRes.data?.length ?? 0,
        });
      }
      const item = apiRes.data?.[0];
      if (item) {
        return {
          videoId: item.videoId,
          videoUrl: canonicalUrl,
          title: item.title,
          channelTitle: item.channelTitle,
          publishedAt: item.publishedAt,
          durationSeconds: item.durationSeconds,
          thumbnailUrl: item.thumbnailUrl,
          description: item.description,
          outboundUrls: extractUrlsFromText(item.description),
        };
      }
    }
  }

  let title = "YouTube Video";
  let channelTitle: string | null = null;
  let description = "";
  let thumbnailUrl: string | null = null;

  try {
    const oe = await safeFetchPublicWebPage(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      6000
    );
    if (oe.statusCode < 400 && oe.bodyText) {
      const parsed = JSON.parse(oe.bodyText) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (parsed.title) title = parsed.title;
      if (parsed.author_name) channelTitle = parsed.author_name;
      if (parsed.thumbnail_url) {
        thumbnailUrl = sanitizeExternalUrl(parsed.thumbnail_url) ?? null;
      }
    }
  } catch {
    // Ignore oEmbed failure and rely on watch HTML
  }

  try {
    const watch = await safeFetchPublicWebPage(canonicalUrl, 8000);
    if (watch.statusCode < 400 && watch.bodyText) {
      const ogTitle =
        /<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i.exec(
          watch.bodyText
        )?.[1];
      if (ogTitle && title === "YouTube Video") title = decodeXmlEntities(ogTitle);
      const shortDesc = /"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/i.exec(
        watch.bodyText
      )?.[1];
      if (shortDesc) {
        try {
          description = JSON.parse(`"${shortDesc}"`) as string;
        } catch {
          description = shortDesc.replace(/\\n/g, "\n");
        }
      } else {
        description = extractReadableTextFromHtml(watch.bodyText, 3000).text;
      }
    }
  } catch {
    // Preserve oEmbed metadata cleanly
  }

  return {
    videoId,
    videoUrl: canonicalUrl,
    title,
    channelTitle,
    publishedAt: null,
    durationSeconds: null,
    thumbnailUrl,
    description,
    outboundUrls: extractUrlsFromText(description),
  };
}

/**
 * Best-effort public caption track text extraction (zero bypass, public timedtext only).
 */
export async function fetchPublicYouTubeCaptionsText(
  videoUrl: string
): Promise<string | null> {
  try {
    const watch = await safeFetchPublicWebPage(videoUrl, 6000);
    if (watch.statusCode >= 400 || !watch.bodyText) return null;
    const match = /"captionTracks"\s*:\s*(\[[^\]]+\])/i.exec(watch.bodyText);
    if (!match?.[1]) return null;
    const tracks = JSON.parse(match[1]) as Array<{
      baseUrl?: string;
      languageCode?: string;
    }>;
    const enTrack =
      tracks.find((t) => t.languageCode?.startsWith("en")) ?? tracks[0];
    if (!enTrack?.baseUrl) return null;
    const captionUrl = enTrack.baseUrl.replace(/\\u0026/g, "&");
    const capRes = await safeFetchPublicWebPage(captionUrl, 5000);
    if (capRes.statusCode >= 400 || !capRes.bodyText) return null;
    const segments = [...capRes.bodyText.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/gi)]
      .map((m) => decodeXmlEntities(m[1] ?? "").replace(/<[^>]+>/g, " ").trim())
      .filter(Boolean);
    const joined = segments.join(" ").replace(/\s+/g, " ").trim();
    return joined.length >= 40 ? joined.slice(0, 6000) : null;
  } catch {
    return null;
  }
}

export async function extractOpportunitiesFromYouTubeVideo(params: {
  supabase: SupabaseClient;
  userId: string;
  candidate: YouTubeVideoCandidate;
  availableCategories: string[];
  preferMultimodalVideo: boolean;
  channelRefId?: string | null;
  manualTranscript?: string | null;
}): Promise<{
  opportunities: ExtractedOpportunityCandidate[];
  timestamps: Array<{ timestamp: string | null; title: string; officialUrl: string | null }>;
  analysisMode: "metadata_text" | "gemini_video_multimodal";
  analysisMethod:
    | "gemini_video_multimodal"
    | "metadata_and_captions"
    | "metadata_text"
    | "manual_transcript";
  modelId: string;
  officialCandidateUrls: string[];
  multimodalNote: string | null;
}> {
  const officialCandidateUrls = filterOfficialCandidateUrls(
    params.candidate.outboundUrls
  ).slice(0, 5);

  const maxPreFetch = params.channelRefId ? 1 : 2;
  const officialSnippets: string[] = [];
  for (const url of officialCandidateUrls.slice(0, maxPreFetch)) {
    try {
      const ext = await executeRoutedPageExtraction({
        supabase: params.supabase,
        userId: params.userId,
        url,
        moduleName: "social",
      });
      if (ext.ok && ext.data && ext.data.contentText.length >= 60) {
        officialSnippets.push(
          `Linked Page (${ext.data.finalUrl}, via ${ext.providerUsed}):\nTitle: ${ext.data.title ?? ""}\n${ext.data.contentText.slice(0, 2500)}`
        );
      }
    } catch {
      // Ignore unreachable outbound link cleanly
    }
  }

  let captionsText: string | null = params.manualTranscript?.trim() || null;
  let analysisMethod:
    | "gemini_video_multimodal"
    | "metadata_and_captions"
    | "metadata_text"
    | "manual_transcript" = params.manualTranscript ? "manual_transcript" : "metadata_text";

  if (!captionsText && !params.preferMultimodalVideo) {
    captionsText = await fetchPublicYouTubeCaptionsText(params.candidate.videoUrl);
    if (captionsText) analysisMethod = "metadata_and_captions";
  }

  const buildPrompt = (extraTranscript: string | null) =>
    `Analyze this public YouTube video and extract ONLY concrete internships, hackathons, fellowships, scholarships, competitions, or developer events genuinely mentioned.
For roundup videos (e.g. "Top 5 Internships This Week"), output each opportunity separately inside opportunities[] and record genuine timestamp offsets (e.g. "01:45") inside timestamps[] ONLY when explicitly known; set timestamp to null when unknown — NEVER invent timestamps.
CRITICAL RULES:
1. Extract official website or application URLs strictly from the linked description URLs or retrieved official pages — NEVER invent URLs, deadlines, or fees.
2. Set unknown deadlines/stipends/eligibility to null. Set isFree to true ONLY if explicitly stated free, false if mandatory paid fee exists, or null if unclear.
3. Classify category accurately from: ${params.availableCategories.join(", ")}.

${wrapUntrustedSource(
  "youtube_video_metadata",
  `Video URL: ${params.candidate.videoUrl}
Channel: ${params.candidate.channelTitle ?? "Unknown"}
Title: ${params.candidate.title}
Published: ${params.candidate.publishedAt ?? "Unknown"}

Description:
${params.candidate.description.slice(0, 6000)}
${extraTranscript ? `\nTranscript / Captions:\n${extraTranscript.slice(0, 4500)}\n` : ""}
Retrieved Official Outbound Pages:
${officialSnippets.join("\n\n---\n\n") || "None fetched."}`,
  12500
)}`;

  let multimodalNote: string | null = null;

  const durationOkForMultimodal =
    params.candidate.durationSeconds === null ||
    params.candidate.durationSeconds <= 600;

  if (
    params.preferMultimodalVideo &&
    !params.manualTranscript &&
    durationOkForMultimodal
  ) {
    const geminiAvail = await checkProviderAvailabilityAndQuota({
      supabase: params.supabase,
      userId: params.userId,
      provider: "gemini",
      isHighPriorityOrManual: true,
    });

    if (geminiAvail.allowed) {
      try {
        const videoRes = await generateStructuredWithGemini({
          supabase: params.supabase,
          userId: params.userId,
          feature: "youtube_video_multimodal_extraction",
          contents: [
            { text: buildPrompt(null) },
            {
              fileData: {
                fileUri: params.candidate.videoUrl,
                mimeType: "video/mp4",
              },
            },
          ],
          schema: youtubeVideoExtractionSchema,
          preferredTier: "reasoning",
          requiredCapabilities: ["videoInput", "structuredOutput"],
          dedupeKey: `yt_video:${params.candidate.videoId}`,
        });

        await params.supabase.from("provider_routing_logs").insert({
          user_id: params.userId,
          operation_type: "multimodal",
          module_name: "social",
          selected_provider: "gemini",
          fallback_providers: ["groq"],
          ai_necessary: true,
          cache_hit: false,
          decision_reason: `Used Gemini (${videoRes.modelId}) for multimodal YouTube video extraction.`,
        });

        return {
          opportunities: videoRes.data.opportunities,
          timestamps: videoRes.data.timestamps.map((t) => ({
            ...t,
            timestamp: parseYouTubeTimestampToSeconds(t.timestamp) ? t.timestamp : null,
          })),
          analysisMode: "gemini_video_multimodal",
          analysisMethod: "gemini_video_multimodal",
          modelId: videoRes.modelId,
          officialCandidateUrls,
          multimodalNote: null,
        };
      } catch (err) {
        const safe = err instanceof AiError ? err : toSafeAiError(err);
        if (
          !isQuotaExhaustionCode(safe.code) &&
          safe.code !== "AI_UNSUPPORTED_CAPABILITY" &&
          safe.code !== "AI_PROVIDER_ERROR" &&
          safe.code !== "AI_MODEL_UNAVAILABLE" &&
          safe.code !== "AI_TEMPORARY_UNAVAILABLE" &&
          safe.code !== "AI_TIMEOUT" &&
          safe.code !== "AI_RATE_LIMITED" &&
          safe.code !== "AI_INVALID_OUTPUT"
        ) {
          throw safe;
        }
        multimodalNote = `Multimodal YouTube video analysis unavailable (${safe.code}); fell back cleanly to captions + metadata via multi-API AI router.`;
      }
    } else {
      multimodalNote = `Gemini multimodal quota paused (${geminiAvail.reason}); used captions + metadata via multi-API AI router.`;
    }
  }

  if (!captionsText) {
    captionsText = await fetchPublicYouTubeCaptionsText(params.candidate.videoUrl);
    if (captionsText && analysisMethod !== "manual_transcript") {
      analysisMethod = "metadata_and_captions";
    }
  }

  // Phase 8.5 Routed AI (Groq routine primary -> Gemini fallback cleanly logged)
  const aiRes = await executeRoutedStructuredAi({
    supabase: params.supabase,
    userId: params.userId,
    feature: "youtube_metadata_extraction",
    operation: "structured_ai",
    moduleName: "social",
    prompt: buildPrompt(captionsText),
    schema: youtubeVideoExtractionSchema,
    complexity: "routine",
    preferredGeminiTier: "balanced",
  });

  if (aiRes.status !== "success" || !aiRes.data) {
    throw new AiError(
      "AI_PROVIDER_ERROR",
      aiRes.errorMessage ?? "Unable to extract structured opportunities from YouTube video.",
      aiRes.httpStatus ?? 503
    );
  }

  return {
    opportunities: aiRes.data.opportunities,
    timestamps: aiRes.data.timestamps.map((t) => ({
      ...t,
      timestamp: parseYouTubeTimestampToSeconds(t.timestamp) ? t.timestamp : null,
    })),
    analysisMode: "metadata_text",
    analysisMethod,
    modelId: `${aiRes.provider}:${aiRes.modelId ?? "default"}`,
    officialCandidateUrls,
    multimodalNote,
  };
}

export async function searchYouTubeIntelligent(params: {
  supabase: SupabaseClient;
  userId: string;
  query: string;
  type?: "video" | "channel";
  maxResults?: number;
  publishedAfter?: string;
}): Promise<{
  source: "youtube_data_api" | "web_search_fallback" | "cache";
  unitsConsumed: number;
  items: Array<{
    title: string;
    url: string;
    snippet: string;
    publishedDate: string | null;
    channelId?: string | null;
    thumbnailUrl?: string | null;
  }>;
  note: string | null;
}> {
  const searchType = params.type ?? "video";
  const cacheKeyQuery = `yt:${searchType}:${params.query}`;
  const cached = await getCachedSearchResults({
    supabase: params.supabase,
    userId: params.userId,
    provider: "youtube",
    operation: "targeted_search",
    query: cacheKeyQuery,
  });

  if (cached) {
    await params.supabase.from("provider_routing_logs").insert({
      user_id: params.userId,
      operation_type: "targeted_search",
      module_name: "social",
      selected_provider: "youtube",
      fallback_providers: [],
      ai_necessary: false,
      cache_hit: true,
      decision_reason: "Served YouTube discovery search from search_cache (0 YouTube units).",
    });
    return {
      source: "cache",
      unitsConsumed: 0,
      items: cached.items.map((i) => ({
        title: i.title,
        url: i.url,
        snippet: i.snippet,
        publishedDate: i.publishedDate,
      })),
      note: "Served from search_cache (0 YouTube quota units consumed).",
    };
  }

  const quotaOk = await checkYouTubeEndpointQuota({
    supabase: params.supabase,
    userId: params.userId,
    endpoint: "search.list",
    isHighPriorityOrManual: searchType === "channel",
  });

  if (quotaOk.allowed) {
    const res = await searchYouTubeViaDataApi({
      query: params.query,
      type: searchType,
      maxResults: params.maxResults ?? 6,
      publishedAfter: params.publishedAfter,
    });
    await recordMultiProviderTelemetry({
      supabase: params.supabase,
      userId: params.userId,
      response: res,
      moduleName: "social",
      resultsCount: res.data?.items.length ?? 0,
    });

    if (res.status === "success" && res.data) {
      await params.supabase.from("provider_routing_logs").insert({
        user_id: params.userId,
        operation_type: "targeted_search",
        module_name: "social",
        selected_provider: "youtube",
        fallback_providers: ["serper", "tavily"],
        ai_necessary: false,
        cache_hit: false,
        decision_reason: `Executed bounded YouTube search.list (${searchType}) using 100 quota units.`,
      });

      await saveSearchCache({
        supabase: params.supabase,
        userId: params.userId,
        provider: "youtube",
        operation: "targeted_search",
        query: cacheKeyQuery,
        moduleName: "social",
        items: res.data.items,
        sourceUrls: res.sourceUrls,
        ttlHours: 12,
      });

      const channelByUrl = new Map(
        res.data.channels.map((c) => [c.channelUrl, c])
      );
      return {
        source: "youtube_data_api",
        unitsConsumed: res.usage.creditsUsed,
        items: res.data.items.map((i) => ({
          title: i.title,
          url: i.url,
          snippet: i.snippet,
          publishedDate: i.publishedDate,
          channelId: channelByUrl.get(i.url)?.channelId ?? null,
          thumbnailUrl: channelByUrl.get(i.url)?.thumbnailUrl ?? null,
        })),
        note: null,
      };
    }
  }

  // Fallback to Serper / Tavily public web search when YouTube search.list quota >= 85% or unavailable
  const webRes = await executeRoutedSearch({
    supabase: params.supabase,
    userId: params.userId,
    query:
      searchType === "channel"
        ? `site:youtube.com/@ OR site:youtube.com/channel ${params.query}`
        : `site:youtube.com/watch OR site:youtube.com/shorts ${params.query}`,
    intent: "social_indexed",
    module: "social",
    maxResults: params.maxResults ?? 6,
  });

  return {
    source: "web_search_fallback",
    unitsConsumed: 0,
    items: webRes.items.map((i) => ({
      title: i.title,
      url: i.url,
      snippet: i.snippet,
      publishedDate: i.publishedDate,
    })),
    note:
      quotaOk.reason ??
      "YouTube search.list unavailable; used permitted web search index.",
  };
}
