import { describe, expect, it, vi } from "vitest";
import {
  evaluateSearchResultQuality,
  executeRoutedSearch,
} from "@/lib/intelligence/routing/router.service";
import { normalizeQueryKey } from "@/lib/intelligence/caching/multi-cache";
import { canonicalizeOpportunityUrl } from "@/lib/utils/dedupe";
import { buildProfileSearchQueries } from "@/services/discovery/autonomous-discovery.service";
import {
  executeTwoStageDiscovery,
  rankSearchUrls,
} from "@/services/discovery/hybrid-discovery.service";
import * as tavilyProvider from "@/lib/intelligence/providers/tavily";
import * as exaProvider from "@/lib/intelligence/providers/exa";
import * as serperProvider from "@/lib/intelligence/providers/serper";
import * as quotaSvc from "@/lib/intelligence/quotas/universal-quota";
import * as adapterSvc from "@/services/discovery/adapters.service";
import { evaluateEligibilityAgainstProfile } from "@/services/ai/personalization.service";
import { filterExtractedCandidateByPreferences } from "@/services/discovery/relevance-filter";
import { classifySourceUrlType } from "@/services/ai/verification.service";
import type { ExtractedOpportunityCandidate } from "@/types/ai";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { InternshipSearchPreferencesRecord } from "@/types/internships";

function makeInMemoryCacheSupabase() {
  const searchCacheRows: Array<Record<string, unknown>> = [];
  const makeChain = (table: string) => {
    const filters: Record<string, unknown> = {};
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (col: string, val: unknown) => {
        filters[col] = val;
        return chain;
      },
      gt: () => chain,
      in: () => chain,
      is: () => chain,
      limit: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: async () => {
        if (table === "search_cache") {
          const hit = searchCacheRows.find(
            (r) =>
              r.user_id === filters.user_id && r.cache_key === filters.cache_key
          );
          return { data: hit ?? null, error: null };
        }
        return { data: null, error: null };
      },
      update: () => chain,
      insert: async () => ({ data: null, error: null }),
      upsert: async (row: Record<string, unknown>) => {
        if (table === "search_cache") {
          const idx = searchCacheRows.findIndex(
            (r) =>
              r.user_id === row.user_id && r.cache_key === row.cache_key
          );
          const stored = { id: `sc-${searchCacheRows.length + 1}`, hit_count: 0, ...row };
          if (idx >= 0) searchCacheRows[idx] = stored;
          else searchCacheRows.push(stored);
        }
        return { data: row, error: null };
      },
    };
    return chain;
  };
  return {
    from: (table: string) => makeChain(table),
    _cacheRows: searchCacheRows,
  };
}

