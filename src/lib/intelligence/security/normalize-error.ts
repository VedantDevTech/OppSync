import type { NormalizedErrorCode, ProviderName } from "@/lib/intelligence/types";

export function scrubProviderSecrets(message: string): string {
  return message
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/AQ\.[0-9A-Za-z._-]{16,}/g, "[REDACTED_KEY]")
    .replace(/gsk_[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/fc-[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/tvly-[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/sb_secret_[0-9A-Za-z_-]{12,}/g, "[REDACTED_KEY]")
    .replace(/[0-9a-f]{32,}/gi, "[REDACTED_TOKEN]");
}

export function parseRetryAfterSeconds(headers?: Headers | null): number | null {
  if (!headers) return null;
  const raw = headers.get("retry-after");
  if (!raw) return null;
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) return Math.min(3600, Math.ceil(num));
  const ms = Date.parse(raw);
  if (!Number.isNaN(ms)) {
    const diff = Math.ceil((ms - Date.now()) / 1000);
    return diff > 0 ? Math.min(3600, diff) : null;
  }
  return null;
}

export function normalizeProviderHttpError(params: {
  provider: ProviderName;
  status?: number | null;
  rawBody?: string;
  err?: unknown;
  headers?: Headers | null;
}): {
  code: NormalizedErrorCode;
  message: string;
  retryable: boolean;
  retryAfterSeconds: number | null;
} {
  const status = params.status ?? null;
  const combined = `${params.rawBody ?? ""} ${
    params.err instanceof Error ? params.err.message : String(params.err ?? "")
  }`.toLowerCase();
  const retryAfterSeconds = parseRetryAfterSeconds(params.headers);

  if (combined.includes("abort") || combined.includes("timed out") || combined.includes("timeout")) {
    return {
      code: "REQUEST_TIMEOUT",
      message: `${params.provider} request timed out cleanly.`,
      retryable: true,
      retryAfterSeconds,
    };
  }

  if (status === 401 || combined.includes("invalid api key") || combined.includes("unauthorized")) {
    return {
      code: "API_KEY_INVALID",
      message: `${params.provider} rejected the configured API key (HTTP 401). Check credentials in .env.local.`,
      retryable: false,
      retryAfterSeconds: null,
    };
  }

  if (status === 402 || combined.includes("insufficient credits") || combined.includes("billing")) {
    return {
      code: "BILLING_REQUIRED",
      message: `${params.provider} reports zero credits or billing required (free-tier policy blocks paid activation).`,
      retryable: false,
      retryAfterSeconds: null,
    };
  }

  if (status === 403) {
    if (
      combined.includes("quotaexceeded") ||
      combined.includes("dailylimitexceeded") ||
      combined.includes("ratelimitexceeded")
    ) {
      return {
        code: "DAILY_QUOTA_EXHAUSTED",
        message: `${params.provider} daily quota exhausted cleanly (HTTP 403).`,
        retryable: false,
        retryAfterSeconds: retryAfterSeconds ?? 3600,
      };
    }
    if (combined.includes("keyinvalid") || combined.includes("api key not valid")) {
      return {
        code: "API_KEY_INVALID",
        message: `${params.provider} rejected the configured API key (HTTP 403).`,
        retryable: false,
        retryAfterSeconds: null,
      };
    }
    return {
      code: "SOURCE_ACCESS_RESTRICTED",
      message: `${params.provider} access restricted or forbidden (HTTP 403).`,
      retryable: false,
      retryAfterSeconds: null,
    };
  }

  if (status === 404) {
    return {
      code: combined.includes("model") ? "MODEL_UNAVAILABLE" : "SOURCE_UNAVAILABLE",
      message: `${params.provider} endpoint, model, or target resource was not found (HTTP 404).`,
      retryable: false,
      retryAfterSeconds: null,
    };
  }

  if (status === 429 || combined.includes("rate limit") || combined.includes("too many requests")) {
    const isQuota =
      combined.includes("daily") ||
      combined.includes("quota") ||
      combined.includes("credit") ||
      combined.includes("limit exceeded");
    if (isQuota && params.provider === "serper") {
      return {
        code: "INTRODUCTORY_CREDITS_EXHAUSTED",
        message: "Serper introductory credits or quota exhausted cleanly.",
        retryable: false,
        retryAfterSeconds,
      };
    }
    return {
      code: isQuota ? "DAILY_QUOTA_EXHAUSTED" : "RATE_LIMIT_EXCEEDED",
      message: `${params.provider} rate limit or quota reached (HTTP 429).`,
      retryable: !isQuota,
      retryAfterSeconds: retryAfterSeconds ?? 30,
    };
  }

  if (status !== null && status >= 500) {
    return {
      code: "PROVIDER_UNAVAILABLE",
      message: `${params.provider} returned temporary server error HTTP ${status}.`,
      retryable: true,
      retryAfterSeconds: retryAfterSeconds ?? 10,
    };
  }

  return {
    code: "PROVIDER_UNAVAILABLE",
    message: scrubProviderSecrets(
      params.err instanceof Error
        ? params.err.message
        : params.rawBody?.slice(0, 220) || `${params.provider} request failed.`
    ),
    retryable: false,
    retryAfterSeconds,
  };
}
