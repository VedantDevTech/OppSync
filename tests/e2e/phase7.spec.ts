import { expect, test } from "@playwright/test";

test.describe("Phase 7 Protected Hackathon & Flagship Routes", () => {
  test("redirects unauthenticated access on /hackathons to /sign-in", async ({
    page,
  }) => {
    await page.goto("/hackathons", { waitUntil: "networkidle" });
    expect(page.url()).toContain("/sign-in");
    expect(page.url()).toContain(encodeURIComponent("/hackathons"));
  });

  test("rejects unauthenticated requests to Phase 7 Hackathon APIs", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/hackathons",
      "/api/v1/hackathons/sources",
      "/api/v1/hackathons/agents",
      "/api/v1/hackathons/flagships",
      "/api/v1/hackathons/problem-statements",
    ]) {
      const getRes = await request.get(endpoint);
      expect([401, 503]).toContain(getRes.status());
    }

    const postDiscover = await request.post("/api/v1/hackathons/discover", {
      data: { focusCategory: "corporate" },
    });
    expect([401, 503]).toContain(postDiscover.status());

    const postFlagship = await request.post("/api/v1/hackathons/flagships", {
      data: {
        competitionName: "Microsoft Imagine Cup",
        organizerName: "Microsoft",
      },
    });
    expect([401, 503]).toContain(postFlagship.status());
  });
});
