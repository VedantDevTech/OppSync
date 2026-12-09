import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "@/lib/utils";
import { signInSchema, signUpSchema } from "@/lib/validation/auth";
import { onboardingSchema } from "@/lib/validation/onboarding";

describe("Validation & Redirect Security", () => {
  it("prevents open redirects in sanitizeRedirectPath", () => {
    expect(sanitizeRedirectPath("/internships")).toBe("/internships");
    expect(sanitizeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined)).toBe("/dashboard");
  });

  it("validates sign-in and sign-up schemas strictly", () => {
    expect(
      signInSchema.safeParse({
        email: "student@university.edu",
        password: "strongpassword123",
      }).success
    ).toBe(true);

    expect(
      signUpSchema.safeParse({
        fullName: "Aarav Kulkarni",
        email: "student@university.edu",
        password: "password123",
        confirmPassword: "mismatchpassword",
      }).success
    ).toBe(false);
  });

  it("allows skipping optional fields in onboardingSchema", () => {
    const result = onboardingSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.timezone).toBe("UTC");
      expect(result.data.onboardingCompleted).toBe(false);
    }
  });
});
