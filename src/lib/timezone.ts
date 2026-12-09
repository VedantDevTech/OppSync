/**
 * Resolves the user's browser IANA timezone safely in client environments.
 */
export function getBrowserTimezone(): string | null {
  try {
    if (typeof Intl === "undefined") return null;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim();
    return tz && tz.length > 0 ? tz : null;
  } catch {
    return null;
  }
}

/**
 * Determines whether the onboarding form should auto-populate a browser timezone.
 * - Preserves manually selected / non-default saved timezones.
 * - Preserves any timezone once onboarding has already been completed.
 * - Replaces the database trigger default ('UTC' or empty) with the detected browser timezone.
 */
export function resolveOnboardingTimezone(params: {
  savedTimezone: string | null | undefined;
  onboardingCompleted: boolean | null | undefined;
  browserTimezone: string | null | undefined;
  manuallyEdited?: boolean;
}): string {
  const saved = params.savedTimezone?.trim() || "UTC";
  const detected = params.browserTimezone?.trim();

  if (params.manuallyEdited) {
    return saved;
  }
  if (params.onboardingCompleted) {
    return saved;
  }
  if (saved !== "UTC" && saved.length > 0) {
    return saved;
  }
  if (detected && detected !== "UTC") {
    return detected;
  }
  return saved;
}
