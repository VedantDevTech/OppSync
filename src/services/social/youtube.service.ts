import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { AiError, isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { multiOpportunityExtractionSchema } from "@/lib/ai/validation";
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
  timestamp: z.string().max(24).catch("00:00"),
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
    ? "YouTube Data API v3 is active for channel metadata pre-filtering prior to Gemini video analysis."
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

export function parseIso8601DurationSeconds(isoDuration: string | null | undefined): number | null {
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
  prefs?: Partial<SocialMonitoringPreferencesRecord> | null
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

  if (/\b(intern|internship|off[\s-]?campus|summer analyst|co-op|apprenticeship|fellowship|hiring)\b/i.test(combined)) {
    score += 35;
    inferredDomains.push("internship");
    reasons.push("Internship/hiring keywords matched");
  }
  if (/\b(hackathon|datathon|ideathon|buildathon|imagine cup|sparkle|smart india hackathon|techfest|competition)\b/i.test(combined)) {
    score += 35;
    inferredDomains.push("hackathon");
    reasons.push("Hackathon/competition keywords matched");
  }
  if (/\b(conference|summit|meetup|workshop|webinar|bootcamp|devfest|community day|cloud next|re:invent|ignite|i\/o)\b/i.test(combined)) {
    score += 30;
    inferredDomains.push("event");
    reasons.push("Tech event/workshop keywords matched");
  }
  if (/\b(2026|2027|apply|registration|deadline|eligibility|stipend|prize|gsoc|scholarship|voucher)\b/i.test(combined)) {
    score += 18;
    reasons.push("Actionable program & timeline signals");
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
      description,
      outboundUrls,
    });
  }

  return items;
}

