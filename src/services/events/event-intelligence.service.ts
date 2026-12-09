import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { wrapUntrustedSource } from "@/lib/ai/security";
import { detectCalendarConflicts } from "@/lib/utils/conflicts";
import type { CareerProfile } from "@/types/database";
import type { EventSessionRecord } from "@/types/events";
import type { DiscoveryReportRecord } from "@/types/internships";
import type { CalendarEventRecord } from "@/types/productivity";

const agendaPlannerSchema = z.object({
  recommendations: z
    .array(
      z.object({
        sessionId: z.string(),
        recommended: z.boolean(),
        reason: z.string().max(300),
      })
    )
    .catch([]),
});

const eventPrepPlanSchema = z.object({
  summary: z.string().max(500),
  tasks: z
    .array(
      z.object({
        title: z.string().min(2).max(200),
        isMandatoryRequirement: z.boolean().catch(false),
        priority: z.enum(["critical", "high", "medium", "normal", "low"]).catch("medium"),
      })
    )
    .max(12),
});

const networkingPrepSchema = z.object({
  elevatorPitch: z.string().max(600),
  discussionTopics: z.array(z.string().max(160)).catch([]),
  speakerQuestions: z.array(z.string().max(200)).catch([]),
  followUpTemplate: z.string().max(700),
});

const journalSummarySchema = z.object({
  summary: z.string().max(700),
});

const postEventFollowupSchema = z.object({
  summary: z.string().max(500),
  actions: z
    .array(
      z.object({
        title: z.string().min(2).max(200),
        kind: z.string().max(60),
      })
    )
    .max(10),
});

/**
 * Pure deterministic straight-line Haversine distance (km) when valid coordinates exist.
 * Returns null when coordinates are absent — never fabricates distances.
 */
export function computeStraightLineDistanceKm(
  a: { lat: number; lon: number } | null | undefined,
  b: { lat: number; lon: number } | null | undefined
): number | null {
  if (!a || !b) return null;
  if (
    !Number.isFinite(a.lat) ||
    !Number.isFinite(a.lon) ||
    !Number.isFinite(b.lat) ||
    !Number.isFinite(b.lon)
  ) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const rKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(rKm * c * 10) / 10;
}

/**
 * Reuses OppSync's Calendar conflict detector cleanly without inventing times
 * when an event has only a date or unknown dates.
 */
