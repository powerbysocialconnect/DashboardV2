"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  FolderOpen,
  GripVertical,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSmoothReorder } from "./useSmoothReorder";
import { QuickCreateCategoryDialog } from "./QuickCreateCatalogDialog";
import {
  addPickerId,
  addPickerIdsBulk,
  CATEGORY_HIDDEN_WARNING,
  CATEGORY_REMOVED_WARNING,
  DEFAULT_CATEGORY_LIST_MAX,
  PICK_CATEGORY_LABEL,
  removePickerId,
  reorderPickerIds,
  type PickerCategory,
} from "@/lib/themes/catalogPicker";

function CategoryThumb({ category }: { category: PickerCategory | undefined }) {
  const src = category?.image_url;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded object-cover bg-muted" />;
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
      <FolderOpen className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

function StatusBadge({ active }: { active?: boolean | null }) {
  if (active === false) {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-900">
        Draft
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-emerald-800">
      Active
    </span>
  );
}

function productCountLabel(count?: number | null): string | null {
  if (typeof count !== "number" || !Number.isFinite(count)) return null;
  return count === 1 ? "1 product" : `${count} products`;
}

export interface CategoryPickerProps {
  /** "stall" on a stall theme, "store" otherwise. */
  liveWord?: "store" | "stall";
  mode: "single" | "multi";
  categories: PickerCategory[];
  /** Selected category id (single mode). */
  value?: string;
  /** Selected category ids (multi mode). */
  selectedIds?: string[];
  onChangeSingle?: (id: string) => void;
  onChangeMulti?: (ids: string[]) => void;
  maxItems?: number;
  categoriesEndpoint?: string;
  uploadEndpoint?: string;
  onCategoryCreated?: (category: PickerCategory) => void;
}

/**
 * Searchable category picker with thumbnails, product counts, Active/Draft badges,
 * drag-to-reorder (for `category_list`), and inline "+ New category" creation.
 */
export function CategoryPicker({
  mode,
  categories,
  value = "",
  selectedIds = [],
  onChangeSingle,
  onChangeMulti,
  maxItems = DEFAULT_CATEGORY_LIST_MAX,
  categoriesEndpoint,
  uploadEndpoint,
  onCategoryCreated,
  liveWord = "store",
}: CategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const dragGroup = `cat-list-${useId()}`;

  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const selectedSet = mode === "multi" ? new Set(selectedIds) : null;
    return categories.filter((c) => {
      if (selectedSet && selectedSet.has(c.id)) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || (c.slug || "").toLowerCase().includes(q);
    });
  }, [categories, query, mode, selectedIds]);

  const { dragIndex, startDrag } = useSmoothReorder(dragGroup, (from, to) => {
    if (mode === "multi" && onChangeMulti) {
      onChangeMulti(reorderPickerIds(selectedIds, from, to));
    }
  });

  const handleCreated = (created: PickerCategory) => {
    onCategoryCreated?.(created);
    if (mode === "single") {
      onChangeSingle?.(created.id);
      setOpen(false);
    } else {
      onChangeMulti?.(addPickerId(selectedIds, created.id, maxItems));
    }
  };

  if (mode === "single") {
    const trimmedValue = value.trim();
    const picked = trimmedValue ? byId.get(trimmedValue) : undefined;
    const isMissing = Boolean(trimmedValue && !picked);
    const isDraft = Boolean(picked && picked.active === false);
    const isEmpty = Boolean(picked && picked.active !== false && picked.product_count === 0);

    return (
      <div className="space-y-2" data-testid="category-picker-single">
        {isMissing ? (
          <div
            className="flex items-start justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950"
            role="status"
            data-testid="category-missing-warning"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">{CATEGORY_REMOVED_WARNING}</p>
                <p className="text-[11px] text-amber-900/80">Hidden on your live {liveWord} until you pick another.</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 text-xs bg-background"
                onClick={() => setOpen((v) => !v)}
              >
                Pick
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onChangeSingle?.("")}
                aria-label="Clear removed category"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : picked ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-2">
              <CategoryThumb category={picked} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="truncate text-xs font-medium">{picked.name}</p>
                  <StatusBadge active={picked.active} />
                </div>
                {productCountLabel(picked.product_count) && (
                  <p className="text-[11px] text-muted-foreground">{productCountLabel(picked.product_count)}</p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs shrink-0"
                onClick={() => setOpen((v) => !v)}
              >
                Change
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => onChangeSingle?.("")}
                aria-label={`Clear ${picked.name}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            {isDraft && (
              <p className="text-[11px] text-amber-800" role="status">
                {CATEGORY_HIDDEN_WARNING}
              </p>
            )}
            {isEmpty && (
              <p className="text-[11px] text-muted-foreground">
                0 products in this category yet.
              </p>
            )}
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full justify-between text-xs font-normal text-muted-foreground hover:text-foreground"
            onClick={() => setOpen((v) => !v)}
            data-testid="category-picker-trigger"
          >
            <span className="flex items-center gap-2 truncate">
              <FolderOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              {PICK_CATEGORY_LABEL}
            </span>
            <span className="text-[11px] font-medium text-foreground">Choose</span>
          </Button>
        )}

        {open && (
          <div className="rounded-lg border bg-popover p-2.5 shadow-sm space-y-2" data-testid="category-picker-panel">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search categories…"
                aria-label="Search categories"
                className="h-8 pl-8 text-xs"
              />
            </div>

            {filtered.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">
                {categories.length === 0 ? "No categories yet." : "No categories match your search."}
              </p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {filtered.map((cat) => {
                  const selected = cat.id === trimmedValue;
                  const countText = productCountLabel(cat.product_count);
                  return (
                    <li key={cat.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeSingle?.(cat.id);
                          setOpen(false);
                          setQuery("");
                        }}
                        className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-muted/70 ${
                          selected ? "bg-muted" : ""
                        }`}
                      >
                        <CategoryThumb category={cat} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate text-xs font-medium text-foreground">{cat.name}</span>
                            <StatusBadge active={cat.active} />
                          </div>
                          {countText && <p className="text-[11px] text-muted-foreground">{countText}</p>}
                        </div>
                        {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {categoriesEndpoint && (
              <div className="border-t pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  onClick={() => setCreateOpen(true)}
                  data-testid="new-category-button"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  New category
                </Button>
              </div>
            )}
          </div>
        )}

        {categoriesEndpoint && (
          <QuickCreateCategoryDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            categoriesEndpoint={categoriesEndpoint}
            uploadEndpoint={uploadEndpoint}
            onCreated={handleCreated}
          />
        )}
      </div>
    );
  }

  // Multi mode: category_list
  const atLimit = selectedIds.length >= maxItems;
  const remainingSlots = Math.max(0, maxItems - selectedIds.length);
  const canBulkAdd = filtered.length > 1 && remainingSlots > 0;

  return (
    <div className="space-y-3" data-testid="category-picker-multi">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-muted-foreground">
            Shown in this order ({selectedIds.length} of {maxItems})
          </p>
        </div>

        {selectedIds.length === 0 ? (
          <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
            {PICK_CATEGORY_LABEL}. Search below and press Add.
          </p>
        ) : (
          <ul className="space-y-1">
            {selectedIds.map((id, index) => {
              const cat = byId.get(id);
              const missing = !cat;
              return (
                <li
                  key={id}
                  data-drag-group={dragGroup}
                  className={`flex items-center gap-1.5 rounded-md border p-1.5 ${
                    missing
                      ? "border-amber-300 bg-amber-50/70"
                      : dragIndex === index
                        ? "bg-background shadow-md ring-1 ring-ring"
                        : "bg-muted/30"
                  }`}
                >
                  <button
                    type="button"
                    onPointerDown={startDrag(index)}
                    className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground active:cursor-grabbing touch-none"
                    aria-label={`Drag to reorder ${cat?.name ?? "category"}`}
                  >
                    <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <CategoryThumb category={cat} />
                  <div className="min-w-0 flex-1">
                    {missing ? (
                      <p className="truncate text-xs font-medium text-amber-900">
                        {CATEGORY_REMOVED_WARNING}
                      </p>
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="truncate text-xs font-medium">{cat.name}</p>
                          <StatusBadge active={cat.active} />
                        </div>
                        {productCountLabel(cat.product_count) && (
                          <p className="text-[11px] text-muted-foreground">
                            {productCountLabel(cat.product_count)}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    disabled={index === 0}
                    onClick={() => onChangeMulti?.(reorderPickerIds(selectedIds, index, index - 1))}
                    aria-label={`Move ${cat?.name ?? "category"} up`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    disabled={index === selectedIds.length - 1}
                    onClick={() => onChangeMulti?.(reorderPickerIds(selectedIds, index, index + 1))}
                    aria-label={`Move ${cat?.name ?? "category"} down`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => onChangeMulti?.(removePickerId(selectedIds, id))}
                    aria-label={`Remove ${cat?.name ?? "category"}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Search and add */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search categories…"
              aria-label="Search categories"
              className="h-8 pl-8 text-xs"
            />
          </div>
          {canBulkAdd && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 shrink-0 px-2 text-xs"
              onClick={() =>
                onChangeMulti?.(
                  addPickerIdsBulk(
                    selectedIds,
                    filtered.map((c) => c.id),
                    maxItems
                  )
                )
              }
            >
              Add all
            </Button>
          )}
        </div>

        {atLimit ? (
          <p className="text-[11px] text-muted-foreground">
            Maximum of {maxItems} categories chosen. Remove one to add another.
          </p>
        ) : filtered.length === 0 ? (
          <p className="px-1 py-2 text-xs text-muted-foreground">
            {categories.length === 0
              ? "This store has no categories yet."
              : query.trim()
                ? "No categories match your search."
                : "All categories are already chosen."}
          </p>
        ) : (
          <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {filtered.map((cat) => (
              <li key={cat.id} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50">
                <CategoryThumb category={cat} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="truncate text-xs">{cat.name}</p>
                    <StatusBadge active={cat.active} />
                  </div>
                  {productCountLabel(cat.product_count) && (
                    <p className="text-[11px] text-muted-foreground">{productCountLabel(cat.product_count)}</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs shrink-0"
                  onClick={() => onChangeMulti?.(addPickerId(selectedIds, cat.id, maxItems))}
                  aria-label={`Add ${cat.name}`}
                >
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}

        {categoriesEndpoint && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full text-xs"
            onClick={() => setCreateOpen(true)}
            data-testid="new-category-button"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            New category
          </Button>
        )}
      </div>

      {categoriesEndpoint && (
        <QuickCreateCategoryDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          categoriesEndpoint={categoriesEndpoint}
          uploadEndpoint={uploadEndpoint}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
