import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { opportunitiesToCsv } from "@/lib/utils/csv";
import {
  listOpportunities,
  type OpportunityFilterQuery,
} from "@/services/opportunity.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "json" ? "json" : "csv";
  const idsParam = searchParams.get("ids");
  const scope = searchParams.get("scope") ?? "all";

  const filters: OpportunityFilterQuery = {
    q: searchParams.get("q") ?? undefined,
    tab:
      scope === "important"
        ? "important"
        : ((searchParams.get("tab") as OpportunityFilterQuery["tab"]) ?? "all"),
    categoryId: searchParams.get("categoryId") ?? undefined,
    priority: searchParams.get("priority") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    page: 1,
    pageSize: 1000,
  };

  const result = await listOpportunities(auth.supabase, auth.user.id, filters);
  let records = result.items;

  if (idsParam) {
    const selected = new Set(idsParam.split(",").filter(Boolean));
    records = records.filter((r) => selected.has(r.id));
  }

  if (format === "json") {
    return new NextResponse(JSON.stringify(records, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="oppsync-opportunities.json"',
      },
    });
  }

  const csv = opportunitiesToCsv(records);
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="oppsync-opportunities.csv"',
    },
  });
}
