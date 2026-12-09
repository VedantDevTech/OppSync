import { expect, test } from "@playwright/test";

test.describe("Phase 9 Protected YouTube & Social Discovery Routes", () => {
  test("rejects unauthenticated requests to Phase 9 Social & YouTube APIs", async ({
    request,
  }) => {
    const getSocial = await request.get("/api/v1/social");
    expect(getSocial.status()).toBe(401);

    const putSocial = await request.put("/api/v1/social", {
      data: { enableYouTubeDiscovery: true },
    });
    expect(putSocial.status()).toBe(401);

    const importSocial = await request.post("/api/v1/social/import", {
      data: {
        inputType: "youtube_video",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      },
    });
    expect(importSocial.status()).toBe(401);

    const discoverSocial = await request.post("/api/v1/social/discover", {
      data: { customFocus: "internships" },
    });
    expect(discoverSocial.status()).toBe(401);

    const listChannels = await request.get("/api/v1/social/youtube/channels");
    expect(listChannels.status()).toBe(401);

    const listSources = await request.get("/api/v1/social/sources");
    expect(listSources.status()).toBe(401);
  });
});