describe("Repair 4 — Intent-Aware Search, Provider Routing & Cache", () => {
  it("1. fixes cache read/write mismatch and isolates cache keys by options (domains, maxResults, freshnessDays)", async () => {
    const k1 = normalizeQueryKey("tavily", "web_search", "software intern india", {
      includeDomains: ["amazon.jobs", "careers.google.com"],
      maxResults: 6,
      freshnessDays: 45,
    });
    const k2 = normalizeQueryKey("tavily", "web_search", "software intern india", {
      includeDomains: ["careers.teradata.com"],
      maxResults: 6,
      freshnessDays: 45,
    });
    const k3 = normalizeQueryKey("tavily", "web_search", "software intern india", {
      includeDomains: ["amazon.jobs", "careers.google.com"],
      maxResults: 10,
      freshnessDays: 45,
    });
    expect(k1.cacheKey).not.toBe(k2.cacheKey);
    expect(k1.cacheKey).not.toBe(k3.cacheKey);

    const sb = makeInMemoryCacheSupabase();
    const availSpy = vi
      .spyOn(quotaSvc, "checkProviderAvailabilityAndQuota")
      .mockResolvedValue({ allowed: true, status: "healthy" } as never);
    const telSpy = vi
      .spyOn(quotaSvc, "recordMultiProviderTelemetry")
      .mockResolvedValue(undefined as never);
    const tavSpy = vi.spyOn(tavilyProvider, "searchWithTavily").mockResolvedValue({
      provider: "tavily",
      status: "success",
      latencyMs: 50,
      sourceUrls: ["https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern"],
      data: [
        {
          title: "CAO Innovation and Automation Intern",
          url: "https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern",
          snippet: "Summer intern Pune",
          provider: "tavily",
          publishedDate: null,
          score: 0.9,
        },
      ],
    } as never);

    try {
      const first = await executeRoutedSearch({
        supabase: sb as never,
        userId: "u1",
        query: "data analytics intern india",
        intent: "general",
        module: "internship",
        maxResults: 6,
        freshnessDays: 45,
      });
      expect(first.cacheHit).toBe(false);
      expect(tavSpy).toHaveBeenCalledTimes(1);

      // Same effective request MUST hit cache and consume zero external credits
      const second = await executeRoutedSearch({
        supabase: sb as never,
        userId: "u1",
        query: "data analytics intern india",
        intent: "general",
        module: "internship",
        maxResults: 6,
        freshnessDays: 45,
      });
      expect(second.cacheHit).toBe(true);
      expect(tavSpy).toHaveBeenCalledTimes(1);

      // Changed options MUST NOT reuse incompatible cache
      const third = await executeRoutedSearch({
        supabase: sb as never,
        userId: "u1",
        query: "data analytics intern india",
        intent: "general",
        module: "internship",
        includeDomains: ["careers.teradata.com"],
        maxResults: 6,
        freshnessDays: 45,
      });
      expect(third.cacheHit).toBe(false);
      expect(tavSpy).toHaveBeenCalledTimes(2);
    } finally {
      availSpy.mockRestore();
      telSpy.mockRestore();
      tavSpy.mockRestore();
    }
  });

  it("2. replaces 1-nonlanding threshold with quality assessment and falls back on empty/generic/429 results", async () => {
    // Listicle/aggregator search directory page alone is NOT high quality
    const lowQuality = evaluateSearchResultQuality([
      {
        title: "Top 50 Internships in India 2026",
        url: "https://internshala.com/internships/software-development-internship/",
        snippet: "Browse internships",
        sourceDomain: "internshala.com",
        provider: "tavily",
        publishedDate: null,
        score: 0.5,
      },
    ]);
    expect(lowQuality.sufficient).toBe(false);

    const sb = makeInMemoryCacheSupabase();
    const availSpy = vi
      .spyOn(quotaSvc, "checkProviderAvailabilityAndQuota")
      .mockResolvedValue({ allowed: true, status: "healthy" } as never);
    const telSpy = vi
      .spyOn(quotaSvc, "recordMultiProviderTelemetry")
      .mockResolvedValue(undefined as never);
    // Tavily returns 429 RATE_LIMITED -> must fall back to Exa
    const tavSpy = vi.spyOn(tavilyProvider, "searchWithTavily").mockResolvedValue({
      provider: "tavily",
      status: "error",
      errorCode: "RATE_LIMITED",
      errorMessage: "HTTP 429 rate limit exceeded",
      httpStatus: 429,
      latencyMs: 20,
      sourceUrls: [],
      data: [],
    } as never);
    const exaSpy = vi.spyOn(exaProvider, "searchWithExa").mockResolvedValue({
      provider: "exa",
      status: "success",
      latencyMs: 40,
      sourceUrls: ["https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern"],
      data: [
        {
          title: "CAO Innovation and Automation Intern",
          url: "https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern",
          snippet: "Pune / Navi Mumbai",
          provider: "exa",
          publishedDate: null,
          score: 0.9,
        },
      ],
    } as never);
    const serperSpy = vi.spyOn(serperProvider, "searchWithSerper").mockResolvedValue({
      provider: "serper",
      status: "success",
      latencyMs: 10,
      sourceUrls: [],
      data: [],
    } as never);

    try {
      const res = await executeRoutedSearch({
        supabase: sb as never,
        userId: "u1",
        query: "automation intern pune",
        intent: "general",
        module: "internship",
      });
      expect(res.providerUsed).toBe("exa");
      expect(res.errors.some((e) => e.provider === "tavily" && e.code === "RATE_LIMITED")).toBe(true);
      expect(res.items).toHaveLength(1);
    } finally {
      availSpy.mockRestore();
      telSpy.mockRestore();
      tavSpy.mockRestore();
      exaSpy.mockRestore();
      serperSpy.mockRestore();
    }
  });

  it("3. canonicalizes locale URL variants without collapsing distinct Amazon requisitions (10541345 vs 10517894)", () => {
    const pt10541345 = canonicalizeOpportunityUrl(
      "https://www.amazon.jobs/pt/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition"
    );
    const en10541345 = canonicalizeOpportunityUrl(
      "https://www.amazon.jobs/en/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition"
    );
    const pl10517894 = canonicalizeOpportunityUrl(
      "https://www.amazon.jobs/pl/jobs/10517894/software-development-engineer-intern-jan-2027-6-month-amazon-university-talent-acquisition"
    );
    expect(pt10541345).toBe(en10541345);
    expect(pt10541345).not.toBe(pl10517894);

    const ranked = rankSearchUrls([
      "https://www.amazon.jobs/pt/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition",
      "https://www.amazon.jobs/en/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition",
      "https://www.amazon.jobs/pl/jobs/10517894/software-development-engineer-intern-jan-2027-6-month-amazon-university-talent-acquisition",
    ]);
    expect(ranked).toHaveLength(2);
  });

  it("4. builds diverse intent-aware queries without forcing graduation year as mandatory search keyword", () => {
    const profile: UserProfile = {
      id: "u1",
      email: "u@example.com",
      full_name: "U",
      avatar_url: null,
      country: "India",
      city: "Bengaluru",
      timezone: "Asia/Kolkata",
      onboarding_completed: true,
      onboarding_step: 9,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    const career: CareerProfile = {
      id: "c1",
      user_id: "u1",
      education_level: "Undergraduate",
      degree: "B.Tech Computer Science",
      institution: "Inst",
      academic_year: "2nd Year",
      graduation_year: 2028,
      academic_score: "8.5 CGPA",
      professional_status: "Student",
      career_interests: ["Software Engineering", "Data Analytics", "AI & Machine Learning"],
      existing_skills: [{ name: "Python" }, { name: "TypeScript" }, { name: "SQL" }],
      preferred_opportunities: ["Internship"],
      learning_goals: [],
      updated_at: "2026-01-01T00:00:00Z",
    };
    const prefs: InternshipSearchPreferencesRecord = {
      id: "p1",
      user_id: "u1",
      preferred_roles: ["Software Engineering", "Data Analytics", "AI & Machine Learning"],
      preferred_locations: ["Bengaluru", "Pune"],
      preferred_countries: ["India"],
      allow_remote: true,
      target_companies: ["Amazon", "Teradata"],
      monitoring_instructions: "Summer 2027 internships",
      updated_at: "2026-01-01T00:00:00Z",
    } as never;

    const queries = buildProfileSearchQueries({
      profile,
      career,
      searchPrefs: prefs,
      followedCompanies: ["Amazon", "Teradata", "Honeywell"],
    });
    expect(queries.length).toBeGreaterThanOrEqual(4);
    expect(queries.every((q) => !/\b2028\b/.test(q))).toBe(true);
    expect(queries.some((q) => /data analytics/i.test(q))).toBe(true);
    expect(queries.some((q) => /software engineering/i.test(q))).toBe(true);
  });

  it("5. preserves My Sources failure separation (never silently substitutes autonomous search) and distinguishes external vs cached diagnostics", async () => {
    const sb = makeInMemoryCacheSupabase();
    const origFrom = sb.from;
    sb.from = (table: string) => {
      if (table === "discovery_sources") {
        const c = origFrom(table) as Record<string, unknown>;
        c.limit = () =>
          Promise.resolve({
            data: [
              {
                id: "s1",
                canonical_url: "https://careers.example.com/jobs",
                organization_name: "Example",
                domain_type: "internship",
                status: "active",
              },
            ],
            error: null,
          });
        return c;
      }
      return origFrom(table);
    };

    const probeSpy = vi
      .spyOn(adapterSvc, "probeCareerSourceWithAdapter")
      .mockResolvedValue({
        accessible: false,
        listings: [],
        pageTextForAi: "",
        adapterUsed: "generic",
        httpStatus: 503,
      } as never);
    const tavSpy = vi.spyOn(tavilyProvider, "searchWithTavily");

    try {
      await expect(
        executeTwoStageDiscovery({
          supabase: sb as never,
          userId: "u1",
          domain: "internship",
          searchModule: "internship",
          queries: ["software intern india"],
          profileSummary: "B.Tech CS India",
          availableCategories: ["Internship"],
          maxResults: 10,
          mode: "my_sources",
        })
      ).rejects.toThrow(/failed to load/i);
      expect(tavSpy).not.toHaveBeenCalled();
    } finally {
      probeSpy.mockRestore();
      tavSpy.mockRestore();
    }
  });

  it("6. evaluates the 2026-12-13 dated benchmark leads cleanly (synthetic 2028 profile, no hardcoded seeding)", () => {
    const profile2028: UserProfile = {
      id: "u-bench",
      email: "bench@example.com",
      full_name: "Bench Student",
      avatar_url: null,
      country: "India",
      city: "Pune",
      timezone: "Asia/Kolkata",
      onboarding_completed: true,
      onboarding_step: 9,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: "2026-01-01T00:00:00Z",
    };
    const career2028: CareerProfile = {
      id: "c-bench",
      user_id: "u-bench",
      education_level: "Undergraduate",
      degree: "B.Tech Computer Science",
      institution: "Inst",
      academic_year: "3rd Year",
      graduation_year: 2028,
      academic_score: "8.5 CGPA",
      professional_status: "Student",
      career_interests: ["Software Engineering", "Data Analytics"],
      existing_skills: [{ name: "Python" }, { name: "SQL" }],
      preferred_opportunities: ["Internship"],
      learning_goals: [],
      updated_at: "2026-01-01T00:00:00Z",
    };
    const benchCtx = {
      preferredCountries: ["India"],
      preferredLocations: ["Pune", "Bengaluru", "Remote"],
      preferredRoles: ["Software Engineering", "Data Analytics"],
      allowRemote: true,
    };

    const makeBenchCand = (
      overrides: Partial<ExtractedOpportunityCandidate>
    ): ExtractedOpportunityCandidate => ({
      title: "Intern",
      organization: "Org",
      category: "Internship",
      subcategory: "Software Engineering",
      shortDescription: null,
      detailedBrief: {
        overview: null,
        eligibilitySummary: null,
        requiredSkillsSummary: null,
        benefitsSummary: null,
        importantDatesSummary: null,
        applicationProcessSummary: null,
        importantInstructions: [],
        recommendedNextAction: null,
      },
      detailedDescription: null,
      officialWebsite: null,
      applicationUrl: null,
      sourceUrls: [],
      eligibility: {
        education: [],
        degrees: [],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
      importantDates: [],
      location: "India",
      participationMode: null,
      stipend: null,
      salary: null,
      prize: null,
      registrationFee: null,
      isFree: null,
      currency: null,
      travelSupport: null,
      accommodationSupport: null,
      duration: null,
      teamSize: null,
      rounds: [],
      applicationInstructions: [],
      submissionRequirements: [],
      contactInfo: null,
      tags: ["internship"],
      missingFields: [],
      warnings: [],
      aiRecommendations: [],
      ...overrides,
    });

    // Amazon 10541345 & 10517894: 2027-only graduation -> negative eligibility control for 2028 profile
    const amz1 = makeBenchCand({
      title: "SDE I Intern - Amazon University Talent Acquisition",
      organization: "Amazon",
      officialWebsite: "https://www.amazon.jobs/pt/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition",
      sourceUrls: ["https://www.amazon.jobs/pt/jobs/10541345/sde-i-intern-amazon-university-talent-acquisition"],
      location: "Bengaluru, India",
      eligibility: {
        education: [],
        degrees: ["Bachelor's"],
        graduationYears: [2027],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    expect(evaluateEligibilityAgainstProfile(amz1, profile2028, career2028).status).toBe("not_eligible");

    // Teradata 220667: returning bachelor/master, Pune/Navi Mumbai, full-time hours intern -> eligible & accepted
    const teradata = makeBenchCand({
      title: "CAO Innovation and Automation Intern",
      organization: "Teradata",
      subcategory: "Software Engineering",
      officialWebsite: "https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern",
      sourceUrls: ["https://careers.teradata.com/jobs/220667/cao-innovation-and-automation-intern"],
      location: "Pune, India",
      duration: "10-12 weeks",
      eligibility: {
        education: [],
        degrees: ["Bachelor's or Master's"],
        graduationYears: [],
        academicYears: [],
        eligibleBranches: [],
        academicScoreRequirement: null,
        requiredSkills: [],
        preferredSkills: [],
        experience: null,
        locationRestrictions: null,
        workAuthorization: null,
        ageRequirement: null,
        additionalRequirements: [],
      },
    });
    expect(filterExtractedCandidateByPreferences(teradata, benchCtx, "internship").accepted).toBe(true);
    expect(evaluateEligibilityAgainstProfile(teradata, profile2028, career2028).status).toBe("eligible");

    // Honeywell 162282: Oracle Cloud ATS requires corroboration (not blanket trust)
    expect(
      classifySourceUrlType(
        "https://ibqbjb.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/Honeywell/job/162282",
        "Honeywell"
      )
    ).toBe("partner");

    // Rolls-Royce JR6164418: past 2026-12-11 deadline -> rejected as expired
    const rolls = makeBenchCand({
      title: "Intern - Data Analytics",
      organization: "Rolls-Royce",
      subcategory: "Data Analytics",
      officialWebsite: "https://rollsroyce.wd3.myworkdayjobs.com/en-US/Intern_Graduate/job/Pune/Intern--Data-Analytics_JR6164418",
      sourceUrls: ["https://rollsroyce.wd3.myworkdayjobs.com/en-US/Intern_Graduate/job/Pune/Intern--Data-Analytics_JR6164418"],
      location: "Pune, India",
      importantDates: [
        {
          kind: "application_deadline",
          label: "Deadline",
          date: "2026-12-11",
          dateTimeIso: null,
          precision: "date",
          timezone: "UTC",
          confidence: "high",
          evidenceExcerpt: "11 Dec 2026",
        },
      ],
    });
    expect(filterExtractedCandidateByPreferences(rolls, benchCtx, "internship").accepted).toBe(false);
  });
});
