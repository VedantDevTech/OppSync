import { describe, expect, it } from "vitest";
import {
  detectPortalAdapter,
  isEventCandidateTitle,
  parseIcsFeedListings,
} from "@/services/discovery/adapters.service";
import { computeExplainableEventRelevance } from "@/services/discovery/source-manager.service";
import {
  assessEventCalendarConflictStatus,
  computeStraightLineDistanceKm,
} from "@/services/events/event-intelligence.service";
import type { EventPreferencesRecord } from "@/types/events";
import type { CalendarEventRecord } from "@/types/productivity";

describe("Phase 8 Event Platform Adapters & ICS Extraction", () => {
  it("detects Meetup, Luma, Eventbrite, Townscript, GDG, AWS, Microsoft, and .ics feeds", () => {
    expect(detectPortalAdapter("https://www.meetup.com/python-pune/")).toMatchObject({
      adapterName: "meetup_limited_portal",
      preferredMethod: "google_search",
    });
    expect(detectPortalAdapter("https://lu.ma/genai-summit").adapterName).toBe("luma_public");
    expect(detectPortalAdapter("https://www.eventbrite.com/e/cloud-day").adapterName).toBe(
      "eventbrite_portal"
    );
    expect(detectPortalAdapter("https://www.townscript.com/e/tech").adapterName).toBe(
      "townscript_portal"
    );
    expect(detectPortalAdapter("https://gdg.community.dev/gdg-pune/").adapterName).toBe(
      "gdg_community_portal"
    );
    expect(detectPortalAdapter("https://aws.amazon.com/events/").adapterName).toBe(
      "aws_community_events"
    );
    expect(detectPortalAdapter("https://developer.microsoft.com/en-us/reactor/").adapterName).toBe(
      "microsoft_events_portal"
    );
    expect(detectPortalAdapter("https://events.example.org/calendar.ics").adapterName).toBe(
      "ics_calendar_feed"
    );
  });

  it("parses public VEVENT blocks from .ics feeds safely", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:GDG Cloud Study Jam",
      "DTSTART:20270314T100000Z",
      "LOCATION:Pune Tech Park",
      "URL:https://gdg.community.dev/events/study-jam",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");

    const parsed = parseIcsFeedListings(ics, "GDG Pune", "https://gdg.community.dev");
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      title: "GDG Cloud Study Jam",
      companyName: "GDG Pune",
      deadlineDate: "2027-03-14",
      locationText: "Pune Tech Park",
    });
  });

  it("filters tech event candidates while respecting excluded phrases", () => {
    expect(isEventCandidateTitle("AWS Community Day Bengaluru 2027")).toBe(true);
    expect(isEventCandidateTitle("Hands-On Kubernetes Workshop")).toBe(true);
    expect(isEventCandidateTitle("Office Catering Notice")).toBe(false);
  });
});

describe("Phase 8 Location Distance, Conflict Detection & Explainable Relevance", () => {
  it("computes Haversine straight-line distance only when coordinates exist", () => {
    expect(computeStraightLineDistanceKm(null, { lat: 18.52, lon: 73.85 })).toBeNull();
    // Approximate distance between Pune (18.5204, 73.8567) and Mumbai (19.076, 72.8777) ~118-122 km
    const dist = computeStraightLineDistanceKm(
      { lat: 18.5204, lon: 73.8567 },
      { lat: 19.076, lon: 72.8777 }
    );
    expect(dist).not.toBeNull();
    expect(dist!).toBeGreaterThan(100);
    expect(dist!).toBeLessThan(140);
  });

  it("reuses calendar conflict detection for timed events vs date-only events", () => {
    const existing: CalendarEventRecord[] = [
      {
        id: "ev-1",
        user_id: "u1",
        category_id: null,
        opportunity_id: null,
        opportunity_event_id: null,
        task_id: null,
        event_kind: "university_exam",
        title: "Midterm Exam",
        description: null,
        location: null,
        meeting_link: null,
        start_at: "2027-02-20T10:00:00.000Z",
        end_at: "2027-02-20T12:00:00.000Z",
        start_date: "2027-02-20",
        end_date: "2027-02-20",
        date_precision: "datetime",
        timezone: "UTC",
        priority: "critical",
        is_source_controlled: false,
        source_key: null,
        rrule: null,
        recurrence_end_date: null,
        custom_tags: [],
        notes: null,
        created_at: "2026-12-06T00:00:00Z",
        updated_at: "2026-12-06T00:00:00Z",
      },
    ];

    expect(
      assessEventCalendarConflictStatus({
        startAt: null,
        endAt: null,
        existingEvents: existing,
      }).status
    ).toBe("insufficient_info");

    const overlap = assessEventCalendarConflictStatus({
      startAt: "2027-02-20T10:30:00.000Z",
      endAt: "2027-02-20T11:30:00.000Z",
      existingEvents: existing,
    });
    expect(overlap.status).toBe("full_overlap");
    expect(overlap.conflictingTitles).toContain("Midterm Exam");
  });

  it("calculates explainable relevance score without guaranteeing admission", () => {
    const prefs: EventPreferencesRecord = {
      user_id: "u1",
      current_city: "Pune",
      preferred_cities: ["Pune"],
      regional_cities: ["Mumbai"],
      national_cities: ["Bengaluru"],
      preferred_states: ["Maharashtra"],
      preferred_countries: ["India"],
      max_travel_distance_km: 120,
      willing_to_travel: true,
      travel_budget: null,
      accommodation_required: false,
      allow_online: true,
      allow_offline: true,
      allow_hybrid: true,
      free_only: true,
      max_registration_fee: null,
      include_national_flagship_outside_radius: true,
      preferred_topics: ["Cloud Computing", "Artificial Intelligence"],
      preferred_formats: ["workshop"],
      experience_level: "intermediate",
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
    };

    const res = computeExplainableEventRelevance({
      title: "Cloud Computing & Artificial Intelligence Workshop",
      organizerName: "GDG Pune",
      topics: ["Cloud Computing", "Artificial Intelligence"],
      locationText: "Pune",
      workMode: "offline",
      isFree: true,
      skillMatch: {
        matchingRequired: ["Docker", "Python"],
        matchingPreferred: [],
        missingRequired: [],
        missingPreferred: [],
      },
      prefs,
      followedOrganizers: ["GDG Pune"],
    });

    expect(res.score).toBe(100);
    expect(res.explanation).toContain("Not an admission guarantee");
  });
});
