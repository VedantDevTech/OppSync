import type { SupabaseClient } from "@supabase/supabase-js";
import { computeContentFingerprint } from "@/lib/ai/security";
import { extractReadableTextFromHtml, safeFetchPublicWebPage } from "@/lib/security/ssrf";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { runGoogleSearchGroundingCheck } from "@/services/ai/grounding.service";
import { isGenericLandingPageCandidate } from "@/services/discovery/relevance-filter";
import type {
  ConflictingFieldItem,
  ExtractedOpportunityCandidate,
  VerificationEvidenceItem,
  VerificationResultPayload,
} from "@/types/ai";
import type { RegistrationStatus, VerificationStatus } from "@/types/opportunities";

const THIRD_PARTY_AGGREGATORS = new Set([
  "unstop.com",
  "internshala.com",
  "devfolio.co",
  "devpost.com",
  "linkedin.com",
  "lnkd.in",
  "instagram.com",
  "t.me",
  "youtube.com",
  "youtu.be",
  "reddit.com",
  "medium.com",
  "geeksforgeeks.org",
]);

const SUSPICIOUS_SHORTENERS = new Set([
  "bit.ly",
  "tinyurl.com",
  "t.co",
  "rb.gy",
  "shorturl.at",
]);

const OFFICIAL_CAREER_HOSTS = new Set([
  "amazon.jobs",
  "careers.google.com",
  "careers.microsoft.com",
  "jobs.apple.com",
  "metacareers.com",
  "boards.greenhouse.io",
  "jobs.lever.co",
  "careers.thalesgroup.com",
  "careers.adobe.com",
  "aws.amazon.com",
  "cloud.google.com",
  "developers.google.com",
]);

const ATS_TENANT_HOSTS = new Set([
  "boards.greenhouse.io",
  "jobs.lever.co",
  "jobs.ashbyhq.com",
  "jobs.smartrecruiters.com",
]);

const ORG_LEGAL_SUFFIXES = new Set([
  "inc",
  "llc",
  "ltd",
  "pvt",
  "corp",
  "corporation",
  "limited",
  "india",
  "technologies",
  "technology",
  "labs",
  "group",
  "company",
]);

function extractOrgBrandTokens(organization: string | null): string[] {
  if (!organization) return [];
  return organization
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !ORG_LEGAL_SUFFIXES.has(t));
}

export function classifySourceUrlType(
  url: string | null,
  organization: string | null
): "official" | "partner" | "third_party" | "unknown" {
  if (!url) return "unknown";
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const pathLower = parsed.pathname.toLowerCase();

    if (THIRD_PARTY_AGGREGATORS.has(host)) return "third_party";

    // Reject lookalike hyphenated domains or multi-word combo domains unless explicitly allowlisted
    if (OFFICIAL_CAREER_HOSTS.has(host)) return "official";
    if (host === "google.com" && pathLower.startsWith("/about/careers")) {
      return "official";
    }
    if (host.endsWith(".edu") || host.endsWith(".ac.in") || host.endsWith(".gov") || host.endsWith(".gov.in")) {
      return "official";
    }

    const brandTokens = extractOrgBrandTokens(organization);
    const primaryBrand = brandTokens[0] ?? null;

    // Trusted ATS tenant check: e.g. boards.greenhouse.io/stripe or <org>.myworkdayjobs.com
    if (ATS_TENANT_HOSTS.has(host)) {
      const tenant = pathLower.split("/").filter(Boolean)[0] ?? "";
      if (primaryBrand && tenant && (tenant === primaryBrand || tenant.startsWith(`${primaryBrand}-`))) {
        return "official";
      }
      return "partner";
    }
    if (host.endsWith(".myworkdayjobs.com")) {
      const sub = host.split(".")[0] ?? "";
      if (primaryBrand && sub === primaryBrand) return "official";
      return "partner";
    }

    // Strict exact apex/subdomain match (never substring match on lookalike domains)
    if (primaryBrand) {
      const labels = host.split(".");
      const secondLevel = labels.length >= 2 ? labels[labels.length - 2] : "";
      const isExactApexBrand = secondLevel === primaryBrand && labels.length <= 3;
      const isCareerSubdomainOfBrand =
        labels.length === 3 &&
        (labels[0] === "careers" || labels[0] === "jobs") &&
        labels[1] === primaryBrand;

      if (isExactApexBrand || isCareerSubdomainOfBrand) {
        return "official";
      }
    }

    return "partner";
  } catch {
    return "unknown";
  }
}

