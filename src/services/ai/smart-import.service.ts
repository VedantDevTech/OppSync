import type { SupabaseClient } from "@supabase/supabase-js";
import { getCachedAiPayload, setCachedAiPayload } from "@/lib/ai/cache";
import { toSafeAiError } from "@/lib/ai/errors";
import { computeContentFingerprint } from "@/lib/ai/security";
import { getOrCreateAiUserPreferences } from "@/lib/ai/usage-tracker";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { analyzeDocumentOrImageWithGemini } from "@/services/ai/document-analysis.service";
import {
  extractOpportunitiesFromTextOrUrl,
  mapExtractedCategoryToSlug,
} from "@/services/ai/extraction.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
  findDuplicateCandidatesForImport,
  recommendOpportunityPriority,
} from "@/services/ai/personalization.service";
import { buildScheduleSuggestions } from "@/services/ai/scheduling.service";
import { analyzeOpportunityUrlSource } from "@/services/ai/url-analysis.service";
import {
  recordSnapshotAndDetectChanges,
  verifyExtractedOpportunity,
} from "@/services/ai/verification.service";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import { ensureUserCategories, listTags } from "@/services/category-tag.service";
import {
  createOpportunity,
  getOpportunityDetailBundle,
} from "@/services/opportunity.service";
import {
  createReminder,
  getOrCreateExtendedNotificationPrefs,
} from "@/services/reminder.service";
import { createTask } from "@/services/task.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type {
  AiImportItemRecord,
  AiImportJobRecord,
  ExtractedOpportunityCandidate,
  SmartImportInputType,
  SmartImportStage,
  UrlRetrievalStatus,
} from "@/types/ai";
import type { ApplicationStatus, OpportunityPriority } from "@/types/opportunities";

async function setJobStage(
  supabase: SupabaseClient,
  jobId: string,
  userId: string,
  stage: SmartImportStage,
  extra: Record<string, unknown> = {}
) {
  await supabase
    .from("ai_import_jobs")
    .update({ current_stage: stage, ...extra })
    .eq("id", jobId)
    .eq("user_id", userId);
}

