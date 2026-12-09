import { expect, test } from "@playwright/test";

test.describe("Phase 4 Protected Routes & API Authorization", () => {
  test("redirects unauthenticated access on Calendar, Priority Reminders, and Daily Tasks", async ({
    page,
  }) => {
    for (const route of [
      "/calendar",
      "/priority-reminders",
      "/daily-tasks",
    ]) {
      await page.goto(route, { waitUntil: "networkidle" });
      expect(page.url()).toContain("/sign-in");
      expect(page.url()).toContain(encodeURIComponent(route));
    }
  });

  test("rejects unauthenticated API requests to Phase 4 productivity endpoints", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/v1/calendar",
      "/api/v1/calendar/categories",
      "/api/v1/calendar/ics",
      "/api/v1/calendar/integrations/google",
      "/api/v1/reminders",
      "/api/v1/reminders/templates",
      "/api/v1/reminders/preferences",
      "/api/v1/notifications",
      "/api/v1/tasks",
      "/api/v1/tasks/templates",
      "/api/v1/tasks/targets",
      "/api/v1/tasks/analytics",
    ]) {
      const res = await request.get(endpoint);
      expect([401, 503]).toContain(res.status());
    }
  });
});
