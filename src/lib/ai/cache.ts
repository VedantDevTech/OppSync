import type { SupabaseClient } from "@supabase/supabase-js";
import { computeContentFingerprint } from "@/lib/ai/security";

export async function getCachedAiPayload<T>(
  supabase: SupabaseClient,
  userId: string,
  cacheKeyRaw: string
): Promise<T | null> {
  const key = computeContentFingerprint(`${userId}:${cacheKeyRaw}`);
  const nowIso = new Date().toISOString();

  const { data } = await supabase
    .from("ai_cache")
    .select("payload, expires_at")
    .eq("user_id", userId)
    .eq("cache_key", key)
    .gt("expires_at", nowIso)
    .maybeSingle();

  return (data?.payload as T | undefined) ?? null;
}

export async function setCachedAiPayload(
  supabase: SupabaseClient,
  userId: string,
  cacheKeyRaw: string,
  feature: string,
  modelId: string,
  payload: unknown,
  ttlMinutes = 30
): Promise<void> {
  const key = computeContentFingerprint(`${userId}:${cacheKeyRaw}`);
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000).toISOString();

  await supabase
    .from("ai_cache")
    .upsert(
      {
        user_id: userId,
        cache_key: key,
        feature,
        model_id: modelId,
        payload,
        expires_at: expiresAt,
      },
      { onConflict: "user_id,cache_key" }
    )
    .then(() => undefined, () => undefined);
}
