import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/api-auth";
import { createOpportunitySchema } from "@/lib/validation/opportunities";
import { ensureUserCategories } from "@/services/category-tag.service";
import {
  createOpportunity,
  DuplicateOpportunityError,
} from "@/services/opportunity.service";

const importRequestSchema = z.object({
  format: z.enum(["csv", "json"]),
  skipDuplicates: z.boolean().default(true),
  items: z.array(z.record(z.string(), z.unknown())).min(1).max(200),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = importRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import payload.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const categories = await ensureUserCategories(auth.supabase, auth.user.id);
  const catByName = new Map(
    categories.map((c) => [c.name.toLowerCase(), c.id])
  );

  const importedIds: string[] = [];
  const duplicates: Array<{ row: number; title: string; reason: string }> = [];
  const errors: Array<{ row: number; message: string }> = [];

  for (let i = 0; i < parsed.data.items.length; i++) {
    const raw = parsed.data.items[i]!;
    const rawCat =
      typeof raw.category === "string"
        ? raw.category.trim().toLowerCase()
        : "";
    const resolvedCategoryId =
      (typeof raw.category_id === "string" ? raw.category_id : null) ??
      (rawCat ? catByName.get(rawCat) ?? null : null);

    const rawSkills =
      typeof raw.required_skills === "string"
        ? raw.required_skills
            .split(/[;,]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : Array.isArray(raw.required_skills)
          ? raw.required_skills.map(String)
          : [];

    const candidate = {
      ...raw,
      category_id: resolvedCategoryId,
      required_skills: rawSkills,
      discovery_method:
        parsed.data.format === "csv" ? "csv_import" : "json_import",
      discovery_source:
        parsed.data.format === "csv" ? "CSV Import" : "JSON Import",
      allow_duplicate: !parsed.data.skipDuplicates,
    };

    const validated = createOpportunitySchema.safeParse(candidate);
    if (!validated.success) {
      errors.push({
        row: i + 1,
        message: validated.error.issues[0]?.message ?? "Validation failed",
      });
      continue;
    }

    try {
      const created = await createOpportunity(
        auth.supabase,
        auth.user.id,
        validated.data
      );
      importedIds.push(created.id);
    } catch (err) {
      if (err instanceof DuplicateOpportunityError) {
        duplicates.push({
          row: i + 1,
          title: validated.data.title,
          reason: err.matches[0]?.matchReason ?? "duplicate",
        });
      } else {
        errors.push({
          row: i + 1,
          message: err instanceof Error ? err.message : "Failed to import row",
        });
      }
    }
  }

  return NextResponse.json({
    data: {
      importedCount: importedIds.length,
      importedIds,
      duplicates,
      errors,
    },
  });
}
