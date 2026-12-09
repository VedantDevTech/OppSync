import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SCREENSHOT_DIR = path.resolve("docs/screenshots/phase2");

test.beforeAll(() => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
});

test.describe("Phase 2 Visual & Interactive Browser Verification", () => {
  test("Landing page desktop layout, zero errors, and interactive showcases", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("favicon")) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    // 1. Desktop Hero Screenshot
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "01-landing-hero-desktop.png"),
      fullPage: false,
    });

    // Verify no horizontal overflow at 1440px
    const overflowDesktop = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowDesktop).toBe(false);

    // Verify main headline & brand
    await expect(
      page.getByRole("heading", {
        name: /Your entire career journey\. Intelligently connected\./i,
      })
    ).toBeVisible();

    // 2. Interactive Product Preview Tabs & Task Checkbox
    const productPreview = page.locator("#product-preview");
    await productPreview.scrollIntoViewIfNeeded();
    await page.getByRole("tab", { name: "Skill Tracker" }).click();
    await expect(
      page.getByText(/Data Analytics · 60-Day Sample Tracker/i)
    ).toBeVisible();

    await page.getByRole("tab", { name: "Overview" }).click();
    await page.waitForTimeout(220);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "02-interactive-product-showcase.png"),
      fullPage: false,
    });

    // 3. Smart Import Interactive Demo
    const smartImport = page.locator("#smart-import-demo");
    await smartImport.scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Hackathon Portal URL" }).click();
    await page.getByRole("button", { name: "Simulate" }).click();
    await expect(
      page.getByText(/Pune Applied AI Builders Hackathon/i)
    ).toBeVisible();

    // 4. Skill Tracker Checkboxes & AI Showcase & FAQ
    const skillShowcase = page.locator("#skill-showcase");
    await skillShowcase.scrollIntoViewIfNeeded();
    await expect(page.getByText(/50% Complete \(2\/4\)/i)).toBeVisible();

    const aiShowcase = page.locator("#ai-showcase");
    await aiShowcase.scrollIntoViewIfNeeded();
    await page
      .getByRole("button", { name: /Find upcoming hackathons in Pune\./i })
      .click();
    await expect(
      page.getByText(/Verified Pune & Maharashtra Hackathons/i)
    ).toBeVisible();

    const faqSection = page.locator("#faq");
    await faqSection.scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /What is OppSync\?/i }).click();
    await expect(
      page.getByText(/AI-powered career and productivity operating system/i)
    ).toBeVisible();

    // 5. Full Landing Page Screenshot
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "03-landing-full-desktop.png"),
      fullPage: true,
    });

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test("Landing page mobile responsiveness (390x844) and mobile drawer", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });

    const overflowMobile390 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowMobile390).toBe(false);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "04-landing-mobile-390.png"),
      fullPage: false,
    });

    await page.setViewportSize({ width: 360, height: 800 });
    const overflowMobile360 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowMobile360).toBe(false);

    await page.setViewportSize({ width: 390, height: 844 });

    await page.getByRole("button", { name: /Open navigation menu/i }).click();
    await expect(
      page.getByRole("navigation", { name: /Mobile Navigation/i })
    ).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "05-landing-mobile-menu.png"),
      fullPage: false,
    });
  });

  test("Authentication pages and protected route redirect", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Protected route /dashboard must redirect unauthenticated users to /sign-in
    await page.goto("/dashboard", { waitUntil: "networkidle" });
    expect(page.url()).toContain("/sign-in");
    expect(page.url()).toContain("next=%2Fdashboard");

    const healthRes = await page.request.get("/api/health");
    const healthJson = (await healthRes.json()) as {
      supabaseConfigured?: boolean;
    };

    await expect(
      page.getByRole("heading", { name: /Welcome back/i })
    ).toBeVisible();
    if (healthJson.supabaseConfigured) {
      await expect(
        page.getByText(/Supabase Configuration Required/i)
      ).not.toBeVisible();
    } else {
      await expect(
        page.getByText(/Supabase Configuration Required/i)
      ).toBeVisible();
    }

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "06-sign-in-desktop.png"),
      fullPage: false,
    });

    if (healthJson.supabaseConfigured) {
      await expect(page.getByRole("button", { name: "Sign In" })).toBeEnabled();
      await page.getByLabel("Email address").fill("invalid-check@oppsync.test");
      await page.getByLabel("Password").fill("InvalidPass123!");
      await page.getByRole("button", { name: "Sign In" }).click();
      await expect(
        page.getByRole("alert").filter({ hasText: /Invalid login credentials/i })
      ).toBeVisible();
    }

    // Verify /sign-up and /forgot-password render cleanly
    await page.goto("/sign-up", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Create your OppSync account/i })
    ).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "07-sign-up-desktop.png"),
      fullPage: false,
    });

    await page.goto("/forgot-password", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: /Reset your password/i })
    ).toBeVisible();
  });
});
