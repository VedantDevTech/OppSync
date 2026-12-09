import { NextResponse } from "next/server";
import { supabaseConfigStatus } from "@/lib/env";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    app: "OppSync",
    phase: 2,
    supabaseConfigured: supabaseConfigStatus.isConfigured,
    timestamp: new Date().toISOString(),
  });
}
