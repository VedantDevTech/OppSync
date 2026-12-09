import type { SupabaseClient } from "@supabase/supabase-js";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import {
  buildDedupeFingerprint,
  deriveTitleFromUrl,
  normalizeUrlForDedupe,
  sanitizeExternalUrl,
} from "@/lib/utils/dedupe";
import type {
  BulkOpportunityInput,
  CreateOpportunityInput,
  QuickSaveInput,
  UpdateOpportunityInput,
} from "@/lib/validation/opportunities";
import { listAttachmentsWithSignedUrls } from "@/services/attachment.service";
import { upsertBookmark } from "@/services/bookmark.service";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import {
  ensureUserCategories,
  listCustomFieldDefinitions,
} from "@/services/category-tag.service";
import { recalculateRemindersForDeadlineChange } from "@/services/reminder.service";
import type {
  ApplicationRecord,
  DuplicateMatch,
  OpportunityActivityRecord,
  OpportunityBookmark,
  OpportunityCategory,
  OpportunityDetailBundle,
  OpportunityEventRecord,
  OpportunityEvidenceRecord,
  OpportunityNoteRecord,
  OpportunityRecord,
  OpportunitySourceRecord,
  OpportunityStatusHistoryRecord,
  TagRecord,
} from "@/types/opportunities";

