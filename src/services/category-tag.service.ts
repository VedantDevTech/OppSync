import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_OPPORTUNITY_CATEGORIES } from "@/lib/constants/opportunities";
import type {
  CustomFieldDefinition,
  OpportunityCategory,
  TagRecord,
} from "@/types/opportunities";

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `cat-${Date.now()}`
  );
}

export async function ensureUserCategories(
  supabase: SupabaseClient,
  userId: string
): Promise<OpportunityCategory[]> {
  const { data: existing, error } = await supabase
    .from("opportunity_categories")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  if (existing && existing.length > 0) {
    return existing as OpportunityCategory[];
  }

  // Seed default categories via idempotent upsert
  const seedRows = DEFAULT_OPPORTUNITY_CATEGORIES.map((cat) => ({
    user_id: userId,
    slug: cat.slug,
    name: cat.name,
    icon: cat.icon,
    color: cat.color,
    sort_order: cat.sort_order,
    is_system: true,
    is_archived: false,
  }));

  const { data: inserted, error: insertErr } = await supabase
    .from("opportunity_categories")
    .upsert(seedRows, { onConflict: "user_id,slug" })
    .select("*")
    .order("sort_order", { ascending: true });

  if (insertErr) {
    throw new Error(insertErr.message);
  }

  return (inserted ?? []) as OpportunityCategory[];
}

export async function createCustomCategory(
  supabase: SupabaseClient,
  userId: string,
  input: {
    name: string;
    icon: string;
    color: string;
    parent_category_id?: string | null;
  }
): Promise<OpportunityCategory> {
  const existing = await ensureUserCategories(supabase, userId);
  const baseSlug = slugify(input.name);
  const slug = existing.some((c) => c.slug === baseSlug)
    ? `${baseSlug}-${Date.now().toString(36).slice(-4)}`
    : baseSlug;

  const maxSort = existing.reduce((m, c) => Math.max(m, c.sort_order), 0);

  const { data, error } = await supabase
    .from("opportunity_categories")
    .insert({
      user_id: userId,
      parent_category_id: input.parent_category_id ?? null,
      slug,
      name: input.name,
      icon: input.icon,
      color: input.color,
      sort_order: maxSort + 1,
      is_system: false,
      is_archived: false,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create category.");
  }
  return data as OpportunityCategory;
}

export async function updateCategory(
  supabase: SupabaseClient,
  userId: string,
  input: {
    id: string;
    name?: string;
    icon?: string;
    color?: string;
    sort_order?: number;
    is_archived?: boolean;
    parent_category_id?: string | null;
  }
): Promise<OpportunityCategory> {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.icon !== undefined) patch.icon = input.icon;
  if (input.color !== undefined) patch.color = input.color;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;
  if (input.is_archived !== undefined) patch.is_archived = input.is_archived;
  if (input.parent_category_id !== undefined) {
    patch.parent_category_id = input.parent_category_id;
  }

  const { data, error } = await supabase
    .from("opportunity_categories")
    .update(patch)
    .eq("id", input.id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to update category.");
  }
  return data as OpportunityCategory;
}

export async function deleteCategorySafely(
  supabase: SupabaseClient,
  userId: string,
  categoryId: string,
  reassignCategoryId?: string | null
): Promise<void> {
  const { data: cat } = await supabase
    .from("opportunity_categories")
    .select("id, is_system, name")
    .eq("id", categoryId)
    .eq("user_id", userId)
    .single();

  if (!cat) {
    throw new Error("Category not found.");
  }

  const { count, error: countErr } = await supabase
    .from("opportunities")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("category_id", categoryId)
    .is("deleted_at", null);

  if (countErr) throw new Error(countErr.message);

  if ((count ?? 0) > 0) {
    if (!reassignCategoryId || reassignCategoryId === categoryId) {
      throw new Error(
        `Category "${cat.name}" contains ${count} opportunities. Reassign them to another category before deleting.`
      );
    }

    const { error: reassignErr } = await supabase
      .from("opportunities")
      .update({ category_id: reassignCategoryId })
      .eq("user_id", userId)
      .eq("category_id", categoryId);

    if (reassignErr) throw new Error(reassignErr.message);
  }

  if (cat.is_system) {
    // Archive system default categories rather than hard deleting
    const { error: archErr } = await supabase
      .from("opportunity_categories")
      .update({ is_archived: true })
      .eq("id", categoryId)
      .eq("user_id", userId);
    if (archErr) throw new Error(archErr.message);
    return;
  }

  const { error: delErr } = await supabase
    .from("opportunity_categories")
    .delete()
    .eq("id", categoryId)
    .eq("user_id", userId);

  if (delErr) throw new Error(delErr.message);
}

export async function listTags(
  supabase: SupabaseClient,
  userId: string
): Promise<TagRecord[]> {
  const { data, error } = await supabase
    .from("tags")
    .select("*")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as TagRecord[];
}

export async function createTag(
  supabase: SupabaseClient,
  userId: string,
  input: { name: string; color: string }
): Promise<TagRecord> {
  const { data, error } = await supabase
    .from("tags")
    .upsert(
      { user_id: userId, name: input.name, color: input.color },
      { onConflict: "user_id,name" }
    )
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Failed to create tag.");
  return data as TagRecord;
}

export async function updateTag(
  supabase: SupabaseClient,
  userId: string,
  input: { id: string; name?: string; color?: string }
): Promise<TagRecord> {
  const patch: Record<string, unknown> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.color !== undefined) patch.color = input.color;

  const { data, error } = await supabase
    .from("tags")
    .update(patch)
    .eq("id", input.id)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (error || !data) throw new Error(error?.message || "Failed to update tag.");
  return data as TagRecord;
}

export async function deleteTag(
  supabase: SupabaseClient,
  userId: string,
  tagId: string
): Promise<void> {
  const { error } = await supabase
    .from("tags")
    .delete()
    .eq("id", tagId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function listCustomFieldDefinitions(
  supabase: SupabaseClient,
  userId: string
): Promise<CustomFieldDefinition[]> {
  const { data, error } = await supabase
    .from("opportunity_custom_field_definitions")
    .select("*")
    .eq("user_id", userId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as CustomFieldDefinition[];
}

export async function createCustomFieldDefinition(
  supabase: SupabaseClient,
  userId: string,
  input: {
    label: string;
    field_type: CustomFieldDefinition["field_type"];
    category_id?: string | null;
    options: string[];
  }
): Promise<CustomFieldDefinition> {
  const fieldKey = `${slugify(input.label).replace(/-/g, "_")}_${Date.now().toString(36).slice(-3)}`;

  const { data, error } = await supabase
    .from("opportunity_custom_field_definitions")
    .insert({
      user_id: userId,
      category_id: input.category_id ?? null,
      field_key: fieldKey,
      label: input.label,
      field_type: input.field_type,
      options: input.options,
    })
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to create custom field.");
  }
  return data as CustomFieldDefinition;
}

export async function deleteCustomFieldDefinition(
  supabase: SupabaseClient,
  userId: string,
  id: string
): Promise<void> {
  const { error } = await supabase
    .from("opportunity_custom_field_definitions")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}
