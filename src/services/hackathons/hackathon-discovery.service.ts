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
  computeExplainableHackathonRelevance,
  computeNextScheduledScanAt,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type {
  CompetitionEditionRecord,
  FlagshipCompetitionRecord,
  HackathonPreferencesRecord,
} from "@/types/hackathons";
import type { DiscoveryAgentRecord } from "@/types/internships";

const parsedHackathonAgentSchema = z.object({
  name: z.string().min(2).max(120),
  targetRoles: z.array(z.string().max(80)).catch([]),
  targetCompanies: z.array(z.string().max(80)).catch([]),
  preferredLocations: z.array(z.string().max(80)).catch([]),
  searchKeywords: z.array(z.string().max(80)).catch([]),
  excludedKeywords: z.array(z.string().max(80)).catch(["webinar only"]),
});

const editionDiscoverySchema = z.object({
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

export function buildHackathonSearchQueries(params: {
  profile: UserProfile | null;
  career: CareerProfile | null;
  prefs: HackathonPreferencesRecord | null;
  flagshipNames: string[];
  agent?: DiscoveryAgentRecord | null;
  focusCategory?: "all" | "corporate" | "university" | "nearby" | "online";
}): string[] {
  const themes =
    params.agent?.target_roles && params.agent.target_roles.length > 0
      ? params.agent.target_roles
      : params.prefs?.preferred_themes && params.prefs.preferred_themes.length > 0
      ? params.prefs.preferred_themes
      : params.career?.career_interests && params.career.career_interests.length > 0
      ? params.career.career_interests
      : ["AI", "Cloud Computing", "Software Engineering"];

  const cityList =
    params.agent?.preferred_locations && params.agent.preferred_locations.length > 0
      ? params.agent.preferred_locations
      : [
          params.prefs?.current_city,
          ...(params.prefs?.preferred_cities ?? []),
          params.profile?.city,
        ].filter((v): v is string => Boolean(v));

  const dedupedCities: string[] = [];
  const seenCities = new Set<string>();
  for (const c of cityList) {
    const k = c.trim().toLowerCase();
    if (k && !seenCities.has(k)) {
      seenCities.add(k);
      dedupedCities.push(c.trim());
    }
  }
  const country =
    params.prefs?.preferred_countries[0] ?? params.profile?.country ?? "";
  const cityPhrase = dedupedCities.slice(0, 2).join(" OR ");
  const queries: string[] = [];

  if (params.focusCategory === "corporate") {
    queries.push(
      `corporate innovation hackathon student challenge 2026 2027 ${themes.slice(0, 2).join(" ")} official registration`
    );
  } else if (params.focusCategory === "university") {
    queries.push(
      `IIT NIT IIIT university student hackathon techfest competition 2026 2027 external students`
    );
  } else if (params.focusCategory === "nearby" && cityPhrase) {
    queries.push(
      `offline hackathon ${cityPhrase} ${country} student registration`
    );
  } else if (params.focusCategory === "online") {
    queries.push(
      `international online student hackathon ${themes.slice(0, 2).join(" ")} official registration`
    );
  } else {
    queries.push(
      `${themes.slice(0, 2).join(" ")} student hackathon ${cityPhrase || country} official registration`
    );
    queries.push(
      `corporate innovation hackathon OR IIT NIT college hackathon 2026 2027`
    );
    if (params.prefs?.allow_online !== false) {
      queries.push(
        `online ${themes[0] ?? "AI"} hackathon Devpost OR Unstop OR Hack2skill OR Devfolio`
      );
    }
  }

  if (params.flagshipNames.length > 0) {
    queries.push(
      `${params.flagshipNames.slice(0, 3).join(" OR ")} official hackathon edition announcement`
    );
  }

  return [...new Set(queries)].slice(0, 5);
}

export async function parseHackathonSearchAgent(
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
    name: input.name?.trim() || "Hackathon AI Search Agent",
    targetRoles: [] as string[],
    targetCompanies: [] as string[],
    preferredLocations: [] as string[],
    searchKeywords: ["hackathon", "competition"],
    excludedKeywords: ["webinar only"],
  };

  try {
    const prompt = `Convert this user's natural-language hackathon discovery instruction into a structured Search Agent configuration.
${wrapUntrustedSource("agent_prompt", input.naturalLanguagePrompt, 1500)}

Extract concise arrays: targetRoles (themes/domains), targetCompanies (organizers/platforms), preferredLocations (cities/online/countries), searchKeywords, excludedKeywords.`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "hackathon_search_agent_builder",
      contents: prompt,
      schema: parsedHackathonAgentSchema,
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
          : ["hackathon"],
      excludedKeywords: res.data.excludedKeywords,
    };
  } catch {
    const lower = input.naturalLanguagePrompt.toLowerCase();
    const themeHints = [
      "ai",
      "cloud computing",
      "data analytics",
      "cybersecurity",
      "generative ai",
      "web development",
    ].filter((t) => lower.includes(t));
    const locHints = [
      "pune",
      "mumbai",
      "bengaluru",
      "india",
      "online",
      "international",
    ].filter((l) => lower.includes(l));

    parsed.targetRoles =
      themeHints.length > 0 ? themeHints : ["Artificial Intelligence"];
    parsed.preferredLocations = locHints;
    parsed.searchKeywords = [...parsed.targetRoles, "hackathon"];
  }

  const nextRunAt = input.activateImmediately
    ? new Date(Date.now() + 24 * 3600_000).toISOString()
    : null;

  const { data, error } = await supabase
    .from("discovery_agents")
    .insert({
      user_id: userId,
      domain_type: "hackathon",
      name: parsed.name,
      natural_language_prompt: input.naturalLanguagePrompt,
      categories: ["Hackathon"],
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
    throw new Error(error?.message ?? "Failed to create Hackathon Search Agent.");
  }
  return data as DiscoveryAgentRecord;
}

export async function runAutonomousHackathonDiscovery(
  supabase: SupabaseClient,
  userId: string,
  opts: {
    agentId?: string | null;
    customFocus?: string;
    focusCategory?: "all" | "corporate" | "university" | "nearby" | "online";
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
  const [profileRes, careerRes, prefsRes, flagshipRes, agentRes] =
    await Promise.all([
      supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
      supabase
        .from("career_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("hackathon_preferences")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("flagship_competitions")
        .select("competition_name")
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
  const prefs = (prefsRes.data as HackathonPreferencesRecord | null) ?? null;
  const flagshipNames = (flagshipRes.data ?? []).map(
    (r) => r.competition_name as string
  );
  const agent = (agentRes.data as DiscoveryAgentRecord | null) ?? null;

  const queries = buildHackathonSearchQueries({
    profile,
    career,
    prefs,
    flagshipNames,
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
            ...(prefs?.preferred_states ?? []),
            profile?.city,
            profile?.country,
          ].filter((v): v is string => Boolean(v)),
    preferredCountries: prefs?.preferred_countries ?? [],
    preferredRoles:
      agent?.target_roles && agent.target_roles.length > 0
        ? agent.target_roles
        : prefs?.preferred_themes ?? career?.career_interests ?? [],
    excludedKeywords: agent?.excluded_keywords ?? [],
    monitoringInstructions: opts.customFocus ?? agent?.natural_language_prompt ?? null,
    allowRemote: prefs?.allow_online ?? true,
  };

  const maxItems = agent?.max_results ?? 12;
  const twoStage = await executeTwoStageDiscovery({
    supabase,
    userId,
    domain: "hackathon",
    searchModule: "hackathon",
    queries,
    profileSummary: `Degree: ${career?.degree ?? "Not specified"}, Skills: ${(career?.existing_skills ?? []).map((s) => s.name).join(", ") || "Not specified"}, Cities: ${[prefs?.current_city, ...(prefs?.preferred_cities ?? []), profile?.city].filter(Boolean).join(", ") || "Remote / Global"}, Themes: ${agent?.target_roles.join(", ") || prefs?.preferred_themes.join(", ") || "AI, Cloud"}`,
    availableCategories: ["Hackathon", "Competition"],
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

    const relevance = computeExplainableHackathonRelevance({
      title: cand.title,
      organizerName: cand.organization ?? "Organizer",
      themes: cand.tags ?? [],
      locationText: cand.location,
      workMode: cand.participationMode ?? "unknown",
      isFree: cand.isFree,
      deadlineDate,
      eligibilityStatus: eligibility.status,
      skillMatch,
      prefs,
      flagshipNames,
    });

    const gate = determinePublicationGate({
      verificationStatus: verification.status,
      registrationStatus: verification.registrationStatus,
      deadlineDate,
      eligibilityStatus: eligibility.status,
    });

    const fp = computeContentFingerprint(
      JSON.stringify({
        title: cand.title,
        organizer: cand.organization,
        deadlineDate,
        url: primaryUrl,
      })
    );

    const { data: existingRow } = await supabase
      .from("discovery_results")
      .select("id")
      .eq("user_id", userId)
      .eq("domain_type", "hackathon")
      .eq("canonical_url", primaryUrl)
      .maybeSingle();

    const { data: saved, error: saveError } = await supabase
      .from("discovery_results")
      .upsert(
        {
          user_id: userId,
          domain_type: "hackathon",
          agent_id: agent?.id ?? null,
          canonical_url: primaryUrl,
          application_url:
            verification.verifiedApplicationUrl ??
            (verification.status === "officially_verified"
              ? primaryUrl
              : cand.applicationUrl ?? primaryUrl),
          title: cand.title,
          company_name: cand.organization ?? "Organizer",
          role_category: cand.subcategory ?? cand.category ?? "Hackathon",
          employment_type: "hackathon",
          short_summary: cand.shortDescription,
          detailed_brief: cand.detailedBrief,
          location_text: cand.location,
          work_mode: cand.participationMode ?? "unknown",
          duration_text: cand.duration,
          stipend_text: cand.prize,
          is_paid: cand.isFree === false,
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
          source_label: agent ? agent.name : "Autonomous Hackathon Discovery",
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

export async function checkFlagshipCompetitionUpdates(
  supabase: SupabaseClient,
  userId: string,
  flagshipId: string
): Promise<{ editionsSaved: CompetitionEditionRecord[] }> {
  const { data: flagshipRow } = await supabase
    .from("flagship_competitions")
    .select("*")
    .eq("id", flagshipId)
    .eq("user_id", userId)
    .single();

  if (!flagshipRow) throw new Error("Flagship competition not found.");
  const flagship = flagshipRow as FlagshipCompetitionRecord;

  const stage1Prompt = `Search Google for official edition announcements, historical editions, and current registration status for this recurring flagship competition:
Competition: ${flagship.competition_name}
Organizer: ${flagship.organizer_name}
Official Website: ${flagship.official_website ?? "Unknown"}
Known Sources: ${flagship.known_official_sources.join(", ") || "None"}

List any verified official announcement URLs, registration URLs, dates, and edition identifiers.`;

  const evidence = await collectFlagshipOfficialEvidence({
    supabase,
    userId,
    feature: "flagship_edition_monitor",
    searchModule: "hackathon",
    name: flagship.competition_name,
    organizerName: flagship.organizer_name,
    officialWebsite: flagship.official_website,
    knownSources: flagship.known_official_sources,
    stage1Prompt,
  });

  if (!evidence.evidenceText) {
    await supabase
      .from("flagship_competitions")
      .update({
        last_checked_at: new Date().toISOString(),
        next_scheduled_check_at: computeNextScheduledScanAt(flagship.scan_frequency),
      })
      .eq("id", flagship.id);
    return { editionsSaved: [] };
  }

  const prompt = `Analyze the retrieved official evidence below for this recurring flagship competition and output structured edition updates:
Competition: ${flagship.competition_name}
Organizer: ${flagship.organizer_name}
Official Website: ${flagship.official_website ?? "Unknown"}

RULES:
1. Track each annual edition independently (e.g. "2026", "2027"). Do not merge different years.
2. Distinguish officially announced editions from estimated future cycles (set isEstimatedPrediction=true ONLY if unannounced).
3. Never invent URLs or dates — return null when unavailable in the evidence.

${evidence.evidenceText}`;

  const res = await generateStructuredWithGemini({
    supabase,
    userId,
    feature: "flagship_edition_monitor",
    contents: prompt,
    schema: editionDiscoverySchema,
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
          flagship_competition_id: flagship.id,
          competition_name: flagship.competition_name,
          organizer_name: flagship.organizer_name,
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
      next_scheduled_check_at: computeNextScheduledScanAt(flagship.scan_frequency),
    })
    .eq("id", flagship.id);

  return { editionsSaved: saved };
}
