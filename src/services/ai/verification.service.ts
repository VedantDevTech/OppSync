import type { SupabaseClient } from "@supabase/supabase-js";
import { computeContentFingerprint } from "@/lib/ai/security";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { runGoogleSearchGroundingCheck } from "@/services/ai/grounding.service";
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

export function classifySourceUrlType(
  url: string | null,
  organization: string | null
): "official" | "partner" | "third_party" | "unknown" {
  if (!url) return "unknown";
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    if (THIRD_PARTY_AGGREGATORS.has(host)) return "third_party";
    if (host.endsWith(".edu") || host.endsWith(".ac.in") || host.endsWith(".gov") || host.endsWith(".org")) {
      return "official";
    }
    if (organization) {
      const orgTokens = organization
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      if (orgTokens.some((tok) => host.includes(tok))) {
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
    )?.date ??
    params.candidate.importantDates[0]?.date ??
    null;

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

      if (grounded.result.verificationStatus === "officially_verified" && !hasCorroboratingUrl) {
        status = "partially_verified";
      } else {
        status = grounded.result.verificationStatus;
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

  // Deterministic check for past deadline -> mark closed only if clearly past
  if (primaryDeadline && registrationStatus === "unknown") {
    const todayIso = nowIso.slice(0, 10);
    if (primaryDeadline < todayIso) {
      registrationStatus = "closed";
    } else if (officialDomainVerified) {
      registrationStatus = "open";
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