export async function resolveYouTubeChannelIdentity(
  rawUrl: string
): Promise<{
  channelId: string | null;
  channelHandle: string | null;
  channelName: string;
  canonicalChannelUrl: string;
  rssFeedUrl: string | null;
}> {
  validatePublicHttpUrlSyntax(rawUrl);
  const parsed = new URL(rawUrl.trim());
  const parts = parsed.pathname.split("/").filter(Boolean);
  let channelId: string | null = null;
  let channelHandle: string | null = null;
  let channelName = parsed.hostname;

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

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (apiKey && (channelHandle || channelId)) {
    try {
      const qp = channelId
        ? `id=${encodeURIComponent(channelId)}`
        : `forHandle=${encodeURIComponent(channelHandle!.replace(/^@/, ""))}`;
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=snippet,contentDetails&${qp}&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            id?: string;
            snippet?: { title?: string; customUrl?: string };
          }>;
        };
        const first = json.items?.[0];
        if (first?.id) {
          channelId = first.id;
          channelName = first.snippet?.title ?? channelName;
          channelHandle = first.snippet?.customUrl ?? channelHandle;
        }
      }
    } catch {
      // Fall back cleanly to public HTML canonical inspection
    }
  }

  if (!channelId) {
    try {
      const page = await safeFetchPublicWebPage(rawUrl, 8000);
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
        const titleTag = /<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i.exec(
          page.bodyText
        );
        if (titleTag?.[1]) channelName = decodeXmlEntities(titleTag[1]);
      }
    } catch {
      // Preserve handle-based metadata safely if page fetch is blocked
    }
  }

  const canonicalChannelUrl = channelId
    ? `https://www.youtube.com/channel/${channelId}`
    : channelHandle
    ? `https://www.youtube.com/${channelHandle}`
    : rawUrl;
  const rssFeedUrl = channelId
    ? `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
    : null;

  return {
    channelId,
    channelHandle,
    channelName,
    canonicalChannelUrl,
    rssFeedUrl,
  };
}

export async function fetchYouTubeChannelRecentVideos(
  channel: Pick<YouTubeChannelRecord, "channel_id" | "channel_name" | "rss_feed_url">,
  maxVideos = 8
): Promise<{
  videos: YouTubeVideoCandidate[];
  retrievalMethod: "youtube_data_api_v3" | "youtube_public_atom_feed" | "unavailable";
  note: string | null;
}> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  // Path A: Official YouTube Data API v3 when YOUTUBE_API_KEY is configured
  if (apiKey && channel.channel_id) {
    try {
      const chRes = await fetch(
        `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${encodeURIComponent(channel.channel_id)}&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (chRes.ok) {
        const chJson = (await chRes.json()) as {
          items?: Array<{
            contentDetails?: { relatedPlaylists?: { uploads?: string } };
          }>;
        };
        const uploadsId = chJson.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
        if (uploadsId) {
          const plRes = await fetch(
            `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(uploadsId)}&maxResults=${Math.min(12, maxVideos)}&key=${encodeURIComponent(apiKey)}`,
            { signal: AbortSignal.timeout(8000) }
          );
          if (plRes.ok) {
            const plJson = (await plRes.json()) as {
              items?: Array<{ contentDetails?: { videoId?: string } }>;
            };
            const ids = (plJson.items ?? [])
              .map((i) => i.contentDetails?.videoId)
              .filter((id): id is string => Boolean(id));
            if (ids.length > 0) {
              const vidRes = await fetch(
                `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(ids.join(","))}&key=${encodeURIComponent(apiKey)}`,
                { signal: AbortSignal.timeout(8000) }
              );
              if (vidRes.ok) {
                const vidJson = (await vidRes.json()) as {
                  items?: Array<{
                    id: string;
                    snippet?: {
                      title?: string;
                      description?: string;
                      channelTitle?: string;
                      publishedAt?: string;
                    };
                    contentDetails?: { duration?: string };
                  }>;
                };
                const videos: YouTubeVideoCandidate[] = (vidJson.items ?? []).map((v) => {
                  const desc = v.snippet?.description ?? "";
                  return {
                    videoId: v.id,
                    videoUrl: `https://www.youtube.com/watch?v=${v.id}`,
                    title: v.snippet?.title ?? "Untitled Video",
                    channelTitle: v.snippet?.channelTitle ?? channel.channel_name,
                    publishedAt: v.snippet?.publishedAt ?? null,
                    durationSeconds: parseIso8601DurationSeconds(v.contentDetails?.duration),
                    description: desc,
                    outboundUrls: extractUrlsFromText(desc),
                  };
                });
                return {
                  videos,
                  retrievalMethod: "youtube_data_api_v3",
                  note: null,
                };
              }
            }
          }
        }
      }
    } catch {
      // Fall back cleanly to Atom XML feed if API call fails or rate-limits
    }
  }

  // Path B: Public YouTube Atom Feed fallback (zero YouTube API quota cost)
  if (channel.rss_feed_url) {
    try {
      const feed = await safeFetchPublicWebPage(channel.rss_feed_url, 8000);
      if (feed.statusCode < 400 && feed.bodyText) {
        const videos = parseYouTubeAtomFeed(feed.bodyText, channel.channel_name).slice(
          0,
          maxVideos
        );
        return {
          videos,
          retrievalMethod: "youtube_public_atom_feed",
          note: isYouTubeApiConfigured()
            ? null
            : "Fetched via public YouTube Atom feed (YOUTUBE_API_KEY not configured).",
        };
      }
    } catch (err) {
      return {
        videos: [],
        retrievalMethod: "unavailable",
        note: err instanceof Error ? err.message : "Failed to fetch YouTube Atom feed.",
      };
    }
  }

  return {
    videos: [],
    retrievalMethod: "unavailable",
    note: "Channel ID or RSS feed URL could not be resolved. Provide a channel/UC... URL or configure YOUTUBE_API_KEY.",
  };
}