export interface OpportunityFilterQuery {
  q?: string;
  tab?:
    | "all"
    | "active"
    | "important"
    | "applied"
    | "closing_soon"
    | "completed"
    | "expired"
    | "archived";
  categoryId?: string;
  subcategory?: string;
  organization?: string;
  priority?: string;
  status?: string;
  verificationStatus?: string;
  registrationStatus?: string;
  mode?: string;
  location?: string;
  skill?: string;
  tagId?: string;
  source?: string;
  importSource?: "ai" | "manual";
  eligibilityStatus?: string;
  requiresReview?: boolean;
  feeType?: "free" | "paid";
  bookmarkedOnly?: boolean;
  deadlineFrom?: string;
  deadlineTo?: string;
  sortBy?: "created_at" | "deadline_date" | "priority" | "title" | "updated_at";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export class DuplicateOpportunityError extends Error {
  matches: DuplicateMatch[];
  constructor(matches: DuplicateMatch[]) {
    super("Potential duplicate opportunity detected.");
    this.matches = matches;
  }
}

export async function findPotentialDuplicates(
  supabase: SupabaseClient,
  userId: string,
  candidate: {
    title?: string | null;
    organization?: string | null;
    edition?: string | null;
    application_url?: string | null;
    source_url?: string | null;
    external_listing_id?: string | null;
    excludeId?: string;
  }
): Promise<DuplicateMatch[]> {
  const normApp = normalizeUrlForDedupe(candidate.application_url);
  const normSrc = normalizeUrlForDedupe(candidate.source_url);
  const fingerprint = candidate.title
    ? buildDedupeFingerprint({
        title: candidate.title,
        organization: candidate.organization,
        edition: candidate.edition,
      })
    : null;

  const orClauses: string[] = [];
  if (normApp) orClauses.push(`normalized_application_url.eq.${normApp}`);
  if (normSrc) orClauses.push(`normalized_source_url.eq.${normSrc}`);
  if (candidate.external_listing_id) {
    orClauses.push(`external_listing_id.eq.${candidate.external_listing_id}`);
  }
  if (fingerprint) {
    orClauses.push(`dedupe_fingerprint.eq.${fingerprint}`);
  }

  if (orClauses.length === 0) return [];

  let query = supabase
    .from("opportunities")
    .select("*")
    .eq("user_id", userId)
    .is("deleted_at", null)
    .or(orClauses.join(","))
    .limit(10);

  if (candidate.excludeId) {
    query = query.neq("id", candidate.excludeId);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return (data as OpportunityRecord[]).map((opp) => {
    if (normApp && opp.normalized_application_url === normApp) {
      return {
        opportunity: opp,
        matchReason: "exact_application_url" as const,
        confidenceLabel: "High" as const,
      };
    }
    if (normSrc && opp.normalized_source_url === normSrc) {
      return {
        opportunity: opp,
        matchReason: "exact_source_url" as const,
        confidenceLabel: "High" as const,
      };
    }
    if (
      candidate.external_listing_id &&
      opp.external_listing_id === candidate.external_listing_id
    ) {
      return {
        opportunity: opp,
        matchReason: "external_listing_id" as const,
        confidenceLabel: "High" as const,
      };
    }
    return {
      opportunity: opp,
      matchReason: "org_title_match" as const,
      confidenceLabel: "Possible" as const,
    };
  });
}

async function hydrateOpportunityList(
  supabase: SupabaseClient,
  userId: string,
  rows: OpportunityRecord[]
): Promise<OpportunityRecord[]> {
  if (rows.length === 0) return [];

  const oppIds = rows.map((r) => r.id);
  const [categories, bookmarksRes, oppTagsRes, tagsRes] = await Promise.all([
    ensureUserCategories(supabase, userId),
    supabase
      .from("opportunity_bookmarks")
      .select("*")
      .eq("user_id", userId)
      .in("opportunity_id", oppIds),
    supabase
      .from("opportunity_tags")
      .select("opportunity_id, tag_id")
      .eq("user_id", userId)
      .in("opportunity_id", oppIds),
    supabase.from("tags").select("*").eq("user_id", userId),
  ]);

  const catMap = new Map<string, OpportunityCategory>(
    categories.map((c) => [c.id, c])
  );
  const bmMap = new Map<string, OpportunityBookmark>(
    ((bookmarksRes.data ?? []) as OpportunityBookmark[]).map((b) => [
      b.opportunity_id,
      b,
    ])
  );
  const tagById = new Map<string, TagRecord>(
    ((tagsRes.data ?? []) as TagRecord[]).map((t) => [t.id, t])
  );

  const tagsByOpp = new Map<string, TagRecord[]>();
  for (const row of (oppTagsRes.data ?? []) as Array<{
    opportunity_id: string;
    tag_id: string;
  }>) {
    const tag = tagById.get(row.tag_id);
    if (!tag) continue;
    const arr = tagsByOpp.get(row.opportunity_id) ?? [];
    arr.push(tag);
    tagsByOpp.set(row.opportunity_id, arr);
  }

  return rows.map((opp) => ({
    ...opp,
    category: opp.category_id ? catMap.get(opp.category_id) ?? null : null,
    bookmark: bmMap.get(opp.id) ?? null,
    tags: tagsByOpp.get(opp.id) ?? [],
  }));
}

export async function listOpportunities(
  supabase: SupabaseClient,
  userId: string,
  filters: OpportunityFilterQuery,
  userTimezone = "UTC"
): Promise<{
  items: OpportunityRecord[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));

  let idFilterSet: Set<string> | null = null;
  const intersectIds = (ids: string[]) => {
    const next = new Set(ids);
    if (idFilterSet === null) {
      idFilterSet = next;
    } else {
      idFilterSet = new Set([...idFilterSet].filter((id) => next.has(id)));
    }
  };

  if (filters.tab === "important" || filters.bookmarkedOnly) {
    const { data: bms } = await supabase
      .from("opportunity_bookmarks")
      .select("opportunity_id")
      .eq("user_id", userId);
    intersectIds((bms ?? []).map((b) => b.opportunity_id as string));
  }

  if (filters.tagId) {
    const { data: tagged } = await supabase
      .from("opportunity_tags")
      .select("opportunity_id")
      .eq("user_id", userId)
      .eq("tag_id", filters.tagId);
    intersectIds((tagged ?? []).map((t) => t.opportunity_id as string));
  }

  if (filters.q && filters.q.trim().length > 0) {
    const q = filters.q.trim();
    const safeLike = q.replace(/[%_,]/g, "");
    const [noteHits, tagHits] = await Promise.all([
      supabase
        .from("opportunity_notes")
        .select("opportunity_id")
        .eq("user_id", userId)
        .ilike("content", `%${safeLike}%`),
      supabase
        .from("tags")
        .select("id")
        .eq("user_id", userId)
        .ilike("name", `%${safeLike}%`),
    ]);

    const extraOppIds = new Set<string>(
      (noteHits.data ?? []).map((n) => n.opportunity_id as string)
    );
    const matchingTagIds = (tagHits.data ?? []).map((t) => t.id as string);
    if (matchingTagIds.length > 0) {
      const { data: ot } = await supabase
        .from("opportunity_tags")
        .select("opportunity_id")
        .eq("user_id", userId)
        .in("tag_id", matchingTagIds);
      for (const row of ot ?? []) {
        extraOppIds.add(row.opportunity_id as string);
      }
    }

    let textQuery = supabase
      .from("opportunities")
      .select("id")
      .eq("user_id", userId)
      .is("deleted_at", null);

    const orParts = [
      `title.ilike.%${safeLike}%`,
      `organization.ilike.%${safeLike}%`,
      `short_description.ilike.%${safeLike}%`,
      `detailed_description.ilike.%${safeLike}%`,
      `location_text.ilike.%${safeLike}%`,
      `subcategory.ilike.%${safeLike}%`,
      `required_skills.cs.{${safeLike}}`,
    ];
    if (extraOppIds.size > 0) {
      orParts.push(`id.in.(${[...extraOppIds].join(",")})`);
    }
    textQuery = textQuery.or(orParts.join(","));

    const { data: textMatched } = await textQuery;
    intersectIds((textMatched ?? []).map((r) => r.id as string));
  }

  if (idFilterSet !== null && (idFilterSet as Set<string>).size === 0) {
    return { items: [], total: 0, page, pageSize };
  }

  let query = supabase
    .from("opportunities")
    .select("*", { count: "exact" })
    .eq("user_id", userId)
    .is("deleted_at", null);

  if (idFilterSet !== null) {
    query = query.in("id", [...(idFilterSet as Set<string>)]);
  }

  // Tab filters
  if (filters.tab === "archived") {
    query = query.or("is_archived.eq.true,application_status.eq.archived");
  } else {
    query = query.eq("is_archived", false).neq("application_status", "archived");
  }

  if (filters.tab === "active") {
    query = query.not("application_status", "in", "(rejected,expired,completed)");
  } else if (filters.tab === "applied") {
    query = query.in("application_status", [
      "applied",
      "assessment",
      "interview",
      "shortlisted",
      "selected",
    ]);
  } else if (filters.tab === "completed") {
    query = query.in("application_status", ["completed", "selected"]);
  } else if (filters.tab === "expired") {
    const todayIso = new Date().toISOString().slice(0, 10);
    query = query.or(
      `application_status.eq.expired,deadline_date.lt.${todayIso}`
    );
  } else if (filters.tab === "closing_soon") {
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const in7Days = new Date(today.getTime() + 7 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    query = query.gte("deadline_date", todayIso).lte("deadline_date", in7Days);
  }

  // Faceted DB filters
  if (filters.categoryId) query = query.eq("category_id", filters.categoryId);
  if (filters.subcategory) {
    query = query.ilike("subcategory", `%${filters.subcategory}%`);
  }
  if (filters.organization) {
    query = query.ilike("organization", `%${filters.organization}%`);
  }
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.status) query = query.eq("application_status", filters.status);
  if (filters.verificationStatus) {
    query = query.eq("verification_status", filters.verificationStatus);
  }
  if (filters.registrationStatus) {
    query = query.eq("registration_status", filters.registrationStatus);
  }
  if (filters.mode) query = query.eq("participation_mode", filters.mode);
  if (filters.location) {
    query = query.ilike("location_text", `%${filters.location}%`);
  }
  if (filters.skill) {
    query = query.contains("required_skills", [filters.skill]);
  }
  if (filters.source) {
    query = query.ilike("discovery_source", `%${filters.source}%`);
  }
  if (filters.importSource === "ai") {
    query = query.eq("discovery_method", "smart_import");
  } else if (filters.importSource === "manual") {
    query = query.neq("discovery_method", "smart_import");
  }
  if (filters.eligibilityStatus) {
    query = query.eq("eligibility_status", filters.eligibilityStatus);
  }
  if (filters.requiresReview) {
    query = query.eq("requires_review", true);
  }
  if (filters.feeType === "free") query = query.eq("is_free", true);
  if (filters.feeType === "paid") query = query.eq("is_free", false);
  if (filters.deadlineFrom) query = query.gte("deadline_date", filters.deadlineFrom);
  if (filters.deadlineTo) query = query.lte("deadline_date", filters.deadlineTo);

  const sortCol = filters.sortBy ?? "created_at";
  const sortAsc = (filters.sortDir ?? "desc") === "asc";
  query = query.order(sortCol, { ascending: sortAsc, nullsFirst: false });

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  query = query.range(from, to);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);

