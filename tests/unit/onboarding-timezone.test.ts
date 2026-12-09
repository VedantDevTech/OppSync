import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { OnboardingWizard } from "@/components/onboarding/OnboardingWizard";
import { resolveOnboardingTimezone } from "@/lib/timezone";
import type { WorkspaceUserBundle } from "@/types/database";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

function buildBundle(overrides?: {
  timezone?: string;
  preferredTimezone?: string;
  onboardingCompleted?: boolean;
}): WorkspaceUserBundle {
  return {
    profile: {
      id: "user-1",
      email: "alex@example.com",
      full_name: "Alex Chen",
      avatar_url: "https://lh3.googleusercontent.com/a/test",
      country: "India",
      city: "Pune",
      timezone: overrides?.timezone ?? "UTC",
      onboarding_step: 1,
      onboarding_completed: overrides?.onboardingCompleted ?? false,
      created_at: "2026-12-06T00:00:00Z",
      updated_at: "2026-12-06T00:00:00Z",
    },
    careerProfile: null,
    userPreferences: null,
    notificationPreferences: {
      user_id: "user-1",
      email_enabled: true,
      in_app_enabled: true,
      web_push_enabled: false,
      daily_briefing_time: "08:30",
      preferred_timezone: overrides?.preferredTimezone ?? "UTC",
      quiet_hours_start: "23:00",
      quiet_hours_end: "07:00",
      updated_at: "2026-12-06T00:00:00Z",
    },
  };
}

describe("resolveOnboardingTimezone & OnboardingWizard timezone behavior", () => {
  it("replaces trigger default UTC with detected browser timezone during incomplete onboarding", () => {
    expect(
      resolveOnboardingTimezone({
        savedTimezone: "UTC",
        onboardingCompleted: false,
        browserTimezone: "Asia/Kolkata",
      })
    ).toBe("Asia/Kolkata");
  });

  it("preserves manually selected non-UTC timezone or completed onboarding timezone", () => {
    expect(
      resolveOnboardingTimezone({
        savedTimezone: "America/New_York",
        onboardingCompleted: false,
        browserTimezone: "Asia/Kolkata",
      })
    ).toBe("America/New_York");

    expect(
      resolveOnboardingTimezone({
        savedTimezone: "UTC",
        onboardingCompleted: true,
        browserTimezone: "Asia/Kolkata",
      })
    ).toBe("UTC");

    expect(
      resolveOnboardingTimezone({
        savedTimezone: "UTC",
        onboardingCompleted: false,
        browserTimezone: "Asia/Kolkata",
        manuallyEdited: true,
      })
    ).toBe("UTC");
  });

  it("auto-detects browser timezone in OnboardingWizard when saved timezone is default UTC", async () => {
    const dtfSpy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(
      () =>
        ({
          resolvedOptions: () => ({ timeZone: "Asia/Kolkata" }),
        }) as unknown as Intl.DateTimeFormat
    );

    render(
      React.createElement(OnboardingWizard, {
        initialBundle: buildBundle({ timezone: "UTC", onboardingCompleted: false }),
        userEmail: "alex@example.com",
      })
    );

    const tzInput = screen.getByLabelText("Timezone") as HTMLInputElement;
    await waitFor(() => {
      expect(tzInput.value).toBe("Asia/Kolkata");
    });

    dtfSpy.mockRestore();
  });

  it("preserves manually saved timezone in OnboardingWizard when non-UTC", async () => {
    const dtfSpy = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(
      () =>
        ({
          resolvedOptions: () => ({ timeZone: "Asia/Kolkata" }),
        }) as unknown as Intl.DateTimeFormat
    );

    render(
      React.createElement(OnboardingWizard, {
        initialBundle: buildBundle({
          timezone: "Europe/London",
          onboardingCompleted: true,
        }),
        userEmail: "alex@example.com",
      })
    );

    const tzInput = screen.getByLabelText("Timezone") as HTMLInputElement;
    await waitFor(() => {
      expect(tzInput.value).toBe("Europe/London");
    });

    dtfSpy.mockRestore();
  });
});
