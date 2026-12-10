import { getServerProviderSecret } from "@/lib/intelligence/configuration/env-config";
import { normalizeProviderHttpError } from "@/lib/intelligence/security/normalize-error";
import type {
  NormalizedProviderResponse,
  NormalizedSearchResultItem,
} from "@/lib/intelligence/types";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";

export const YOUTUBE_ENDPOINT_UNIT_COSTS = {
  "channels.list": 1,
  "playlistItems.list": 1,
  "videos.list": 1,
  "search.list": 100,
  atom_rss: 0,
  oembed: 0,
} as const;

export type YouTubeApiEndpoint = keyof typeof YOUTUBE_ENDPOINT_UNIT_COSTS;

export interface YouTubeChannelApiData {
  channelId: string;
  title: string;
  customUrl: string | null;
  thumbnailUrl: string | null;
  uploadsPlaylistId: string | null;
  canonicalUrl: string;
  rssFeedUrl: string;
}

export interface YouTubeVideoApiMetadata {
  videoId: string;
  videoUrl: string;
  title: string;
  description: string;
  channelId: string | null;
  channelTitle: string | null;
  publishedAt: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

export function parseIsoDurationToSeconds(iso: string | undefined): number | null {
  if (!iso) return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(iso.trim());
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const mins = Number(match[2] ?? 0);
  const secs = Number(match[3] ?? 0);
  return hours * 3600 + mins * 60 + secs;
}

function buildMissingKeyResponse<T>(
  endpoint: YouTubeApiEndpoint,
  operation: NormalizedProviderResponse<T>["operation"],
  queryOrSource: string,
  started: number
): NormalizedProviderResponse<T> {
  return {
    provider: "youtube",
    modelId: endpoint,
    operation,
    queryOrSource,
    status: "error",
    data: null,
    sourceUrls: [],
    evidence: [],
    retrievedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    usage: {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      creditsUsed: 0,
      estimatedCostUsd: 0,
      isEstimated: true,
    },
    errorCode: "API_KEY_MISSING",
    errorMessage:
      "YOUTUBE_API_KEY is not configured. Atom RSS (0 units) and oEmbed (0 units) remain active.",
    httpStatus: 503,
    retryable: false,
    retryAfterSeconds: null,
    cacheStatus: "bypassed",
    verificationStatus: "not_applicable",
  };
}

function buildYouTubeErrorResponse<T>(params: {
  endpoint: YouTubeApiEndpoint;
  operation: NormalizedProviderResponse<T>["operation"];
  queryOrSource: string;
  started: number;
  status?: number | null;
  rawBody?: string;
  err?: unknown;
  headers?: Headers | null;
}): NormalizedProviderResponse<T> {
  const norm = normalizeProviderHttpError({
    provider: "youtube",
    status: params.status,
    rawBody: params.rawBody,
    err: params.err,
    headers: params.headers,
  });
  return {
    provider: "youtube",
    modelId: params.endpoint,
    operation: params.operation,
    queryOrSource: params.queryOrSource,
    status: "error",
    data: null,
    sourceUrls: [],
    evidence: [],
    retrievedAt: new Date().toISOString(),
    durationMs: Date.now() - params.started,
    usage: {
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      creditsUsed: 0,
      estimatedCostUsd: 0,
      isEstimated: true,
    },
    errorCode: norm.code,
    errorMessage: norm.message,
    httpStatus: params.status ?? null,
    retryable: norm.retryable,
    retryAfterSeconds: norm.retryAfterSeconds,
    cacheStatus: "bypassed",
    verificationStatus: "not_applicable",
  };
}

export async function fetchYouTubeChannelViaDataApi(opts: {
  channelId?: string;
  handle?: string;
  username?: string;
}): Promise<NormalizedProviderResponse<YouTubeChannelApiData>> {
  const started = Date.now();
  const endpoint: YouTubeApiEndpoint = "channels.list";
  const queryLabel = opts.channelId ?? opts.handle ?? opts.username ?? "channel_lookup";
  const apiKey = getServerProviderSecret("youtube");

  if (!apiKey) {
    return buildMissingKeyResponse(endpoint, "page_extraction" as never, queryLabel, started);
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/channels");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("key", apiKey);
    if (opts.channelId) url.searchParams.set("id", opts.channelId);
    else if (opts.handle) url.searchParams.set("forHandle", opts.handle.replace(/^@/, ""));
    else if (opts.username) url.searchParams.set("forUsername", opts.username);
    else {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "content_extraction",
        queryOrSource: queryLabel,
        started,
        status: 400,
        rawBody: "Channel ID, handle, or username is required.",
      });
    }

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
    if (!res.ok) {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "content_extraction",
        queryOrSource: queryLabel,
        started,
        status: res.status,
        rawBody: await res.text(),
        headers: res.headers,
      });
    }

    const payload = (await res.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: {
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
        contentDetails?: {
          relatedPlaylists?: { uploads?: string };
        };
      }>;
    };

    const first = payload.items?.[0];
    if (!first?.id) {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "content_extraction",
        queryOrSource: queryLabel,
        started,
        status: 404,
        rawBody: `No YouTube channel matched "${queryLabel}".`,
      });
    }

    const canonicalUrl = `https://www.youtube.com/channel/${first.id}`;
    const rssFeedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${first.id}`;
    const data: YouTubeChannelApiData = {
      channelId: first.id,
      title: first.snippet?.title ?? queryLabel,
      customUrl: first.snippet?.customUrl ?? null,
      thumbnailUrl:
        sanitizeExternalUrl(
          first.snippet?.thumbnails?.medium?.url ??
            first.snippet?.thumbnails?.default?.url ??
            null
        ) ?? null,
      uploadsPlaylistId: first.contentDetails?.relatedPlaylists?.uploads ?? null,
      canonicalUrl,
      rssFeedUrl,
    };

    return {
      provider: "youtube",
      modelId: endpoint,
      operation: "content_extraction",
      queryOrSource: queryLabel,
      status: "success",
      data,
      sourceUrls: [canonicalUrl],
      evidence: [
        {
          url: canonicalUrl,
          excerpt: `Resolved channel ${data.title} (${data.channelId}) via channels.list (1 unit).`,
          retrievedAt: new Date().toISOString(),
        },
      ],
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: YOUTUBE_ENDPOINT_UNIT_COSTS[endpoint],
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "unverified_signal",
    };
  } catch (err) {
    return buildYouTubeErrorResponse({
      endpoint,
      operation: "content_extraction",
      queryOrSource: queryLabel,
      started,
      err,
    });
  }
}

export async function fetchYouTubePlaylistItemsViaDataApi(opts: {
  playlistId: string;
  maxResults?: number;
}): Promise<NormalizedProviderResponse<string[]>> {
  const started = Date.now();
  const endpoint: YouTubeApiEndpoint = "playlistItems.list";
  const apiKey = getServerProviderSecret("youtube");
  if (!apiKey) {
    return buildMissingKeyResponse(endpoint, "content_extraction", opts.playlistId, started);
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    url.searchParams.set("part", "contentDetails");
    url.searchParams.set("playlistId", opts.playlistId);
    url.searchParams.set("maxResults", String(Math.min(25, Math.max(1, opts.maxResults ?? 8))));
    url.searchParams.set("key", apiKey);

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
    if (!res.ok) {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "content_extraction",
        queryOrSource: opts.playlistId,
        started,
        status: res.status,
        rawBody: await res.text(),
        headers: res.headers,
      });
    }

    const payload = (await res.json()) as {
      items?: Array<{ contentDetails?: { videoId?: string } }>;
    };
    const videoIds = (payload.items ?? [])
      .map((i) => i.contentDetails?.videoId)
      .filter((id): id is string => Boolean(id));

    return {
      provider: "youtube",
      modelId: endpoint,
      operation: "content_extraction",
      queryOrSource: opts.playlistId,
      status: "success",
      data: videoIds,
      sourceUrls: videoIds.map((id) => `https://www.youtube.com/watch?v=${id}`),
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: YOUTUBE_ENDPOINT_UNIT_COSTS[endpoint],
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "unverified_signal",
    };
  } catch (err) {
    return buildYouTubeErrorResponse({
      endpoint,
      operation: "content_extraction",
      queryOrSource: opts.playlistId,
      started,
      err,
    });
  }
}

