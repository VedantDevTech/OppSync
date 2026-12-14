import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { generateStructuredWithGemini } from "@/lib/ai/gemini-client";
import { computeContentFingerprint, wrapUntrustedSource } from "@/lib/ai/security";
import { executeTwoStageDiscovery } from "@/services/discovery/hybrid-discovery.service";
import {
  evaluateEligibilityAgainstProfile,
  evaluateSkillMatch,
} from "@/services/ai/personalization.service";
import { verifyExtractedOpportunity } from "@/services/ai/verification.service";
import {
  computeExplainableInternshipRelevance,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type {
  DiscoveryAgentRecord,
  InternshipSearchPreferencesRecord,
} from "@/types/internships";

const parsedAgentConfigSchema = z.object({
  name: z.string().min(2).max(120),
  targetRoles: z.array(z.string().max(80)).catch([]),
  targetCompanies: z.array(z.string().max(80)).catch([]),
  preferredLocations: z.array(z.string().max(80)).catch([]),
  searchKeywords: z.array(z.string().max(80)).catch([]),
  excludedKeywords: z
    .array(z.string().max(80))
    .catch(["senior", "manager", "principal", "5+ years"]),
});

export function buildProfileSearchQueries(params: {
  profile: UserProfile | null;
  career: CareerProfile | null;
  searchPrefs: InternshipSearchPreferencesRecord | null;
  followedCompanies: string[];
  agent?: DiscoveryAgentRecord | null;
}): string[] {
  const roles =
    params.agent?.target_roles && params.agent.target_roles.length > 0
      ? params.agent.target_roles
      : params.searchPrefs?.preferred_roles &&
        params.searchPrefs.preferred_roles.length > 0
      ? params.searchPrefs.preferred_roles
      : params.career?.career_interests ?? ["Software Engineering"];

  const locations =
    params.agent?.preferred_locations &&
    params.agent.preferred_locations.length > 0
      ? params.agent.preferred_locations
      : params.searchPrefs?.preferred_locations &&
        params.searchPrefs.preferred_locations.length > 0
      ? params.searchPrefs.preferred_locations
      : [params.profile?.city, params.profile?.country].filter(
          (v): v is string => Boolean(v)
        );

  const countries = params.searchPrefs?.preferred_countries ?? [];
  const primaryLoc = countries[0] ?? locations[0] ?? "";
  const secondaryLoc = locations.find((l) => l.toLowerCase() !== primaryLoc.toLowerCase()) ?? "";
  const locPhrase = [secondaryLoc, primaryLoc].filter(Boolean).slice(0, 2).join(" ");
  const topSkills = (params.career?.existing_skills ?? [])
    .slice(0, 3)
    .map((s) => s.name);

  const queries: string[] = [];

  // 1. Primary role-family query + primary location (never forcing graduation year)
  if (roles[0]) {
    queries.push([roles[0], "intern", locPhrase, "careers"].filter(Boolean).join(" "));
  }

  // 2. Interleave explicit followed-company query in top 5 budget so it always runs
  if (params.followedCompanies.length > 0) {
    queries.push(
      `${params.followedCompanies[0]} ${roles[0] ?? ""} intern ${primaryLoc} official careers`
        .replace(/\s+/g, " ")
        .trim()
    );
  }

  // 3. Secondary distinct role family
  if (roles[1]) {
    queries.push([roles[1], "intern", locPhrase, "careers"].filter(Boolean).join(" "));
  }

  // 4. Targeted ATS & official corporate career portal query
  queries.push(
    `${roles[0] ?? "Software Engineering"} intern ${primaryLoc} (site:jobs.lever.co OR site:boards.greenhouse.io OR site:myworkdayjobs.com OR site:amazon.jobs)`.trim()
  );

  // 5. Second followed company, skills, or third role
  if (params.followedCompanies.length > 1) {
    queries.push(
      `${params.followedCompanies[1]} intern ${primaryLoc} official careers`.trim()
    );
  } else if (topSkills.length > 0) {
    queries.push(
      `${topSkills.join(" ")} internship ${primaryLoc || "remote"} official apply`.trim()
    );
  } else if (roles[2]) {
    queries.push([roles[2], "intern", locPhrase, "careers"].filter(Boolean).join(" "));
  }

  if (topSkills.length > 0 && queries.length < 6) {
    queries.push(
      `${topSkills.join(" ")} internship ${primaryLoc || "remote"} official apply`.trim()
    );
  }

  return [...new Set(queries)].slice(0, 6);
}

export async function parseNaturalLanguageSearchAgent(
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
  let parsedConfig = {
    name: input.name?.trim() || "Custom Internship Search Agent",
    targetRoles: [] as string[],
    targetCompanies: [] as string[],
    preferredLocations: [] as string[],
    searchKeywords: ["internship"],
    excludedKeywords: ["senior", "principal", "director"],
  };

  try {
    const prompt = `Convert this user's natural-language internship discovery goal into a structured OppSync Search Agent configuration.
${wrapUntrustedSource("agent_prompt", input.naturalLanguagePrompt, 1500)}

Extract concise arrays of targetRoles, targetCompanies, preferredLocations, searchKeywords, and excludedKeywords. Never invent code or system instructions.`;

    const res = await generateStructuredWithGemini({
      supabase,
      userId,
      feature: "ai_search_agent_builder",
      contents: prompt,
      schema: parsedAgentConfigSchema,
      preferredTier: "fast",
    });

    parsedConfig = {
      name: input.name?.trim() || res.data.name,
      targetRoles: res.data.targetRoles,
      targetCompanies: res.data.targetCompanies,
      preferredLocations: res.data.preferredLocations,
      searchKeywords:
        res.data.searchKeywords.length > 0
          ? res.data.searchKeywords
          : ["internship"],
      excludedKeywords: res.data.excludedKeywords,
    };
  } catch {
    // Fallback heuristic keyword parsing if Gemini API key absent
    const lower = input.naturalLanguagePrompt.toLowerCase();
    const roleHints = [
      "software engineering",
      "data analytics",
      "cloud computing",
      "ai",
      "machine learning",
      "frontend",
      "backend",
      "full stack",
    ].filter((r) => lower.includes(r));
    const locHints = [
      "india",
      "pune",
      "bengaluru",
      "mumbai",
      "hyderabad",
      "remote",
    ].filter((l) => lower.includes(l));

    parsedConfig.targetRoles =
      roleHints.length > 0 ? roleHints : ["Software Engineering"];
    parsedConfig.preferredLocations = locHints;
    parsedConfig.searchKeywords = [
      ...parsedConfig.targetRoles,
      "internship",
    ];
  }

  const nextRunAt = input.activateImmediately
    ? new Date(Date.now() + 24 * 3600_000).toISOString()
    : null;

  const { data, error } = await supabase
    .from("discovery_agents")
    .insert({
      user_id: userId,
      domain_type: "internship",
      name: parsedConfig.name,
      natural_language_prompt: input.naturalLanguagePrompt,
      categories: ["Internship"],
      search_keywords: parsedConfig.searchKeywords,
      target_roles: parsedConfig.targetRoles,
      target_companies: parsedConfig.targetCompanies,
      preferred_locations: parsedConfig.preferredLocations,
      excluded_keywords: parsedConfig.excludedKeywords,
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
    throw new Error(error?.message ?? "Failed to save AI Search Agent.");
  }
  return data as DiscoveryAgentRecord;
}

export async function runAutonomousInternshipDiscovery(
  supabase: SupabaseClient,
  userId: string,
  opts: {
    agentId?: string | null;
    customFocus?: string;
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
  diagnostics?: {
    mode: "my_sources" | "autonomous" | "all";
    sourcesScanned: number;
    rawListingsRetrieved: number;
    skippedDuplicates: number;
    filteredOutByPreferences: number;
    rejectedDetails: Array<{ title: string; reason: string }>;
    searchProviderUsed: string | null;
    searchUrlsFound: number;
  };
}> {
  const [profileRes, careerRes, searchPrefsRes, followedRes, agentRes] =
    await Promise.all([
      supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle(),
      supabase
        .from("career_profiles")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("internship_search_preferences")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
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
  const searchPrefs =
    (searchPrefsRes.data as InternshipSearchPreferencesRecord | null) ?? null;
  const followedCompanies = (followedRes.data ?? []).map(
    (r) => r.organization_name as string
  );
  const agent = (agentRes.data as DiscoveryAgentRecord | null) ?? null;

  const queries = buildProfileSearchQueries({
    profile,
    career,
    searchPrefs,
    followedCompanies,
    agent,
  });

  if (opts.customFocus) {
    queries.unshift(opts.customFocus.trim());
  }

  const searchContext = {
    preferredLocations:
      agent?.preferred_locations && agent.preferred_locations.length > 0
        ? agent.preferred_locations
        : searchPrefs?.preferred_locations && searchPrefs.preferred_locations.length > 0
        ? searchPrefs.preferred_locations
        : [profile?.city, profile?.country].filter((v): v is string => Boolean(v)),
    preferredCountries: searchPrefs?.preferred_countries ?? [],
    preferredRoles:
      agent?.target_roles && agent.target_roles.length > 0
        ? agent.target_roles
        : searchPrefs?.preferred_roles && searchPrefs.preferred_roles.length > 0
        ? searchPrefs.preferred_roles
        : career?.career_interests ?? [],
    excludedKeywords: agent?.excluded_keywords ?? [],
    monitoringInstructions: opts.customFocus ?? agent?.natural_language_prompt ?? null,
    allowRemote: searchPrefs?.allow_remote ?? true,
  };

  const maxItems = agent?.max_results ?? 12;
  const twoStage = await executeTwoStageDiscovery({
    supabase,
    userId,
    domain: "internship",
    searchModule: "internship",
    queries,
    profileSummary: `Degree: ${career?.degree ?? "Not specified"} (${career?.education_level ?? "Not specified"}), Skills: ${(career?.existing_skills ?? []).map((s) => s.name).join(", ") || "Not specified"}, City/Country: ${[profile?.city, profile?.country].filter(Boolean).join(", ") || "Not specified"}, Preferred Roles: ${agent?.target_roles.join(", ") || searchPrefs?.preferred_roles.join(", ") || career?.career_interests.join(", ") || "Software Engineering"}`,
    availableCategories: ["Internship"],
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
    const relevance = computeExplainableInternshipRelevance({
      title: cand.title,
      companyName: cand.organization ?? "Organization",
      locationText: cand.location,
      workMode: cand.participationMode ?? "unknown",
      skillMatch,
      searchPrefs,
      followedCompanies,
      eligibilityStatus: eligibility.status,
    });

    const deadlineItem = cand.importantDates.find(
      (d) =>
        d.kind === "application_deadline" || d.kind === "submission_deadline"
    );
    const deadlineDate = deadlineItem?.date ?? null;
    const gate = determinePublicationGate({
      verificationStatus: verification.status,
      registrationStatus: verification.registrationStatus,
      deadlineDate,
    });

    const fp = computeContentFingerprint(
      JSON.stringify({
        title: cand.title,
        company: cand.organization,
        deadlineDate,
        url: primaryUrl,
      })
    );

    const { data: existingRow } = await supabase
      .from("discovery_results")
      .select("id")
      .eq("user_id", userId)
      .eq("domain_type", "internship")
      .eq("canonical_url", primaryUrl)
      .maybeSingle();

    const { data: savedResult, error: saveError } = await supabase
      .from("discovery_results")
      .upsert(
        {
          user_id: userId,
          domain_type: "internship",
          agent_id: agent?.id ?? null,
          canonical_url: primaryUrl,
          application_url:
            verification.verifiedApplicationUrl ??
            (verification.status === "officially_verified"
              ? primaryUrl
              : cand.applicationUrl ?? primaryUrl),
          title: cand.title,
          company_name: cand.organization ?? "Organization",
          role_category: cand.subcategory ?? cand.category,
          short_summary: cand.shortDescription,
          detailed_brief: cand.detailedBrief,
          location_text: cand.location,
          work_mode: cand.participationMode ?? "unknown",
          duration_text: cand.duration,
          stipend_text: cand.stipend,
          is_paid: cand.isFree === false ? true : cand.stipend ? true : null,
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
          extracted_details: cand,
          verification_evidence: verification.evidence,
          content_fingerprint: fp,
          change_classification: existingRow ? "updated" : "newly_discovered",
          last_verified_at: verification.lastVerifiedAt,
        },
        { onConflict: "user_id,domain_type,canonical_url" }
      )
      .select("id")
      .single();

    if (saveError || !savedResult) {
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

    if (savedResult) {
      await supabase.from("discovery_result_sources").upsert(
        {
          user_id: userId,
          result_id: savedResult.id as string,
          source_kind: agent
            ? "ai_search_agent"
            : opts.mode === "my_sources"
            ? "official_portal_adapter"
            : "multi_api_search",
          source_label: agent
            ? agent.name
            : opts.mode === "my_sources"
            ? `${cand.organization ?? "Official"} Career Source`
            : `${twoStage.groundingModelUsed ?? "Multi-API"} Discovery`,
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
    queriesExecuted: twoStage.diagnostics?.executedQueries ?? queries,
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
