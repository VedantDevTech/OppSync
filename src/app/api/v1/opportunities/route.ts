import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createOpportunitySchema } from "@/lib/validation/opportunities";
import {
  createOpportunity,
  DuplicateOpportunityError,
  listOpportunities,
  type OpportunityFilterQuery,
} from "@/services/opportunity.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const filters: OpportunityFilterQuery = {
    q: searchParams.get("q") ?? undefined,
    tab: (searchParams.get("tab") as OpportunityFilterQuery["tab"]) ?? "all",
    categoryId: searchParams.get("categoryId") ?? undefined,
    subcategory: searchParams.get("subcategory") ?? undefined,
    organization: searchParams.get("organization") ?? undefined,
    priority: searchParams.get("priority") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    verificationStatus: searchParams.get("verificationStatus") ?? undefined,
    registrationStatus: searchParams.get("registrationStatus") ?? undefined,
    mode: searchParams.get("mode") ?? undefined,
    location: searchParams.get("location") ?? undefined,
    skill: searchParams.get("skill") ?? undefined,
    tagId: searchParams.get("tagId") ?? undefined,
    source: searchParams.get("source") ?? undefined,
    importSource:
      (searchParams.get("importSource") as "ai" | "manual") ?? undefined,
    eligibilityStatus: searchParams.get("eligibilityStatus") ?? undefined,
    requiresReview: searchParams.get("requiresReview") === "true",
    feeType: (searchParams.get("feeType") as "free" | "paid") ?? undefined,
    bookmarkedOnly: searchParams.get("bookmarkedOnly") === "true",
    deadlineFrom: searchParams.get("deadlineFrom") ?? undefined,
    deadlineTo: searchParams.get("deadlineTo") ?? undefined,
    sortBy:
      (searchParams.get("sortBy") as OpportunityFilterQuery["sortBy"]) ??
      "created_at",
    sortDir:
      (searchParams.get("sortDir") as OpportunityFilterQuery["sortDir"]) ??
      "desc",
    page: Number(searchParams.get("page") ?? 1) || 1,
    pageSize: Number(searchParams.get("pageSize") ?? 20) || 20,
  };

  try {
    const { data: profile } = await auth.supabase
      .from("user_profiles")
      .select("timezone")
      .eq("id", auth.user.id)
      .maybeSingle();

    const result = await listOpportunities(
      auth.supabase,
      auth.user.id,
      filters,
      profile?.timezone ?? "UTC"
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list opportunities." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createOpportunitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const created = await createOpportunity(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    if (err instanceof DuplicateOpportunityError) {
      return NextResponse.json(
        { error: err.message, duplicates: err.matches },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create opportunity." },
      { status: 500 }
    );
  }
}
