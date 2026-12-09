import type { SupabaseClient } from "@supabase/supabase-js";
import { isQuotaExhaustionCode, toSafeAiError } from "@/lib/ai/errors";
import { executeRoutedPageExtraction, executeRoutedSearch } from "@/lib/intelligence/routing/router.service";
import { runCareerSourceScan } from "@/services/discovery/source-manager.service";
import { scanYouTubeChannelById } from "@/services/social/social-discovery.service";
import { triggerOrSyncCrawlJob } from "@/services/intelligence/control-center.service";
import type { DiscoveryDomainType } from "@/types/internships";

export interface DiscoveryJobRecord {
  id: string;
  user_id: string;
  domain_type: DiscoveryDomainType;
  source_id: string | null;
  agent_id: string | null;
  job_type:
    | "source_analysis"
    | "source_test_scan"
    | "source_scan"
    | "autonomous_discovery"
    | "agent_run"
    | "source_repair"
    | "daily_report"
    | "hackathon_source_analysis"
    | "hackathon_source_test_scan"
    | "hackathon_source_scan"
    | "autonomous_hackathon_discovery"
    | "flagship_monitor"
    | "edition_verification"
    | "hackathon_change_detection"
    | "hackathon_agent_run"
    | "hackathon_daily_report"
    | "event_source_analysis"
    | "event_source_test_scan"
    | "event_source_scan"
    | "autonomous_event_discovery"
    | "event_series_monitor"
    | "event_edition_verification"
    | "community_event_monitor"
    | "event_change_detection"
    | "event_agent_run"
    | "event_daily_report"
    | "social_source_analysis"
    | "social_source_test_scan"
    | "social_source_scan"
    | "youtube_channel_monitor"
    | "youtube_video_analysis"
    | "autonomous_social_discovery"
    | "social_agent_run"
    | "social_daily_report";
  status:
    | "queued"
    | "processing"
    | "completed"
    | "partially_completed"
    | "paused"
    | "failed"
    | "cancelled";
  current_stage: string;
  attempts: number;
  max_attempts: number;
  scheduled_for: string;
  results_count: number;
  error_detail: string | null;
}

export async function enqueueDiscoveryJob(
  supabase: SupabaseClient,
  userId: string,
  params: {
    domainType?: DiscoveryDomainType;
    sourceId?: string | null;
    agentId?: string | null;
    jobType: DiscoveryJobRecord["job_type"];
    scheduledFor?: string;
    idempotencyKey?: string;
  }
): Promise<DiscoveryJobRecord> {
  const { data, error } = await supabase
    .from("discovery_jobs")
    .upsert(
      {
        user_id: userId,
        domain_type: params.domainType ?? "internship",
        source_id: params.sourceId ?? null,
        agent_id: params.agentId ?? null,
        job_type: params.jobType,
        status: "queued",
        current_stage: "queued",
        scheduled_for: params.scheduledFor ?? new Date().toISOString(),
        idempotency_key:
          params.idempotencyKey ??
          `${params.jobType}:${params.sourceId ?? params.agentId ?? "global"}:${new Date().toISOString().slice(0, 13)}`,
      },
      { onConflict: "user_id,idempotency_key" }
    )
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to enqueue discovery job.");
  }
  return data as DiscoveryJobRecord;
}

/**
 * Docker-compatible background job processor (`FOR UPDATE SKIP LOCKED` via
 * `claim_due_discovery_jobs`). Ready to execute in an independent worker
 * container in Phase 12.5/13 with graceful SIGTERM shutdown handling.
 */