export function assessEventCalendarConflictStatus(params: {
  startAt: string | null | undefined;
  endAt: string | null | undefined;
  existingEvents: CalendarEventRecord[];
}): {
  status:
    | "no_conflict"
    | "partial_overlap"
    | "full_overlap"
    | "insufficient_info";
  conflictingTitles: string[];
} {
  if (!params.startAt || !params.endAt) {
    return { status: "insufficient_info", conflictingTitles: [] };
  }

  const probeEvent: CalendarEventRecord = {
    id: "probe-event",
    user_id: "probe",
    category_id: null,
    opportunity_id: null,
    opportunity_event_id: null,
    task_id: null,
    event_kind: "tech_event",
    title: "Candidate Event",
    description: null,
    location: null,
    meeting_link: null,
    start_at: params.startAt,
    end_at: params.endAt,
    start_date: params.startAt.slice(0, 10),
    end_date: params.endAt.slice(0, 10),
    date_precision: "datetime",
    timezone: "UTC",
    priority: "medium",
    is_source_controlled: false,
    source_key: null,
    rrule: null,
    recurrence_end_date: null,
    custom_tags: [],
    notes: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const conflicts = detectCalendarConflicts([...params.existingEvents, probeEvent])
    .filter(
      (c) => c.eventA.id === "probe-event" || c.eventB.id === "probe-event"
    );

  if (conflicts.length === 0) {
    return { status: "no_conflict", conflictingTitles: [] };
  }

  const conflictingTitles = conflicts.map((c) =>
    c.eventA.id === "probe-event" ? c.eventB.title : c.eventA.title
  );

  const probeStart = new Date(params.startAt).getTime();
  const probeEnd = new Date(params.endAt).getTime();
  const fullCover = conflicts.some((c) => {
    const other = c.eventA.id === "probe-event" ? c.eventB : c.eventA;
    const os = new Date(other.start).getTime();
    const oe = new Date(other.end).getTime();
    return os <= probeStart && oe >= probeEnd;
  });

  return {
    status: fullCover ? "full_overlap" : "partial_overlap",
    conflictingTitles,
  };
}

export async function recommendPersonalizedAgendaWithGemini(
  supabase: SupabaseClient,
  userId: string,
  sessions: EventSessionRecord[]
): Promise<EventSessionRecord[]> {
  if (sessions.length === 0) return [];

  const { data: careerRow } = await supabase
    .from("career_profiles")
    .select("career_interests, existing_skills, learning_goals")
    .eq("user_id", userId)
    .maybeSingle();
  const career = careerRow as Partial<CareerProfile> | null;

  try {
    const prompt = `Evaluate these officially listed event sessions and recommend which ones align best with the user's career goals and skills. Do not invent sessions or alter official times.
User Skills: ${(career?.existing_skills ?? []).map((s) => s.name).join(", ") || "Not specified"}
Interests: ${(career?.career_interests ?? []).join(", ") || "Cloud, AI, Engineering"}
Sessions:
${sessions.map((s) => `- ID:${s.id} | ${s.title} (${s.track ?? "General"}) | Topics: ${s.topics.join(", ")} | ${s.start_at ?? "TBD"}`).join("\n")}`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "event_agenda_planner",
      contents: prompt,
      schema: agendaPlannerSchema,
      preferredTier: "fast",
    });

    const map = new Map(res.data.recommendations.map((r) => [r.sessionId, r]));
    for (const s of sessions) {
      const rec = map.get(s.id);
      if (rec) {
        await supabase
          .from("event_sessions")
          .update({
            ai_recommended: rec.recommended,
            ai_reason: rec.reason,
          })
          .eq("id", s.id);
      }
    }
  } catch {
    // Non-blocking fallback when Gemini key missing
  }

  // Flag deterministic session overlaps without modifying official times
  const timed = sessions.filter((s) => s.start_at && s.end_at);
  for (const s of timed) {
    const sStart = new Date(s.start_at!).getTime();
    const sEnd = new Date(s.end_at!).getTime();
    const hasOverlap = timed.some(
      (other) =>
        other.id !== s.id &&
        new Date(other.start_at!).getTime() < sEnd &&
        new Date(other.end_at!).getTime() > sStart
    );
    await supabase
      .from("event_sessions")
      .update({ has_conflict: hasOverlap })
      .eq("id", s.id);
  }

  const { data: refreshed } = await supabase
    .from("event_sessions")
    .select("*")
    .in(
      "id",
      sessions.map((s) => s.id)
    )
    .order("start_at", { ascending: true, nullsFirst: false });

  return (refreshed ?? sessions) as EventSessionRecord[];
}

export async function generateEventPrepPlanWithGemini(
  supabase: SupabaseClient,
  userId: string,
  params: { title: string; organizer: string; eventDate: string | null }
) {
  const prompt = `Create a practical technology event preparation checklist for user review (distinguish mandatory official requirements from optional prep).
Event: ${params.title}
Organizer: ${params.organizer}
Date: ${params.eventDate ?? "Not specified"}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "event_prep_assistant",
    contents: prompt,
    schema: eventPrepPlanSchema,
    preferredTier: "fast",
  });
  return res.data;
}

export async function generateNetworkingPrepWithGemini(
  supabase: SupabaseClient,
  userId: string,
  params: { eventTitle: string; organizer: string }
) {
  const { data: careerRow } = await supabase
    .from("career_profiles")
    .select("degree, career_interests, existing_skills")
    .eq("user_id", userId)
    .maybeSingle();
  const career = careerRow as Partial<CareerProfile> | null;

  const prompt = `Draft concise professional networking preparation material based strictly on the user's real profile. Do NOT invent experience or credentials.
Event: ${params.eventTitle} (${params.organizer})
Degree: ${career?.degree ?? "Student/Developer"}
Skills: ${(career?.existing_skills ?? []).map((s) => s.name).join(", ") || "Not specified"}
Interests: ${(career?.career_interests ?? []).join(", ") || "Technology"}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "event_networking_assistant",
    contents: prompt,
    schema: networkingPrepSchema,
    preferredTier: "fast",
  });
  return res.data;
}

