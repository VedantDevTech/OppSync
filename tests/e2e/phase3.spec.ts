import { expect, test } from "@playwright/test";

test.describe("Phase 3 Protected Routes & API Authorization", () => {
  test("redirects unauthenticated access on Dashboard, Important Opportunities, and Opportunity Tracker", async ({
    page,
  }) => {
    for (const route of [
      "/dashboard",
      "/important-opportunities",
      "/opportunities",
      "/opportunities/11111111-1111-4111-8111-111111111111",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      expect(page.url()).toContain("/sign-in");
      expect(page.url()).toContain(encodeURIComponent(route));
    }
  });

  test("rejects unauthenticated API requests to Phase 3 endpoints", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/opportunities",
      "/api/v1/dashboard",
      "/api/v1/categories",
      "/api/v1/tags",
    ]) {
      const res = await request.get(endpoint);
      expect([401, 503]).toContain(res.status());
    }
  });
});