export async function createAndProcessSmartImport(
  supabase: SupabaseClient,
  userId: string,
  input: {
    inputType: SmartImportInputType;
    url?: string;
    urls?: string[];
    text?: string;
    fileName?: string;
    mimeType?: string;
    fileBase64?: string;
  }
): Promise<AiImportJobRecord> {
  const prefs = await getOrCreateAiUserPreferences(supabase, userId);

  if (input.inputType === "batch_url" && input.urls && input.urls.length > 0) {
    const sliced = input.urls.slice(0, prefs.batch_size_limit);
    const parentFingerprint = computeContentFingerprint(sliced.join("|"));
    const { data: batchJob, error: batchErr } = await supabase
      .from("ai_import_jobs")
      .insert({
        user_id: userId,
        input_type: "batch_url",
        source_url: sliced[0] ?? null,
        raw_text_excerpt: `Batch of ${sliced.length} URLs`,
        content_fingerprint: parentFingerprint,
        status: "processing",
        current_stage: "validating_source",
        started_at: new Date().toISOString(),
        raw_payload: { urls: sliced },
      })
      .select("*")
      .single();

    if (batchErr || !batchJob) {
      throw new Error(batchErr?.message ?? "Failed to create batch import job.");
    }

    const collectedItems: AiImportItemRecord[] = [];
    let failedCount = 0;

    for (let idx = 0; idx < sliced.length; idx++) {
      const targetUrl = sliced[idx]!;
      try {
        const subResult = await executePipelineIntoJob({
          supabase,
          userId,
          jobId: batchJob.id as string,
          inputType: "url",
          url: targetUrl,
          itemIndexOffset: collectedItems.length,
        });
        collectedItems.push(...subResult.items);
      } catch {
        failedCount += 1;
      }
    }

    const finalStatus =
      collectedItems.length === 0
        ? "failed"
        : failedCount > 0
        ? "partially_completed"
        : "awaiting_review";

    await setJobStage(
      supabase,
      batchJob.id as string,
      userId,
      collectedItems.length > 0 ? "ready_for_review" : "failed",
      {
        status: finalStatus,
        completed_at: new Date().toISOString(),
        error_message:
          failedCount > 0
            ? `${failedCount} URL(s) in batch could not be extracted cleanly.`
            : null,
      }
    );

    const refreshed = await getSmartImportJob(supabase, userId, batchJob.id as string);
    return refreshed!;
  }

  const fingerprintBase =
    input.url ?? input.text?.slice(0, 2000) ?? `${input.fileName ?? "file"}:${input.fileBase64?.slice(0, 256) ?? ""}`;
  const fingerprint = computeContentFingerprint(fingerprintBase);

  const { data: jobRow, error } = await supabase
    .from("ai_import_jobs")
    .insert({
      user_id: userId,
      input_type: input.inputType,
      source_url: input.url ?? null,
      raw_text_excerpt: input.text?.slice(0, 500) ?? null,
      attachment_name: input.fileName ?? null,
      attachment_mime: input.mimeType ?? null,
      content_fingerprint: fingerprint,
      status: "processing",
      current_stage: "validating_source",
      started_at: new Date().toISOString(),
      raw_payload: {
        url: input.url ?? null,
        text: input.text ?? null,
        fileName: input.fileName ?? null,
        mimeType: input.mimeType ?? null,
      },
    })
    .select("*")
    .single();

  if (error || !jobRow) {
    throw new Error(error?.message ?? "Failed to start Smart Import job.");
  }

  const jobId = jobRow.id as string;

  try {
    await executePipelineIntoJob({
      supabase,
      userId,
      jobId,
      inputType: input.inputType,
      url: input.url,
      text: input.text,
      fileName: input.fileName,
      mimeType: input.mimeType,
      fileBase64: input.fileBase64,
      itemIndexOffset: 0,
    });
  } catch (err) {
    const safeErr = toSafeAiError(err);
    await supabase.from("ai_error_logs").insert({
      user_id: userId,
      job_id: jobId,
      feature: `smart_import_${input.inputType}`,
      error_code: safeErr.code,
      safe_message: safeErr.message,
    });
    await setJobStage(supabase, jobId, userId, "failed", {
      status: "failed",
      error_code: safeErr.code,
      error_message: safeErr.message,
      completed_at: new Date().toISOString(),
    });
  }

  return (await getSmartImportJob(supabase, userId, jobId))!;
}