export async function fetchYouTubeVideosBatchViaDataApi(
  videoIds: string[]
): Promise<NormalizedProviderResponse<YouTubeVideoApiMetadata[]>> {
  const started = Date.now();
  const endpoint: YouTubeApiEndpoint = "videos.list";
  const ids = [...new Set(videoIds.filter(Boolean))].slice(0, 50);
  const queryLabel = ids.join(",");
  const apiKey = getServerProviderSecret("youtube");

  if (!apiKey) {
    return buildMissingKeyResponse(endpoint, "content_extraction", queryLabel, started);
  }
  if (ids.length === 0) {
    return {
      provider: "youtube",
      modelId: endpoint,
      operation: "content_extraction",
      queryOrSource: "empty",
      status: "success",
      data: [],
      sourceUrls: [],
      evidence: [],
      retrievedAt: new Date().toISOString(),
      durationMs: 0,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: 0,
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "bypassed",
      verificationStatus: "not_applicable",
    };
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/videos");
    url.searchParams.set("part", "snippet,contentDetails");
    url.searchParams.set("id", ids.join(","));
    url.searchParams.set("key", apiKey);

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(9000) });
    if (!res.ok) {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "content_extraction",
        queryOrSource: queryLabel,
        started,
        status: res.status,
        rawBody: await res.text(),
        headers: res.headers,
      });
    }

    const payload = (await res.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          description?: string;
          channelId?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
          };
        };
        contentDetails?: { duration?: string };
      }>;
    };

    const videos: YouTubeVideoApiMetadata[] = (payload.items ?? [])
      .filter((i): i is NonNullable<typeof i> & { id: string } => Boolean(i.id))
      .map((item) => ({
        videoId: item.id,
        videoUrl: `https://www.youtube.com/watch?v=${item.id}`,
        title: item.snippet?.title ?? `YouTube Video ${item.id}`,
        description: item.snippet?.description ?? "",
        channelId: item.snippet?.channelId ?? null,
        channelTitle: item.snippet?.channelTitle ?? null,
        publishedAt: item.snippet?.publishedAt ?? null,
        durationSeconds: parseIsoDurationToSeconds(item.contentDetails?.duration),
        thumbnailUrl:
          sanitizeExternalUrl(
            item.snippet?.thumbnails?.high?.url ??
              item.snippet?.thumbnails?.medium?.url ??
              null
          ) ?? null,
      }));

    return {
      provider: "youtube",
      modelId: endpoint,
      operation: "content_extraction",
      queryOrSource: queryLabel,
      status: "success",
      data: videos,
      sourceUrls: videos.map((v) => v.videoUrl),
      evidence: videos.map((v) => ({
        url: v.videoUrl,
        excerpt: `${v.title} (${v.channelTitle ?? "YouTube"})`,
        retrievedAt: new Date().toISOString(),
      })),
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: YOUTUBE_ENDPOINT_UNIT_COSTS[endpoint],
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "unverified_signal",
    };
  } catch (err) {
    return buildYouTubeErrorResponse({
      endpoint,
      operation: "content_extraction",
      queryOrSource: queryLabel,
      started,
      err,
    });
  }
}

