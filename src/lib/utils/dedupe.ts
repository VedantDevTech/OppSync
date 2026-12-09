export function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "fbclid",
  "gclid",
]);

export function normalizeUrlForDedupe(url: string | null | undefined): string | null {
  const safe = sanitizeExternalUrl(url);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const cleanParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      if (!TRACKING_PARAMS.has(k.toLowerCase())) {
        cleanParams.append(k, v);
      }
    }
    cleanParams.sort();
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    const query = cleanParams.toString();
    return `${host}${pathname}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

export function normalizeTextToken(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildDedupeFingerprint(params: {
  title: string;
  organization?: string | null;
  edition?: string | null;
}): string {
  const titleTok = normalizeTextToken(params.title);
  const orgTok = normalizeTextToken(params.organization);
  const edTok = normalizeTextToken(params.edition);
  return [orgTok || "no-org", titleTok, edTok].filter(Boolean).join("::");
}

export function deriveTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, "");
    const lastSegment = parsed.pathname
      .split("/")
      .filter(Boolean)
      .pop();
    if (lastSegment) {
      const cleaned = decodeURIComponent(lastSegment)
        .replace(/[-_]+/g, " ")
        .replace(/\.[a-z0-9]+$/i, "")
        .trim();
      if (cleaned.length >= 3) {
        return `${cleaned.slice(0, 80)} (${host})`;
      }
    }
    return `Saved Opportunity (${host})`;
  } catch {
    return "Saved Opportunity Link";
  }
}