export function hasSuspiciousUrlSignals(url: string | null): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (SUSPICIOUS_SHORTENERS.has(host)) return true;
    if (u.protocol === "http:" && !host.endsWith(".edu") && !host.endsWith(".gov")) {
      return false; // not necessarily scam, just non-HTTPS
    }
    return false;
  } catch {
    return true;
  }
}

export function isSignInOrAuthUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return /\/(signin|login|auth)\b|accounts\.google\.com|account\.amazon\.jobs/i.test(url);
}

const GENERIC_TITLE_STOPWORDS = new Set([
  "intern",
  "internship",
  "interns",
  "job",
  "jobs",
  "career",
  "careers",
  "apply",
  "with",
  "for",
  "the",
  "and",
  "summer",
  "winter",
  "spring",
  "fall",
  "2025",
  "2026",
  "2027",
  "2028",
  "english",
]);

function extractRequisitionIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url, "https://example.com");
    const qId = u.searchParams.get("jobId") ?? u.searchParams.get("gh_jid") ?? u.searchParams.get("id");
    if (qId && /^[a-z0-9_-]{3,}$/i.test(qId)) return qId;
    const pathMatch =
      u.pathname.match(/\/(?:jobs|results|job|postings|positions)\/(?:results\/)?(\d{3,}|[A-Z0-9-]{4,})/i);
    return pathMatch?.[1] ?? null;
  } catch {
    return null;
  }
}

