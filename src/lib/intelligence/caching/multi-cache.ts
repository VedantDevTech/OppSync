import type { SupabaseClient } from "@supabase/supabase-js";
import { computeContentFingerprint } from "@/lib/ai/security";
import type {
  NormalizedExtractionData,
  NormalizedSearchResultItem,
  ProviderName,
} from "@/lib/intelligence/types";

export interface SearchCacheKeyOptions {
  includeDomains?: string[];
  maxResults?: number;
  freshnessDays?: number;
}

export function normalizeQueryKey(
  provider: string,
  operation: string,
  query: string,
  options?: SearchCacheKeyOptions
): { normalizedQuery: string; cacheKey: string } {
  const normalizedQuery = query.trim().toLowerCase().replace(/\s+/g, " ");
  const normDomains = [...new Set((options?.includeDomains ?? []).map((d) => d.trim().toLowerCase()).filter(Boolean))].sort();
  const optParts = [
    normDomains.length > 0 ? `domains=${normDomains.join(",")}` : "",
    typeof options?.maxResults === "number" ? `max=${options.maxResults}` : "",
    typeof options?.freshnessDays === "number" ? `days=${options.freshnessDays}` : "",
  ]
    .filter(Boolean)
    .join("|");
  const cacheKey = computeContentFingerprint(
    `${provider}:${operation}:${normalizedQuery}${optParts ? `:${optParts}` : ""}`
  );
  return { normalizedQuery, cacheKey };
}

export async function getCachedSearchResults(params: {
  supabase: SupabaseClient;
  userId: string;
  provider: string;
  operation: string;
  query: string;
  options?: SearchCacheKeyOptions;
}): Promise<{
  hit: boolean;
  items: NormalizedSearchResultItem[];
  sourceUrls: string[];
  providerName: ProviderName;
} | null> {
  const { cacheKey } = normalizeQueryKey(
    params.provider,
    params.operation,
    params.query,
    params.options
  );
  const { data } = await params.supabase
    .from("search_cache")
    .select("*")
    .eq("user_id", params.userId)
    .eq("cache_key", cacheKey)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (!data) return null;

  await params.supabase
    .from("search_cache")
    .update({ hit_count: (Number(data.hit_count) || 0) + 1 })
    .eq("id", data.id);

  return {
    hit: true,
    items: (data.normalized_results as NormalizedSearchResultItem[]) ?? [],
    sourceUrls: (data.source_urls as string[]) ?? [],
    providerName: data.provider_name as ProviderName,
  };
}

export async function saveSearchCache(params: {
  supabase: SupabaseClient;
  userId: string;
  provider: ProviderName;
  operation: string;
  query: string;
  moduleName: string;
  items: NormalizedSearchResultItem[];
  sourceUrls: string[];
  ttlHours?: number;
  options?: SearchCacheKeyOptions;
}): Promise<void> {
  const { normalizedQuery, cacheKey } = normalizeQueryKey(
    params.provider,
    params.operation,
    params.query,
    params.options
  );
  const ttlMs = Math.max(1, Math.min(24, params.ttlHours ?? 8)) * 3600_000;

  await params.supabase.from("search_cache").upsert(
    {
      user_id: params.userId,
      cache_key: cacheKey,
      provider_name: params.provider,
      query_normalized: normalizedQuery,
      module_name: params.moduleName,
      normalized_results: params.items,
      source_urls: params.sourceUrls,
      expires_at: new Date(Date.now() + ttlMs).toISOString(),
    },
    { onConflict: "user_id,cache_key" }
  );
}

export async function getCachedExtraction(params: {
  supabase: SupabaseClient;
  userId: string;
  url: string;
  contentFingerprint?: string;
}): Promise<NormalizedExtractionData | null> {
  const normUrl = params.url.trim();
  const cacheKey = computeContentFingerprint(`extract:${normUrl}`);

  const { data } = await params.supabase
    .from("extraction_cache")
    .select("*")
    .eq("user_id", params.userId)
    .eq("cache_key", cacheKey)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (!data) return null;
  if (
    params.contentFingerprint &&
    data.content_fingerprint !== params.contentFingerprint
  ) {
    return null;
  }

  await params.supabase
    .from("extraction_cache")
    .update({ hit_count: (Number(data.hit_count) || 0) + 1 })
    .eq("id", data.id);

  return (data.structured_payload as NormalizedExtractionData) ?? null;
}

export async function saveExtractionCache(params: {
  supabase: SupabaseClient;
  userId: string;
  url: string;
  provider: string;
  payload: NormalizedExtractionData;
  ttlHours?: number;
}): Promise<void> {
  const normUrl = params.url.trim();
  const cacheKey = computeContentFingerprint(`extract:${normUrl}`);
  const fp = computeContentFingerprint(params.payload.contentText || normUrl);
  const ttlMs = Math.max(1, Math.min(72, params.ttlHours ?? 24)) * 3600_000;

  await params.supabase.from("extraction_cache").upsert(
    {
      user_id: params.userId,
      cache_key: cacheKey,
      url_normalized: normUrl,
      content_fingerprint: fp,
      extraction_provider: params.provider,
      extracted_text: params.payload.contentText.slice(0, 10_000),
      structured_payload: params.payload,
      expires_at: new Date(Date.now() + ttlMs).toISOString(),
    },
    { onConflict: "user_id,cache_key" }
  );
}

export async function invalidateExtractionCacheForUrl(
  supabase: SupabaseClient,
  userId: string,
  url: string
): Promise<void> {
  const cacheKey = computeContentFingerprint(`extract:${url.trim()}`);
  await supabase
    .from("extraction_cache")
    .delete()
    .eq("user_id", userId)
    .eq("cache_key", cacheKey);
}
