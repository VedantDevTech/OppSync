import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { computeContentFingerprint, wrapUntrustedSource } from "@/lib/ai/security";
import {
  collectFlagshipOfficialEvidence,
  executeTwoStageDiscovery,
} from "@/services/discovery/hybrid-discovery.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import { verifyExtractedOpportunity } from "@/services/ai/verification.service";
import {
  computeExplainableEventRelevance,
  computeNextScheduledScanAt,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { EventPreferencesRecord } from "@/types/events";
import type {
  CompetitionEditionRecord,
  FlagshipCompetitionRecord,
} from "@/types/hackathons";
import type { DiscoveryAgentRecord } from "@/types/internships";

const parsedEventAgentSchema = z.object({
  name: z.string().min(2).max(120),
  targetRoles: z.array(z.string().max(80)).catch([]),
  targetCompanies: z.array(z.string().max(80)).catch([]),
  preferredLocations: z.array(z.string().max(80)).catch([]),
  searchKeywords: z.array(z.string().max(80)).catch([]),
  excludedKeywords: z.array(z.string().max(80)).catch([]),
});

const seriesEditionSchema = z.object({
  editions: z
    .array(
      z.object({
        editionIdentifier: z.string().min(2).max(40),
        editionYear: z.number().int().min(2020).max(2035).nullable(),
        officialAnnouncementUrl: z.string().max(1000).nullable(),
        registrationUrl: z.string().max(1000).nullable(),
        announcementDate: z.string().max(30).nullable(),
        registrationOpenDate: z.string().max(30).nullable(),
        registrationDeadline: z.string().max(30).nullable(),
        eventStartDate: z.string().max(30).nullable(),
        eventEndDate: z.string().max(30).nullable(),
        editionStatus: z
          .enum([
            "previous_edition",
            "awaiting_announcement",
            "officially_announced",
            "registration_upcoming",
            "registration_open",
            "registration_closed",
            "in_progress",
            "results_announced",
            "cancelled",
            "unknown",
          ])
          .catch("unknown"),
        isEstimatedPrediction: z.boolean().catch(false),
        eligibilitySummary: z.string().max(500).nullable(),
        changeNotes: z.string().max(500).nullable(),
      })
    )
    .catch([]),
});

export function buildEventSearchQueries(params: {
  profile: UserProfile | null;
  career: CareerProfile | null;
  prefs: EventPreferencesRecord | null;
  followedOrganizers: string[];
  agent?: DiscoveryAgentRecord | null;
  focusCategory?:
    | "all"
    | "nearby"
    | "corporate"
    | "community"
    | "university"
    | "workshops";
}): string[] {
  const topics =
    params.agent?.target_roles && params.agent.target_roles.length > 0
      ? params.agent.target_roles
      : params.prefs?.preferred_topics && params.prefs.preferred_topics.length > 0
      ? params.prefs.preferred_topics
      : params.career?.career_interests && params.career.career_interests.length > 0
      ? params.career.career_interests
      : ["Artificial Intelligence", "Cloud Computing", "Data Analytics"];

  const localCities =
    params.agent?.preferred_locations && params.agent.preferred_locations.length > 0
      ? params.agent.preferred_locations
      : [
          params.prefs?.current_city,
          ...(params.prefs?.preferred_cities ?? []),
          params.profile?.city,
        ].filter((v): v is string => Boolean(v));

  const dedupedCities: string[] = [];
  const seenCities = new Set<string>();
  for (const c of localCities) {
    const k = c.trim().toLowerCase();
    if (k && !seenCities.has(k)) {
      seenCities.add(k);
      dedupedCities.push(c.trim());
    }
  }
  const cityPhrase = dedupedCities.slice(0, 2).join(" OR ");
  const queries: string[] = [];

  if (params.focusCategory === "nearby" && cityPhrase) {
    queries.push(
      `technology conference developer meetup workshop ${cityPhrase} official registration`
    );
  } else if (params.focusCategory === "corporate") {
    queries.push(
      `Google OR Microsoft OR AWS OR NVIDIA developer conference summit 2026 2027 ${topics[0] ?? "AI"}`
    );
  } else if (params.focusCategory === "community") {
    queries.push(
      `GDG DevFest OR AWS Community Day OR CNCF OR Python user group meetup ${cityPhrase || "online"}`
    );
  } else if (params.focusCategory === "university") {
    queries.push(
      `IIT OR NIT OR university technical seminar conference workshop students ${topics[0] ?? "AI"}`
    );
  } else if (params.focusCategory === "workshops") {
    queries.push(
      `free hands-on technical workshop webinar ${topics.slice(0, 2).join(" ")} official registration`
    );
  } else {
    queries.push(
      `${topics.slice(0, 2).join(" ")} tech conference developer workshop ${cityPhrase || "online"}`
    );
    queries.push(
      `GDG OR AWS Community Day OR Microsoft Reactor meetup ${cityPhrase || ""}`.trim()
    );
    queries.push(
      `corporate cloud AI conference Google Microsoft AWS NVIDIA official events`
    );
  }

  if (params.followedOrganizers.length > 0) {
    queries.push(
      `${params.followedOrganizers.slice(0, 3).join(" OR ")} upcoming tech event meetup`
    );
  }

  return [...new Set(queries)].slice(0, 5);
}

export async function parseEventSearchAgent(
  supabase: SupabaseClient,
  userId: string,
  input: {
    name?: string;
    naturalLanguagePrompt: string;
    frequency: "6h" | "12h" | "daily" | "weekly" | "manual";
    preferredTime: string;
    timezone: string;
    maxResults: number;
    activateImmediately: boolean;
  }
): Promise<DiscoveryAgentRecord> {
  let parsed = {
    name: input.name?.trim() || "Tech Event AI Search Agent",
    targetRoles: [] as string[],
    targetCompanies: [] as string[],
    preferredLocations: [] as string[],
    searchKeywords: ["tech event", "conference", "workshop"],
    excludedKeywords: [] as string[],
  };

  try {
    const prompt = `Convert this natural-language technology event discovery goal into a structured Search Agent configuration.
${wrapUntrustedSource("agent_prompt", input.naturalLanguagePrompt, 1500)}

Extract concise arrays: targetRoles (topics/formats), targetCompanies (organizers/communities/platforms), preferredLocations (cities/online/countries), searchKeywords, excludedKeywords.`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "event_search_agent_builder",
      contents: prompt,
      schema: parsedEventAgentSchema,
      preferredTier: "fast",
    });

    parsed = {
      name: input.name?.trim() || res.data.name,
      targetRoles: res.data.targetRoles,
      targetCompanies: res.data.targetCompanies,
      preferredLocations: res.data.preferredLocations,
      searchKeywords:
        res.data.searchKeywords.length > 0
          ? res.data.searchKeywords
          : ["conference", "workshop"],
      excludedKeywords: res.data.excludedKeywords,
    };
  } catch {
    const lower = input.naturalLanguagePrompt.toLowerCase();
    const topics = [
      "cloud computing",
      "ai",
      "data analytics",
      "python",
      "sql",
      "power bi",
      "kubernetes",
      "aws",
      "devfest",
    ].filter((t) => lower.includes(t));
    const locs = [
      "pune",
      "mumbai",
      "bengaluru",
      "india",
      "online",
      "weekend",
    ].filter((l) => lower.includes(l));

    parsed.targetRoles = topics.length > 0 ? topics : ["Cloud Computing", "AI"];
    parsed.preferredLocations = locs;
    parsed.searchKeywords = [...parsed.targetRoles, "event", "workshop"];
  }

  const nextRunAt = input.activateImmediately
    ? new Date(Date.now() + 24 * 3600_000).toISOString()
    : null;

  const { data, error } = await supabase
    .from("discovery_agents")
    .insert({
      user_id: userId,
      domain_type: "event",
      name: parsed.name,
      natural_language_prompt: input.naturalLanguagePrompt,
      categories: ["Tech Event"],
      search_keywords: parsed.searchKeywords,
      target_roles: parsed.targetRoles,
      target_companies: parsed.targetCompanies,
      preferred_locations: parsed.preferredLocations,
      excluded_keywords: parsed.excludedKeywords,
      frequency: input.frequency,
      preferred_time: input.preferredTime,
      timezone: input.timezone,
      max_results: input.maxResults,
      status: input.activateImmediately ? "active" : "draft",
      next_run_at: nextRunAt,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create Event Search Agent.");
  }
  return data as DiscoveryAgentRecord;
}