export function verifyListingAvailabilityFromHtml(params: {
  title: string;
  targetUrl: string;
  finalUrl: string;
  statusCode: number;
  html: string;
  requisitionId?: string | null;
}): {
  isVerifiedListing: boolean;
  isOpen: boolean;
  registrationStatus: RegistrationStatus;
  reason: string;
} {
  if (params.statusCode >= 400) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: params.statusCode === 404 || params.statusCode === 410 ? "closed" : "unknown",
      reason: `HTTP ${params.statusCode} response from official URL.`,
    };
  }

  if (isSignInOrAuthUrl(params.targetUrl) || isSignInOrAuthUrl(params.finalUrl)) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: "URL is or redirected to an authentication/sign-in page.",
    };
  }

  // Validate requisition ID preservation across redirects
  const expectedReqId =
    params.requisitionId?.trim() || extractRequisitionIdFromUrl(params.targetUrl);
  const finalReqId = extractRequisitionIdFromUrl(params.finalUrl);
  if (expectedReqId && finalReqId && expectedReqId.toLowerCase() !== finalReqId.toLowerCase()) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: `Redirected from requisition ${expectedReqId} to a different requisition (${finalReqId}).`,
    };
  }

  if (
    isGenericLandingPageCandidate(params.title, params.finalUrl) ||
    isGenericLandingPageCandidate(params.title, params.targetUrl)
  ) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: "Redirected to or matched a generic career/event landing page.",
    };
  }

  const extractedPage = extractReadableTextFromHtml(params.html);
  const headingAndTitle = `${extractedPage.title ?? ""} ${params.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, " ") ?? ""}`.toLowerCase();
  const readableLower = `${extractedPage.title ?? ""} ${extractedPage.text}`.toLowerCase();
  const rawLower = params.html.toLowerCase();
  const combinedLower = `${rawLower.slice(0, 16000)} ${readableLower.slice(0, 16000)}`;

  const isSoft404 =
    /\b(page not found|404 not found|we couldn'?t find that page|this page does not exist|error 404|listing not found)\b/i.test(
      combinedLower
    );
  if (isSoft404) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: "Soft 404 or missing-listing message detected on HTTP 200 page.",
    };
  }

  // Validate structured JobPosting JSON-LD expiry BEFORE accepting any structured data
  const todayIso = new Date().toISOString().slice(0, 10);
  let hasValidNonExpiredJobPosting = false;
  const jsonLdMatches = [...params.html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of jsonLdMatches) {
    try {
      const parsed = JSON.parse(m[1] ?? "");
      const nodes: Array<Record<string, unknown>> = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { "@graph"?: unknown[] })?.["@graph"])
        ? ((parsed as { "@graph": Array<Record<string, unknown>> })["@graph"])
        : [parsed as Record<string, unknown>];
      for (const node of nodes) {
        if (String(node?.["@type"] ?? "").toLowerCase() !== "jobposting") continue;
        const validThroughRaw = typeof node.validThrough === "string" ? node.validThrough.slice(0, 10) : null;
        if (validThroughRaw && /^\d{4}-\d{2}-\d{2}$/.test(validThroughRaw) && validThroughRaw < todayIso) {
          return {
            isVerifiedListing: true,
            isOpen: false,
            registrationStatus: "closed",
            reason: `Structured JobPosting validThrough date (${validThroughRaw}) has expired.`,
          };
        }
        hasValidNonExpiredJobPosting = true;
      }
    } catch {
      // Ignore malformed JSON-LD block
    }
  }

  // Strong listing identity check before trusting availability
  const specificTokens = (params.title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !GENERIC_TITLE_STOPWORDS.has(t));

  const matchedInHeading = specificTokens.filter((t) => headingAndTitle.includes(t)).length;
  const matchedInBody = specificTokens.filter((t) => readableLower.includes(t)).length;
  const requiredRatio = specificTokens.length <= 2 ? 1 : 0.7;
  const reqIdMatched = Boolean(
    expectedReqId && combinedLower.includes(expectedReqId.toLowerCase())
  );
  const hasStrongIdentity =
    reqIdMatched ||
    (specificTokens.length > 0 &&
      (matchedInHeading / specificTokens.length >= requiredRatio ||
        matchedInBody / specificTokens.length >= requiredRatio));

  if (!hasStrongIdentity) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: "Page content does not reliably match the specific listing identity.",
    };
  }

  const isClosedPage =
    /\b(no longer available|position has been filled|job is closed|applications?\s+are\s+closed|registrations?\s+are\s+closed|registration\s+closed|no longer accepting applications|this job has expired|event has ended|submissions?\s+closed)\b/i.test(
      combinedLower
    );
  if (isClosedPage) {
    return {
      isVerifiedListing: true,
      isOpen: false,
      registrationStatus: "closed",
      reason: "Official listing page explicitly indicates applications/registrations are closed.",
    };
  }

  // Inspect actual non-disabled application links/buttons/forms bound to this listing
  const isDisabledAttrs = (attrs: string) =>
    /\bdisabled\b|aria-disabled\s*=\s*["']true["']|class\s*=\s*["'][^"']*\bdisabled\b[^"']*["']/i.test(
      attrs
    );

  const activeApplyAnchors = [...params.html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].some((m) => {
    const attrs = m[1] ?? "";
    const text = (m[2] ?? "").replace(/<[^>]+>/g, " ").trim().toLowerCase();
    if (isDisabledAttrs(attrs)) return false;
    const hrefMatch = attrs.match(/href\s*=\s*["']([^"']+)["']/i);
    const href = hrefMatch?.[1] ?? "";
    if (!/(apply|register|registration|signin\?jobid=)/i.test(`${href} ${text}`)) return false;

    const hrefReqId = extractRequisitionIdFromUrl(href);
    if (expectedReqId && hrefReqId && hrefReqId.toLowerCase() !== expectedReqId.toLowerCase()) {
      return false; // Apply link belongs to a different vacancy!
    }
    return true;
  });

  const activeApplyButtons = [...params.html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)].some(
    (m) => {
      const attrs = m[1] ?? "";
      const text = (m[2] ?? "").replace(/<[^>]+>/g, " ").trim().toLowerCase();
      if (isDisabledAttrs(attrs)) return false;
      return /\b(apply|apply\s+now|register\s+now|submit\s+application)\b/i.test(text);
    }
  );

  const activeApplyForms = [...params.html.matchAll(/<form\b([^>]*)>/gi)].some((m) => {
    const attrs = m[1] ?? "";
    const actionMatch = attrs.match(/action\s*=\s*["']([^"']+)["']/i);
    const action = actionMatch?.[1] ?? "";
    if (!/(apply|register|submit)/i.test(action)) return false;
    const formReqId = extractRequisitionIdFromUrl(action);
    if (expectedReqId && formReqId && formReqId.toLowerCase() !== expectedReqId.toLowerCase()) {
      return false;
    }
    return true;
  });

  if (activeApplyAnchors || activeApplyButtons || activeApplyForms || hasValidNonExpiredJobPosting) {
    return {
      isVerifiedListing: true,
      isOpen: true,
      registrationStatus: "open",
      reason: "Official listing identity matched with active, non-disabled application evidence.",
    };
  }

  return {
    isVerifiedListing: true,
    isOpen: false,
    registrationStatus: "unknown",
    reason: "Authentic listing matched, but active application availability could not be positively confirmed.",
  };
}

