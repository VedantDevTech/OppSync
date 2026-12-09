import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { getMultiApiControlCenterBundle } from "@/services/intelligence/control-center.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const bundle = await getMultiApiControlCenterBundle(auth.supabase, auth.user.id);
    return NextResponse.json({ data: bundle });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load API Control Center telemetry.",
      },
      { status: 500 }
    );
  }
}