export async function runAutonomousEventDiscovery(
  supabase: SupabaseClient,
  userId: string,
  opts: {
    agentId?: string | null;
    customFocus?: string;
    focusCategory?:
      | "all"
      | "nearby"
      | "corporate"
      | "community"
      | "university"
      | "workshops";
    mode?: "my_sources" | "autonomous" | "all";
  } = {}
): Promise<{
  queriesExecuted: string[];
  candidatesEvaluated: number;
  verifiedOpenAdded: number;
  reviewQueueAdded: number;
  savedNewCount: number;
  verifiedCount: number;
  reviewQueueCount: number;
  updatedCount: number;
  persistenceFailures: number;
  groundingUrls: string[];
  discoveryMode: "search_grounded" | "official_sources_fallback";
  limitationNote: string | null;
  diagnostics?: unknown;
}> {
  const [profileRes, careerRes, prefsRes, orgsRes, agentRes] = await Promise.all([
    supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("career_profiles").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("event_preferences").select("*").eq("user_id", userId).maybeSingle(),
    supabase
      .from("followed_organizations")
      .select("organization_name")
      .eq("user_id", userId),
    opts.agentId
      ? supabase
          .from("discovery_agents")
          .select("*")
          .eq("id", opts.agentId)
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const profile = (profileRes.data as UserProfile | null) ?? null;
  const career = (careerRes.data as CareerProfile | null) ?? null;
  const prefs = (prefsRes.data as EventPreferencesRecord | null) ?? null;
  const followedOrganizers = (orgsRes.data ?? []).map(
    (r) => r.organization_name as string
  );
  const agent = (agentRes.data as DiscoveryAgentRecord | null) ?? null;

  const queries = buildEventSearchQueries({
    profile,
    career,
    prefs,
    followedOrganizers,
    agent,
    focusCategory: opts.focusCategory ?? "all",
  });
  if (opts.customFocus) queries.unshift(opts.customFocus.trim());

  const searchContext = {
    preferredLocations:
      agent?.preferred_locations && agent.preferred_locations.length > 0
        ? agent.preferred_locations
        : [
            prefs?.current_city,
            ...(prefs?.preferred_cities ?? []),
            ...(prefs?.regional_cities ?? []),
            profile?.city,
            profile?.country,
          ].filter((v): v is string => Boolean(v)),
    preferredCountries: prefs?.preferred_countries ?? [],
    preferredRoles:
      agent?.target_roles && agent.target_roles.length > 0
        ? agent.target_roles
        : prefs?.preferred_topics ?? career?.career_interests ?? [],
    excludedKeywords: agent?.excluded_keywords ?? [],
    monitoringInstructions: opts.customFocus ?? agent?.natural_language_prompt ?? null,
    allowRemote: prefs?.allow_online ?? true,
  };

  const maxItems = agent?.max_results ?? 12;
  const twoStage = await executeTwoStageDiscovery({
    supabase,
    userId,
    domain: "event",
    searchModule: "event",
    queries,
    profileSummary: `Skills: ${(career?.existing_skills ?? []).map((s) => s.name).join(", ") || "Not specified"}, Cities: ${[prefs?.current_city, ...(prefs?.preferred_cities ?? []), ...(prefs?.regional_cities ?? []), profile?.city].filter(Boolean).join(", ") || "Online / Global"}, Topics: ${agent?.target_roles.join(", ") || prefs?.preferred_topics.join(", ") || "AI, Cloud"}`,
    availableCategories: ["Tech Event", "Workshop", "Webinar"],
    maxResults: maxItems,
    searchContext,
    mode: opts.mode ?? "all",
  });

  let verifiedOpenAdded = 0;
  let reviewQueueAdded = 0;
  let updatedCount = 0;
  let persistenceFailures = 0;

  for (const cand of twoStage.candidates.slice(0, maxItems)) {
    const primaryUrl =
      cand.sourceUrls[0] ?? cand.officialWebsite ?? cand.applicationUrl;
    if (!primaryUrl || !cand.title) continue;

    const verification = await verifyExtractedOpportunity({
      supabase,
      userId,
      candidate: cand,
      submittedUrl: primaryUrl,
      enableGroundingSearch: false,
    });

    const eligibility = evaluateEligibilityAgainstProfile(cand, profile, career);
    const skillMatch = evaluateSkillMatch(cand, career);
    const deadlineItem = cand.importantDates.find(
      (d) =>
        d.kind === "application_deadline" || d.kind === "submission_deadline"
    );
    const deadlineDate = deadlineItem?.date ?? null;

    const relevance = computeExplainableEventRelevance({
      title: cand.title,
      organizerName: cand.organization ?? "Organizer",
      topics: cand.tags ?? [],
      locationText: cand.location,
      workMode: cand.participationMode ?? "unknown",
      isFree: cand.isFree,
      skillMatch,
      prefs,
      followedOrganizers,
      eligibilityStatus: eligibility.status,
    });

    let gate = determinePublicationGate({
      verificationStatus: verification.status,
      registrationStatus: verification.registrationStatus,
      deadlineDate,
      eligibilityStatus: eligibility.status,
    });

    const summaryLower = `${cand.shortDescription ?? ""} ${cand.detailedBrief?.applicationProcessSummary ?? ""}`.toLowerCase();
    if (
      gate === "verified_open" &&
      (summaryLower.includes("approval required") ||
        summaryLower.includes("subject to approval"))
    ) {
      gate = "approval_required" as typeof gate;
    } else if (gate === "verified_open" && summaryLower.includes("waitlist")) {
      gate = "waitlist" as typeof gate;
    }

    const fp = computeContentFingerprint(
      JSON.stringify({
        title: cand.title,
        organizer: cand.organization,
        deadlineDate,
        location: cand.location,
      })
    );

    const { data: existingRow } = await supabase
      .from("discovery_results")
      .select("id")
      .eq("user_id", userId)
      .eq("domain_type", "event")
      .eq("canonical_url", primaryUrl)
      .maybeSingle();

    const { data: saved, error: saveError } = await supabase
      .from("discovery_results")
      .upsert(
        {
          user_id: userId,
          domain_type: "event",
          agent_id: agent?.id ?? null,
          canonical_url: primaryUrl,
          application_url:
            verification.verifiedApplicationUrl ??
            (verification.status === "officially_verified"
              ? primaryUrl
              : cand.applicationUrl ?? primaryUrl),
          title: cand.title,
          company_name: cand.organization ?? "Organizer",
          role_category: cand.subcategory ?? cand.category ?? "Tech Event",
          employment_type: "event",
          short_summary: cand.shortDescription,
          detailed_brief: cand.detailedBrief,
          location_text: cand.location,
          work_mode: cand.participationMode ?? "unknown",
          duration_text: cand.duration,
          stipend_text:
            cand.isFree === true
              ? "Free"
              : cand.registrationFee ?? null,
          is_paid: cand.isFree === false ? true : cand.isFree === true ? false : null,
          deadline_date: deadlineDate,
          deadline_precision:
            deadlineItem?.precision === "datetime"
              ? "datetime"
              : deadlineDate
              ? "date"
              : "unknown",
          verification_status: verification.status,
          registration_status: verification.registrationStatus,
          publication_gate: gate,
          eligibility_status: eligibility.status,
          eligibility_reasons: eligibility.reasons,
          skill_match: skillMatch,
          relevance_score: relevance.score,
          relevance_explanation: relevance.explanation,
          extracted_details: {
            ...cand,
            focusCategory: opts.focusCategory ?? "all",
          },
          verification_evidence: verification.evidence,
          content_fingerprint: fp,
          change_classification: existingRow ? "updated" : "newly_discovered",
          last_verified_at: verification.lastVerifiedAt,
        },
        { onConflict: "user_id,domain_type,canonical_url" }
      )
      .select("id")
      .single();

    if (saveError || !saved) {
      persistenceFailures += 1;
      continue;
    }

    if (existingRow) {
      updatedCount += 1;
    } else if (gate === "verified_open") {
      verifiedOpenAdded += 1;
    } else if (gate === "review_queue") {
      reviewQueueAdded += 1;
    }

    if (saved) {
      await supabase.from("discovery_result_sources").upsert(
        {
          user_id: userId,
          result_id: saved.id as string,
          source_kind: agent ? "ai_search_agent" : "google_search_grounding",
          source_label: agent ? agent.name : "Autonomous Event Discovery",
          source_url: primaryUrl,
        },
        { onConflict: "result_id,source_url" }
      );
    }
  }

  if (agent) {
    await supabase
      .from("discovery_agents")
      .update({
        last_run_at: new Date().toISOString(),
        next_run_at:
          agent.frequency === "manual"
            ? null
            : new Date(Date.now() + 24 * 3600_000).toISOString(),
      })
      .eq("id", agent.id);
  }

  return {
    queriesExecuted: queries,
    candidatesEvaluated: twoStage.candidates.length,
    verifiedOpenAdded,
    reviewQueueAdded,
    savedNewCount: verifiedOpenAdded + reviewQueueAdded,
    verifiedCount: verifiedOpenAdded,
    reviewQueueCount: reviewQueueAdded,
    updatedCount,
    persistenceFailures,
    groundingUrls: twoStage.groundingUrls,
    discoveryMode: twoStage.discoveryMode,
    limitationNote: twoStage.limitationNote,
    diagnostics: twoStage.diagnostics,
  };
}

export async function checkFlagshipEventSeriesUpdates(
  supabase: SupabaseClient,
  userId: string,
  seriesId: string
): Promise<{ editionsSaved: CompetitionEditionRecord[] }> {
  const { data: seriesRow } = await supabase
    .from("flagship_competitions")
    .select("*")
    .eq("id", seriesId)
    .eq("user_id", userId)
    .single();

  if (!seriesRow) throw new Error("Flagship event series not found.");
  const series = seriesRow as FlagshipCompetitionRecord;

  const stage1Prompt = `Search Google for official editions and announcements for this recurring technology event series:
Event Series: ${series.competition_name}
Organizer: ${series.organizer_name}
Official Website: ${series.official_website ?? "Unknown"}

List verified official announcement URLs, registration URLs, dates, and edition identifiers.`;

  const evidence = await collectFlagshipOfficialEvidence({
    supabase,
    userId,
    feature: "flagship_event_series_monitor",
    searchModule: "event",
    name: series.competition_name,
    organizerName: series.organizer_name,
    officialWebsite: series.official_website,
    knownSources: series.known_official_sources,
    stage1Prompt,
  });

  if (!evidence.evidenceText) {
    await supabase
      .from("flagship_competitions")
      .update({
        last_checked_at: new Date().toISOString(),
        next_scheduled_check_at: computeNextScheduledScanAt(series.scan_frequency),
      })
      .eq("id", series.id);
    return { editionsSaved: [] };
  }

  const prompt = `Analyze the retrieved official evidence below for this recurring technology event series and output structured edition updates:
Event Series: ${series.competition_name}
Organizer: ${series.organizer_name}
Official Website: ${series.official_website ?? "Unknown"}

RULES:
1. Track each annual edition independently (e.g., "Google I/O 2026", "Google I/O 2027"). Never overwrite prior editions.
2. Mark isEstimatedPrediction=true ONLY when unannounced historical estimates apply.
3. Never invent event dates, registration URLs, or venues — return null if unknown in the evidence.

${evidence.evidenceText}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "flagship_event_series_monitor",
    contents: prompt,
    schema: seriesEditionSchema,
    preferredTier: "fast",
    requiredCapabilities: ["textInput", "structuredOutput"],
    useGoogleSearch: false,
  });

  const saved: CompetitionEditionRecord[] = [];
  for (const ed of res.data.editions.slice(0, 5)) {
    const { data: row } = await supabase
      .from("competition_editions")
      .upsert(
        {
          user_id: userId,
          flagship_competition_id: series.id,
          competition_name: series.competition_name,
          organizer_name: series.organizer_name,
          edition_year: ed.editionYear,
          edition_identifier: ed.editionIdentifier,
          official_announcement_url: ed.officialAnnouncementUrl,
          registration_url: ed.registrationUrl,
          announcement_date: ed.announcementDate,
          registration_open_date: ed.registrationOpenDate,
          registration_deadline: ed.registrationDeadline,
          event_start_date: ed.eventStartDate,
          event_end_date: ed.eventEndDate,
          edition_status: ed.editionStatus,
          is_estimated_prediction: ed.isEstimatedPrediction,
          eligibility_summary: ed.eligibilitySummary,
          change_notes: ed.changeNotes,
          evidence_urls: evidence.evidenceUrls,
          verified_at: new Date().toISOString(),
        },
        { onConflict: "flagship_competition_id,edition_identifier" }
      )
      .select("*")
      .single();

    if (row) saved.push(row as CompetitionEditionRecord);
  }

  await supabase
    .from("flagship_competitions")
    .update({
      last_checked_at: new Date().toISOString(),
      next_scheduled_check_at: computeNextScheduledScanAt(series.scan_frequency),
    })
    .eq("id", series.id);

  return { editionsSaved: saved };
}
