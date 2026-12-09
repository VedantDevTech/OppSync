import { expect, test } from "@playwright/test";

test.describe("Phase 5 Protected AI Routes & Authorization", () => {
  test("redirects unauthenticated access on /ai-intelligence to /sign-in", async ({
    page,
  }) => {
    await page.goto("/ai-intelligence", { waitUntil: "networkidle" });
    expect(page.url()).toContain("/sign-in");
    expect(page.url()).toContain(encodeURIComponent("/ai-intelligence"));
  });

  test("rejects unauthenticated requests to Phase 5 AI APIs", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/ai/smart-import",
      "/api/v1/ai/usage",
    ]) {
      const res = await request.get(endpoint);
      expect([401, 503]).toContain(res.status());
    }

    const postRes = await request.post("/api/v1/ai/smart-import", {
      data: { inputType: "url", url: "https://example.com" },
    });
    expect([401, 503]).toContain(postRes.status());
  });
});