export async function processClaimedDiscoveryJobs(
  supabase: SupabaseClient,
  limit = 5
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const { data: claimed, error } = await supabase.rpc(
    "claim_due_discovery_jobs",
    {
      p_limit: limit,
      p_lease_seconds: 180,
    }
  );

  if (error || !claimed) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  for (const job of claimed as DiscoveryJobRecord[]) {
    try {
      let resultsCount = 0;
      if (
        (job.job_type === "source_scan" ||
          job.job_type === "hackathon_source_scan" ||
          job.job_type === "hackathon_source_test_scan" ||
          job.job_type === "event_source_scan" ||
          job.job_type === "event_source_test_scan" ||
          job.job_type === "social_source_scan" ||
          job.job_type === "social_source_test_scan") &&
        job.source_id
      ) {
        const res = await runCareerSourceScan(
          supabase,
          job.user_id,
          job.source_id,
          {
            isTestScan:
              job.job_type === "hackathon_source_test_scan" ||
              job.job_type === "event_source_test_scan" ||
              job.job_type === "social_source_test_scan",
          }
        );
        resultsCount = res.candidatesFound;
      } else if (job.job_type === "youtube_channel_monitor" && job.source_id) {
        const ytRes = await scanYouTubeChannelById(supabase, job.user_id, job.source_id);
        resultsCount = ytRes.opportunitiesFound;
      }

      await supabase
        .from("discovery_jobs")
        .update({
          status: "completed",
          current_stage: "completed",
          results_count: resultsCount,
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      succeeded += 1;
    } catch (err) {
      const safeErr = toSafeAiError(err);
      const isQuotaPause = isQuotaExhaustionCode(safeErr.code);
      await supabase
        .from("discovery_jobs")
        .update({
          status: isQuotaPause ? "paused" : "failed",
          current_stage: isQuotaPause ? "paused_quota_limit" : "failed",
          error_detail: safeErr.message,
          completed_at: new Date().toISOString(),
        })
        .eq("id", job.id);
      failed += 1;
    }
  }

  return {
    processed: (claimed as DiscoveryJobRecord[]).length,
    succeeded,
    failed,
  };
}

export async function processClaimedIntelligenceJobs(
  supabase: SupabaseClient,
  limit = 5
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const { data: claimed, error } = await supabase.rpc(
    "claim_due_intelligence_jobs",
    { p_limit: limit, p_lease_seconds: 180 }
  );

  if (error || !claimed) {
    return { processed: 0, succeeded: 0, failed: 0 };
  }

  let succeeded = 0;
  let failed = 0;

  for (const job of claimed as Array<{
    id: string;
    user_id: string;
    job_type: string;
    source_id: string | null;
    attempts: number;
    max_attempts: number;
    input_payload: Record<string, unknown>;
  }>) {
    try {
      const payload = job.input_payload ?? {};
      if (job.job_type === "web_search" || job.job_type === "semantic_discovery" || job.job_type === "targeted_discovery") {
        await executeRoutedSearch({
          supabase,
          userId: job.user_id,
          query: String(payload.query ?? "software engineering internship official"),
          intent:
            job.job_type === "semantic_discovery"
              ? "semantic"
              : job.job_type === "targeted_discovery"
              ? "targeted"
              : "general",
          module: (payload.module as "internship" | "hackathon" | "event" | "manual") ?? "manual",
        });
      } else if (job.job_type === "website_extraction" && payload.url) {
        await executeRoutedPageExtraction({
          supabase,
          userId: job.user_id,
          url: String(payload.url),
          moduleName: String(payload.module ?? "general"),
        });
      } else if (job.job_type === "source_scan" && job.source_id) {
        await runCareerSourceScan(supabase, job.user_id, job.source_id, { isTestScan: false });
      } else if (job.job_type === "crawler_sync" && payload.crawlJobId) {
        await triggerOrSyncCrawlJob({
          supabase,
          userId: job.user_id,
          action: "sync",
          crawlJobId: String(payload.crawlJobId),
        });
      }

      await supabase
        .from("intelligence_jobs")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", job.id);
      succeeded += 1;
    } catch (err) {
      const safeErr = toSafeAiError(err);
      const isQuota = isQuotaExhaustionCode(safeErr.code);
      const retryable = !isQuota && job.attempts < job.max_attempts;
      const backoffSec = 60 * 2 ** Math.min(4, job.attempts);
      await supabase
        .from("intelligence_jobs")
        .update({
          status: isQuota ? "paused" : retryable ? "queued" : "dead_letter",
          error_classification: safeErr.code,
          error_detail: safeErr.message,
          next_retry_at: retryable ? new Date(Date.now() + backoffSec * 1000).toISOString() : null,
          scheduled_for: retryable ? new Date(Date.now() + backoffSec * 1000).toISOString() : undefined,
          lease_expires_at: null,
        })
        .eq("id", job.id);
      failed += 1;
    }
  }

  return {
    processed: (claimed as unknown[]).length,
    succeeded,
    failed,
  };
}