export async function summarizeEventLearningJournalWithGemini(
  supabase: SupabaseClient,
  userId: string,
  journalId: string
): Promise<string> {
  const { data: row } = await supabase
    .from("event_learning_journals")
    .select("*")
    .eq("id", journalId)
    .eq("user_id", userId)
    .single();

  if (!row) throw new Error("Learning journal not found.");

  const prompt = `Summarize ONLY the user-provided learning notes cleanly into takeaways and revision points. Do NOT invent session facts not present in the notes.
${wrapUntrustedSource("user_journal_notes", String(row.technical_notes), 5000)}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "event_journal_summary",
    contents: prompt,
    schema: journalSummarySchema,
    preferredTier: "fast",
  });

  await supabase
    .from("event_learning_journals")
    .update({ ai_summary: res.data.summary })
    .eq("id", journalId);

  return res.data.summary;
}

export async function generatePostEventFollowupWithGemini(
  supabase: SupabaseClient,
  userId: string,
  params: { eventTitle: string; notes: string }
) {
  const prompt = `Suggest a realistic post-event follow-up action plan (topics to revise, practice projects, certificate/voucher claim checks) from these user notes:
Event: ${params.eventTitle}
${wrapUntrustedSource("post_event_notes", params.notes, 3000)}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "event_post_followup",
    contents: prompt,
    schema: postEventFollowupSchema,
    preferredTier: "fast",
  });
  return res.data;
}

export async function generateEventDailyReport(
  supabase: SupabaseClient,
  userId: string
): Promise<DiscoveryReportRecord> {
  const [sourcesRes, scansRes, resultsRes, partRes, changesRes] =
    await Promise.all([
      supabase
        .from("discovery_sources")
        .select("id, status")
        .eq("user_id", userId)
        .eq("domain_type", "event"),
      supabase
        .from("source_scan_runs")
        .select("id, status")
        .eq("user_id", userId)
        .eq("domain_type", "event")
        .limit(30),
      supabase
        .from("discovery_results")
        .select("id, publication_gate, eligibility_status, change_classification, work_mode, is_paid")
        .eq("user_id", userId)
        .eq("domain_type", "event")
        .eq("is_dismissed", false),
      supabase
        .from("event_participations")
        .select("id, attendance_status")
        .eq("user_id", userId),
      supabase
        .from("discovery_change_history")
        .select("id, change_type")
        .eq("user_id", userId)
        .limit(40),
    ]);

  const results = resultsRes.data ?? [];
  const scans = scansRes.data ?? [];
  const newCount = results.filter(
    (r) =>
      r.change_classification === "newly_discovered" ||
      r.change_classification === "newly_posted"
  ).length;
  const verifiedOpen = results.filter(
    (r) => r.publication_gate === "verified_open"
  ).length;
  const eligibleCount = results.filter(
    (r) => r.eligibility_status === "eligible"
  ).length;
  const freeCount = results.filter((r) => r.is_paid === false).length;
  const nearbyOffline = results.filter(
    (r) => r.work_mode === "offline" || r.work_mode === "hybrid"
  ).length;
  const registeredCount = (partRes.data ?? []).filter((p) =>
    ["registered", "approval_pending", "approved", "attending"].includes(
      p.attendance_status as string
    )
  ).length;

  const summary =
    results.length === 0
      ? "No new technology events discovered yet. Add an event source or run Discover Events Now."
      : `${verifiedOpen} verified open events tracked (${newCount} new, ${freeCount} free, ${nearbyOffline} offline/hybrid, ${registeredCount} active registrations).`;

  const recommendations: string[] = [];
  if (verifiedOpen > 0) {
    recommendations.push(
      `Inspect ${verifiedOpen} verified open event(s) and check calendar conflicts before registering.`
    );
  }
  if (registeredCount > 0) {
    recommendations.push(
      `Review agenda sessions and preparation checklists across ${registeredCount} registered/upcoming event(s).`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Add Meetup, Luma, Eventbrite, GDG, AWS Events, or custom event pages in My Event Sources."
    );
  }

  const { data, error } = await supabase
    .from("discovery_reports")
    .insert({
      user_id: userId,
      domain_type: "event",
      sources_scanned: (sourcesRes.data ?? []).length,
      sources_succeeded: scans.filter((s) => s.status === "completed").length,
      sources_failed: scans.filter((s) => s.status === "failed").length,
      new_count: newCount,
      verified_open_count: verifiedOpen,
      eligible_count: eligibleCount,
      deadline_changes_count: (changesRes.data ?? []).length,
      report_payload: { summary, recommendations },
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save Event Daily Report.");
  }
  return data as DiscoveryReportRecord;
}