export async function fetchSingleYouTubeVideoMetadata(
  videoUrl: string
): Promise<YouTubeVideoCandidate> {
  validatePublicHttpUrlSyntax(videoUrl);
  const videoId = extractYouTubeVideoId(videoUrl);
  if (!videoId) {
    throw new AiError(
      "URL_INACCESSIBLE",
      "Please enter a valid public YouTube video or Shorts URL.",
      400
    );
  }
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (apiKey) {
    try {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            id: string;
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              publishedAt?: string;
            };
            contentDetails?: { duration?: string };
          }>;
        };
        const item = json.items?.[0];
        if (item) {
          const desc = item.snippet?.description ?? "";
          return {
            videoId,
            videoUrl: canonicalUrl,
            title: item.snippet?.title ?? "YouTube Video",
            channelTitle: item.snippet?.channelTitle ?? null,
            publishedAt: item.snippet?.publishedAt ?? null,
            durationSeconds: parseIso8601DurationSeconds(item.contentDetails?.duration),
            description: desc,
            outboundUrls: extractUrlsFromText(desc),
          };
        }
      }
    } catch {
      // Fall through cleanly to oEmbed + watch-page metadata fallback
    }
  }

  let title = "YouTube Video";
  let channelTitle: string | null = null;
  let description = "";

  try {
    const oe = await safeFetchPublicWebPage(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      6000
    );
    if (oe.statusCode < 400 && oe.bodyText) {
      const parsed = JSON.parse(oe.bodyText) as {
        title?: string;
        author_name?: string;
      };
      if (parsed.title) title = parsed.title;
      if (parsed.author_name) channelTitle = parsed.author_name;
    }
  } catch {
    // Ignore oEmbed failure and rely on watch HTML
  }

  try {
    const watch = await safeFetchPublicWebPage(canonicalUrl, 8000);
    if (watch.statusCode < 400 && watch.bodyText) {
      const ogTitle = /<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i.exec(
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
    description,
    outboundUrls: extractUrlsFromText(description),
  };
}

export async function extractOpportunitiesFromYouTubeVideo(params: {
  supabase: SupabaseClient;
  userId: string;
  candidate: YouTubeVideoCandidate;
  availableCategories: string[];
  preferMultimodalVideo: boolean;
  channelRefId?: string | null;
}): Promise<{
  opportunities: ExtractedOpportunityCandidate[];
  timestamps: Array<{ timestamp: string; title: string; officialUrl: string | null }>;
  analysisMode: "metadata_text" | "gemini_video_multimodal";
  modelId: string;
  officialCandidateUrls: string[];
}> {
  const officialCandidateUrls = filterOfficialCandidateUrls(
    params.candidate.outboundUrls
  ).slice(0, 5);

  const officialSnippets: string[] = [];
  for (const url of officialCandidateUrls.slice(0, 3)) {
    try {
      const page = await safeFetchPublicWebPage(url, 6000);
      if (page.statusCode < 400 && page.bodyText) {
        const readable = extractReadableTextFromHtml(page.bodyText, 4000);
        if (readable.text.length >= 60) {
          officialSnippets.push(
            `Linked Page (${page.finalUrl}):\nTitle: ${readable.title ?? ""}\n${readable.text.slice(0, 2500)}`
          );
        }
      }
    } catch {
      // Ignore unreachable outbound link cleanly
    }
  }

  const promptText = `Analyze this public YouTube video and extract ONLY concrete internships, hackathons, fellowships, scholarships, competitions, or developer events genuinely mentioned.
For roundup videos (e.g. "Top 5 Internships This Week"), output each opportunity separately inside opportunities[] and record any timestamp offsets inside timestamps[].
CRITICAL RULES:
1. Extract official website or application URLs strictly from the linked description URLs or retrieved official pages — NEVER invent URLs or deadlines.
2. Set unknown deadlines/stipends/eligibility to null.
3. Classify category accurately from: ${params.availableCategories.join(", ")}.

${wrapUntrustedSource(
  "youtube_video_metadata",
  `Video URL: ${params.candidate.videoUrl}
Channel: ${params.candidate.channelTitle ?? "Unknown"}
Title: ${params.candidate.title}
Published: ${params.candidate.publishedAt ?? "Unknown"}

Description:
${params.candidate.description.slice(0, 6000)}

Retrieved Official Outbound Pages:
${officialSnippets.join("\n\n---\n\n") || "None fetched."}`,
  12000
)}`;

  if (params.preferMultimodalVideo) {
    try {
      const videoRes = await generateStructuredWithGemini({
        supabase: params.supabase,
        userId: params.userId,
        feature: "youtube_video_multimodal_extraction",
        contents: [
          { text: promptText },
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
      });

      return {
        opportunities: videoRes.data.opportunities,
        timestamps: videoRes.data.timestamps,
        analysisMode: "gemini_video_multimodal",
        modelId: videoRes.modelId,
        officialCandidateUrls,
      };
    } catch (err) {
      const safe = err instanceof AiError ? err : toSafeAiError(err);
      // Graceful fallback to primary text/metadata model whenever video models hit 20 RPD quota or reject external URI
      if (
        !isQuotaExhaustionCode(safe.code) &&
        safe.code !== "AI_UNSUPPORTED_CAPABILITY" &&
        safe.code !== "AI_PROVIDER_ERROR" &&
        safe.code !== "AI_MODEL_UNAVAILABLE" &&
        safe.code !== "AI_TEMPORARY_UNAVAILABLE"
      ) {
        throw safe;
      }
    }
  }

  const textRes = await generateStructuredWithGemini({
    supabase: params.supabase,
    userId: params.userId,
    feature: "youtube_metadata_extraction",
    contents: promptText,
    schema: youtubeVideoExtractionSchema,
    preferredTier: "balanced",
    requiredCapabilities: ["textInput", "structuredOutput"],
  });

  return {
    opportunities: textRes.data.opportunities,
    timestamps: textRes.data.timestamps,
    analysisMode: "metadata_text",
    modelId: textRes.modelId,
    officialCandidateUrls,
  };
}