async function executePipelineIntoJob(params: {
  supabase: SupabaseClient;
  userId: string;
  jobId: string;
  inputType: SmartImportInputType;
  url?: string;
  text?: string;
  fileName?: string;
  mimeType?: string;
  fileBase64?: string;
  itemIndexOffset: number;
}): Promise<{ items: AiImportItemRecord[] }> {
  const { supabase, userId, jobId } = params;

  const [categories, profileRes, careerRes, notifPrefs] = await Promise.all([
    ensureUserCategories(supabase, userId),
    supabase
      .from("user_profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("career_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    getOrCreateExtendedNotificationPrefs(supabase, userId),
  ]);

  const categoryNames = categories.map((c) => c.name);
  const profile = (profileRes.data as UserProfile | null) ?? null;
  const career = (careerRes.data as CareerProfile | null) ?? null;
  const userTz = profile?.timezone ?? "UTC";

  let normalizedUrl: string | null = null;
  let retrievalStatus: UrlRetrievalStatus = "not_applicable";
  let sourceContent = params.text ?? "";
  let modelUsed = "gemini-3.8-flash";
  let extractedCandidates: ExtractedOpportunityCandidate[] = [];

  // Check if job was cancelled before heavy stages
  const { data: currentJob } = await supabase
    .from("ai_import_jobs")
    .select("status")
    .eq("id", jobId)
    .single();
  if (currentJob?.status === "cancelled") {
    return { items: [] };
  }

  // STAGE 1 & 2: URL Validation & Source Analysis
  if (params.inputType === "url" && params.url) {
    await setJobStage(supabase, jobId, userId, "validating_source");
    const urlOut = await analyzeOpportunityUrlSource(supabase, params.url);
    normalizedUrl = urlOut.normalizedUrl;
    retrievalStatus = urlOut.retrievalStatus;

    await setJobStage(supabase, jobId, userId, "analyzing_content", {
      normalized_source_url: urlOut.normalizedUrl,
      source_domain: urlOut.domain,
      url_retrieval_status: urlOut.retrievalStatus,
    });

    if (
      urlOut.retrievalStatus === "inaccessible" &&
      !urlOut.readableText
    ) {
      throw new Error(
        urlOut.warning ??
          "Could not retrieve source URL content. Try pasting text or uploading a poster/PDF."
      );
    }

    sourceContent = urlOut.readableText || `Public URL to analyze: ${normalizedUrl}`;
  } else {
    await setJobStage(supabase, jobId, userId, "analyzing_content");
  }

  // STAGE 3 & 4: Structured Extraction (with cache check for identical URL/text)
  await setJobStage(supabase, jobId, userId, "extracting_details");

  if (params.inputType === "image" || params.inputType === "pdf") {
    const mmRes = await analyzeDocumentOrImageWithGemini({
      supabase,
      userId,
      inputType: params.inputType,
      fileName: params.fileName ?? "upload",
      mimeType: params.mimeType ?? "",
      fileBase64: params.fileBase64 ?? "",
      availableCategories: categoryNames,
    });
    modelUsed = mmRes.modelId;
    extractedCandidates = mmRes.extracted.opportunities;
  } else {
    const cacheKey = `${params.inputType}:${normalizedUrl ?? sourceContent.slice(0, 1500)}`;
    const cached = await getCachedAiPayload<{
      opportunities: ExtractedOpportunityCandidate[];
      modelId: string;
    }>(supabase, userId, cacheKey);

    if (cached && cached.opportunities.length > 0) {
      extractedCandidates = cached.opportunities;
      modelUsed = `${cached.modelId} (cached)`;
    } else {
      const extRes = await extractOpportunitiesFromTextOrUrl({
        supabase,
        userId,
        sourceLabel: normalizedUrl ?? "pasted_text",
        content: sourceContent,
        sourceUrl: normalizedUrl,
        availableCategories: categoryNames,
        allowUrlContextTool: retrievalStatus === "url_context_only",
      });
      extractedCandidates = extRes.opportunities;
      modelUsed = extRes.modelId;
      await setCachedAiPayload(
        supabase,
        userId,
        cacheKey,
        "smart_import_extraction",
        extRes.modelId,
        { opportunities: extractedCandidates, modelId: extRes.modelId },
        30
      );
    }
  }

  // STAGES 5, 6, 7, 8 per extracted opportunity candidate
  await setJobStage(supabase, jobId, userId, "checking_official_info", {
    model_used: modelUsed,
  });

  const createdItems: AiImportItemRecord[] = [];
  for (let i = 0; i < extractedCandidates.length; i++) {
    const candidate = extractedCandidates[i]!;
    const verification = await verifyExtractedOpportunity({
      supabase,
      userId,
      candidate,
      submittedUrl: normalizedUrl ?? params.url ?? null,
      enableGroundingSearch: true,
    });

    await setJobStage(supabase, jobId, userId, "analyzing_eligibility");
    const eligibility = evaluateEligibilityAgainstProfile(
      candidate,
      profile,
      career
    );
    const skillMatch = evaluateSkillMatch(candidate, career);

    await setJobStage(supabase, jobId, userId, "detecting_duplicates");
    const dupes = await findDuplicateCandidatesForImport(
      supabase,
      userId,
      candidate
    );

    const priorityRec = recommendOpportunityPriority({
      candidate,
      eligibility,
      skillMatch,
      userTimezone: userTz,
    });

    await setJobStage(supabase, jobId, userId, "preparing_schedule");
    const scheduleSuggestions = buildScheduleSuggestions({
      candidate,
      verification,
      priority: priorityRec.priority,
      dateOnlyReminderTime: notifPrefs.date_only_reminder_time,
    });

    const catSlug = mapExtractedCategoryToSlug(candidate.category);

    const { data: itemRow } = await supabase
      .from("ai_import_items")
      .insert({
        user_id: userId,
        job_id: jobId,
        item_index: params.itemIndexOffset + i,
        title: candidate.title ?? "Untitled Opportunity",
        organization: candidate.organization,
        category_slug: catSlug,
        extracted_payload: candidate,
        verification_payload: verification,
        eligibility_payload: eligibility,
        skill_match_payload: skillMatch,
        schedule_suggestions: scheduleSuggestions,
        duplicate_candidates: dupes,
        priority_recommendation: priorityRec,
        review_status: "pending_review",
      })
      .select("*")
      .single();

    if (itemRow) {
      createdItems.push(itemRow as AiImportItemRecord);
    }
  }

  await setJobStage(supabase, jobId, userId, "ready_for_review", {
    status: "awaiting_review",
    completed_at: new Date().toISOString(),
  });

  return { items: createdItems };
}

export async function listSmartImportJobs(
  supabase: SupabaseClient,
  userId: string
): Promise<AiImportJobRecord[]> {
  const { data: jobs } = await supabase
    .from("ai_import_jobs")
    .select("*")
    .eq("user_id", userId)
    .neq("status", "archived")
    .order("created_at", { ascending: false })
    .limit(40);

  const jobRows = (jobs ?? []) as AiImportJobRecord[];
  const jobIds = jobRows.map((j) => j.id);
  if (jobIds.length === 0) return [];

  const { data: items } = await supabase
    .from("ai_import_items")
    .select("*")
    .in("job_id", jobIds)
    .order("item_index", { ascending: true });

  const byJob = new Map<string, AiImportItemRecord[]>();
  for (const it of (items ?? []) as AiImportItemRecord[]) {
    const arr = byJob.get(it.job_id) ?? [];
    arr.push(it);
    byJob.set(it.job_id, arr);
  }

  return jobRows.map((j) => ({
    ...j,
    items: byJob.get(j.id) ?? [],
  }));
}

export async function getSmartImportJob(
  supabase: SupabaseClient,
  userId: string,
  jobId: string
): Promise<AiImportJobRecord | null> {
  const { data: job } = await supabase
    .from("ai_import_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!job) return null;

  const { data: items } = await supabase
    .from("ai_import_items")
    .select("*")
    .eq("job_id", jobId)
    .eq("user_id", userId)
    .order("item_index", { ascending: true });

  return {
    ...(job as AiImportJobRecord),
    items: (items ?? []) as AiImportItemRecord[],
  };
}

export async function approveAndSaveImportItem(
  supabase: SupabaseClient,
  userId: string,
  input: {
    itemId: string;
    mode:
      | "save_opportunity"
      | "save_important"
      | "save_and_schedule"
      | "save_for_review"
      | "merge_existing"
      | "discard";
    mergeTargetOpportunityId?: string | null;
    createCalendarEvents: boolean;
    createReminders: boolean;
    createTasks: boolean;
    overrides?: {
      title?: string;
      organization?: string | null;
      categoryId?: string | null;
      shortDescription?: string | null;
      applicationUrl?: string | null;
      deadlineDate?: string | null;
      priority?: OpportunityPriority;
      notes?: string | null;
      tags?: string[];
    };
  }
): Promise<{ savedOpportunityId: string | null; status: string }> {
  const { data: itemRow } = await supabase
    .from("ai_import_items")
    .select("*")
    .eq("id", input.itemId)
    .eq("user_id", userId)
    .single();

  if (!itemRow) throw new Error("Import item not found.");
  const item = itemRow as AiImportItemRecord;

  if (input.mode === "discard") {
    await supabase
      .from("ai_import_items")
      .update({ review_status: "discarded" })
      .eq("id", item.id)
      .eq("user_id", userId);
    return { savedOpportunityId: null, status: "discarded" };
  }

  const { data: jobRow } = await supabase
    .from("ai_import_jobs")
    .select("input_type, source_url")
    .eq("id", item.job_id)
    .single();

  const candidate = item.extracted_payload;
  const verification = item.verification_payload;
  const eligibility = item.eligibility_payload;
  const skillMatch = item.skill_match_payload;

  const categories = await ensureUserCategories(supabase, userId);
  const matchedCategory =
    categories.find((c) => c.id === input.overrides?.categoryId) ??
    categories.find((c) => c.slug === item.category_slug) ??
    categories[0] ??
    null;

  const title = input.overrides?.title ?? item.title;
  const organization =
    input.overrides?.organization !== undefined
      ? input.overrides.organization
      : candidate.organization;
  const appUrl = sanitizeExternalUrl(
    input.overrides?.applicationUrl ?? candidate.applicationUrl ?? jobRow?.source_url
  );
  const officialWebUrl = sanitizeExternalUrl(candidate.officialWebsite);
  const sourceUrl = sanitizeExternalUrl(jobRow?.source_url ?? candidate.sourceUrls[0]);

  const primaryDeadlineItem = candidate.importantDates.find(
    (d) =>
      d.kind === "application_deadline" || d.kind === "submission_deadline"
  );
  const deadlineDate =
    input.overrides?.deadlineDate !== undefined
      ? input.overrides.deadlineDate
      : primaryDeadlineItem?.date ?? null;
  const deadlinePrecision =
    primaryDeadlineItem?.precision === "datetime" && primaryDeadlineItem.dateTimeIso
      ? "datetime"
      : deadlineDate
      ? "date"
      : "unknown";

  const priority: OpportunityPriority =
    input.overrides?.priority ?? item.priority_recommendation.priority ?? "normal";

  // Tag lookup / creation
  const existingTags = await listTags(supabase, userId);
  const desiredTags = input.overrides?.tags ?? candidate.tags.slice(0, 6);
  const tagIds: string[] = [];
  for (const tagName of desiredTags) {
    const clean = tagName.trim();
    if (!clean) continue;
    const found = existingTags.find(
      (t) => t.name.toLowerCase() === clean.toLowerCase()
    );
    if (found) {
      tagIds.push(found.id);
    } else {
      const { data: createdTag } = await supabase
        .from("tags")
        .upsert(
          { user_id: userId, name: clean.slice(0, 48), color: "#4F46E5" },
          { onConflict: "user_id,name" }
        )
        .select("id")
        .single();
      if (createdTag) tagIds.push(createdTag.id as string);
    }
  }

  let savedOppId: string;

  if (input.mode === "merge_existing" && input.mergeTargetOpportunityId) {
    savedOppId = input.mergeTargetOpportunityId;
    await supabase
      .from("opportunities")
      .update({
        short_description:
          input.overrides?.shortDescription ?? candidate.shortDescription,
        ai_summary: candidate.shortDescription,
        ai_summary_detailed: candidate.detailedBrief,
        verification_status: verification.status,
        registration_status: verification.registrationStatus,
        eligibility_status: eligibility.status,
        eligibility_reasoning: eligibility.reasons,
        skill_match_details: skillMatch,
        relevance_score: skillMatch.relevanceScore,
        matching_skills: [
          ...skillMatch.matchingRequired,
          ...skillMatch.matchingPreferred,
        ],
        missing_skills: [
          ...skillMatch.missingRequired,
          ...skillMatch.missingPreferred,
        ],
        last_ai_analyzed_at: new Date().toISOString(),
        last_verified_at: verification.lastVerifiedAt,
      })
      .eq("id", savedOppId)
      .eq("user_id", userId);
  } else {
    const created = await createOpportunity(supabase, userId, {
      title,
      organization,
      organization_logo_url: null,
      category_id: matchedCategory?.id ?? null,
      subcategory: candidate.subcategory ?? candidate.category,
      short_description:
        input.overrides?.shortDescription ?? candidate.shortDescription,
      detailed_description: candidate.detailedDescription,
      official_website_url: officialWebUrl,
      application_url: appUrl,
      source_url: sourceUrl,
      discovery_source: "Gemini Smart Import",
      discovery_method: "smart_import",
      education_requirements: candidate.eligibility.education.join(", ") || null,
      degree_requirements: candidate.eligibility.degrees.join(", ") || null,
      academic_year_requirements:
        candidate.eligibility.academicYears.join(", ") || null,
      graduation_year_min: candidate.eligibility.graduationYears[0] ?? null,
      graduation_year_max:
        candidate.eligibility.graduationYears[
          candidate.eligibility.graduationYears.length - 1
        ] ?? null,
      academic_score_requirements: candidate.eligibility.academicScoreRequirement,
      required_skills: candidate.eligibility.requiredSkills,
      preferred_skills: candidate.eligibility.preferredSkills,
      experience_requirements: candidate.eligibility.experience,
      location_restrictions: candidate.eligibility.locationRestrictions,
      work_authorization_requirements: candidate.eligibility.workAuthorization,
      additional_eligibility:
        candidate.eligibility.additionalRequirements.join("; ") || null,
      eligibility_status: eligibility.status,
      registration_open_date:
        candidate.importantDates.find((d) => d.kind === "registration_open")
          ?.date ?? null,
      deadline_date: deadlineDate,
      deadline_at:
        deadlinePrecision === "datetime"
          ? primaryDeadlineItem?.dateTimeIso ?? null
          : null,
      deadline_precision: deadlinePrecision,
      event_start_date:
        candidate.importantDates.find((d) => d.kind === "event_start")?.date ??
        null,
      event_end_date:
        candidate.importantDates.find((d) => d.kind === "event_end")?.date ??
        null,
      assessment_date:
        candidate.importantDates.find((d) => d.kind === "assessment")?.date ??
        null,
      interview_date:
        candidate.importantDates.find((d) => d.kind === "interview")?.date ??
        null,
      result_date:
        candidate.importantDates.find((d) => d.kind === "result")?.date ?? null,
      timezone: primaryDeadlineItem?.timezone ?? "UTC",
      stipend_text: candidate.stipend,
      salary_text: candidate.salary,
      prize_text: candidate.prize,
      registration_fee_text: candidate.registrationFee,
      is_free: candidate.isFree,
      currency: candidate.currency,
      duration_text: candidate.duration,
      participation_mode: candidate.participationMode ?? "unknown",
      team_size_text: candidate.teamSize,
      location_text: candidate.location,
      travel_requirements: candidate.travelSupport,
      priority,
      application_status:
        (item.priority_recommendation.suggestedStatus as ApplicationStatus) ??
        "saved",
      registration_status: verification.registrationStatus,
      bookmark: input.mode === "save_important",
      pin: input.mode === "save_important",
      initial_note: input.overrides?.notes ?? null,
      tag_ids: tagIds,
      custom_fields: {},
      additional_events: [],
      allow_duplicate: true,
    });

    savedOppId = created.id;

    // Persist validated Phase 5 verification & AI fields
    await supabase
      .from("opportunities")
      .update({
        verification_status: verification.status,
        eligibility_reasoning: eligibility.reasons,
        skill_match_details: skillMatch,
        ai_summary: candidate.shortDescription,
        ai_summary_detailed: candidate.detailedBrief,
        relevance_score: skillMatch.relevanceScore,
        matching_skills: [
          ...skillMatch.matchingRequired,
          ...skillMatch.matchingPreferred,
        ],
        missing_skills: [
          ...skillMatch.missingRequired,
          ...skillMatch.missingPreferred,
        ],
        import_source_type:
          jobRow?.input_type === "image" ||
          jobRow?.input_type === "pdf" ||
          jobRow?.input_type === "text"
            ? jobRow.input_type
            : "url",
        last_ai_analyzed_at: new Date().toISOString(),
        last_verified_at: verification.lastVerifiedAt,
        requires_review:
          input.mode === "save_for_review" ||
          verification.status === "suspicious" ||
          verification.conflicts.length > 0,
      })
      .eq("id", savedOppId)
      .eq("user_id", userId);
  }

  // Write Verification Report & Field-Level Evidence
  const { data: reportRow } = await supabase
    .from("ai_verification_reports")
    .insert({
      user_id: userId,
      opportunity_id: savedOppId,
      import_item_id: item.id,
      verification_status: verification.status,
      registration_status: verification.registrationStatus,
      official_domain_verified: verification.officialDomainVerified,
      conflicts: verification.conflicts,
      grounding_queries: verification.groundingQueries,
      grounding_urls: verification.groundingUrls,
      summary: verification.summary,
    })
    .select("id")
    .single();

  if (reportRow && verification.evidence.length > 0) {
    await supabase.from("ai_verification_evidence").insert(
      verification.evidence.map((ev) => ({
        user_id: userId,
        report_id: reportRow.id as string,
        opportunity_id: savedOppId,
        field_name: ev.field,
        field_value: ev.value,
        source_url: ev.sourceUrl,
        source_type: ev.sourceType,
        evidence_excerpt: ev.evidenceExcerpt,
        verification_status: ev.verificationStatus,
      }))
    );
  }

  if (sourceUrl) {
    await recordSnapshotAndDetectChanges({
      supabase,
      userId,
      opportunityId: savedOppId,
      sourceUrl,
      candidate,
      verification,
    }).catch(() => []);
  }

  // Downstream Phase 4 automation (Calendar, Reminders, Prep Tasks)
  const shouldSchedule =
    input.mode === "save_and_schedule" ||
    input.createCalendarEvents ||
    input.createReminders ||
    input.createTasks;

  if (shouldSchedule && verification.status !== "suspicious") {
    if (input.createCalendarEvents) {
      await syncOpportunityToCalendar(supabase, userId, savedOppId).catch(
        () => null
      );
    }

    if (input.createReminders) {
      const remindersToCreate =
        item.schedule_suggestions.reminders.length > 0
          ? item.schedule_suggestions.reminders
          : deadlineDate
          ? [
              {
                title: `${title} Deadline`,
                targetPrecision: "date" as const,
                targetDate: deadlineDate,
                targetAt: null,
                offsetsMinutes: [10080, 1440, 60],
                dateOnlyNote: "Date-only opportunity deadline (no time fabricated).",
              },
            ]
          : [];

      for (const rem of remindersToCreate) {
        await createReminder(supabase, userId, {
          entityType: "opportunity",
          entityId: savedOppId,
          title: rem.title,
          category: matchedCategory?.name ?? "Opportunity Deadlines",
          priority,
          targetPrecision: rem.targetPrecision,
          targetDate: rem.targetDate,
          targetAt: rem.targetAt,
          offsetsMinutes: rem.offsetsMinutes,
          channels: ["in_app"],
          notes: rem.dateOnlyNote,
        }).catch(() => null);
      }
    }

    if (input.createTasks) {
      for (const pt of item.schedule_suggestions.preparationTasks) {
        await createTask(supabase, userId, {
          opportunityId: savedOppId,
          title: pt.title,
          priority: pt.priority,
          dueDate: deadlineDate,
          isMyDay: true,
          estimatedMinutes: pt.estimatedMinutes,
          checklists: pt.checklist,
        }).catch(() => null);
      }
    }
  }

  await supabase
    .from("ai_import_items")
    .update({
      review_status: input.mode === "merge_existing" ? "merged" : "saved",
      saved_opportunity_id: savedOppId,
    })
    .eq("id", item.id)
    .eq("user_id", userId);

  await supabase
    .from("ai_import_jobs")
    .update({ status: "completed", current_stage: "saved" })
    .eq("id", item.job_id)
    .eq("user_id", userId);

  return { savedOpportunityId: savedOppId, status: "saved" };
}

export async function reanalyzeExistingOpportunity(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<{
  verificationStatus: string;
  registrationStatus: string;
  changes: Array<{
    field: string;
    previousValue: string | null;
    newValue: string | null;
  }>;
}> {
  const detail = await getOpportunityDetailBundle(
    supabase,
    userId,
    opportunityId
  );
  if (!detail) throw new Error("Opportunity not found.");
  const opp = detail.opportunity;

  const targetUrl =
    opp.official_website_url ?? opp.application_url ?? opp.source_url ?? null;

  let textBody = opp.detailed_description ?? opp.short_description ?? opp.title;
  if (targetUrl) {
    try {
      const urlOut = await analyzeOpportunityUrlSource(supabase, targetUrl);
      if (urlOut.readableText) textBody = urlOut.readableText;
    } catch {
      // keep existing text if inaccessible
    }
  }

  const candidateStub: ExtractedOpportunityCandidate = {
    title: opp.title,
    organization: opp.organization,
    category: opp.category?.name ?? opp.subcategory,
    subcategory: opp.subcategory,
    shortDescription: opp.short_description,
    detailedBrief: {
      overview: opp.short_description,
      eligibilitySummary: opp.education_requirements,
      requiredSkillsSummary: opp.required_skills.join(", ") || null,
      benefitsSummary: opp.stipend_text ?? opp.prize_text,
      importantDatesSummary: opp.deadline_date,
      applicationProcessSummary: null,
      importantInstructions: [],
      recommendedNextAction: null,
    },
    detailedDescription: textBody,
    officialWebsite: opp.official_website_url,
    applicationUrl: opp.application_url,
    sourceUrls: targetUrl ? [targetUrl] : [],
    eligibility: {
      education: opp.education_requirements ? [opp.education_requirements] : [],
      degrees: opp.degree_requirements ? [opp.degree_requirements] : [],
      graduationYears: opp.graduation_year_min ? [opp.graduation_year_min] : [],
      academicYears: opp.academic_year_requirements
        ? [opp.academic_year_requirements]
        : [],
      eligibleBranches: [],
      academicScoreRequirement: opp.academic_score_requirements,
      requiredSkills: opp.required_skills,
      preferredSkills: opp.preferred_skills,
      experience: opp.experience_requirements,
      locationRestrictions: opp.location_restrictions,
      workAuthorization: opp.work_authorization_requirements,
      ageRequirement: null,
      additionalRequirements: [],
    },
    importantDates: opp.deadline_date
      ? [
          {
            kind: "application_deadline",
            label: "Application Deadline",
            date: opp.deadline_date,
            dateTimeIso: opp.deadline_at,
            precision: opp.deadline_precision,
            timezone: opp.timezone,
            confidence: "medium",
            evidenceExcerpt: null,
          },
        ]
      : [],
    location: opp.location_text,
    participationMode: opp.participation_mode,
    stipend: opp.stipend_text,
    salary: opp.salary_text,
    prize: opp.prize_text,
    registrationFee: opp.registration_fee_text,
    isFree: opp.is_free,
    currency: opp.currency,
    travelSupport: opp.travel_requirements,
    accommodationSupport: null,
    duration: opp.duration_text,
    teamSize: opp.team_size_text,
    rounds: [],
    applicationInstructions: [],
    submissionRequirements: [],
    contactInfo: null,
    tags: [],
    missingFields: [],
    warnings: [],
    aiRecommendations: [],
  };

  const verification = await verifyExtractedOpportunity({
    supabase,
    userId,
    candidate: candidateStub,
    submittedUrl: targetUrl,
    enableGroundingSearch: true,
  });

  const [profileRes, careerRes] = await Promise.all([
    supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
    supabase
      .from("career_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const eligibility = evaluateEligibilityAgainstProfile(
    candidateStub,
    (profileRes.data as UserProfile | null) ?? null,
    (careerRes.data as CareerProfile | null) ?? null
  );
  const skillMatch = evaluateSkillMatch(
    candidateStub,
    (careerRes.data as CareerProfile | null) ?? null
  );

  await supabase
    .from("opportunities")
    .update({
      verification_status: verification.status,
      registration_status: verification.registrationStatus,
      eligibility_status: eligibility.status,
      eligibility_reasoning: eligibility.reasons,
      skill_match_details: skillMatch,
      relevance_score: skillMatch.relevanceScore,
      last_verified_at: verification.lastVerifiedAt,
      last_ai_analyzed_at: new Date().toISOString(),
      requires_review: verification.conflicts.length > 0,
    })
    .eq("id", opportunityId)
    .eq("user_id", userId);

  const { data: reportRow } = await supabase
    .from("ai_verification_reports")
    .insert({
      user_id: userId,
      opportunity_id: opportunityId,
      verification_status: verification.status,
      registration_status: verification.registrationStatus,
      official_domain_verified: verification.officialDomainVerified,
      conflicts: verification.conflicts,
      grounding_queries: verification.groundingQueries,
      grounding_urls: verification.groundingUrls,
      summary: verification.summary,
    })
    .select("id")
    .single();

  if (reportRow && verification.evidence.length > 0) {
    await supabase.from("ai_verification_evidence").insert(
      verification.evidence.map((ev) => ({
        user_id: userId,
        report_id: reportRow.id as string,
        opportunity_id: opportunityId,
        field_name: ev.field,
        field_value: ev.value,
        source_url: ev.sourceUrl,
        source_type: ev.sourceType,
        evidence_excerpt: ev.evidenceExcerpt,
        verification_status: ev.verificationStatus,
      }))
    );
  }

  const changes = targetUrl
    ? await recordSnapshotAndDetectChanges({
        supabase,
        userId,
        opportunityId,
        sourceUrl: targetUrl,
        candidate: candidateStub,
        verification,
      })
    : [];

  return {
    verificationStatus: verification.status,
    registrationStatus: verification.registrationStatus,
    changes,
  };
}
