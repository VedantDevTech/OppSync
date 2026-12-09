import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { dispatchDueInAppNotificationsForUser } from "@/services/reminder.service";

export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  try {
    const result = await dispatchDueInAppNotificationsForUser(
      auth.supabase,
      auth.user.id
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Dispatch failed." },
      { status: 500 }
    );
  }
}
