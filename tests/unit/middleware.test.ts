import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

describe("Protected Route Middleware", () => {
  it("redirects unauthenticated workspace requests to /sign-in preserving next destination", async () => {
    const req = new NextRequest("http://localhost:3000/internships?section=career-sources");
    const res = await updateSession(req);
    expect(res.status).toBe(307);
    const location = res.headers.get("location") ?? "";
    expect(location).toContain("/sign-in");
    expect(location).toContain("next=%2Finternships");
  });

  it("allows public landing and legal routes without redirect", async () => {
    const req = new NextRequest("http://localhost:3000/");
    const res = await updateSession(req);
    expect(res.status).toBe(200);
  });
});
