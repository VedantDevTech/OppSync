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

const TRUSTED_ORG_DOMAIN_MAP: Array<{
  orgBrands: string[];
  hosts: string[];
  atsTenants?: string[];
}> = [
  { orgBrands: ["amazon", "aws"], hosts: ["amazon.jobs", "aws.amazon.com"] },
  {
    orgBrands: ["google", "alphabet"],
    hosts: [
      "careers.google.com",
      "cloud.google.com",
      "developers.google.com",
      "buildyourfuture.withgoogle.com",
    ],
  },
  {
    orgBrands: ["microsoft"],
    hosts: ["careers.microsoft.com", "events.microsoft.com", "developer.microsoft.com"],
  },
  { orgBrands: ["apple"], hosts: ["jobs.apple.com", "developer.apple.com"] },
  { orgBrands: ["meta", "facebook"], hosts: ["metacareers.com", "developers.facebook.com"] },
  { orgBrands: ["adobe"], hosts: ["careers.adobe.com"] },
  { orgBrands: ["thales"], hosts: ["careers.thalesgroup.com"] },
  { orgBrands: ["stripe"], hosts: ["stripe.com"], atsTenants: ["stripe"] },
  { orgBrands: ["openai"], hosts: ["openai.com"], atsTenants: ["openai"] },
  { orgBrands: ["anthropic"], hosts: ["anthropic.com"], atsTenants: ["anthropic"] },
  { orgBrands: ["databricks"], hosts: ["databricks.com"], atsTenants: ["databricks"] },
  { orgBrands: ["figma"], hosts: ["figma.com"], atsTenants: ["figma"] },
  { orgBrands: ["vercel"], hosts: ["vercel.com"], atsTenants: ["vercel"] },
  { orgBrands: ["cloudflare"], hosts: ["cloudflare.com"], atsTenants: ["cloudflare"] },
  { orgBrands: ["razorpay"], hosts: ["razorpay.com"], atsTenants: ["razorpay"] },
  { orgBrands: ["postman"], hosts: ["postman.com"], atsTenants: ["postman"] },
  { orgBrands: ["browserstack"], hosts: ["browserstack.com"], atsTenants: ["browserstack"] },
  { orgBrands: ["github"], hosts: ["github.com", "github.careers"] },
  { orgBrands: ["nvidia"], hosts: ["nvidia.com", "nvidia.wd5.myworkdayjobs.com"] },
  { orgBrands: ["atlassian"], hosts: ["atlassian.com"], atsTenants: ["atlassian"] },
  { orgBrands: ["mit"], hosts: ["mit.edu"] },
  { orgBrands: ["stanford"], hosts: ["stanford.edu"] },
  { orgBrands: ["iitb"], hosts: ["iitb.ac.in"] },
];

const ALL_KNOWN_OFFICIAL_HOSTS = new Set(
  TRUSTED_ORG_DOMAIN_MAP.flatMap((entry) => entry.hosts)
);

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

