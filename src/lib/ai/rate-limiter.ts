import { AiError } from "@/lib/ai/errors";
import { getGeminiRuntimeConfig } from "@/lib/ai/model-config";

const inFlightByUser = new Map<string, number>();
const windowTimestampsByUser = new Map<string, number[]>();

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_MINUTE = 15;

export function acquireAiConcurrencySlot(userId: string): () => void {
  const cfg = getGeminiRuntimeConfig();

  const now = Date.now();
  const timestamps = (windowTimestampsByUser.get(userId) ?? []).filter(
    (t) => now - t < WINDOW_MS
  );
  if (timestamps.length >= MAX_REQUESTS_PER_MINUTE) {
    throw new AiError(
      "AI_RATE_LIMITED",
      "Too many AI requests in the last minute. Please wait briefly before retrying.",
      429,
      true
    );
  }
  timestamps.push(now);
  windowTimestampsByUser.set(userId, timestamps);

  const currentInFlight = inFlightByUser.get(userId) ?? 0;
  if (currentInFlight >= cfg.maxConcurrentRequests) {
    throw new AiError(
      "AI_RATE_LIMITED",
      `Concurrent AI request limit (${cfg.maxConcurrentRequests}) reached. Wait for an active import to finish.`,
      429,
      true
    );
  }

  inFlightByUser.set(userId, currentInFlight + 1);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    const count = inFlightByUser.get(userId) ?? 1;
    if (count <= 1) {
      inFlightByUser.delete(userId);
    } else {
      inFlightByUser.set(userId, count - 1);
    }
  };
}

export function resetAiRateLimiterForTests(): void {
  inFlightByUser.clear();
  windowTimestampsByUser.clear();
}
