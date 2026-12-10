import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

function loadLocalEnv(): Record<string, string> {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const out: Record<string, string> = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim();
    out[k] = v;
  }
  return out;
}

test.describe("Phase 9 YouTube & Social Discovery Routes & Authenticated Flow", () => {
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

    const searchYouTube = await request.post("/api/v1/social/youtube/search", {
      data: { query: "Google Summer of Code", type: "video" },
    });
    expect(searchYouTube.status()).toBe(401);

    const listChannels = await request.get("/api/v1/social/youtube/channels");
    expect(listChannels.status()).toBe(401);

    const listSources = await request.get("/api/v1/social/sources");
    expect(listSources.status()).toBe(401);
  });

  test("authenticated flow: follow YouTube channel, inspect verification & quota, save to tracker, handle unavailable provider", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const env = loadLocalEnv();
    const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRole) {
      test.skip(true, "Live Supabase env not present for authenticated E2E.");
      return;
    }

    const admin = createClient(supabaseUrl, serviceRole, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const email = `phase9_e2e_${Date.now()}@oppsync-test.example.com`;
    const password = `OppSync!E2E#${Date.now()}`;
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: "Phase9 E2E Tester" },
    });
    expect(created.error).toBeNull();
    const userId = created.data.user!.id;

    try {
      await admin
        .from("user_profiles")
        .update({ onboarding_completed: true })
        .eq("id", userId);

      // Seed one verified social lead for deterministic save-to-tracker UI validation
      await admin.from("discovery_results").insert({
        user_id: userId,
        domain_type: "social",
        canonical_url: "https://summerofcode.withgoogle.com/",
        application_url: "https://summerofcode.withgoogle.com/",
        title: "E2E Google Summer of Code Verification Test",
        company_name: "Google",
        role_category: "Internships",
        short_summary: "Seeded verified social signal for Phase 9 E2E flow.",
        work_mode: "online",
        is_paid: false,
        fee_classification: "free",
        verification_status: "officially_verified",
        registration_status: "open",
        publication_gate: "verified_open",
        eligibility_status: "eligible",
        relevance_score: 92,
        social_platform: "youtube",
        social_post_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        source_video_id: "dQw4w9WgXcQ",
        source_video_timestamp: "01:30",
      });

      // Sign in cleanly via OppSync /sign-in page
      await page.goto("/sign-in", { waitUntil: "networkidle" });
      await page.getByLabel(/Email/i).fill(email);
      await page.getByLabel(/Password/i).fill(password);
      await page.getByRole("button", { name: /^Sign In$/i }).click();
      await page.waitForURL("**/dashboard", { timeout: 20_000 });

      // Dashboard shows Social & YouTube Discovery widget cleanly
      await expect(page.getByText(/Social Media & YouTube Discovery/i)).toBeVisible({
        timeout: 15_000,
      });

      // Open /ai-intelligence and verify Phase 9 workspace + seeded verified item
      await page.goto("/ai-intelligence", { waitUntil: "networkidle" });
      await expect(
        page.getByText(/YouTube & Public Social Media Discovery \(Phase 9 Active\)/i)
      ).toBeVisible();
      await expect(
        page.getByText("E2E Google Summer of Code Verification Test")
      ).toBeVisible();

      // Add official channel cleanly via UI without auto-scanning to protect quota
      await page.getByRole("button", { name: "+ Google for Developers" }).click();
      await expect(page.getByText(/Added YouTube channel "Google for Developers"/i)).toBeVisible({
        timeout: 15_000,
      });

      // Save seeded result into Opportunity Tracker via UI
      await page.getByRole("button", { name: /^Save to Tracker$/i }).first().click();
      await expect(
        page.getByText(/Saved candidate cleanly into canonical Opportunity Tracker/i)
      ).toBeVisible({ timeout: 15_000 });

      // Simulate unavailable provider gracefully on manual import
      await page.route("**/api/v1/social/import", async (route) => {
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: "All AI providers temporarily unavailable during verification test.",
            code: "AI_PROVIDER_ERROR",
          }),
        });
      });
      await page
        .getByLabel(/Public YouTube Video, Shorts, or Live URL/i)
        .fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
      await page
        .getByRole("button", { name: /Extract & Cross-Verify Official Links/i })
        .click();
      await expect(
        page.getByText(/All AI providers temporarily unavailable during verification test/i)
      ).toBeVisible({ timeout: 10_000 });

      // Open /settings and inspect YouTube Data API v3 in API Control Center
      await page.goto("/settings", { waitUntil: "networkidle" });
      await expect(page.getByText(/YouTube Data API v3/i).first()).toBeVisible({
        timeout: 15_000,
      });
    } finally {
      await admin.auth.admin.deleteUser(userId);
    }
  });
});
