import { describe, expect, it } from "vitest";
import { validatePublicHttpUrlSyntax } from "@/lib/security/ssrf";
import {
  createFlagshipEventSeriesSchema,
  eventParticipationActionSchema,
  followOrganizerSchema,
  updateEventPreferencesSchema,
} from "@/lib/validation/events";
import { buildEventSearchQueries } from "@/services/events/event-discovery.service";
import type { CareerProfile, UserProfile } from "@/types/database";
import type { EventPreferencesRecord } from "@/types/events";

describe("Phase 8 Event Validation, SSRF & Configurable Location Queries", () => {
  it("validates event preferences, flagship series, organizer watchlist, and participation schemas", () => {
    expect(
      updateEventPreferencesSchema.safeParse({
        currentCity: "Toronto",
        preferredCities: ["Toronto"],
        regionalCities: ["Waterloo"],
        nationalCities: ["Vancouver"],
        allowOnline: true,
        freeOnly: true,
        weekendOnly: true,
      }).success
    ).toBe(true);

    expect(
      createFlagshipEventSeriesSchema.safeParse({
        seriesName: "AWS re:Invent",
        organizerName: "Amazon Web Services",
        officialWebsite: "https://reinvent.awsevents.com/",
        initialEditionYear: 2027,
      }).success
    ).toBe(true);

    expect(
      followOrganizerSchema.safeParse({
        organizationName: "GDG Toronto",
        entityKind: "community",
        officialWebsite: "https://gdg.community.dev/",
      }).success
    ).toBe(true);

    expect(
      eventParticipationActionSchema.safeParse({
        action: "update_registration",
        approvalStatus: "approval_pending",
        registrationRef: "REG-2027-88",
        ticketLabel: "General Pass",
      }).success
    ).toBe(true);
  });

  it("blocks localhost and private IPs via SSRF validator", () => {
    expect(() => validatePublicHttpUrlSyntax("http://localhost:9000/events")).toThrow();
    expect(validatePublicHttpUrlSyntax("https://lu.ma/discover").hostname).toBe("lu.ma");
  });

  it("builds discovery queries using user-configured cities without hardcoding defaults", () => {
    const profile = { id: "u1", email: "a@b.com", city: "Chicago", country: "USA" } as UserProfile;
    const career = { career_interests: ["Data Analytics", "Power BI"] } as unknown as CareerProfile;
    const prefs = {
      user_id: "u1",
      current_city: "Chicago",
      preferred_cities: ["Chicago"],
      regional_cities: ["Milwaukee"],
      national_cities: ["New York"],
      preferred_topics: ["Power BI", "SQL"],
    } as unknown as EventPreferencesRecord;

    const queries = buildEventSearchQueries({
      profile,
      career,
      prefs,
      followedOrganizers: ["GDG Chicago"],
      focusCategory: "nearby",
    });

    expect(queries[0]).toContain("Chicago");
    expect(queries[0]).not.toContain("Pune");
    expect(queries.some((q) => q.includes("GDG Chicago"))).toBe(true);
  });
});