export async function verifyExtractedOpportunity(params: {
  supabase: SupabaseClient;
  userId: string;
  candidate: ExtractedOpportunityCandidate;
  submittedUrl?: string | null;
  enableGroundingSearch?: boolean;
}): Promise<VerificationResultPayload> {
  const nowIso = new Date().toISOString();
  const safeSubmitted = sanitizeExternalUrl(params.submittedUrl);
  const safeAppUrl = sanitizeExternalUrl(params.candidate.applicationUrl);
  const safeOfficialUrl = sanitizeExternalUrl(params.candidate.officialWebsite);

  const primaryUrl = safeOfficialUrl ?? safeAppUrl ?? safeSubmitted;
  const primaryDeadline =
    params.candidate.importantDates.find(
      (d) =>
        d.kind === "application_deadline" || d.kind === "submission_deadline"
    )?.date ?? null;

  const evidence: VerificationEvidenceItem[] = [];
  const conflicts: ConflictingFieldItem[] = [];
  let status: VerificationStatus = "unverified";
  let registrationStatus: RegistrationStatus = "unknown";
  let officialDomainVerified = false;
  let groundingQueries: string[] = [];
  let groundingUrls: string[] = [];
  let summary =
    "Initial extraction completed from provided source. Official corroboration is pending.";

  if (primaryUrl) {
    const srcType = classifySourceUrlType(
      primaryUrl,
      params.candidate.organization
    );
    if (hasSuspiciousUrlSignals(primaryUrl)) {
      status = "suspicious";
      summary =
        "Flagged for review: URL uses a link shortener or unexpected host pattern.";
    } else if (srcType === "official") {
      officialDomainVerified = true;
      status = "partially_verified";
      summary =
        "Primary source matches organization/institutional domain pattern.";
    }

    evidence.push({
      field: "applicationLink",
      value: safeAppUrl ?? primaryUrl,
      sourceUrl: primaryUrl,
      sourceType: srcType,
      evidenceExcerpt: "Submitted / extracted registration reference link.",
      retrievedAt: nowIso,
      verificationStatus:
        srcType === "official" ? "verified" : "partially_verified",
    });
  }

  if (primaryDeadline) {
    evidence.push({
      field: "applicationDeadline",
      value: primaryDeadline,
      sourceUrl: primaryUrl,
      sourceType: primaryUrl
        ? classifySourceUrlType(primaryUrl, params.candidate.organization)
        : "user_uploaded",
      evidenceExcerpt:
        params.candidate.importantDates[0]?.evidenceExcerpt ??
        `Extracted target date: ${primaryDeadline}`,
      retrievedAt: nowIso,
      verificationStatus: officialDomainVerified ? "verified" : "partially_verified",
    });
  }

  if (params.enableGroundingSearch !== false && params.candidate.title) {
    try {
      const grounded = await runGoogleSearchGroundingCheck({
        supabase: params.supabase,
        userId: params.userId,
        title: params.candidate.title,
        organization: params.candidate.organization,
        submittedUrl: safeSubmitted,
        extractedAppUrl: safeAppUrl,
        extractedDeadline: primaryDeadline,
      });

      groundingQueries = grounded.groundingQueries;
      groundingUrls = grounded.groundingUrls;
      summary = grounded.result.summary;
      registrationStatus = grounded.result.registrationStatus;
      officialDomainVerified =
        officialDomainVerified || grounded.result.officialDomainVerified;

      // Enforce honesty: never mark officially_verified without at least 1 real URL citation
      const hasCorroboratingUrl =
        grounded.groundingUrls.length > 0 ||
        grounded.result.evidence.some((e) => Boolean(sanitizeExternalUrl(e.sourceUrl)));

      if (grounded.result.verificationStatus === "officially_verified" && (!hasCorroboratingUrl || isSignInOrAuthUrl(primaryUrl))) {
        status = "partially_verified";
      } else {
        status = grounded.result.verificationStatus;
      }
      if (registrationStatus === "open" && status !== "officially_verified") {
        registrationStatus = "unknown";
      }

      for (const ev of grounded.result.evidence) {
        const cleanUrl = sanitizeExternalUrl(ev.sourceUrl);
        evidence.push({
          field: ev.field,
          value: ev.value,
          sourceUrl: cleanUrl,
          sourceType: ev.sourceType,
          evidenceExcerpt: ev.evidenceExcerpt,
          retrievedAt: nowIso,
          verificationStatus: cleanUrl ? ev.verificationStatus : "unconfirmed",
        });
      }

      for (const conf of grounded.result.conflicts) {
        conflicts.push(conf);
      }
    } catch {
      // Graceful fallback when search grounding or API key is unavailable
      if (status !== "suspicious") {
        status = officialDomainVerified ? "partially_verified" : "unverified";
      }
    }
  }

  // Deterministic official job-detail page verification requiring positive listing-specific evidence
  if (
    primaryUrl &&
    officialDomainVerified &&
    status !== "suspicious" &&
    status !== "officially_verified" &&
    !isSignInOrAuthUrl(primaryUrl) &&
    !isGenericLandingPageCandidate(params.candidate.title, primaryUrl)
  ) {
    try {
      const pageRes = await safeFetchPublicWebPage(primaryUrl, 8_000);
      const reqIdTag = params.candidate.tags?.find((t) => t.startsWith("req:"))?.slice(4) ?? null;
      const check = verifyListingAvailabilityFromHtml({
        title: params.candidate.title ?? "",
        targetUrl: primaryUrl,
        finalUrl: pageRes.finalUrl,
        statusCode: pageRes.statusCode,
        html: pageRes.bodyText,
        requisitionId: reqIdTag,
      });

      summary = check.reason;
      if (check.registrationStatus === "closed") {
        status = check.isVerifiedListing ? "officially_verified" : "partially_verified";
        registrationStatus = "closed";
      } else if (check.isVerifiedListing && check.isOpen) {
        status = "officially_verified";
        if (!primaryDeadline || primaryDeadline >= nowIso.slice(0, 10)) {
          registrationStatus = "open";
        }
        evidence.push({
          field: "officialJobPage",
          value: pageRes.finalUrl,
          sourceUrl: pageRes.finalUrl,
          sourceType: "official",
          evidenceExcerpt: check.reason,
          retrievedAt: nowIso,
          verificationStatus: "verified",
        });
      } else if (check.isVerifiedListing) {
        status = "officially_verified";
        registrationStatus = "unknown";
      } else {
        status = "unverified";
        registrationStatus = "unknown";
      }
    } catch {
      // Preserve partially_verified if official page could not be fetched directly
    }
  }

  // Deterministic check for past deadline ONLY -> never infer open from future deadline + domain alone
  if (primaryDeadline && registrationStatus === "unknown") {
    const todayIso = nowIso.slice(0, 10);
    if (primaryDeadline < todayIso) {
      registrationStatus = "closed";
    }
  }

  return {
    status,
    registrationStatus,
    officialDomainVerified,
    evidence,
    conflicts,
    groundingQueries,
    groundingUrls,
    summary,
    lastVerifiedAt: nowIso,
  };
}