function getApexDomain(urlStr: string): string | null {
  try {
    const host = new URL(urlStr, "https://example.com").hostname.toLowerCase().replace(/^www\./, "");
    const parts = host.split(".").filter(Boolean);
    if (parts.length < 2) return host;
    const lastTwo = parts.slice(-2).join(".");
    if (/^(co|ac|gov|edu|org|net)\.(in|uk|au|jp)$/.test(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join(".");
    }
    return lastTwo;
  } catch {
    return null;
  }
}

export function classifySourceUrlType(
  url: string | null,
  organization: string | null,
  options?: {
    corroboratedDomains?: string[];
    corroboratedAtsTenants?: string[];
  }
): "official" | "partner" | "third_party" | "unknown" {
  if (!url) return "unknown";
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const pathLower = parsed.pathname.toLowerCase();

    if (THIRD_PARTY_AGGREGATORS.has(host)) return "third_party";

    const brandTokens = extractOrgBrandTokens(organization);
    const primaryBrand = brandTokens[0] ?? null;

    // 0. Evidence-backed onboarding of corroborated domains
    const corroboratedDomains = (options?.corroboratedDomains ?? []).map((d) =>
      d.toLowerCase().replace(/^www\./, "")
    );
    if (corroboratedDomains.some((d) => host === d || host.endsWith(`.${d}`))) {
      return "official";
    }
    const corroboratedTenants = new Set(
      (options?.corroboratedAtsTenants ?? []).map((t) => t.toLowerCase())
    );

    const matchingOrgEntries = TRUSTED_ORG_DOMAIN_MAP.filter((entry) =>
      brandTokens.some((b) => entry.orgBrands.includes(b))
    );

    // 1. Trusted ATS tenant check FIRST (explicit org->tenant association or corroborated tenant)
    if (ATS_TENANT_HOSTS.has(host)) {
      const tenant = pathLower.split("/").filter(Boolean)[0] ?? "";
      if (tenant) {
        if (corroboratedTenants.has(tenant)) return "official";
        const isExplicitTenant = matchingOrgEntries.some((entry) =>
          (entry.atsTenants ?? []).some(
            (t) => tenant === t || tenant.startsWith(`${t}-`)
          )
        );
        if (isExplicitTenant) return "official";
      }
      return "partner";
    }
    if (host.endsWith(".myworkdayjobs.com")) {
      const sub = host.split(".")[0] ?? "";
      if (sub) {
        if (corroboratedTenants.has(sub)) return "official";
        const isExplicitWorkday = matchingOrgEntries.some((entry) =>
          entry.hosts.includes(host) ||
          (entry.atsTenants ?? []).some((t) => sub === t || sub.startsWith(`${t}-`))
        );
        if (isExplicitWorkday) return "official";
      }
      return "partner";
    }

    // 2. Explicit organization-domain associations
    if (host === "google.com" && pathLower.startsWith("/about/careers")) {
      if (!primaryBrand || brandTokens.some((b) => b === "google" || b === "alphabet")) {
        return "official";
      }
      return "partner";
    }

    for (const entry of TRUSTED_ORG_DOMAIN_MAP) {
      if (entry.hosts.includes(host)) {
        if (!primaryBrand || brandTokens.some((b) => entry.orgBrands.includes(b))) {
          return "official";
        }
        // Known official host belonging to a different organization (e.g. amazon.jobs for Google)
        return "partner";
      }
    }

    // If organization is not known, only trust explicitly allowlisted official hosts above
    if (!primaryBrand) {
      return ALL_KNOWN_OFFICIAL_HOSTS.has(host) ? "official" : "partner";
    }

    // Unknown/uncorroborated domains must NOT be promoted to official from brand labels or TLDs alone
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

const GENERIC_PATH_SEGMENTS = new Set([
  "apply",
  "register",
  "registration",
  "results",
  "search",
  "login",
  "signin",
  "auth",
  "talent-network",
  "how-to-apply",
  "careers",
  "jobs",
  "job",
  "en",
]);

function extractRequisitionIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url, "https://example.com");
    const qId =
      u.searchParams.get("jobId") ??
      u.searchParams.get("gh_jid") ??
      u.searchParams.get("ashby_jid") ??
      u.searchParams.get("postingId") ??
      u.searchParams.get("id");
    if (qId && /^[a-z0-9_-]{3,}$/i.test(qId)) return qId;
    const pathMatch = u.pathname.match(
      /\/(?:jobs|results|job|postings|positions)\/(?:results\/)?([a-z0-9][a-z0-9_-]{2,})/i
    );
    const rawCandidate = pathMatch?.[1] ?? null;
    if (rawCandidate) {
      const numericPrefix = rawCandidate.match(/^(\d{3,})-[a-z]/i);
      const candidate = numericPrefix?.[1] ?? rawCandidate;
      if (!GENERIC_PATH_SEGMENTS.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
    return null;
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

  // Validate redirect destination domain & requisition ID preservation
  const targetApex = getApexDomain(params.targetUrl);
  const finalApex = getApexDomain(params.finalUrl);
  if (targetApex && finalApex && targetApex !== finalApex) {
    return {
      isVerifiedListing: false,
      isOpen: false,
      registrationStatus: "unknown",
      reason: `Redirected from ${targetApex} to an unrelated external domain (${finalApex}).`,
    };
  }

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
  if (expectedReqId && !finalReqId) {
    const finalLower = params.finalUrl.toLowerCase();
    if (!finalLower.includes(expectedReqId.toLowerCase())) {
      return {
        isVerifiedListing: false,
        isOpen: false,
        registrationStatus: "unknown",
        reason: `Redirect lost expected requisition ID (${expectedReqId}) without listing-specific URL identity.`,
      };
    }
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

  // Strong listing identity tokens (computed early so JobPosting nodes can be bound to this listing)
  const specificTokens = (params.title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !GENERIC_TITLE_STOPWORDS.has(t));

  // Validate structured JobPosting JSON-LD ONLY when it matches this specific listing
  const todayIso = new Date().toISOString().slice(0, 10);
  const nowMs = Date.now();
  let hasCorroboratedDirectApplyJobPosting = false;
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

        // Bind JobPosting node to this specific vacancy before trusting or expiring from it
        const nodeIdObj = node.identifier as Record<string, unknown> | string | undefined;
        const nodeId =
          typeof nodeIdObj === "string"
            ? nodeIdObj
            : typeof nodeIdObj?.value === "string"
            ? nodeIdObj.value
            : null;
        const nodeUrl = typeof node.url === "string" ? node.url : null;
        const nodeReqId = nodeId ?? (nodeUrl ? extractRequisitionIdFromUrl(nodeUrl) : null);
        if (expectedReqId && nodeReqId && expectedReqId.toLowerCase() !== nodeReqId.toLowerCase()) {
          continue; // Belongs to a different requisition
        }

        const nodeTitleLower = String(node.title ?? "").toLowerCase();
        if (specificTokens.length > 0 && nodeTitleLower) {
          const matchedNodeTokens = specificTokens.filter((t) => nodeTitleLower.includes(t)).length;
          const minNeeded = specificTokens.length <= 2 ? specificTokens.length : Math.ceil(specificTokens.length * 0.7);
          if (matchedNodeTokens < minNeeded && !(expectedReqId && nodeReqId && expectedReqId.toLowerCase() === nodeReqId.toLowerCase())) {
            continue; // Unrelated JobPosting on the same page
          }
        } else if (!expectedReqId || !nodeReqId || expectedReqId.toLowerCase() !== nodeReqId.toLowerCase()) {
          continue;
        }

        if (typeof node.validThrough === "string" && node.validThrough.trim()) {
          const vt = node.validThrough.trim();
          const parsedMs = vt.length > 10 ? Date.parse(vt) : NaN;
          if (!Number.isNaN(parsedMs)) {
            if (parsedMs < nowMs) {
              return {
                isVerifiedListing: true,
                isOpen: false,
                registrationStatus: "closed",
                reason: `Structured JobPosting validThrough timestamp (${vt}) has expired.`,
              };
            }
          } else {
            const datePart = vt.slice(0, 10);
            if (/^\d{4}-\d{2}-\d{2}$/.test(datePart) && datePart < todayIso) {
              return {
                isVerifiedListing: true,
                isOpen: false,
                registrationStatus: "closed",
                reason: `Structured JobPosting validThrough date (${datePart}) has expired.`,
              };
            }
          }
        }

        if (node.directApply === true) {
          hasCorroboratedDirectApplyJobPosting = true;
        }
      }
    } catch {
      // Ignore malformed JSON-LD block
    }
  }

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

  // Exclude controls inside disabled fieldsets
  const activeHtml = params.html.replace(
    /<fieldset\b[^>]*\bdisabled\b[^>]*>[\s\S]*?<\/fieldset>/gi,
    ""
  );

  const finalPathNormalized = (() => {
    try {
      return new URL(params.finalUrl, "https://example.com").pathname.replace(/\/+$/, "");
    } catch {
      return "";
    }
  })();

  const isBoundHref = (
    rawHref: string,
    controlAttrs = "",
    controlText = ""
  ): boolean => {
    const href = rawHref.trim();
    if (!href || href === "#" || href.startsWith("#") || /^(?:javascript|mailto|tel|data):/i.test(href)) {
      return false;
    }
    if (/how[-_ ]to[-_ ]apply/i.test(href)) return false;

    let resolved: URL;
    try {
      resolved = new URL(href, params.finalUrl);
    } catch {
      return false;
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return false;
    }

    const hrefApex = getApexDomain(resolved.href);
    if (finalApex && hrefApex && hrefApex !== finalApex) {
      return false; // External unrelated apply domain (including //evil.com/apply)
    }

    const hrefReqId = extractRequisitionIdFromUrl(resolved.href);
    if (expectedReqId && hrefReqId && hrefReqId.toLowerCase() !== expectedReqId.toLowerCase()) {
      return false; // Apply link belongs to a different vacancy
    }

    // Require listing-specific binding when expectedReqId is present
    if (expectedReqId) {
      const expectedLower = expectedReqId.toLowerCase();
      const urlMatchesExpected = resolved.href.toLowerCase().includes(expectedLower);
      const attrMatchesExpected = controlAttrs.toLowerCase().includes(expectedLower);
      const tokenMatchesUrl =
        specificTokens.length > 0 &&
        specificTokens.filter((t) => resolved.pathname.toLowerCase().includes(t)).length >=
          Math.min(2, specificTokens.length);
      const tokenMatchesAttrs =
        specificTokens.length > 0 &&
        specificTokens.filter((t) =>
          `${controlAttrs} ${controlText}`.toLowerCase().includes(t)
        ).length >= Math.min(2, specificTokens.length);

      if (!urlMatchesExpected && !attrMatchesExpected && !tokenMatchesUrl && !tokenMatchesAttrs) {
        return false; // Generic /apply link without listing-specific binding
      }
    } else if (finalPathNormalized && finalPathNormalized !== "/") {
      // Event/hackathon or non-ID listing: preserve flows under the listing path or containing listing tokens
      const resolvedPath = resolved.pathname.replace(/\/+$/, "");
      const underListingPath = resolvedPath.startsWith(finalPathNormalized);
      const sharesListingTokens =
        specificTokens.length > 0 &&
        specificTokens.filter((t) => resolvedPath.toLowerCase().includes(t)).length >=
          Math.min(2, specificTokens.length);
      if (!underListingPath && !sharesListingTokens) {
        return false;
      }
    }

    return true;
  };

  const activeApplyAnchors = [...activeHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].some((m) => {
    const attrs = m[1] ?? "";
    const text = (m[2] ?? "").replace(/<[^>]+>/g, " ").trim().toLowerCase();
    if (isDisabledAttrs(attrs)) return false;
    if (/\bhow to apply\b/i.test(text)) return false;
    const hrefMatch = attrs.match(/href\s*=\s*["']([^"']+)["']/i);
    const href = hrefMatch?.[1] ?? "";
    if (!/(apply|register|registration|signin\?jobid=)/i.test(`${href} ${text}`)) return false;
    return isBoundHref(href, attrs, text);
  });

  // Unbound <button> elements (without formaction/data-href/data-url or active submit form) are NOT valid apply controls
  const activeApplyButtons = [...activeHtml.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)].some(
    (m) => {
      const attrs = m[1] ?? "";
      const text = (m[2] ?? "").replace(/<[^>]+>/g, " ").trim().toLowerCase();
      if (isDisabledAttrs(attrs)) return false;
      if (!/\b(apply|apply\s+now|register\s+now|submit\s+application)\b/i.test(text)) return false;
      const targetAttr = attrs.match(/(?:formaction|data-href|data-url)\s*=\s*["']([^"']+)["']/i)?.[1] ?? "";
      if (targetAttr) return isBoundHref(targetAttr, attrs, text);
      return false;
    }
  );

  const activeApplyForms = [...params.html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)].some((m) => {
    const attrs = m[1] ?? "";
    const rawBody = m[2] ?? "";
    if (isDisabledAttrs(attrs)) return false;
    const actionMatch = attrs.match(/action\s*=\s*["']([^"']+)["']/i);
    const action = actionMatch?.[1] ?? "";
    if (!/(apply|register|submit)/i.test(action)) return false;
    if (!isBoundHref(action, attrs, "")) return false;

    // Ensure the form still has at least one non-disabled submit/button control outside disabled fieldsets
    const strippedBody = rawBody.replace(
      /<fieldset\b[^>]*\bdisabled\b[^>]*>[\s\S]*?<\/fieldset>/gi,
      ""
    );
    const hadDisabledFieldset = /<fieldset\b[^>]*\bdisabled\b/i.test(rawBody);
    const activeControls = [...strippedBody.matchAll(/<(button|input)\b([^>]*)>/gi)].filter((ctrl) => {
      const cAttrs = ctrl[2] ?? "";
      if (isDisabledAttrs(cAttrs)) return false;
      if (ctrl[1]?.toLowerCase() === "input") {
        return /type\s*=\s*["']?(submit|button)["']?/i.test(cAttrs);
      }
      return true;
    });
    if (hadDisabledFieldset && activeControls.length === 0) return false;
    const hasAnyControl = /<(button|input)\b/i.test(rawBody);
    if (hasAnyControl && activeControls.length === 0) return false;

    return true;
  });

  if (activeApplyAnchors || activeApplyButtons || activeApplyForms || hasCorroboratedDirectApplyJobPosting) {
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
  corroboratedDomains?: string[];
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

      // Grounding authorizes ONLY the specific corroborated primary URL/org; a separate primary URL must NOT inherit trust
      const primaryApex = primaryUrl ? getApexDomain(primaryUrl) : null;
      const hasCorroboratingOfficialGroundingUrl = Boolean(
        primaryUrl &&
          primaryApex &&
          classifySourceUrlType(primaryUrl, params.candidate.organization ?? null, {
            corroboratedDomains: params.corroboratedDomains,
          }) === "official" &&
          grounded.groundingUrls.some(
            (u) =>
              getApexDomain(u) === primaryApex &&
              classifySourceUrlType(u, params.candidate.organization ?? null, {
                corroboratedDomains: params.corroboratedDomains,
              }) === "official"
          )
      );
      if (hasCorroboratingOfficialGroundingUrl) {
        officialDomainVerified = true;
      }

      if (status !== "suspicious") {
        status = officialDomainVerified ? "partially_verified" : "unverified";
      }
      registrationStatus = "unknown";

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
    !isSignInOrAuthUrl(primaryUrl) &&
    !isGenericLandingPageCandidate(params.candidate.title, primaryUrl)
  ) {
    try {
      const pageRes = await safeFetchPublicWebPage(primaryUrl, 8_000);
      const finalHostType = classifySourceUrlType(
        pageRes.finalUrl,
        params.candidate.organization ?? null,
        { corroboratedDomains: params.corroboratedDomains }
      );
      if (finalHostType !== "official") {
        status = "unverified";
        registrationStatus = "unknown";
        summary = "Final redirect destination is not an officially verified source for this organization.";
      } else {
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
