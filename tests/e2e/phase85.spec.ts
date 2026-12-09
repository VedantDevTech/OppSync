import { expect, test } from "@playwright/test";

test.describe("Phase 8.5 Protected Multi-API Intelligence Routes", () => {
  test("rejects unauthenticated requests to Phase 8.5 Intelligence & Crawler APIs", async ({
    request,
  }) => {
    const getProviders = await request.get("/api/v1/intelligence/providers");
    expect(getProviders.status()).toBe(401);

    const patchProvider = await request.patch("/api/v1/intelligence/providers/groq", {
      data: { isEnabled: true },
    });
    expect(patchProvider.status()).toBe(401);

    const diag = await request.post("/api/v1/intelligence/diagnostics", {
      data: { provider: "tavily" },
    });
    expect(diag.status()).toBe(401);

    const bench = await request.post("/api/v1/intelligence/benchmark", {
      data: { category: "Internships", query: "software intern" },
    });
    expect(bench.status()).toBe(401);

    const crawlerGet = await request.get("/api/v1/intelligence/crawler");
    expect(crawlerGet.status()).toBe(401);
  });
});
