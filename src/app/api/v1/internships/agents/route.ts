import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createDiscoveryAgentSchema } from "@/lib/validation/internships";
import { parseNaturalLanguageSearchAgent } from "@/services/discovery/autonomous-discovery.service";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("discovery_agents")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("domain_type", "internship")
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

  const parsed = createDiscoveryAgentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const agent = await parseNaturalLanguageSearchAgent(
      auth.supabase,
      auth.user.id,
      parsed.data
    );
    return NextResponse.json({ data: agent }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build AI Search Agent.",
      },
      { status: 500 }
    );
  }
}
