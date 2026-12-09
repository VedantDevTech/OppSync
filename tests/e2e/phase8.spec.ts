import { expect, test } from "@playwright/test";

test.describe("Phase 8 Protected Event Tracker & Discovery Routes", () => {
  test("redirects unauthenticated access on /events to /sign-in", async ({
    page,
  }) => {
    await page.goto("/events", { waitUntil: "networkidle" });
    expect(page.url()).toContain("/sign-in");
    expect(page.url()).toContain(encodeURIComponent("/events"));
  });

  test("rejects unauthenticated requests to Phase 8 Event & Flagship APIs", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/events",
      "/api/v1/events/sources",
      "/api/v1/events/agents",
      "/api/v1/events/organizers",
      "/api/v1/events/series",
    ]) {
      const getRes = await request.get(endpoint);
      expect([401, 503]).toContain(getRes.status());
    }

    const postDiscover = await request.post("/api/v1/events/discover", {
      data: { focusCategory: "nearby" },
    });
    expect([401, 503]).toContain(postDiscover.status());

    const postSeries = await request.post("/api/v1/events/series", {
      data: { seriesName: "Google I/O", organizerName: "Google" },
    });
    expect([401, 503]).toContain(postSeries.status());
  });
});