  const hydrated = await hydrateOpportunityList(
    supabase,
    userId,
    (data ?? []) as OpportunityRecord[]
  );

  // Preserve timezone-adjusted closing soon refinement if needed
  void userTimezone;

  return {
    items: hydrated,
    total: count ?? hydrated.length,
    page,
    pageSize,
  };
}

export async function getOpportunityDetailBundle(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<OpportunityDetailBundle | null> {
  const { data: rawOpp, error } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!rawOpp) return null;

  const [hydrated] = await hydrateOpportunityList(supabase, userId, [
    rawOpp as OpportunityRecord,
  ]);

  const [
    eventsRes,
    sourcesRes,
    evidenceRes,
    attachments,
    notesRes,
    historyRes,
    activityRes,
    appRes,
    customFields,
  ] = await Promise.all([
    supabase
      .from("opportunity_events")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("event_date", { ascending: true }),
    supabase
      .from("opportunity_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("discovered_at", { ascending: false }),
    supabase
      .from("opportunity_evidence")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("captured_at", { ascending: false }),
    listAttachmentsWithSignedUrls(supabase, userId, opportunityId),
    supabase
      .from("opportunity_notes")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("opportunity_status_history")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("changed_at", { ascending: false }),
    supabase
      .from("opportunity_activity")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .order("created_at", { ascending: false }),
    supabase
      .from("applications")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .maybeSingle(),
    listCustomFieldDefinitions(supabase, userId),
  ]);

  return {
    opportunity: hydrated!,
    events: (eventsRes.data ?? []) as OpportunityEventRecord[],
    sources: (sourcesRes.data ?? []) as OpportunitySourceRecord[],
    evidence: (evidenceRes.data ?? []) as OpportunityEvidenceRecord[],
    attachments,
    notes: (notesRes.data ?? []) as OpportunityNoteRecord[],
    statusHistory: (historyRes.data ?? []) as OpportunityStatusHistoryRecord[],
    activity: (activityRes.data ?? []) as OpportunityActivityRecord[],
    application: (appRes.data as ApplicationRecord | null) ?? null,
    customFieldDefinitions: customFields,
  };
}

export async function createOpportunity(
  supabase: SupabaseClient,
  userId: string,
  input: CreateOpportunityInput
): Promise<OpportunityRecord> {
  if (!input.allow_duplicate) {
    const dupes = await findPotentialDuplicates(supabase, userId, {
      title: input.title,
      organization: input.organization,
      edition: input.edition,
      application_url: input.application_url,
      source_url: input.source_url,
      external_listing_id: input.external_listing_id,
    });
    if (dupes.length > 0) {
      throw new DuplicateOpportunityError(dupes);
    }
  }

  const categories = await ensureUserCategories(supabase, userId);
  const fallbackCategoryId =
    input.category_id ??
    categories.find((c) => c.slug === "other-opportunities")?.id ??
    categories[0]?.id ??
    null;

  // Determine strict deadline precision without fabricating time
  const inferredPrecision =
    input.deadline_precision !== "unknown"
      ? input.deadline_precision
      : input.deadline_at
        ? "datetime"
        : input.deadline_date
          ? "date"
          : "unknown";

  const derivedDate =
    input.deadline_date ??
    (input.deadline_at ? input.deadline_at.slice(0, 10) : null);

  const insertPayload = {
    user_id: userId,
    created_by_user_id: userId,
    is_global: false,
    category_id: fallbackCategoryId,
    subcategory: input.subcategory ?? null,
    title: input.title,
    organization: input.organization ?? null,
    organization_logo_url: input.organization_logo_url ?? null,
    short_description: input.short_description ?? null,
    detailed_description: input.detailed_description ?? null,
    official_website_url: input.official_website_url ?? null,
    application_url: input.application_url ?? null,
    source_url: input.source_url ?? null,
    discovery_source: input.discovery_source ?? "Manual Entry",
    discovery_method: input.discovery_method,
    enrichment_status: "complete",
    education_requirements: input.education_requirements ?? null,
    degree_requirements: input.degree_requirements ?? null,
    academic_year_requirements: input.academic_year_requirements ?? null,
    graduation_year_min: input.graduation_year_min ?? null,
    graduation_year_max: input.graduation_year_max ?? null,
    academic_score_requirements: input.academic_score_requirements ?? null,
    required_skills: input.required_skills,
    preferred_skills: input.preferred_skills,
    experience_requirements: input.experience_requirements ?? null,
    location_restrictions: input.location_restrictions ?? null,
    work_authorization_requirements:
      input.work_authorization_requirements ?? null,
    additional_eligibility: input.additional_eligibility ?? null,
    eligibility_status: input.eligibility_status,
    announcement_date: input.announcement_date ?? null,
    registration_open_date: input.registration_open_date ?? null,
    deadline_date: derivedDate,
    deadline_at: inferredPrecision === "datetime" ? input.deadline_at ?? null : null,
    deadline_precision: inferredPrecision,
    event_start_date: input.event_start_date ?? null,
    event_end_date: input.event_end_date ?? null,
    assessment_date: input.assessment_date ?? null,
    interview_date: input.interview_date ?? null,
    result_date: input.result_date ?? null,
    timezone: input.timezone || "UTC",
    stipend_text: input.stipend_text ?? null,
    salary_text: input.salary_text ?? null,
    prize_text: input.prize_text ?? null,
    registration_fee_text: input.registration_fee_text ?? null,
    is_free: input.is_free ?? null,
    currency: input.currency ?? null,
    duration_text: input.duration_text ?? null,
    participation_mode: input.participation_mode,
    team_size_text: input.team_size_text ?? null,
    location_text: input.location_text ?? null,
    travel_requirements: input.travel_requirements ?? null,
    priority: input.priority,
    application_status: input.application_status,
    custom_fields: input.custom_fields,
    // Manual records never automatically receive officially_verified status
    verification_status: "user_provided",
    registration_status: input.registration_status,
    verification_notes: input.verification_notes ?? null,
    normalized_application_url: normalizeUrlForDedupe(input.application_url),
    normalized_source_url: normalizeUrlForDedupe(input.source_url),
    dedupe_fingerprint: buildDedupeFingerprint({
      title: input.title,
      organization: input.organization,
      edition: input.edition,
    }),
    external_listing_id: input.external_listing_id ?? null,
    edition: input.edition ?? null,
  };

  const { data: created, error } = await supabase
    .from("opportunities")
    .insert(insertPayload)
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Failed to create opportunity.");
  }

  const oppId = created.id as string;

  await Promise.all([
    supabase.from("opportunity_sources").insert({
      user_id: userId,
      opportunity_id: oppId,
      source_type: input.discovery_method,
      source_url: input.source_url ?? input.application_url ?? null,
      source_label: input.discovery_source ?? "Manual Entry",
      external_listing_id: input.external_listing_id ?? null,
    }),
    supabase.from("opportunity_status_history").insert({
      user_id: userId,
      opportunity_id: oppId,
      from_status: null,
      to_status: input.application_status,
      note: "Initial record created",
    }),
    supabase.from("opportunity_activity").insert({
      user_id: userId,
      opportunity_id: oppId,
      action_type: "opportunity_added",
      summary: `Added opportunity "${input.title}"`,
    }),
  ]);

  if (input.additional_events.length > 0) {
    await supabase.from("opportunity_events").insert(
      input.additional_events.map((ev) => ({
        user_id: userId,
        opportunity_id: oppId,
        event_kind: ev.event_kind,
        title: ev.title,
        event_date: ev.event_date ?? null,
        event_at: ev.precision === "datetime" ? ev.event_at ?? null : null,
        precision: ev.precision,
        timezone: input.timezone || "UTC",
        notes: ev.notes ?? null,
      }))
    );
  }

  if (input.tag_ids.length > 0) {
    await supabase.from("opportunity_tags").insert(
      input.tag_ids.map((tagId) => ({
        user_id: userId,
        opportunity_id: oppId,
        tag_id: tagId,
      }))
    );
  }

  if (input.bookmark || input.pin) {
    await upsertBookmark(supabase, userId, oppId, {
      is_pinned: input.pin,
      importance_reason: input.importance_reason ?? null,
    });
  }

  await syncOpportunityToCalendar(supabase, userId, oppId).catch(() => null);

  if (input.initial_note && input.initial_note.trim().length > 0) {
    await supabase.from("opportunity_notes").insert({
      user_id: userId,
      opportunity_id: oppId,
      title: "Initial Notes",
      content: input.initial_note.trim(),
      note_category: "general",
      is_private: true,
    });
  }

  const [hydrated] = await hydrateOpportunityList(supabase, userId, [
    created as OpportunityRecord,
  ]);
  return hydrated!;
}

