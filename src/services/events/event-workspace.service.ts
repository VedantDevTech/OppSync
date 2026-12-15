import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SUGGESTED_COMMUNITIES,
  SUGGESTED_EVENT_PLATFORMS,
  SUGGESTED_FLAGSHIP_EVENTS,
} from "@/lib/constants/events";
import { computeDiscoveryResultCounts } from "@/services/discovery/unified-pipeline.service";
import { analyzeDeadline } from "@/lib/utils/deadlines";
import { sanitizeExternalUrl } from "@/lib/utils/dedupe";
import { syncOpportunityToCalendar } from "@/services/calendar.service";
import { ensureUserCategories } from "@/services/category-tag.service";
import {
  generateEventPrepPlanWithGemini,
  generateNetworkingPrepWithGemini,
  generatePostEventFollowupWithGemini,
  recommendPersonalizedAgendaWithGemini,
  summarizeEventLearningJournalWithGemini,
} from "@/services/events/event-intelligence.service";
import { createOpportunity } from "@/services/opportunity.service";
import { createReminder } from "@/services/reminder.service";
import { createTask } from "@/services/task.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type {
  EventApprovalStatus,
  EventAttendanceStatus,
  EventBenefitRecord,
  EventLearningJournalRecord,
  EventParticipationRecord,
  EventPreferencesRecord,
  EventResourceRecord,
  EventSessionRecord,
} from "@/types/events";
import type {
  CompetitionEditionRecord,
  FlagshipCompetitionRecord,
} from "@/types/hackathons";
import type {
  DiscoveryAgentRecord,
  DiscoveryReportRecord,
  DiscoveryResultRecord,
  DiscoverySourceRecord,
  FollowedOrganizationRecord,
  SourceScanRunRecord,
} from "@/types/internships";

