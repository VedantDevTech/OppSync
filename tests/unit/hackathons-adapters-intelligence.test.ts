import { describe, expect, it } from "vitest";
import {
  detectPortalAdapter,
  extractJsonLdEvents,
  isHackathonCandidateTitle,
} from "@/services/discovery/adapters.service";
import {
  computeExplainableHackathonRelevance,
  determinePublicationGate,
} from "@/services/discovery/source-manager.service";
import {
  analyzeTeamSkillGap,
  assessParticipationFeasibility,
} from "@/services/hackathons/hackathon-intelligence.service";
import type { HackathonPreferencesRecord } from "@/types/hackathons";

describe("Phase 7 Hackathon Platform Adapters & Extraction", () => {
  it("detects Devpost, Devfolio, Unstop, Hack2skill, HackerEarth, MLH, HackerRank & university portals", () => {
    expect(detectPortalAdapter("https://devpost.com/hackathons").adapterName).toBe("devpost_public");
    expect(detectPortalAdapter("https://devfolio.co/hackathons")).toMatchObject({
      adapterName: "devfolio_limited_portal",
      preferredMethod: "google_search",
    });
    expect(detectPortalAdapter("https://unstop.com/hackathons").adapterName).toBe("unstop_limited_portal");
    expect(detectPortalAdapter("https://hack2skill.com/").adapterName).toBe("hack2skill_portal");
    expect(detectPortalAdapter("https://www.hackerearth.com/challenges/").adapterName).toBe("hackerearth_challenges");
    expect(detectPortalAdapter("https://mlh.io/seasons/2026/events").adapterName).toBe("mlh_events_portal");
    expect(detectPortalAdapter("https://www.hackerrank.com/contests").adapterName).toBe("hackerrank_contests");
    expect(detectPortalAdapter("https://techfest.iitb.ac.in").adapterName).toBe("university_portal");
  });

  it("extracts Schema.org Event/Hackathon JSON-LD listings", () => {
    const html = `
      <script type="application/ld+json">
        {
          "@type": "Hackathon",
          "name": "Global AI Hackathon 2027",
          "organizer": { "name": "TechOrg" },
          "url": "/events/ai-2027",
          "startDate": "2027-02-10",
          "endDate": "2027-02-12",
          "location": { "address": { "addressLocality": "Pune" } }
        }
      </script>
    `;
    const events = extractJsonLdEvents(html, "Fallback", "https://example.com");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      title: "Global AI Hackathon 2027",
      companyName: "TechOrg",
      url: "https://example.com/events/ai-2027",
      deadlineDate: "2027-02-12",
      locationText: "Pune",
    });
  });

  it("filters hackathon titles while respecting exclusions", () => {
    expect(isHackathonCandidateTitle("Smart India Hackathon 2027")).toBe(true);
    expect(isHackathonCandidateTitle("EY Techathon 6.0 Innovation Challenge")).toBe(true);
    expect(isHackathonCandidateTitle("Senior Accountant Full Time")).toBe(false);
    expect(
      isHackathonCandidateTitle("Crypto Only Hackathon", [], ["crypto only"])
    ).toBe(false);
  });
});

describe("Phase 7 Relevance Scoring, Team Skill Gap & Feasibility", () => {
  it("calculates transparent hackathon relevance score without claiming winning probability", () => {
    const prefs: HackathonPreferencesRecord = {
      user_id: "u1",
      current_city: "Pune",
      preferred_cities: ["Pune", "Mumbai"],
      preferred_states: ["Maharashtra"],
      preferred_countries: ["India"],
      max_travel_distance_km: 150,
      willing_to_travel: true,
      travel_budget: null,
      accommodation_required: false,
      allow_online: true,
      allow_offline: true,
      allow_hybrid: true,
      free_only: true,
      include_national_flagship_outside_radius: true,
      preferred_themes: ["Generative AI", "Cloud Computing"],
      preferred_domains: [],
      min_team_size: 1,
      max_team_size: 4,
      notify_mode: "daily_digest",
      notify_flagship: true,
      notify_nearby: true,
      notify_corporate: true,
      notify_university: true,
      notify_eligible_only: true,
      notify_deadline_extensions: true,
      min_relevance_threshold: 35,
    };

    const res = computeExplainableHackathonRelevance({
      title: "Generative AI Cloud Computing Challenge",
      organizerName: "Microsoft Imagine Cup",
      themes: ["Generative AI", "Cloud Computing"],
      locationText: "Pune, India",
      workMode: "hybrid",
      isFree: true,
      deadlineDate: "2027-03-01",
      eligibilityStatus: "eligible",
      skillMatch: {
        matchingRequired: ["TypeScript", "Next.js"],
        matchingPreferred: [],
        missingRequired: [],
        missingPreferred: [],
      },
      prefs,
      flagshipNames: ["Microsoft Imagine Cup"],
    });

    expect(res.score).toBe(100);
    expect(res.explanation.toLowerCase()).not.toContain("chance of winning");
    expect(res.explanation).toContain("Not a winning probability");
  });

  it("evaluates team skill gaps deterministically from recorded member skills only", () => {
    const gap = analyzeTeamSkillGap({
      team: {
        id: "t1",
        participation_id: "p1",
        team_name: "Team Alpha",
        leader_name: "Asha",
        required_min_size: 2,
        required_max_size: 4,
        formation_deadline: null,
        notes: null,
        members: [],
      },
      members: [
        {
          id: "m1",
          team_id: "t1",
          member_name: "Asha",
          role_name: "Frontend Developer",
          skills: ["React", "TypeScript"],
          contact_note: null,
          responsibility: null,
          is_user: true,
        },
        {
          id: "m2",
          team_id: "t1",
          member_name: "Rohan",
          role_name: "Backend Developer",
          skills: ["Python", "PostgreSQL"],
          contact_note: null,
          responsibility: null,
          is_user: false,
        },
      ],
      requiredTechnologies: ["React", "PostgreSQL", "Kubernetes"],
    });

    expect(gap.sizeCompliant).toBe(true);
    expect(gap.coveredCapabilities).toEqual(["React", "PostgreSQL"]);
    expect(gap.missingCapabilities).toEqual(["Kubernetes"]);
    expect(gap.unassignedRoles).toContain("AI/ML Developer");
    expect(gap.unassignedRoles).toContain("Presentation Lead");
  });

  it("assesses participation feasibility and separates publication gates honestly", () => {
    expect(
      assessParticipationFeasibility({
        deadlineDate: "2027-01-10",
        participationMode: "offline",
        teamCount: 1,
        requiredMinTeam: 3,
        hasScheduleConflict: false,
        willingToTravel: true,
      }).status
    ).toBe("requires_team");

    expect(
      assessParticipationFeasibility({
        deadlineDate: "2027-01-10",
        participationMode: "online",
        teamCount: 3,
        requiredMinTeam: 2,
        hasScheduleConflict: true,
        willingToTravel: false,
      }).status
    ).toBe("scheduling_conflict");

    expect(
      determinePublicationGate({
        verificationStatus: "partially_verified",
        registrationStatus: "open",
        deadlineDate: "2028-01-01",
      })
    ).toBe("review_queue");
  });
});