export async function quickSaveOpportunity(
  supabase: SupabaseClient,
  userId: string,
  input: QuickSaveInput
): Promise<OpportunityRecord> {
  const safeUrl = sanitizeExternalUrl(input.url);
  if (!safeUrl) {
    throw new Error("Invalid URL. Only http:// and https:// URLs are allowed.");
  }

  if (!input.allow_duplicate) {
    const dupes = await findPotentialDuplicates(supabase, userId, {
      title: input.title ?? null,
      organization: input.organization ?? null,
      application_url: safeUrl,
      source_url: safeUrl,
    });
    if (dupes.length > 0) {
      throw new DuplicateOpportunityError(dupes);
    }
  }

  const categories = await ensureUserCategories(supabase, userId);
  const categoryId =
    input.category_id ??
    categories.find((c) => c.slug === "other-opportunities")?.id ??
    categories[0]?.id ??
    null;

  const hasUserTitle = Boolean(input.title && input.title.trim().length > 0);
  const resolvedTitle = hasUserTitle
    ? input.title!.trim()
    : deriveTitleFromUrl(safeUrl);
  const enrichmentStatus = hasUserTitle ? "complete" : "pending_enrichment";

  const { data: created, error } = await supabase
    .from("opportunities")
    .insert({
      user_id: userId,
      created_by_user_id: userId,
      category_id: categoryId,
      title: resolvedTitle,
      organization: input.organization?.trim() || null,
      application_url: safeUrl,
      source_url: safeUrl,
      discovery_source: "Quick Save URL",
      discovery_method: "quick_save",
      enrichment_status: enrichmentStatus,
      priority: input.priority,
      application_status: "saved",
      verification_status: "user_provided",
      registration_status: "unknown",
      deadline_precision: "unknown",
      normalized_application_url: normalizeUrlForDedupe(safeUrl),
      normalized_source_url: normalizeUrlForDedupe(safeUrl),
      dedupe_fingerprint: buildDedupeFingerprint({
        title: resolvedTitle,
        organization: input.organization,
      }),
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Failed to quick-save opportunity URL.");
  }

  const oppId = created.id as string;

  await Promise.all([
    supabase.from("opportunity_sources").insert({
      user_id: userId,
      opportunity_id: oppId,
      source_type: "quick_save",
      source_url: safeUrl,
      source_label: "Quick Save URL",
    }),
    supabase.from("opportunity_status_history").insert({
      user_id: userId,
      opportunity_id: oppId,
      from_status: null,
      to_status: "saved",
      note:
        enrichmentStatus === "pending_enrichment"
          ? "Saved URL (pending enrichment in Phase 5)"
          : "Quick-saved URL",
    }),
    supabase.from("opportunity_activity").insert({
      user_id: userId,
      opportunity_id: oppId,
      action_type: "opportunity_added",
      summary: `Quick-saved URL "${resolvedTitle}"`,
    }),
  ]);

  if (input.bookmark || input.pin) {
    await upsertBookmark(supabase, userId, oppId, {
      is_pinned: input.pin,
    });
  }

  if (input.notes && input.notes.trim().length > 0) {
    await supabase.from("opportunity_notes").insert({
      user_id: userId,
      opportunity_id: oppId,
      title: "Quick Save Note",
      content: input.notes.trim(),
      note_category: "general",
      is_private: true,
    });
  }

  const [hydrated] = await hydrateOpportunityList(supabase, userId, [
    created as OpportunityRecord,
  ]);
  return hydrated!;
}

export async function updateOpportunity(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string,
  input: UpdateOpportunityInput
): Promise<OpportunityRecord> {
  const { data: existing, error: fetchErr } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .is("deleted_at", null)
    .single();

  if (fetchErr || !existing) {
    throw new Error("Opportunity not found.");
  }

  const patch: Record<string, unknown> = {};
  const scalarFields: Array<keyof UpdateOpportunityInput> = [
    "title",
    "organization",
    "organization_logo_url",
    "category_id",
    "subcategory",
    "short_description",
    "detailed_description",
    "official_website_url",
    "application_url",
    "source_url",
    "discovery_source",
    "education_requirements",
    "degree_requirements",
    "academic_year_requirements",
    "graduation_year_min",
    "graduation_year_max",
    "academic_score_requirements",
    "required_skills",
    "preferred_skills",
    "experience_requirements",
    "location_restrictions",
    "work_authorization_requirements",
    "additional_eligibility",
    "eligibility_status",
    "announcement_date",
    "registration_open_date",
    "deadline_date",
    "deadline_at",
    "deadline_precision",
    "event_start_date",
    "event_end_date",
    "assessment_date",
    "interview_date",
    "result_date",
    "timezone",
    "stipend_text",
    "salary_text",
    "prize_text",
    "registration_fee_text",
    "is_free",
    "currency",
    "duration_text",
    "participation_mode",
    "team_size_text",
    "location_text",
    "travel_requirements",
    "priority",
    "application_status",
    "registration_status",
    "verification_notes",
    "edition",
    "external_listing_id",
    "custom_fields",
  ];

  for (const key of scalarFields) {
    if (input[key] !== undefined) {
      patch[key] = input[key];
    }
  }

  if (input.title !== undefined && existing.enrichment_status === "pending_enrichment") {
    patch.enrichment_status = "complete";
  }

  if (input.application_url !== undefined) {
    patch.normalized_application_url = normalizeUrlForDedupe(input.application_url);
  }
  if (input.source_url !== undefined) {
    patch.normalized_source_url = normalizeUrlForDedupe(input.source_url);
  }
  if (
    input.title !== undefined ||
    input.organization !== undefined ||
    input.edition !== undefined
  ) {
    patch.dedupe_fingerprint = buildDedupeFingerprint({
      title: input.title ?? (existing.title as string),
      organization:
        input.organization !== undefined
          ? input.organization
          : (existing.organization as string | null),
      edition:
        input.edition !== undefined
          ? input.edition
          : (existing.edition as string | null),
    });
  }

  if (input.application_status === "archived") {
    patch.is_archived = true;
    patch.archived_at = new Date().toISOString();
  }

  const { data: updated, error: updateErr } = await supabase
    .from("opportunities")
    .update(patch)
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new Error(updateErr?.message || "Failed to update opportunity.");
  }

  if (input.tag_ids !== undefined) {
    await supabase
      .from("opportunity_tags")
      .delete()
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId);

    if (input.tag_ids.length > 0) {
      await supabase.from("opportunity_tags").insert(
        input.tag_ids.map((tagId) => ({
          user_id: userId,
          opportunity_id: opportunityId,
          tag_id: tagId,
        }))
      );
    }
  }

  const logs: PromiseLike<unknown>[] = [];

  if (
    input.application_status &&
    input.application_status !== existing.application_status
  ) {
    logs.push(
      supabase.from("opportunity_status_history").insert({
        user_id: userId,
        opportunity_id: opportunityId,
        from_status: existing.application_status,
        to_status: input.application_status,
      })
    );
    logs.push(
      supabase.from("opportunity_activity").insert({
        user_id: userId,
        opportunity_id: opportunityId,
        action_type:
          input.application_status === "applied"
            ? "application_submitted"
            : "status_changed",
        summary: `Changed status from "${existing.application_status}" to "${input.application_status}"`,
      })
    );
  } else if (input.priority && input.priority !== existing.priority) {
    logs.push(
      supabase.from("opportunity_activity").insert({
        user_id: userId,
        opportunity_id: opportunityId,
        action_type: "priority_changed",
        summary: `Changed priority from "${existing.priority}" to "${input.priority}"`,
      })
    );
  } else {
    logs.push(
      supabase.from("opportunity_activity").insert({
        user_id: userId,
        opportunity_id: opportunityId,
        action_type: "opportunity_updated",
        summary: `Updated "${updated.title}"`,
      })
    );
  }

  await Promise.all(logs);

  await syncOpportunityToCalendar(supabase, userId, opportunityId).catch(
    () => null
  );

  if (
    input.deadline_date !== undefined ||
    input.deadline_at !== undefined ||
    input.deadline_precision !== undefined
  ) {
    const nextPrecision =
      (updated.deadline_precision as string) === "datetime" &&
      Boolean(updated.deadline_at)
        ? "datetime"
        : "date";
    await recalculateRemindersForDeadlineChange(
      supabase,
      userId,
      "opportunity",
      opportunityId,
      {
        targetPrecision: nextPrecision,
        targetDate: (updated.deadline_date as string | null) ?? null,
        targetAt:
          nextPrecision === "datetime"
            ? (updated.deadline_at as string | null) ?? null
            : null,
      }
    ).catch(() => null);
  }

  const [hydrated] = await hydrateOpportunityList(supabase, userId, [
    updated as OpportunityRecord,
  ]);
  return hydrated!;
}