export async function searchYouTubeViaDataApi(opts: {
  query: string;
  type?: "video" | "channel";
  channelId?: string;
  maxResults?: number;
  publishedAfter?: string;
}): Promise<
  NormalizedProviderResponse<{
    items: NormalizedSearchResultItem[];
    channels: Array<{
      channelId: string;
      channelTitle: string;
      description: string;
      channelUrl: string;
      thumbnailUrl: string | null;
    }>;
  }>
> {
  const started = Date.now();
  const endpoint: YouTubeApiEndpoint = "search.list";
  const apiKey = getServerProviderSecret("youtube");
  if (!apiKey) {
    return buildMissingKeyResponse(endpoint, "targeted_search", opts.query, started);
  }

  try {
    const searchType = opts.type ?? "video";
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", searchType);
    url.searchParams.set("q", opts.query);
    url.searchParams.set("maxResults", String(Math.min(10, Math.max(1, opts.maxResults ?? 6))));
    url.searchParams.set("order", "relevance");
    if (opts.channelId) url.searchParams.set("channelId", opts.channelId);
    if (opts.publishedAfter) url.searchParams.set("publishedAfter", opts.publishedAfter);
    url.searchParams.set("key", apiKey);

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(10000) });
    if (!res.ok) {
      return buildYouTubeErrorResponse({
        endpoint,
        operation: "targeted_search",
        queryOrSource: opts.query,
        started,
        status: res.status,
        rawBody: await res.text(),
        headers: res.headers,
      });
    }

    const payload = (await res.json()) as {
      items?: Array<{
        id?: { videoId?: string; channelId?: string };
        snippet?: {
          title?: string;
          description?: string;
          channelId?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: {
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };

    const items: NormalizedSearchResultItem[] = [];
    const channels: Array<{
      channelId: string;
      channelTitle: string;
      description: string;
      channelUrl: string;
      thumbnailUrl: string | null;
    }> = [];

    for (const raw of payload.items ?? []) {
      if (raw.id?.videoId) {
        const videoUrl = `https://www.youtube.com/watch?v=${raw.id.videoId}`;
        items.push({
          title: raw.snippet?.title ?? "YouTube Video",
          url: videoUrl,
          snippet: raw.snippet?.description ?? "",
          publishedDate: raw.snippet?.publishedAt ?? null,
          score: null,
          provider: "youtube",
          sourceDomain: "youtube.com",
        });
      }
      if (raw.id?.channelId) {
        const channelUrl = `https://www.youtube.com/channel/${raw.id.channelId}`;
        channels.push({
          channelId: raw.id.channelId,
          channelTitle: raw.snippet?.channelTitle ?? raw.snippet?.title ?? "YouTube Channel",
          description: raw.snippet?.description ?? "",
          channelUrl,
          thumbnailUrl:
            sanitizeExternalUrl(
              raw.snippet?.thumbnails?.medium?.url ??
                raw.snippet?.thumbnails?.default?.url ??
                null
            ) ?? null,
        });
        items.push({
          title: raw.snippet?.title ?? "YouTube Channel",
          url: channelUrl,
          snippet: raw.snippet?.description ?? "",
          publishedDate: raw.snippet?.publishedAt ?? null,
          score: null,
          provider: "youtube",
          sourceDomain: "youtube.com",
        });
      }
    }

    return {
      provider: "youtube",
      modelId: endpoint,
      operation: "targeted_search",
      queryOrSource: opts.query,
      status: "success",
      data: { items, channels },
      sourceUrls: items.map((i) => i.url),
      evidence: items.slice(0, 5).map((i) => ({
        url: i.url,
        excerpt: `${i.title}: ${i.snippet.slice(0, 140)}`,
        retrievedAt: new Date().toISOString(),
      })),
      retrievedAt: new Date().toISOString(),
      durationMs: Date.now() - started,
      usage: {
        inputTokens: null,
        outputTokens: null,
        totalTokens: null,
        creditsUsed: YOUTUBE_ENDPOINT_UNIT_COSTS[endpoint],
        estimatedCostUsd: 0,
        isEstimated: true,
      },
      errorCode: null,
      errorMessage: null,
      httpStatus: 200,
      retryable: false,
      retryAfterSeconds: null,
      cacheStatus: "miss",
      verificationStatus: "unverified_signal",
    };
  } catch (err) {
    return buildYouTubeErrorResponse({
      endpoint,
      operation: "targeted_search",
      queryOrSource: opts.query,
      started,
      err,
    });
  }
}

export async function checkYouTubeChannelDiagnostic(): Promise<
  NormalizedProviderResponse<{ channelId: string; title: string }>
> {
  const res = await fetchYouTubeChannelViaDataApi({ handle: "GoogleDevelopers" });
  return {
    ...res,
    operation: "health_check",
    data: res.data
      ? { channelId: res.data.channelId, title: res.data.title }
      : null,
  };
}
