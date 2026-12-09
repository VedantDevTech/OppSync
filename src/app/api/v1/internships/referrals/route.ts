import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createReferralSchema } from "@/lib/validation/internships";
import { draftReferralOutreachWithGemini } from "@/services/internships/internship.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("application_referrals")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: data ?? [] });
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

  const parsed = createReferralSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const draftMessage = d.generateDraft
    ? await draftReferralOutreachWithGemini(
        auth.supabase,
        auth.user.id,
        d.companyName,
        d.roleTitle ?? null,
        d.contactName
      )
    : null;

  const { data, error } = await auth.supabase
    .from("application_referrals")
    .insert({
      user_id: auth.user.id,
      opportunity_id: d.opportunityId ?? null,
      company_name: d.companyName,
      role_title: d.roleTitle ?? null,
      contact_name: d.contactName,
      contact_role: d.contactRole ?? null,
      contact_profile_url: d.contactProfileUrl ?? null,
      date_contacted: d.dateContacted ?? null,
      referral_status: d.referralStatus,
      follow_up_date: d.followUpDate ?? null,
      draft_message: draftMessage,
      notes: d.notes ?? null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing referral id." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("application_referrals")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ data: { deleted: true } });
}