export async function archiveOpportunity(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<void> {
  const { error } = await supabase
    .from("opportunities")
    .update({ is_archived: true, archived_at: new Date().toISOString() })
    .eq("id", opportunityId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: "opportunity_archived",
    summary: "Archived opportunity",
  });

  await syncOpportunityToCalendar(supabase, userId, opportunityId).catch(
    () => null
  );
}

export async function restoreOpportunity(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<void> {
  const { data: existing } = await supabase
    .from("opportunities")
    .select("application_status")
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .single();

  const nextStatus =
    existing?.application_status === "archived"
      ? "saved"
      : existing?.application_status ?? "saved";

  const { error } = await supabase
    .from("opportunities")
    .update({
      is_archived: false,
      archived_at: null,
      deleted_at: null,
      application_status: nextStatus,
    })
    .eq("id", opportunityId)
    .eq("user_id", userId);

  if (error) throw new Error(error.message);

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: opportunityId,
    action_type: "opportunity_restored",
    summary: "Restored opportunity from archive",
  });

  await syncOpportunityToCalendar(supabase, userId, opportunityId).catch(
    () => null
  );
}

export async function deleteOpportunity(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string,
  permanent = false
): Promise<void> {
  if (!permanent) {
    const { data, error } = await supabase
      .from("opportunities")
      .update({ deleted_at: new Date().toISOString(), is_archived: true })
      .eq("id", opportunityId)
      .eq("user_id", userId)
      .select("id");
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) {
      throw new Error("NOT_FOUND: Opportunity not found.");
    }
    await syncOpportunityToCalendar(supabase, userId, opportunityId).catch(
      () => null
    );
    return;
  }

  // Clean up private attachments from Supabase Storage before permanent delete
  const { data: attachments } = await supabase
    .from("opportunity_attachments")
    .select("storage_bucket, storage_path")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId);

  if (attachments && attachments.length > 0) {
    const paths = attachments.map((a) => a.storage_path as string);
    await supabase.storage.from("opportunity-attachments").remove(paths);
  }

  const { data, error } = await supabase
    .from("opportunities")
    .delete()
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error("NOT_FOUND: Opportunity not found.");
  }
}

