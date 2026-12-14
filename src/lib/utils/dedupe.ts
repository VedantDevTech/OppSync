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

/**
 * Canonicalize opportunity URLs across locale variants (e.g. amazon.jobs/pt/jobs/10541345/... vs /en/jobs/10541345/...)
 * without collapsing distinct requisition IDs.
 */
export function canonicalizeOpportunityUrl(url: string | null | undefined): string | null {
  const norm = normalizeUrlForDedupe(url);
  if (!norm) return null;
  try {
    const parsed = new URL(`https://${norm}`);
    const host = parsed.hostname.toLowerCase();
    let path = parsed.pathname;

    // Amazon Jobs locale normalization: /{locale}/jobs/{reqId}/{slug} -> /jobs/{reqId}
    if (host === "amazon.jobs") {
      const m = path.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?jobs\/(\d+)(?:\/|$)/i);
      if (m?.[1]) {
        path = `/jobs/${m[1]}`;
      }
    } else if (host.endsWith(".myworkdayjobs.com")) {
      // Workday locale prefix normalization: /en-US/Site/job/... -> /Site/job/...
      path = path.replace(/^\/[a-z]{2}-[a-z]{2}\//i, "/");
    }

    const q = parsed.searchParams.toString();
    return `${host}${path}${q ? `?${q}` : ""}`;
  } catch {
    return norm;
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