export async function getOrCreateEventPreferences(
  supabase: SupabaseClient,
  userId: string
): Promise<EventPreferencesRecord> {
  const { data } = await supabase
    .from("event_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (data) return data as EventPreferencesRecord;

  const [{ data: profile }, { data: career }] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("city, country")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("career_profiles")
      .select("career_interests")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const { data: inserted } = await supabase
    .from("event_preferences")
    .upsert(
      {
        user_id: userId,
        current_city: (profile?.city as string | null) ?? null,
        preferred_cities: profile?.city ? [profile.city as string] : [],
        preferred_countries: profile?.country ? [profile.country as string] : [],
        preferred_topics:
          (career?.career_interests as string[] | undefined) ?? [
            "Artificial Intelligence",
            "Cloud Computing",
          ],
      },
      { onConflict: "user_id" }
    )
    .select("*")
    .single();

  return (inserted ?? {
    user_id: userId,
    current_city: null,
    preferred_cities: [],
    regional_cities: [],
    national_cities: [],
    preferred_states: [],
    preferred_countries: [],
    max_travel_distance_km: 120,
    willing_to_travel: false,
    travel_budget: null,
    accommodation_required: false,
    allow_online: true,
    allow_offline: true,
    allow_hybrid: true,
    free_only: false,
    max_registration_fee: null,
    include_national_flagship_outside_radius: true,
    preferred_topics: ["Artificial Intelligence", "Cloud Computing"],
    preferred_formats: [],
    experience_level: "any",
    weekend_only: false,
    preferred_event_days: [],
    preferred_event_times: null,
    notify_mode: "daily_digest",
    notify_nearby: true,
    notify_corporate: true,
    notify_flagship: true,
    notify_free_workshops: true,
    notify_communities: true,
    notify_schedule_changes: true,
    min_relevance_threshold: 35,
  }) as EventPreferencesRecord;
}

export async function getEventWorkspaceBundle(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  metrics: {
    newlyDiscovered: number;
    verifiedOpen: number;
    nearbyCount: number;
    freeCount: number;
    corporateCount: number;
    communityCount: number;
    universityCount: number;
    closingSoon: number;
    activeSources: number;
    registeredCount: number;
    conflictCount: number;
  };
  results: DiscoveryResultRecord[];
  sources: DiscoverySourceRecord[];
  agents: DiscoveryAgentRecord[];
  organizers: FollowedOrganizationRecord[];
  flagshipSeries: FlagshipCompetitionRecord[];
  participations: EventParticipationRecord[];
  journals: EventLearningJournalRecord[];
  resources: EventResourceRecord[];
  benefits: EventBenefitRecord[];
  preferences: EventPreferencesRecord;
  scanRuns: SourceScanRunRecord[];
  latestReport: DiscoveryReportRecord | null;
  suggestedPlatforms: typeof SUGGESTED_EVENT_PLATFORMS;
  suggestedFlagshipEvents: typeof SUGGESTED_FLAGSHIP_EVENTS;
  suggestedCommunities: typeof SUGGESTED_COMMUNITIES;
}> {
  const [
    resultsRes,
    sourcesRes,
    agentsRes,
    orgsRes,
    seriesRes,
    editionsRes,
    partRes,
    sessionsRes,
    journalsRes,
    resourcesRes,
    benefitsRes,
    prefs,
    scansRes,
    reportRes,
  ] = await Promise.all([
    supabase
      .from("discovery_results")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .eq("is_dismissed", false)
      .order("relevance_score", { ascending: false, nullsFirst: false })
      .order("discovered_at", { ascending: false })
      .limit(150),
    supabase
      .from("discovery_sources")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .order("created_at", { ascending: false }),
    supabase
      .from("discovery_agents")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .order("created_at", { ascending: false }),
    supabase
      .from("followed_organizations")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("flagship_competitions")
      .select("*")
      .eq("user_id", userId)
      .eq("series_domain", "event")
      .order("created_at", { ascending: false }),
    supabase
      .from("competition_editions")
      .select("*")
      .eq("user_id", userId)
      .order("edition_year", { ascending: false, nullsFirst: false }),
    supabase
      .from("event_participations")
      .select(
        "*, opportunity:opportunities(id, title, organization, deadline_date, event_start_date, event_end_date, application_url, priority, location_text, participation_mode, is_free)"
      )
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("event_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("start_at", { ascending: true, nullsFirst: false }),
    supabase
      .from("event_learning_journals")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("event_resources")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("event_benefits")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    getOrCreateEventPreferences(supabase, userId),
    supabase
      .from("source_scan_runs")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .order("started_at", { ascending: false })
      .limit(25),
    supabase
      .from("discovery_reports")
      .select("*")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .order("generated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const results = (resultsRes.data ?? []) as DiscoveryResultRecord[];
  const sources = (sourcesRes.data ?? []) as DiscoverySourceRecord[];
  const editions = (editionsRes.data ?? []) as CompetitionEditionRecord[];
  const flagshipSeries = ((seriesRes.data ?? []) as FlagshipCompetitionRecord[]).map(
    (s) => ({
      ...s,
      editions: editions.filter((e) => e.flagship_competition_id === s.id),
    })
  );
  const sessions = (sessionsRes.data ?? []) as EventSessionRecord[];
  const participations = ((partRes.data ?? []) as EventParticipationRecord[]).map(
    (p) => ({
      ...p,
      sessions: sessions.filter((s) => s.opportunity_id === p.opportunity_id),
    })
  );

  const localPriorityCities = [
    prefs.current_city,
    ...prefs.preferred_cities,
    ...prefs.regional_cities,
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.toLowerCase());

  const nearbyCount = results.filter((r) => {
    if (r.work_mode !== "offline" && r.work_mode !== "hybrid") return false;
    if (localPriorityCities.length === 0) return true;
    const loc = (r.location_text ?? "").toLowerCase();
    return localPriorityCities.some((c) => loc.includes(c));
  }).length;

  const corporateCount = results.filter(
    (r) =>
      (r.extracted_details as { focusCategory?: string })?.focusCategory ===
        "corporate" ||
      /\b(google|microsoft|aws|amazon|nvidia|salesforce|oracle|ibm|adobe|intel|cisco|sap|github)\b/i.test(
        `${r.company_name} ${r.title}`
      )
  ).length;

  const communityCount = results.filter(
    (r) =>
      (r.extracted_details as { focusCategory?: string })?.focusCategory ===
        "community" ||
      /\b(gdg|devfest|user group|cloud club|cncf|meetup|python|react|open source)\b/i.test(
        `${r.company_name} ${r.title}`
      )
  ).length;

  const universityCount = results.filter(
    (r) =>
      (r.extracted_details as { focusCategory?: string })?.focusCategory ===
        "university" ||
      /\b(iit|nit|iiit|iisc|bits|university|college|campus)\b/i.test(
        `${r.company_name} ${r.title} ${r.canonical_url}`
      )
  ).length;

  const closingSoon = results.filter((r) => {
    if (!r.deadline_date) return false;
    const analysis = analyzeDeadline(r, "UTC");
    return (
      analysis.daysRemaining !== null &&
      analysis.daysRemaining >= 0 &&
      analysis.daysRemaining <= 7
    );
  }).length;

  return {
    metrics: {
      newlyDiscovered: results.filter(
        (r) =>
          r.change_classification === "newly_discovered" ||
          r.change_classification === "newly_posted"
      ).length,
      verifiedOpen: computeDiscoveryResultCounts(results).verifiedOpen,
      nearbyCount,
      freeCount: results.filter((r) => r.is_paid === false).length,
      corporateCount,
      communityCount,
      universityCount,
      closingSoon,
      activeSources: sources.filter((s) => s.status !== "paused").length,
      registeredCount: participations.filter((p) =>
        [
          "registered",
          "approval_pending",
          "approved",
          "waitlisted",
          "preparing",
          "attending",
        ].includes(p.attendance_status)
      ).length,
      conflictCount: sessions.filter((s) => s.has_conflict).length,
    },
    results,
    sources,
    agents: (agentsRes.data ?? []) as DiscoveryAgentRecord[],
    organizers: (orgsRes.data ?? []) as FollowedOrganizationRecord[],
    flagshipSeries,
    participations,
    journals: (journalsRes.data ?? []) as EventLearningJournalRecord[],
    resources: (resourcesRes.data ?? []) as EventResourceRecord[],
    benefits: (benefitsRes.data ?? []) as EventBenefitRecord[],
    preferences: prefs,
    scanRuns: (scansRes.data ?? []) as SourceScanRunRecord[],
    latestReport: (reportRes.data as DiscoveryReportRecord | null) ?? null,
    suggestedPlatforms: SUGGESTED_EVENT_PLATFORMS,
    suggestedFlagshipEvents: SUGGESTED_FLAGSHIP_EVENTS,
    suggestedCommunities: SUGGESTED_COMMUNITIES,
  };
}

export async function promoteEventResultToCanonicalOpportunity(
  supabase: SupabaseClient,
  userId: string,
  resultId: string,
  opts: {
    important?: boolean;
    attendanceStatus?: EventAttendanceStatus;
    syncCalendar?: boolean;
    createReminder?: boolean;
  } = {}
): Promise<{ opportunityId: string; participationId: string }> {
  const { data: row } = await supabase
    .from("discovery_results")
    .select("*")
    .eq("id", resultId)
    .eq("user_id", userId)
    .single();

  if (!row) throw new Error("Event discovery result not found.");
  const r = row as DiscoveryResultRecord;
  let oppId = r.saved_opportunity_id;
  const ext = r.extracted_details as Partial<ExtractedOpportunityCandidate>;

  if (!oppId) {
    const categories = await ensureUserCategories(supabase, userId);
    const evCat =
      categories.find(
        (c) =>
          c.slug === "tech-events" ||
          c.slug === "conferences" ||
          c.slug === "workshops"
      ) ?? categories[0];

    const created = await createOpportunity(supabase, userId, {
      title: r.title,
      organization: r.company_name,
      organization_logo_url: null,
      category_id: evCat?.id ?? null,
      subcategory: r.role_category ?? "Tech Event",
      short_description: r.short_summary,
      detailed_description: ext.detailedDescription ?? null,
      official_website_url: sanitizeExternalUrl(ext.officialWebsite ?? null),
      application_url: sanitizeExternalUrl(r.application_url ?? r.canonical_url),
      source_url: sanitizeExternalUrl(r.canonical_url),
      discovery_source: "Event Tracker",
      discovery_method: "autonomous",
      required_skills: ext.eligibility?.requiredSkills ?? [],
      preferred_skills: ext.eligibility?.preferredSkills ?? [],
      eligibility_status: r.eligibility_status,
      deadline_date: r.deadline_date,
      deadline_at: r.deadline_at,
      deadline_precision: r.deadline_precision,
      timezone: "UTC",
      is_free: r.is_paid === false ? true : r.is_paid === true ? false : null,
      location_text: r.location_text,
      participation_mode: r.work_mode,
      priority:
        r.eligibility_status === "eligible" || opts.important ? "high" : "medium",
      application_status:
        opts.attendanceStatus === "registered" ? "applied" : "saved",
      registration_status: r.registration_status,
      external_listing_id: r.external_listing_id,
      bookmark: Boolean(opts.important),
      pin: Boolean(opts.important),
      allow_duplicate: true,
      custom_fields: {},
      tag_ids: [],
      additional_events: [],
    });

    oppId = created.id;

    await supabase
      .from("opportunities")
      .update({
        verification_status: r.verification_status,
        eligibility_reasoning: r.eligibility_reasons,
        skill_match_details: r.skill_match,
        relevance_score: r.relevance_score,
        ai_summary: r.short_summary,
        last_verified_at: r.last_verified_at,
      })
      .eq("id", oppId);

    await supabase
      .from("discovery_results")
      .update({ saved_opportunity_id: oppId })
      .eq("id", r.id);
  }

  const { data: partRow, error: partErr } = await supabase
    .from("event_participations")
    .upsert(
      {
        user_id: userId,
        opportunity_id: oppId,
        discovery_result_id: r.id,
        attendance_status: opts.attendanceStatus ?? "interested",
        payment_status:
          r.is_paid === false ? "free" : r.is_paid === true ? "pending" : "not_applicable",
      },
      { onConflict: "user_id,opportunity_id" }
    )
    .select("id")
    .single();

  if (partErr || !partRow) {
    throw new Error(partErr?.message ?? "Failed to create event attendance record.");
  }

  if (opts.syncCalendar) {
    await syncOpportunityToCalendar(supabase, userId, oppId).catch(() => null);
  }

  if (opts.createReminder && r.deadline_date) {
    await createReminder(supabase, userId, {
      entityType: "opportunity",
      entityId: oppId,
      title: `Event Reminder: ${r.title} (${r.company_name})`,
      category: "Technology Events",
      priority: "high",
      targetPrecision: r.deadline_precision === "datetime" ? "datetime" : "date",
      targetDate: r.deadline_date,
      targetAt: r.deadline_at,
      offsetsMinutes: [3 * 1440, 1440, 120],
      channels: ["in_app"],
    }).catch(() => null);
  }

  return { opportunityId: oppId, participationId: partRow.id as string };
}

export async function applyEventParticipationAction(
  supabase: SupabaseClient,
  userId: string,
  participationId: string,
  payload: Record<string, unknown>
): Promise<{ data: unknown }> {
  const { data: pRow } = await supabase
    .from("event_participations")
    .select(
      "*, opportunity:opportunities(id, title, organization, deadline_date, event_start_date)"
    )
    .eq("id", participationId)
    .eq("user_id", userId)
    .single();

  if (!pRow) throw new Error("Event participation record not found.");
  const part = pRow as EventParticipationRecord;
  const action = String(payload.action);

  if (action === "update_status" && typeof payload.attendanceStatus === "string") {
    const nextStatus = payload.attendanceStatus as EventAttendanceStatus;
    await supabase
      .from("event_participations")
      .update({
        attendance_status: nextStatus,
        approval_status:
          (payload.approvalStatus as EventApprovalStatus | undefined) ??
          part.approval_status,
      })
      .eq("id", part.id);

    await supabase.from("event_participation_history").insert({
      user_id: userId,
      participation_id: part.id,
      previous_status: part.attendance_status,
      new_status: nextStatus,
      note: (payload.statusNote as string | undefined) ?? null,
    });
    return { data: { updated: true, attendanceStatus: nextStatus } };
  }

  if (action === "update_registration") {
    await supabase
      .from("event_participations")
      .update({
        registration_date:
          (payload.registrationDate as string | null) ?? part.registration_date,
        registration_ref:
          (payload.registrationRef as string | null) ?? part.registration_ref,
        ticket_label: (payload.ticketLabel as string | null) ?? part.ticket_label,
        approval_status:
          (payload.approvalStatus as EventApprovalStatus | undefined) ??
          part.approval_status,
        payment_status:
          (payload.paymentStatus as EventParticipationRecord["payment_status"] | undefined) ??
          part.payment_status,
        amount_paid: (payload.amountPaid as string | null) ?? part.amount_paid,
        notes: (payload.notes as string | null) ?? part.notes,
      })
      .eq("id", part.id);
    return { data: { registrationSaved: true } };
  }

  if (action === "save_travel") {
    await supabase
      .from("event_participations")
      .update({
        venue_address: (payload.venueAddress as string | null) ?? part.venue_address,
        map_url: (payload.mapUrl as string | null) ?? part.map_url,
        travel_time_notes:
          (payload.travelTimeNotes as string | null) ?? part.travel_time_notes,
        transport_cost_note:
          (payload.transportCostNote as string | null) ?? part.transport_cost_note,
        departure_at: (payload.departureAt as string | null) ?? part.departure_at,
        accommodation_note:
          (payload.accommodationNote as string | null) ?? part.accommodation_note,
      })
      .eq("id", part.id);
    return { data: { travelSaved: true } };
  }

  if (action === "save_certificate") {
    await supabase
      .from("event_participations")
      .update({
        certificate_title:
          (payload.certificateTitle as string | null) ?? part.certificate_title,
        certificate_issuer:
          (payload.certificateIssuer as string | null) ?? part.certificate_issuer,
        certificate_issue_date:
          (payload.certificateIssueDate as string | null) ??
          part.certificate_issue_date,
        certificate_id_code:
          (payload.certificateIdCode as string | null) ?? part.certificate_id_code,
        certificate_url:
          (payload.certificateUrl as string | null) ?? part.certificate_url,
      })
      .eq("id", part.id);
    return { data: { certificateSaved: true } };
  }

  if (action === "generate_prep_plan") {
    const plan = await generateEventPrepPlanWithGemini(supabase, userId, {
      title: part.opportunity?.title ?? "Tech Event",
      organizer: part.opportunity?.organization ?? "Organizer",
      eventDate:
        part.opportunity?.event_start_date ?? part.opportunity?.deadline_date ?? null,
    });
    await supabase
      .from("event_participations")
      .update({ prep_plan: plan })
      .eq("id", part.id);
    return { data: { prepPlan: plan } };
  }

  if (action === "approve_prep_tasks" && Array.isArray(payload.approvedTasks)) {
    let created = 0;
    for (const t of payload.approvedTasks as Array<{
      title: string;
      dueDate?: string | null;
      priority: "critical" | "high" | "medium" | "normal" | "low";
    }>) {
      await createTask(supabase, userId, {
        title: `${part.opportunity?.title ?? "Event"}: ${t.title}`,
        opportunityId: part.opportunity_id,
        dueDate:
          t.dueDate ??
          part.opportunity?.event_start_date ??
          part.opportunity?.deadline_date ??
          null,
        priority: t.priority,
        tags: ["Event Prep"],
        isMyDay: false,
      });
      created += 1;
    }
    return { data: { createdTasks: created } };
  }

  if (action === "generate_networking") {
    const netPrep = await generateNetworkingPrepWithGemini(supabase, userId, {
      eventTitle: part.opportunity?.title ?? "Tech Event",
      organizer: part.opportunity?.organization ?? "Organizer",
    });
    await supabase
      .from("event_participations")
      .update({ networking_prep: netPrep })
      .eq("id", part.id);
    return { data: { networkingPrep: netPrep } };
  }

  if (action === "add_session") {
    const { data: ses, error } = await supabase
      .from("event_sessions")
      .insert({
        user_id: userId,
        opportunity_id: part.opportunity_id,
        discovery_result_id: part.discovery_result_id,
        title: String(payload.sessionTitle || "Session"),
        speaker_name: (payload.speakerName as string | null) ?? null,
        track: (payload.sessionTrack as string | null) ?? null,
        start_at: (payload.sessionStartAt as string | null) ?? null,
        end_at: (payload.sessionEndAt as string | null) ?? null,
        topics: Array.isArray(payload.sessionTopics) ? payload.sessionTopics : [],
        is_selected: true,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: ses };
  }

  if (action === "toggle_session" && typeof payload.sessionId === "string") {
    const { data: existing } = await supabase
      .from("event_sessions")
      .select("is_selected")
      .eq("id", payload.sessionId)
      .eq("user_id", userId)
      .single();
    if (existing) {
      await supabase
        .from("event_sessions")
        .update({ is_selected: !existing.is_selected })
        .eq("id", payload.sessionId);
    }
    return { data: { toggled: true } };
  }

  if (action === "plan_agenda") {
    const { data: oppSessions } = await supabase
      .from("event_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", part.opportunity_id);
    const updated = await recommendPersonalizedAgendaWithGemini(
      supabase,
      userId,
      (oppSessions ?? []) as EventSessionRecord[]
    );
    return { data: updated };
  }

  if (action === "sync_sessions_calendar") {
    const { data: selectedSessions } = await supabase
      .from("event_sessions")
      .select("*")
      .eq("user_id", userId)
      .eq("opportunity_id", part.opportunity_id)
      .eq("is_selected", true)
      .is("calendar_event_id", null);

    let synced = 0;
    for (const s of (selectedSessions ?? []) as EventSessionRecord[]) {
      const { data: ce } = await supabase
        .from("calendar_events")
        .insert({
          user_id: userId,
          opportunity_id: part.opportunity_id,
          event_kind: "tech_event",
          title: `${part.opportunity?.title ?? "Event"}: ${s.title}`,
          location: s.room_or_venue,
          start_at: s.start_at,
          end_at: s.end_at,
          start_date: s.start_at ? s.start_at.slice(0, 10) : part.opportunity?.event_start_date,
          end_date: s.end_at ? s.end_at.slice(0, 10) : part.opportunity?.event_start_date,
          date_precision: s.start_at ? "datetime" : "date",
          timezone: "UTC",
          priority: "medium",
        })
        .select("id")
        .single();
      if (ce) {
        await supabase
          .from("event_sessions")
          .update({ calendar_event_id: ce.id })
          .eq("id", s.id);
        synced += 1;
      }
    }
    return { data: { syncedSessions: synced } };
  }

  if (action === "add_journal") {
    const { data: jrn, error } = await supabase
      .from("event_learning_journals")
      .insert({
        user_id: userId,
        participation_id: part.id,
        opportunity_id: part.opportunity_id,
        technical_notes: String(payload.technicalNotes || ""),
        topics_learned: Array.isArray(payload.topicsLearned)
          ? payload.topicsLearned
          : [],
        important_concepts: (payload.importantConcepts as string | null) ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: jrn };
  }

  if (action === "summarize_journal" && typeof payload.journalId === "string") {
    const summary = await summarizeEventLearningJournalWithGemini(
      supabase,
      userId,
      payload.journalId
    );
    return { data: { summary } };
  }

  if (action === "generate_followup") {
    const { data: journals } = await supabase
      .from("event_learning_journals")
      .select("technical_notes")
      .eq("user_id", userId)
      .eq("opportunity_id", part.opportunity_id);
    const notes =
      (journals ?? []).map((j) => j.technical_notes as string).join("\n") ||
      part.notes ||
      "Attended technology event sessions.";
    const plan = await generatePostEventFollowupWithGemini(supabase, userId, {
      eventTitle: part.opportunity?.title ?? "Tech Event",
      notes,
    });
    await supabase
      .from("event_participations")
      .update({ post_event_followup: plan })
      .eq("id", part.id);
    return { data: plan };
  }

  if (action === "approve_followup_tasks" && Array.isArray(payload.approvedTasks)) {
    let created = 0;
    for (const t of payload.approvedTasks as Array<{
      title: string;
      dueDate?: string | null;
      priority: "critical" | "high" | "medium" | "normal" | "low";
    }>) {
      await createTask(supabase, userId, {
        title: t.title,
        opportunityId: part.opportunity_id,
        dueDate: t.dueDate ?? null,
        priority: t.priority,
        tags: ["Post-Event Followup"],
        isMyDay: false,
      });
      created += 1;
    }
    return { data: { createdTasks: created } };
  }

  if (action === "add_resource") {
    const { data: res, error } = await supabase
      .from("event_resources")
      .insert({
        user_id: userId,
        opportunity_id: part.opportunity_id,
        title: String(payload.resourceTitle || "Event Resource"),
        resource_type: String(payload.resourceType || "documentation"),
        url: (payload.resourceUrl as string | null) ?? null,
        notes: (payload.notes as string | null) ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return { data: res };
  }

  if (action === "add_benefit") {
    const { data: ben, error } = await supabase
      .from("event_benefits")
      .insert({
        user_id: userId,
        opportunity_id: part.opportunity_id,
        benefit_type: String(payload.benefitType || "other"),
        title: String(payload.benefitTitle || "Event Benefit"),
        claim_deadline: (payload.claimDeadline as string | null) ?? null,
        expiry_date: (payload.expiryDate as string | null) ?? null,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);

    if (payload.claimDeadline) {
      await createReminder(supabase, userId, {
        entityType: "opportunity",
        entityId: part.opportunity_id,
        title: `Claim Deadline: ${String(payload.benefitTitle || "Benefit")}`,
        category: "Event Benefits",
        priority: "high",
        targetPrecision: "date",
        targetDate: String(payload.claimDeadline),
        offsetsMinutes: [3 * 1440, 1440],
        channels: ["in_app"],
      }).catch(() => null);
    }

    return { data: ben };
  }

  throw new Error("Unsupported event participation action.");
}
