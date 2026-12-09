import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_CALENDAR_CATEGORIES } from "@/lib/constants/productivity";
import { detectCalendarConflicts } from "@/lib/utils/conflicts";
import { eventsToIcsString, parseIcsCalendar } from "@/lib/utils/ics";
import { expandRRuleOccurrences } from "@/lib/utils/recurrence";
import type {
  CalendarCategory,
  CalendarDatePrecision,
  CalendarEventKind,
  CalendarEventRecord,
  CalendarIntegrationRecord,
  CalendarPreferences,
  ScheduleConflict,
} from "@/types/productivity";
import type { OpportunityPriority, OpportunityRecord } from "@/types/opportunities";

export class CalendarServiceError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function ensureCalendarInitialized(
  supabase: SupabaseClient,
  userId: string,
  defaultTimezone = "UTC"
): Promise<{
  categories: CalendarCategory[];
  preferences: CalendarPreferences;
}> {
  const { data: existingCats } = await supabase
    .from("calendar_categories")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true });

  let categories = (existingCats ?? []) as CalendarCategory[];

  if (categories.length === 0) {
    const seedRows = DEFAULT_CALENDAR_CATEGORIES.map((c) => ({
      user_id: userId,
      slug: c.slug,
      name: c.name,
      icon: c.icon,
      color: c.color,
      sort_order: c.sort_order,
      is_visible: true,
      is_system: true,
    }));

    const { data: inserted } = await supabase
      .from("calendar_categories")
      .upsert(seedRows, { onConflict: "user_id,slug" })
      .select("*")
      .order("sort_order", { ascending: true });

    categories = (inserted ?? []) as CalendarCategory[];
  }

  const { data: existingPref } = await supabase
    .from("calendar_preferences")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  let preferences = existingPref as CalendarPreferences | null;
  if (!preferences) {
    const { data: createdPref } = await supabase
      .from("calendar_preferences")
      .upsert(
        {
          user_id: userId,
          default_view: "dayGridMonth",
          timezone: defaultTimezone || "UTC",
          auto_sync_opportunities: true,
          sidebar_collapsed: false,
          week_starts_on: 1,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();
    preferences = (createdPref ?? {
      user_id: userId,
      default_view: "dayGridMonth",
      timezone: defaultTimezone || "UTC",
      auto_sync_opportunities: true,
      sidebar_collapsed: false,
      week_starts_on: 1,
    }) as CalendarPreferences;
  }

  return { categories, preferences };
}

interface RecurrenceExceptionRow {
  id: string;
  event_id: string;
  occurrence_date: string;
  exception_type: "cancelled" | "modified";
  override_payload: Record<string, unknown>;
}

export async function listCalendarBundle(
  supabase: SupabaseClient,
  userId: string,
  params: {
    rangeStart?: string;
    rangeEnd?: string;
    categoryId?: string;
    eventKind?: string;
    priority?: string;
    search?: string;
    respectCategoryVisibility?: boolean;
  } = {}
): Promise<{
  categories: CalendarCategory[];
  preferences: CalendarPreferences;
  googleIntegration: CalendarIntegrationRecord | null;
  events: CalendarEventRecord[];
  conflicts: ScheduleConflict[];
}> {
  const { categories, preferences } = await ensureCalendarInitialized(
    supabase,
    userId
  );

  const now = new Date();
  const rangeStart = params.rangeStart
    ? new Date(params.rangeStart)
    : new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const rangeEnd = params.rangeEnd
    ? new Date(params.rangeEnd)
    : new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59);

  const [eventsRes, exceptionsRes, integrationRes] = await Promise.all([
    supabase
      .from("calendar_events")
      .select("*")
      .eq("user_id", userId)
      .order("start_date", { ascending: true, nullsFirst: false })
      .order("start_at", { ascending: true, nullsFirst: false }),
    supabase
      .from("recurrence_exceptions")
      .select("*")
      .eq("user_id", userId),
    supabase
      .from("calendar_integrations")
      .select("*")
      .eq("user_id", userId)
      .eq("provider", "google_calendar")
      .maybeSingle(),
  ]);

  const catMap = new Map<string, CalendarCategory>();
  for (const c of categories) {
    catMap.set(c.id, c);
  }

  const exceptionsByEvent = new Map<string, Map<string, RecurrenceExceptionRow>>();
  for (const ex of (exceptionsRes.data ?? []) as RecurrenceExceptionRow[]) {
    let inner = exceptionsByEvent.get(ex.event_id);
    if (!inner) {
      inner = new Map();
      exceptionsByEvent.set(ex.event_id, inner);
    }
    inner.set(ex.occurrence_date, ex);
  }

  const rawEvents = (eventsRes.data ?? []) as CalendarEventRecord[];
  const expanded: CalendarEventRecord[] = [];

  for (const ev of rawEvents) {
    const category = ev.category_id ? catMap.get(ev.category_id) ?? null : null;
    if (
      params.respectCategoryVisibility !== false &&
      category &&
      !category.is_visible
    ) {
      continue;
    }
    if (params.categoryId && ev.category_id !== params.categoryId) continue;
    if (params.eventKind && ev.event_kind !== params.eventKind) continue;
    if (params.priority && ev.priority !== params.priority) continue;
    if (params.search) {
      const q = params.search.toLowerCase();
      const hay = `${ev.title} ${ev.description ?? ""} ${ev.location ?? ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    if (!ev.rrule) {
      expanded.push({ ...ev, category });
      continue;
    }

    const baseStartIso =
      ev.start_at ?? (ev.start_date ? `${ev.start_date}T09:00:00Z` : null);
    if (!baseStartIso) {
      expanded.push({ ...ev, category });
      continue;
    }

    const occurrences = expandRRuleOccurrences({
      rruleStr: ev.rrule,
      dtStartIso: baseStartIso,
      rangeStart,
      rangeEnd,
      maxInstances: 150,
    });

    const durationMs =
      ev.start_at && ev.end_at
        ? Math.max(15 * 60_000, new Date(ev.end_at).getTime() - new Date(ev.start_at).getTime())
        : 60 * 60_000;

    const exMap = exceptionsByEvent.get(ev.id);

    for (const occDate of occurrences) {
      const ymd = occDate.toISOString().slice(0, 10);
      if (ev.recurrence_end_date && ymd > ev.recurrence_end_date) continue;

      const ex = exMap?.get(ymd);
      if (ex?.exception_type === "cancelled") continue;

      const occStartIso = occDate.toISOString();
      const occEndIso = new Date(occDate.getTime() + durationMs).toISOString();

      const overrides = (ex?.override_payload ?? {}) as Partial<CalendarEventRecord>;

      expanded.push({
        ...ev,
        ...overrides,
        id: `${ev.id}::${ymd}`,
        category,
        start_date:
          ev.date_precision === "datetime" ? ev.start_date : (overrides.start_date ?? ymd),
        end_date:
          ev.date_precision === "datetime" ? ev.end_date : (overrides.end_date ?? ymd),
        start_at:
          ev.date_precision === "datetime"
            ? (overrides.start_at ?? occStartIso)
            : null,
        end_at:
          ev.date_precision === "datetime"
            ? (overrides.end_at ?? occEndIso)
            : null,
        is_recurring_instance: true,
        occurrence_date: ymd,
      });
    }
  }

  const conflicts = detectCalendarConflicts(expanded);

  return {
    categories,
    preferences,
    googleIntegration: (integrationRes.data ?? null) as CalendarIntegrationRecord | null,
    events: expanded,
    conflicts,
  };
}

export async function createCalendarEvent(
  supabase: SupabaseClient,
  userId: string,
  input: {
    categoryId?: string | null;
    opportunityId?: string | null;
    taskId?: string | null;
    title: string;
    description?: string | null;
    eventKind?: CalendarEventKind;
    datePrecision?: CalendarDatePrecision;
    startDate?: string | null;
    endDate?: string | null;
    startAt?: string | null;
    endAt?: string | null;
    timezone?: string;
    location?: string | null;
    meetingLink?: string | null;
    priority?: OpportunityPriority;
    rrule?: string | null;
    recurrenceEndDate?: string | null;
    customTags?: string[];
    notes?: string | null;
    sourceKey?: string | null;
    isSourceControlled?: boolean;
  }
): Promise<CalendarEventRecord> {
  const { categories, preferences } = await ensureCalendarInitialized(
    supabase,
    userId,
    input.timezone ?? "UTC"
  );

  const precision: CalendarDatePrecision = input.datePrecision ?? "datetime";
  let startDate = input.startDate ?? null;
  let endDate = input.endDate ?? startDate;
  let startAt = input.startAt ?? null;
  let endAt = input.endAt ?? null;

  if (precision === "datetime") {
    if (!startAt) {
      throw new CalendarServiceError("Timed events require a start date and time.");
    }
    if (!endAt) {
      endAt = new Date(new Date(startAt).getTime() + 60 * 60_000).toISOString();
    }
    startDate = startAt.slice(0, 10);
    endDate = endAt.slice(0, 10);
  } else {
    if (!startDate) {
      throw new CalendarServiceError("Date-only and all-day events require a date.");
    }
    endDate = endDate ?? startDate;
    startAt = null;
    endAt = null;
  }

  let resolvedCategoryId = input.categoryId ?? null;
  if (!resolvedCategoryId && categories.length > 0) {
    const slugHint = mapEventKindToCategorySlug(input.eventKind ?? "personal");
    const matched = categories.find((c) => c.slug === slugHint);
    resolvedCategoryId = matched?.id ?? categories[0]?.id ?? null;
  }

  const { data, error } = await supabase
    .from("calendar_events")
    .insert({
      user_id: userId,
      category_id: resolvedCategoryId,
      opportunity_id: input.opportunityId ?? null,
      task_id: input.taskId ?? null,
      title: input.title,
      description: input.description ?? null,
      event_kind: input.eventKind ?? "personal",
      date_precision: precision,
      start_date: startDate,
      end_date: endDate,
      start_at: startAt,
      end_at: endAt,
      timezone: input.timezone ?? preferences.timezone ?? "UTC",
      location: input.location ?? null,
      meeting_link: input.meetingLink ?? null,
      priority: input.priority ?? "normal",
      is_source_controlled: input.isSourceControlled ?? false,
      source_key: input.sourceKey ?? null,
      rrule: input.rrule ?? null,
      recurrence_end_date: input.recurrenceEndDate ?? null,
      custom_tags: input.customTags ?? [],
      notes: input.notes ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new CalendarServiceError(
      error?.message ?? "Failed to create calendar event.",
      500
    );
  }

  return data as CalendarEventRecord;
}

export async function updateCalendarEvent(
  supabase: SupabaseClient,
  userId: string,
  rawId: string,
  input: {
    categoryId?: string | null;
    title?: string;
    description?: string | null;
    eventKind?: CalendarEventKind;
    datePrecision?: CalendarDatePrecision;
    startDate?: string | null;
    endDate?: string | null;
    startAt?: string | null;
    endAt?: string | null;
    timezone?: string;
    location?: string | null;
    meetingLink?: string | null;
    priority?: OpportunityPriority;
    rrule?: string | null;
    recurrenceEndDate?: string | null;
    customTags?: string[];
    notes?: string | null;
    occurrenceDate?: string | null;
    recurrenceScope?: "single" | "series";
  }
): Promise<CalendarEventRecord> {
  const [masterId, inlineOccDate] = rawId.split("::");
  const occurrenceDate = input.occurrenceDate ?? inlineOccDate ?? null;

  const { data: existing, error: fetchError } = await supabase
    .from("calendar_events")
    .select("*")
    .eq("id", masterId)
    .eq("user_id", userId)
    .single();

  if (fetchError || !existing) {
    throw new CalendarServiceError("Calendar event not found.", 404);
  }

  const event = existing as CalendarEventRecord;
  const attemptsDateChange =
    input.startDate !== undefined ||
    input.endDate !== undefined ||
    input.startAt !== undefined ||
    input.endAt !== undefined ||
    input.datePrecision !== undefined;

  if (event.is_source_controlled && attemptsDateChange) {
    throw new CalendarServiceError(
      "Official opportunity deadlines are locked on the calendar. Update the linked opportunity record instead.",
      409
    );
  }

  if (event.rrule && input.recurrenceScope === "single" && occurrenceDate) {
    const overridePayload: Record<string, unknown> = {};
    if (input.title !== undefined) overridePayload.title = input.title;
    if (input.description !== undefined) overridePayload.description = input.description;
    if (input.startDate !== undefined) overridePayload.start_date = input.startDate;
    if (input.endDate !== undefined) overridePayload.end_date = input.endDate;
    if (input.startAt !== undefined) overridePayload.start_at = input.startAt;
    if (input.endAt !== undefined) overridePayload.end_at = input.endAt;
    if (input.location !== undefined) overridePayload.location = input.location;
    if (input.notes !== undefined) overridePayload.notes = input.notes;

    const { error: exErr } = await supabase.from("recurrence_exceptions").upsert(
      {
        user_id: userId,
        event_id: masterId,
        occurrence_date: occurrenceDate,
        exception_type: "modified",
        override_payload: overridePayload,
      },
      { onConflict: "event_id,occurrence_date" }
    );
    if (exErr) {
      throw new CalendarServiceError(exErr.message, 500);
    }
    return { ...event, ...(overridePayload as Partial<CalendarEventRecord>) };
  }

  const patch: Record<string, unknown> = {};
  if (input.categoryId !== undefined) patch.category_id = input.categoryId;
  if (input.title !== undefined) patch.title = input.title;
  if (input.description !== undefined) patch.description = input.description;
  if (input.eventKind !== undefined) patch.event_kind = input.eventKind;
  if (input.datePrecision !== undefined) patch.date_precision = input.datePrecision;
  if (input.startDate !== undefined) patch.start_date = input.startDate;
  if (input.endDate !== undefined) patch.end_date = input.endDate;
  if (input.startAt !== undefined) patch.start_at = input.startAt;
  if (input.endAt !== undefined) patch.end_at = input.endAt;
  if (input.timezone !== undefined) patch.timezone = input.timezone;
  if (input.location !== undefined) patch.location = input.location;
  if (input.meetingLink !== undefined) patch.meeting_link = input.meetingLink;
  if (input.priority !== undefined) patch.priority = input.priority;
  if (input.rrule !== undefined) patch.rrule = input.rrule;
  if (input.recurrenceEndDate !== undefined) patch.recurrence_end_date = input.recurrenceEndDate;
  if (input.customTags !== undefined) patch.custom_tags = input.customTags;
  if (input.notes !== undefined) patch.notes = input.notes;

  const { data: updated, error: updateErr } = await supabase
    .from("calendar_events")
    .update(patch)
    .eq("id", masterId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (updateErr || !updated) {
    throw new CalendarServiceError(
      updateErr?.message ?? "Failed to update calendar event.",
      500
    );
  }

  return updated as CalendarEventRecord;
}

export async function deleteCalendarEvent(
  supabase: SupabaseClient,
  userId: string,
  rawId: string,
  opts: { scope?: "single" | "series"; occurrenceDate?: string | null } = {}
): Promise<{ deleted: boolean }> {
  const [masterId, inlineOccDate] = rawId.split("::");
  const occurrenceDate = opts.occurrenceDate ?? inlineOccDate ?? null;

  if (opts.scope === "single" && occurrenceDate) {
    const { data: ownedEvent } = await supabase
      .from("calendar_events")
      .select("id")
      .eq("id", masterId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!ownedEvent) {
      throw new CalendarServiceError("Calendar event not found.", 404);
    }

    const { error } = await supabase.from("recurrence_exceptions").upsert(
      {
        user_id: userId,
        event_id: masterId,
        occurrence_date: occurrenceDate,
        exception_type: "cancelled",
        override_payload: {},
      },
      { onConflict: "event_id,occurrence_date" }
    );
    if (error) throw new CalendarServiceError(error.message, 500);
    return { deleted: true };
  }

  const { data, error } = await supabase
    .from("calendar_events")
    .delete()
    .eq("id", masterId)
    .eq("user_id", userId)
    .select("id");

  if (error) throw new CalendarServiceError(error.message, 500);
  if (!data || data.length === 0) {
    throw new CalendarServiceError("Calendar event not found.", 404);
  }
  return { deleted: true };
}

export async function syncOpportunityToCalendar(
  supabase: SupabaseClient,
  userId: string,
  opportunityId: string
): Promise<{ syncedCount: number }> {
  const { data: oppRow } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", opportunityId)
    .eq("user_id", userId)
    .maybeSingle();

  const opp = oppRow as OpportunityRecord | null;
  if (
    !opp ||
    opp.deleted_at ||
    opp.is_archived ||
    opp.application_status === "archived"
  ) {
    await supabase
      .from("calendar_events")
      .delete()
      .eq("user_id", userId)
      .eq("opportunity_id", opportunityId)
      .like("source_key", `opp:${opportunityId}:%`);
    return { syncedCount: 0 };
  }

  const { categories, preferences } = await ensureCalendarInitialized(
    supabase,
    userId
  );

  const findCategoryId = (slug: string): string | null =>
    categories.find((c) => c.slug === slug)?.id ?? categories[0]?.id ?? null;

  const isSourceControlled =
    opp.verification_status === "officially_verified" ||
    opp.discovery_method !== "manual";

  const desiredEntries: Array<{
    source_key: string;
    title: string;
    event_kind: CalendarEventKind;
    category_id: string | null;
    date_precision: CalendarDatePrecision;
    start_date: string | null;
    end_date: string | null;
    start_at: string | null;
    end_at: string | null;
    opportunity_event_id: string | null;
    description: string | null;
  }> = [];

  // 1. Primary deadline (strict date-only fidelity if time not provided!)
  if (opp.deadline_at && opp.deadline_precision === "datetime") {
    const startAt = new Date(opp.deadline_at).toISOString();
    const endAt = new Date(new Date(opp.deadline_at).getTime() + 60 * 60_000).toISOString();
    desiredEntries.push({
      source_key: `opp:${opp.id}:deadline`,
      title: `Deadline: ${opp.title}`,
      event_kind: "opportunity_deadline",
      category_id: findCategoryId(
        opp.subcategory?.toLowerCase().includes("hackathon")
          ? "hackathon-deadlines"
          : "internship-deadlines"
      ),
      date_precision: "datetime",
      start_date: startAt.slice(0, 10),
      end_date: endAt.slice(0, 10),
      start_at: startAt,
      end_at: endAt,
      opportunity_event_id: null,
      description: opp.organization
        ? `${opp.organization} — official submission deadline`
        : "Opportunity deadline",
    });
  } else if (opp.deadline_date) {
    desiredEntries.push({
      source_key: `opp:${opp.id}:deadline`,
      title: `Deadline: ${opp.title}`,
      event_kind: "opportunity_deadline",
      category_id: findCategoryId(
        opp.subcategory?.toLowerCase().includes("hackathon")
          ? "hackathon-deadlines"
          : "internship-deadlines"
      ),
      date_precision: "date",
      start_date: opp.deadline_date,
      end_date: opp.deadline_date,
      start_at: null,
      end_at: null,
      opportunity_event_id: null,
      description: opp.organization
        ? `${opp.organization} — date-only deadline (closing time not specified)`
        : "Date-only deadline (closing time not specified)",
    });
  }

  // 2. Registration open date
  if (opp.registration_open_date) {
    desiredEntries.push({
      source_key: `opp:${opp.id}:reg_open`,
      title: `Registration Opens: ${opp.title}`,
      event_kind: "registration_open",
      category_id: findCategoryId("registration-deadlines"),
      date_precision: "date",
      start_date: opp.registration_open_date,
      end_date: opp.registration_open_date,
      start_at: null,
      end_at: null,
      opportunity_event_id: null,
      description: opp.organization ?? null,
    });
  }

  // 3. Opportunity sub-events (interviews, assessments, rounds)
  const { data: oppEvents } = await supabase
    .from("opportunity_events")
    .select("id, event_kind, title, event_date, event_at, precision, location, meeting_link, notes")
    .eq("opportunity_id", opportunityId)
    .eq("user_id", userId);

  for (const oe of oppEvents ?? []) {
    const row = oe as {
      id: string;
      event_kind: string;
      title: string;
      event_date: string | null;
      event_at: string | null;
      precision: string;
      location: string | null;
      meeting_link: string | null;
      notes: string | null;
    };
    const isDatetime = row.precision === "datetime" && Boolean(row.event_at);
    const kind: CalendarEventKind =
      row.event_kind === "interview"
        ? "interview"
        : row.event_kind === "assessment"
        ? "assessment"
        : "opportunity_deadline";
    const catSlug =
      kind === "interview"
        ? "interviews"
        : kind === "assessment"
        ? "online-assessments"
        : "job-applications";

    if (!isDatetime && !row.event_date) continue;

    desiredEntries.push({
      source_key: `opp:${opp.id}:event:${row.id}`,
      title: `${row.title} — ${opp.title}`,
      event_kind: kind,
      category_id: findCategoryId(catSlug),
      date_precision: isDatetime ? "datetime" : "date",
      start_date: isDatetime
        ? new Date(row.event_at!).toISOString().slice(0, 10)
        : row.event_date,
      end_date: isDatetime
        ? new Date(row.event_at!).toISOString().slice(0, 10)
        : row.event_date,
      start_at: isDatetime ? new Date(row.event_at!).toISOString() : null,
      end_at: isDatetime
        ? new Date(new Date(row.event_at!).getTime() + 60 * 60_000).toISOString()
        : null,
      opportunity_event_id: row.id,
      description: row.notes ?? null,
    });
  }

  // Remove stale synced rows for this opportunity
  const { data: existingSynced } = await supabase
    .from("calendar_events")
    .select("id, source_key")
    .eq("user_id", userId)
    .eq("opportunity_id", opportunityId)
    .like("source_key", `opp:${opp.id}:%`);

  const desiredKeys = new Set(desiredEntries.map((d) => d.source_key));
  const staleIds = (existingSynced ?? [])
    .filter((r) => r.source_key && !desiredKeys.has(r.source_key as string))
    .map((r) => r.id as string);

  if (staleIds.length > 0) {
    await supabase
      .from("calendar_events")
      .delete()
      .in("id", staleIds)
      .eq("user_id", userId);
  }

  if (desiredEntries.length > 0) {
    const upsertRows = desiredEntries.map((entry) => ({
      user_id: userId,
      category_id: entry.category_id,
      opportunity_id: opp.id,
      opportunity_event_id: entry.opportunity_event_id,
      title: entry.title,
      description: entry.description,
      event_kind: entry.event_kind,
      date_precision: entry.date_precision,
      start_date: entry.start_date,
      end_date: entry.end_date,
      start_at: entry.start_at,
      end_at: entry.end_at,
      timezone: opp.timezone || preferences.timezone || "UTC",
      location: opp.location_text,
      meeting_link: opp.application_url ?? opp.official_website_url,
      priority: opp.priority,
      is_source_controlled: isSourceControlled,
      source_key: entry.source_key,
    }));

    await supabase
      .from("calendar_events")
      .upsert(upsertRows, { onConflict: "user_id,source_key" });
  }

  return { syncedCount: desiredEntries.length };
}

export async function syncAllOpportunitiesToCalendar(
  supabase: SupabaseClient,
  userId: string
): Promise<{ syncedOpportunities: number; syncedEvents: number }> {
  const { data: opps } = await supabase
    .from("opportunities")
    .select("id")
    .eq("user_id", userId)
    .eq("is_archived", false)
    .is("deleted_at", null)
    .neq("application_status", "archived");

  let syncedEvents = 0;
  for (const opp of opps ?? []) {
    const res = await syncOpportunityToCalendar(supabase, userId, opp.id as string);
    syncedEvents += res.syncedCount;
  }

  return { syncedOpportunities: (opps ?? []).length, syncedEvents };
}

export async function importIcsToCalendar(
  supabase: SupabaseClient,
  userId: string,
  icsContent: string,
  categoryId?: string | null
): Promise<{ imported: number; errors: string[] }> {
  const parsed = parseIcsCalendar(icsContent);
  let imported = 0;

  for (const ev of parsed.events) {
    await createCalendarEvent(supabase, userId, {
      categoryId: categoryId ?? null,
      title: ev.title,
      description: ev.description,
      eventKind: "personal",
      datePrecision: ev.datePrecision,
      startDate: ev.startDate,
      endDate: ev.endDate,
      startAt: ev.startAt,
      endAt: ev.endAt,
      timezone: ev.timezone,
      location: ev.location,
      rrule: ev.rrule,
    });
    imported += 1;
  }

  return { imported, errors: parsed.errors };
}

export async function exportCalendarAsIcs(
  supabase: SupabaseClient,
  userId: string
): Promise<string> {
  const { data } = await supabase
    .from("calendar_events")
    .select("*")
    .eq("user_id", userId)
    .order("start_date", { ascending: true, nullsFirst: false });

  return eventsToIcsString((data ?? []) as CalendarEventRecord[]);
}

export function mapEventKindToCategorySlug(kind: CalendarEventKind): string {
  switch (kind) {
    case "opportunity_deadline":
      return "internship-deadlines";
    case "registration_open":
      return "registration-deadlines";
    case "assessment":
      return "online-assessments";
    case "interview":
      return "interviews";
    case "hackathon_event":
      return "hackathon-events";
    case "competition":
      return "competitions";
    case "tech_event":
      return "technology-events";
    case "certification_exam":
      return "certification-exams";
    case "voucher_expiry":
      return "certification-vouchers";
    case "university_exam":
      return "university-exams";
    case "learning_session":
      return "learning-sessions";
    case "dsa_practice":
      return "dsa-practice";
    case "revision_session":
      return "revision-sessions";
    case "project_milestone":
      return "project-milestones";
    case "task_block":
      return "daily-tasks";
    case "meeting":
      return "meetings";
    default:
      return "personal-events";
  }
}
