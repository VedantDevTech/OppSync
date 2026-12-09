import { expect, test } from "@playwright/test";

test.describe("Phase 6 Protected Internship & Discovery Routes", () => {
  test("redirects unauthenticated access on /internships to /sign-in", async ({
    page,
  }) => {
    await page.goto("/internships", { waitUntil: "networkidle" });
    expect(page.url()).toContain("/sign-in");
    expect(page.url()).toContain(encodeURIComponent("/internships"));
  });

  test("rejects unauthenticated requests to Phase 6 Internship & Discovery APIs", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/internships",
      "/api/v1/internships/sources",
      "/api/v1/internships/agents",
      "/api/v1/internships/watchlist",
      "/api/v1/internships/referrals",
    ]) {
      const getRes = await request.get(endpoint);
      expect([401, 503]).toContain(getRes.status());
    }

    const postDiscover = await request.post("/api/v1/internships/discover", {
      data: { customFocus: "Backend intern" },
    });
    expect([401, 503]).toContain(postDiscover.status());

    const postSource = await request.post("/api/v1/internships/sources", {
      data: { url: "https://boards.greenhouse.io/stripe" },
    });
    expect([401, 503]).toContain(postSource.status());
  });
});
