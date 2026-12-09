"use client";

import * as React from "react";
import { Archive, ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  CustomFieldDefinition,
  OpportunityCategory,
  TagRecord,
} from "@/types/opportunities";

interface CategoryTagManagerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: OpportunityCategory[];
  tags: TagRecord[];
  customFields: CustomFieldDefinition[];
  onRefresh: () => void;
}

export function CategoryTagManagerModal({
  open,
  onOpenChange,
  categories,
  tags,
  customFields,
  onRefresh,
}: CategoryTagManagerModalProps) {
  const [catName, setCatName] = React.useState("");
  const [catColor, setCatColor] = React.useState("#4F46E5");
  const [parentCatId, setParentCatId] = React.useState("");
  const [reassignTarget, setReassignTarget] = React.useState("");

  const [tagName, setTagName] = React.useState("");
  const [tagColor, setTagColor] = React.useState("#4F46E5");

  const [cfLabel, setCfLabel] = React.useState("");
  const [cfType, setCfType] =
    React.useState<CustomFieldDefinition["field_type"]>("text");
  const [cfOptions, setCfOptions] = React.useState("");

  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const createCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/v1/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          color: catColor,
          icon: "Folder",
          parent_category_id: parentCatId || null,
        }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(json?.error || "Failed to add category.");
      setCatName("");
      setParentCatId("");
      onRefresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Error creating category.");
    } finally {
      setBusy(false);
    }
  };

  const moveCategory = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const a = categories[index]!;
    const b = categories[targetIdx]!;
    setBusy(true);
    await Promise.all([
      fetch("/api/v1/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, sort_order: b.sort_order }),
      }),
      fetch("/api/v1/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: b.id, sort_order: a.sort_order }),
      }),
    ]);
    setBusy(false);
    onRefresh();
  };

  const toggleArchiveCat = async (cat: OpportunityCategory) => {
    setBusy(true);
    await fetch("/api/v1/categories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: cat.id, is_archived: !cat.is_archived }),
    });
    setBusy(false);
    onRefresh();
  };

  const deleteCat = async (cat: OpportunityCategory) => {
    setBusy(true);
    setErr(null);
    const qs = new URLSearchParams({ id: cat.id });
    if (reassignTarget) qs.set("reassignTo", reassignTarget);
    const res = await fetch(`/api/v1/categories?${qs.toString()}`, {
      method: "DELETE",
    });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) {
      setErr(json?.error || "Cannot delete category.");
    } else {
      onRefresh();
    }
    setBusy(false);
  };

  const createTagItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/v1/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: tagName.trim(), color: tagColor }),
    });
    if (!res.ok) setErr("Failed to create tag.");
    else {
      setTagName("");
      onRefresh();
    }
    setBusy(false);
  };

  const deleteTagItem = async (id: string) => {
    setBusy(true);
    await fetch(`/api/v1/tags?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setBusy(false);
    onRefresh();
  };

  const createCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfLabel.trim()) return;
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/v1/custom-fields", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: cfLabel.trim(),
        field_type: cfType,
        options: cfOptions
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    if (!res.ok) setErr("Failed to create custom field.");
    else {
      setCfLabel("");
      setCfOptions("");
      onRefresh();
    }
    setBusy(false);
  };

  const deleteCustomField = async (id: string) => {
    setBusy(true);
    await fetch(`/api/v1/custom-fields?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setBusy(false);
    onRefresh();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Categories, Tags &amp; Custom Fields</DialogTitle>
          <DialogDescription>
            Customize your opportunity taxonomy, colors, subcategories, and
            structured custom fields.
          </DialogDescription>
        </DialogHeader>

        {err && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
            {err}
          </div>
        )}

        <Tabs defaultValue="categories">
          <TabsList>
            <TabsTrigger value="categories">Categories ({categories.length})</TabsTrigger>
            <TabsTrigger value="tags">Tags ({tags.length})</TabsTrigger>
            <TabsTrigger value="fields">Custom Fields ({customFields.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="categories" className="space-y-4">
            <form
              onSubmit={createCategory}
              className="grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                <Label htmlFor="cat-name">Category / Subcategory Name</Label>
                <Input
                  id="cat-name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="e.g., Summer Fellowships"
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-4">
                <Label htmlFor="cat-parent">Parent (for Subcategory)</Label>
                <select
                  id="cat-parent"
                  value={parentCatId}
                  onChange={(e) => setParentCatId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A]"
                >
                  <option value="">Top-level category</option>
                  {categories
                    .filter((c) => !c.parent_category_id && !c.is_archived)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="sm:col-span-1">
                <Label htmlFor="cat-color">Color</Label>
                <input
                  id="cat-color"
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="mt-1 h-9 w-full cursor-pointer rounded border border-[#E2E8F0] bg-white p-1"
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button type="submit" size="sm" className="w-full" disabled={busy}>
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>
            </form>

            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>Reassign active items when deleting:</span>
              <select
                value={reassignTarget}
                onChange={(e) => setReassignTarget(e.target.value)}
                className="h-8 rounded border border-[#E2E8F0] bg-white px-2 text-xs text-[#0F172A]"
              >
                <option value="">None (block if active)</option>
                {categories
                  .filter((c) => !c.is_archived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>

            <div className="max-h-64 divide-y divide-[#E2E8F0] overflow-y-auto rounded-lg border border-[#E2E8F0]">
              {categories.map((cat, idx) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate font-medium text-[#0F172A]">
                      {cat.name}
                    </span>
                    {cat.parent_category_id && <Badge>Subcategory</Badge>}
                    {cat.is_archived && <Badge variant="warning">Archived</Badge>}
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => moveCategory(idx, -1)}
                      disabled={idx === 0 || busy}
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => moveCategory(idx, 1)}
                      disabled={idx === categories.length - 1 || busy}
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => toggleArchiveCat(cat)}
                      disabled={busy}
                      aria-label={cat.is_archived ? "Restore" : "Archive"}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </Button>
                    {!cat.is_system && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-[#DC2626]"
                        onClick={() => deleteCat(cat)}
                        disabled={busy}
                        aria-label="Delete category"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="tags" className="space-y-4">
            <form onSubmit={createTagItem} className="flex gap-2">
              <Input
                value={tagName}
                onChange={(e) => setTagName(e.target.value)}
                placeholder="e.g., Dream Company, Pune, High Prize"
              />
              <input
                type="color"
                value={tagColor}
                onChange={(e) => setTagColor(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-[#E2E8F0] bg-white p-1"
              />
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add Tag"}
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {tags.length === 0 ? (
                <p className="text-xs text-[#64748B]">No custom tags yet.</p>
              ) : (
                tags.map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-[#0F172A]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: tag.color }}
                    />
                    {tag.name}
                    <button
                      type="button"
                      onClick={() => deleteTagItem(tag.id)}
                      className="text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                      aria-label={`Delete ${tag.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </TabsContent>

          <TabsContent value="fields" className="space-y-4">
            <form
              onSubmit={createCustomField}
              className="grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-5">
                <Label htmlFor="cf-label">Field Label</Label>
                <Input
                  id="cf-label"
                  value={cfLabel}
                  onChange={(e) => setCfLabel(e.target.value)}
                  placeholder="e.g., Referral Contact"
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-4">
                <Label htmlFor="cf-type">Type</Label>
                <select
                  id="cf-type"
                  value={cfType}
                  onChange={(e) =>
                    setCfType(
                      e.target.value as CustomFieldDefinition["field_type"]
                    )
                  }
                  className="mt-1 h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#0F172A]"
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="date">Date</option>
                  <option value="checkbox">Checkbox</option>
                  <option value="single_select">Single Select</option>
                  <option value="multi_select">Multi Select</option>
                  <option value="url">URL</option>
                  <option value="notes">Notes</option>
                </select>
              </div>
              <div className="flex items-end sm:col-span-3">
                <Button type="submit" className="w-full" disabled={busy}>
                  Add Field
                </Button>
              </div>
              {(cfType === "single_select" || cfType === "multi_select") && (
                <div className="sm:col-span-12">
                  <Label htmlFor="cf-opts">Options (comma-separated)</Label>
                  <Input
                    id="cf-opts"
                    value={cfOptions}
                    onChange={(e) => setCfOptions(e.target.value)}
                    placeholder="Option A, Option B, Option C"
                    className="mt-1"
                  />
                </div>
              )}
            </form>

            <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0]">
              {customFields.length === 0 ? (
                <p className="p-4 text-center text-xs text-[#64748B]">
                  No custom fields defined yet.
                </p>
              ) : (
                customFields.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-[#0F172A]">
                        {cf.label}
                      </span>{" "}
                      <Badge>{cf.field_type}</Badge>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-[#DC2626]"
                      onClick={() => deleteCustomField(cf.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