export async function mergeOpportunities(
  supabase: SupabaseClient,
  userId: string,
  targetId: string,
  sourceId: string
): Promise<OpportunityRecord> {
  if (targetId === sourceId) {
    throw new Error("Cannot merge an opportunity with itself.");
  }

  const [targetRes, sourceRes] = await Promise.all([
    supabase
      .from("opportunities")
      .select("*")
      .eq("id", targetId)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .single(),
    supabase
      .from("opportunities")
      .select("*")
      .eq("id", sourceId)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .single(),
  ]);

  if (!targetRes.data || !sourceRes.data) {
    throw new Error("Both opportunities must exist to merge.");
  }

  const target = targetRes.data as OpportunityRecord;
  const source = sourceRes.data as OpportunityRecord;

  // Fill null fields on target from source without overwriting existing target values
  const mergedSkills = Array.from(
    new Set([...(target.required_skills ?? []), ...(source.required_skills ?? [])])
  );

  await supabase
    .from("opportunities")
    .update({
      organization: target.organization ?? source.organization,
      short_description: target.short_description ?? source.short_description,
      detailed_description: target.detailed_description ?? source.detailed_description,
      application_url: target.application_url ?? source.application_url,
      source_url: target.source_url ?? source.source_url,
      deadline_date: target.deadline_date ?? source.deadline_date,
      deadline_at: target.deadline_at ?? source.deadline_at,
      deadline_precision:
        target.deadline_precision !== "unknown"
          ? target.deadline_precision
          : source.deadline_precision,
      required_skills: mergedSkills,
    })
    .eq("id", targetId)
    .eq("user_id", userId);

  // Move sources, notes, events, attachments, activity, and preserve bookmarks/tags
  await Promise.all([
    supabase
      .from("opportunity_sources")
      .update({ opportunity_id: targetId })
      .eq("user_id", userId)
      .eq("opportunity_id", sourceId),
    supabase
      .from("opportunity_notes")
      .update({ opportunity_id: targetId })
      .eq("user_id", userId)
      .eq("opportunity_id", sourceId),
    supabase
      .from("opportunity_events")
      .update({ opportunity_id: targetId })
      .eq("user_id", userId)
      .eq("opportunity_id", sourceId),
    supabase
      .from("opportunity_attachments")
      .update({ opportunity_id: targetId })
      .eq("user_id", userId)
      .eq("opportunity_id", sourceId),
    supabase
      .from("opportunity_activity")
      .update({ opportunity_id: targetId })
      .eq("user_id", userId)
      .eq("opportunity_id", sourceId),
  ]);

  const { data: sourceBm } = await supabase
    .from("opportunity_bookmarks")
    .select("*")
    .eq("user_id", userId)
    .eq("opportunity_id", sourceId)
    .maybeSingle();

  if (sourceBm) {
    await upsertBookmark(supabase, userId, targetId, {
      is_pinned: Boolean(sourceBm.is_pinned),
      importance_reason: sourceBm.importance_reason,
    });
  }

  const { data: sourceTags } = await supabase
    .from("opportunity_tags")
    .select("tag_id")
    .eq("user_id", userId)
    .eq("opportunity_id", sourceId);

  if (sourceTags && sourceTags.length > 0) {
    await supabase.from("opportunity_tags").upsert(
      sourceTags.map((t) => ({
        user_id: userId,
        opportunity_id: targetId,
        tag_id: t.tag_id,
      })),
      { onConflict: "opportunity_id,tag_id" }
    );
  }

  await supabase
    .from("opportunities")
    .update({ deleted_at: new Date().toISOString(), is_archived: true })
    .eq("id", sourceId)
    .eq("user_id", userId);

  await supabase.from("opportunity_activity").insert({
    user_id: userId,
    opportunity_id: targetId,
    action_type: "opportunity_merged",
    summary: `Merged duplicate record "${source.title}" into this opportunity`,
  });

  const { data: finalTarget } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", targetId)
    .single();

  const [hydrated] = await hydrateOpportunityList(supabase, userId, [
    finalTarget as OpportunityRecord,
  ]);
  return hydrated!;
}

