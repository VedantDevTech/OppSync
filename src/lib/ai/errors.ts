export type AiErrorCode =
  | "AI_DISABLED"
  | "AI_UNCONFIGURED"
  | "AI_MODEL_UNAVAILABLE"
  | "SEARCH_GROUNDING_UNAVAILABLE"
  | "RPM_EXHAUSTED"
  | "TPM_EXHAUSTED"
  | "DAILY_MODEL_QUOTA_EXHAUSTED"
  | "INTERNAL_BUDGET_EXHAUSTED"
  | "AI_QUOTA_EXHAUSTED"
  | "AI_RATE_LIMITED"
  | "AI_UNSUPPORTED_CAPABILITY"
  | "AI_TEMPORARY_UNAVAILABLE"
  | "AI_TIMEOUT"
  | "AI_INVALID_OUTPUT"
  | "AI_PROVIDER_ERROR"
  | "SSRF_BLOCKED"
  | "URL_INACCESSIBLE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE";

export class AiError extends Error {
  code: AiErrorCode;
  status: number;
  retryable: boolean;

  constructor(
    code: AiErrorCode,
    message: string,
    status = 500,
    retryable = false
  ) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export function isQuotaExhaustionCode(code: string | null | undefined): boolean {
  return (
    code === "DAILY_MODEL_QUOTA_EXHAUSTED" ||
    code === "INTERNAL_BUDGET_EXHAUSTED" ||
    code === "SEARCH_GROUNDING_UNAVAILABLE" ||
    code === "AI_QUOTA_EXCEEDED"
  );
}

/**
 * Converts unknown runtime/provider errors into specific, user-safe errors
 * without leaking API keys, headers, or internal stack traces.
 */
export function toSafeAiError(
  err: unknown,
  context?: { modelId?: string; usedGrounding?: boolean; usedUrlContext?: boolean }
): AiError {
  if (err instanceof AiError) return err;

  const rawMsg = err instanceof Error ? err.message : "Unknown AI provider error";
  const lower = rawMsg.toLowerCase();
  const modelLabel = context?.modelId ?? "selected Gemini model";

  if (
    lower.includes("api key") ||
    lower.includes("permission denied") ||
    lower.includes("unauthenticated") ||
    lower.includes("401")
  ) {
    return new AiError(
      "AI_UNCONFIGURED",
      "Gemini API key is invalid, missing, or revoked. Verify GEMINI_API_KEY in server configuration.",
      503,
      false
    );
  }

  if (
    lower.includes("404") ||
    lower.includes("not_found") ||
    lower.includes("no longer available")
  ) {
    if (context?.usedGrounding) {
      return new AiError(
        "SEARCH_GROUNDING_UNAVAILABLE",
        `Search grounding model (${modelLabel}) is unavailable on this tier. Falling back to permitted official source retrieval.`,
        404,
        false
      );
    }
    return new AiError(
      "AI_MODEL_UNAVAILABLE",
      `Model ${modelLabel} is unavailable on the current API tier.`,
      404,
      false
    );
  }

  if (lower.includes("map") && lower.includes("grounding")) {
    return new AiError(
      "AI_UNSUPPORTED_CAPABILITY",
      "Google Maps grounding is unavailable on the free tier.",
      400,
      false
    );
  }

  if (
    lower.includes("not supported") ||
    lower.includes("unsupported") ||
    (lower.includes("tool") && lower.includes("invalid_argument"))
  ) {
    return new AiError(
      "AI_UNSUPPORTED_CAPABILITY",
      `The requested capability is not supported by ${modelLabel}.`,
      400,
      false
    );
  }

  if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted")) {
    if (context?.usedGrounding) {
      return new AiError(
        "SEARCH_GROUNDING_UNAVAILABLE",
        `Search grounding quota or daily model limit reached for ${modelLabel}. Permitted official source monitoring remains active.`,
        429,
        false
      );
    }
    if (lower.includes("per day") || lower.includes("rpd") || lower.includes("daily")) {
      return new AiError(
        "DAILY_MODEL_QUOTA_EXHAUSTED",
        `Daily request quota exhausted for ${modelLabel}. Dependent jobs are paused until quota resets.`,
        429,
        false
      );
    }
    if (lower.includes("token") || lower.includes("tpm")) {
      return new AiError(
        "TPM_EXHAUSTED",
        `Tokens-per-minute (TPM) quota reached for ${modelLabel}. Wait briefly before retrying.`,
        429,
        true
      );
    }
    if (lower.includes("minute") || lower.includes("rpm")) {
      return new AiError(
        "RPM_EXHAUSTED",
        `Requests-per-minute (RPM) limit reached for ${modelLabel}. Routing or backing off automatically.`,
        429,
        true
      );
    }
    return new AiError(
      "DAILY_MODEL_QUOTA_EXHAUSTED",
      `Provider quota exhausted for ${modelLabel}. Check AI Settings diagnostics or retry after reset.`,
      429,
      true
    );
  }

  if (
    lower.includes("503") ||
    lower.includes("high demand") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded")
  ) {
    return new AiError(
      "AI_TEMPORARY_UNAVAILABLE",
      `Gemini model ${modelLabel} is temporarily overloaded (503). Automatic fallback/retry is active.`,
      503,
      true
    );
  }

  if (lower.includes("timeout") || lower.includes("abort")) {
    return new AiError(
      "AI_TIMEOUT",
      "AI analysis timed out before finishing. You can retry or review saved manual details.",
      504,
      true
    );
  }

  return new AiError(
    "AI_PROVIDER_ERROR",
    "Gemini AI encountered a temporary provider error. Manual opportunity entry remains available.",
    502,
    true
  );
}