export async function recordSnapshotAndDetectChanges(params: {
  supabase: SupabaseClient;
  userId: string;
  opportunityId: string;
  sourceUrl: string;
  candidate: ExtractedOpportunityCandidate;
  verification: VerificationResultPayload;
}): Promise<
  Array<{ field: string; previousValue: string | null; newValue: string | null }>
> {
  const newDeadline =
    params.candidate.importantDates.find(
      (d) =>
        d.kind === "application_deadline" || d.kind === "submission_deadline"
    )?.date ?? null;

  const fingerprint = computeContentFingerprint(
    JSON.stringify({
      deadline: newDeadline,
      registrationStatus: params.verification.registrationStatus,
      location: params.candidate.location,
      appUrl: params.candidate.applicationUrl,
      eligibility: params.candidate.eligibility.education,
    })
  );

  const { data: prevSnapshot } = await supabasePreviousSnapshot(
    params.supabase,
    params.userId,
    params.opportunityId
  );

  const { data: insertedSnap } = await params.supabase
    .from("ai_source_snapshots")
    .insert({
      user_id: params.userId,
      opportunity_id: params.opportunityId,
      source_url: params.sourceUrl,
      content_fingerprint: fingerprint,
      deadline_date: newDeadline,
      registration_status: params.verification.registrationStatus,
      eligibility_summary: params.candidate.detailedBrief.eligibilitySummary,
      extracted_snapshot: params.candidate,
    })
    .select("id")
    .single();

  if (!prevSnapshot) return [];

  const changes: Array<{
    type:
      | "deadline_changed"
      | "registration_changed"
      | "location_changed"
      | "link_changed";
    field: string;
    previousValue: string | null;
    newValue: string | null;
  }> = [];

  if ((prevSnapshot.deadline_date ?? null) !== newDeadline) {
    changes.push({
      type: "deadline_changed",
      field: "deadline_date",
      previousValue: prevSnapshot.deadline_date ?? null,
      newValue: newDeadline,
    });
  }
  if (
    (prevSnapshot.registration_status ?? null) !==
    params.verification.registrationStatus
  ) {
    changes.push({
      type: "registration_changed",
      field: "registration_status",
      previousValue: prevSnapshot.registration_status ?? null,
      newValue: params.verification.registrationStatus,
    });
  }

  for (const ch of changes) {
    await params.supabase.from("ai_source_changes").insert({
      user_id: params.userId,
      opportunity_id: params.opportunityId,
      previous_snapshot_id: prevSnapshot.id,
      new_snapshot_id: insertedSnap?.id ?? null,
      change_type: ch.type,
      field_name: ch.field,
      previous_value: ch.previousValue,
      new_value: ch.newValue,
    });
  }

  return changes.map((c) => ({
    field: c.field,
    previousValue: c.previousValue,
    newValue: c.newValue,
  }));
}

async function supabasePreviousSnapshot(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<{
  data: {
    id: string;
    deadline_date: string | null;
    registration_status: string | null;
  } | null;
}> {
  const { data } = await supabase
    .from("ai_source_snapshots")
    .select("id, deadline_date, registration_status")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId)
    .order("retrieved_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return {
    data: (data as {
      id: string;
      deadline_date: string | null;
      registration_status: string | null;
    } | null) ?? null,
  };
}
