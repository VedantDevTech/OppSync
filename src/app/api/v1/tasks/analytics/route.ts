import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { getProductivityAnalytics } from "@/services/task.service";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const days = Math.min(90, Math.max(7, Number(searchParams.get("days") ?? 14)));

  try {
    const analytics = await getProductivityAnalytics(
      auth.supabase,
      auth.user.id,
      days
    );
    return NextResponse.json({ data: analytics });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load analytics." },
      { status: 500 }
    );
  }
}