export async function bulkExecuteOpportunities(
  supabase: SupabaseClient,
  userId: string,
  input: BulkOpportunityInput
): Promise<{ affected: number }> {
  const { ids, action } = input;

  if (action === "change_category" && input.category_id) {
    const { error } = await supabase
      .from("opportunities")
      .update({ category_id: input.category_id })
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw new Error(error.message);
  } else if (action === "change_priority" && input.priority) {
    const { error } = await supabase
      .from("opportunities")
      .update({ priority: input.priority })
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw new Error(error.message);
  } else if (action === "change_status" && input.application_status) {
    const isArch = input.application_status === "archived";
    const { error } = await supabase
      .from("opportunities")
      .update({
        application_status: input.application_status,
        ...(isArch
          ? { is_archived: true, archived_at: new Date().toISOString() }
          : {}),
      })
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw new Error(error.message);
    await supabase.from("opportunity_status_history").insert(
      ids.map((id) => ({
        user_id: userId,
        opportunity_id: id,
        from_status: null,
        to_status: input.application_status!,
        note: "Bulk status update",
      }))
    );
  } else if (action === "add_tags" && input.tag_ids && input.tag_ids.length > 0) {
    const rows = ids.flatMap((oppId) =>
      input.tag_ids!.map((tagId) => ({
        user_id: userId,
        opportunity_id: oppId,
        tag_id: tagId,
      }))
    );
    const { error } = await supabase
      .from("opportunity_tags")
      .upsert(rows, { onConflict: "opportunity_id,tag_id" });
    if (error) throw new Error(error.message);
  } else if (action === "bookmark") {
    const { error } = await supabase.from("opportunity_bookmarks").upsert(
      ids.map((oppId) => ({
        user_id: userId,
        opportunity_id: oppId,
      })),
      { onConflict: "user_id,opportunity_id" }
    );
    if (error) throw new Error(error.message);
  } else if (action === "remove_bookmark") {
    const { error } = await supabase
      .from("opportunity_bookmarks")
      .delete()
      .eq("user_id", userId)
      .in("opportunity_id", ids);
    if (error) throw new Error(error.message);
  } else if (action === "archive") {
    const { error } = await supabase
      .from("opportunities")
      .update({ is_archived: true, archived_at: new Date().toISOString() })
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw new Error(error.message);
  } else if (action === "restore") {
    const { error } = await supabase
      .from("opportunities")
      .update({ is_archived: false, archived_at: null, deleted_at: null })
      .eq("user_id", userId)
      .in("id", ids);
    if (error) throw new Error(error.message);
  } else if (action === "delete") {
    for (const id of ids) {
      await deleteOpportunity(supabase, userId, id, true);
    }
  }

  // Keep deadline intelligence referenced so unused warning never triggers
  void analyzeDeadline;

  return { affected: ids.length };
}
