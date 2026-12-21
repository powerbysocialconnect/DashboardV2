"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Package,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPrice } from "@/lib/currency";
import {
  addProductId,
  moveProductId,
  missingPickerIds,
  pickedCountExceedsLimit,
  pickerPrice,
  removeProductId,
  reorderProductIds,
} from "@/lib/themes/productPickerOrder";
import {
  addPickerIdsBulk,
  isProductLive,
  PICK_PRODUCT_LABEL,
  PRODUCT_HIDDEN_WARNING,
  PRODUCT_REMOVED_WARNING,
  type PickerCategory,
  type PickerProductLike,
} from "@/lib/themes/catalogPicker";
import { useSmoothReorder } from "./useSmoothReorder";
import { QuickCreateProductDialog } from "./QuickCreateCatalogDialog";

export type PickerProduct = {
  id: string;
  name: string;
  category_id?: string | null;
  product_categories?: Array<{ category_id?: string | null }> | null;
  price?: number | null;
  image_urls?: string[] | null;
  active?: boolean | null;
  status?: string | null;
  stock?: number | null;
  product_variants?: Array<{ price?: number | null; active?: boolean | null }> | null;
};

const MAX_ROWS = 50;
const SEARCH_DEBOUNCE_MS = 250;

/** Pauses after the owner stops typing, so each pause sends one search request. */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

async function fetchPickerProducts(
  endpoint: string,
  params: Record<string, string>,
  signal: AbortSignal
): Promise<PickerProduct[]> {
  const qs = new URLSearchParams({ ...params, includeDrafts: "1" }).toString();
  const res = await fetch(`${endpoint}?${qs}`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`Product lookup failed (${res.status})`);
  const data = (await res.json()) as { products?: PickerProduct[] };
  return Array.isArray(data.products) ? data.products : [];
}

function productInCategory(p: PickerProduct, categoryId: string): boolean {
  if (p.category_id === categoryId) return true;
  return Array.isArray(p.product_categories)
    ? p.product_categories.some((link) => link?.category_id === categoryId)
    : false;
}

function Thumb({ product }: { product: PickerProduct | undefined }) {
  const src = product?.image_urls?.[0];
  if (src) {
    // Owner product photos come from any host, so a plain <img> is used.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded object-cover bg-muted" />;
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
      <Package className="h-4 w-4" aria-hidden="true" />
    </div>
  );
}

function ProductStatusBadge({ product }: { product: PickerProduct | undefined }) {
  if (!product) return null;
  const live = isProductLive(product);
  if (!live) {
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

function PriceText({ product, currency }: { product: PickerProduct | undefined; currency: string }) {
  const price = product ? pickerPrice(product) : null;
  if (!price) return null;
  return (
    <span className="text-[11px] text-muted-foreground tabular-nums">
      {price.from ? "From " : ""}
      {formatPrice(price.amount, currency)}
    </span>
  );
}

/**
 * Picks one (`mode="single"`) or several (`mode="multi"`) products from the store's catalogue.
 * Supports search, category filtering, Active/Draft badges, drag-to-reorder, bulk add,
 * and inline "+ New product" creation without losing unsaved editor changes.
 */
export function ProductPicker({
  mode = "multi",
  products,
  selectedIds = [],
  value = "",
  onChange,
  onChangeSingle,
  categoryId,
  categories = [],
  limit,
  enforceLimit = false,
  photoOverrides,
  onPhotoOverrideChange,
  currency,
  productsEndpoint,
  uploadEndpoint,
  onProductCreated,
  addProductHref = "/dashboard/products/new",
  liveWord = "store",
}: {
  /** "stall" on a stall theme, "store" otherwise. */
  liveWord?: "store" | "stall";
  mode?: "single" | "multi";
  products: PickerProduct[];
  selectedIds?: string[];
  value?: string;
  onChange?: (ids: string[]) => void;
  onChangeSingle?: (id: string) => void;
  /** When set, the list only offers products from this collection (the existing filter). */
  categoryId?: string;
  /** Store categories for optional in-picker category filtering and quick-create. */
  categories?: PickerCategory[];
  /** The section's "Number of products"; hand-picked items beyond it are not shown. */
  limit?: number | null;
  /** When true, disables adding beyond `limit` and caps bulk add to `limit`. */
  enforceLimit?: boolean;
  /** Optional per-product photo override map for this section only (`{ [productId]: url }`). */
  photoOverrides?: Record<string, string>;
  /** Called when an owner uploads, swaps, or clears a per-product section photo override. */
  onPhotoOverrideChange?: (productId: string, url: string) => void;
  currency: string;
  /** Owner product search, id lookup, and POST create endpoint, e.g. `.../theme-config/products`. */
  productsEndpoint?: string;
  uploadEndpoint?: string;
  onProductCreated?: (product: PickerProduct) => void;
  addProductHref?: string;
}) {
  const [query, setQuery] = useState("");
  const [uploadingOverrideId, setUploadingOverrideId] = useState<string | null>(null);
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const overrideFileRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [filterCategoryId, setFilterCategoryId] = useState<string>("__all__");
  const [singleOpen, setSingleOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const debouncedQuery = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);
  const dragGroup = `prod-list-${useId()}`;

  const effectiveCategoryId = categoryId || (filterCategoryId !== "__all__" ? filterCategoryId : undefined);

  // Results of the server search for the typed text.
  const [searchResults, setSearchResults] = useState<PickerProduct[]>([]);
  const [searching, setSearching] = useState(false);
  // Products fetched by id for hand-picked items that are not in `products`.
  const [fetchedById, setFetchedById] = useState<Record<string, PickerProduct>>({});
  // Ids whose lookup has finished (found or not), so a missing product is not requested again.
  const [settledIds, setSettledIds] = useState<Set<string>>(() => new Set());

  const byId = useMemo(() => {
    const map = new Map<string, PickerProduct>();
    for (const p of products) map.set(p.id, p);
    for (const p of searchResults) map.set(p.id, p);
    for (const [id, p] of Object.entries(fetchedById)) map.set(id, p);
    return map;
  }, [products, searchResults, fetchedById]);

  const activeIds = useMemo(
    () => (mode === "single" ? (value.trim() ? [value.trim()] : []) : selectedIds),
    [mode, value, selectedIds]
  );

  // Typed text: ask the server for matching store products (store-scoped).
  useEffect(() => {
    if (!productsEndpoint || !debouncedQuery) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const params: Record<string, string> = { q: debouncedQuery };
    if (effectiveCategoryId) params.categoryId = effectiveCategoryId;
    fetchPickerProducts(productsEndpoint, params, controller.signal)
      .then((rows) => {
        setSearchResults(rows);
        setSearching(false);
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setSearchResults([]);
        setSearching(false);
      });
    return () => controller.abort();
  }, [productsEndpoint, debouncedQuery, effectiveCategoryId]);

  // Hand-picked ids the picker has not seen yet.
  const missingKey = useMemo(
    () => missingPickerIds(activeIds, (id) => byId.has(id), settledIds).join(","),
    [activeIds, byId, settledIds]
  );

  useEffect(() => {
    if (!productsEndpoint || !missingKey) return;
    const missing = missingKey.split(",");
    const controller = new AbortController();
    fetchPickerProducts(productsEndpoint, { ids: missing.join(",") }, controller.signal)
      .then((rows) => {
        setFetchedById((prev) => {
          const next = { ...prev };
          for (const row of rows) next[row.id] = row;
          return next;
        });
      })
      .catch((err: unknown) => {
        if ((err as { name?: string })?.name === "AbortError") return;
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setSettledIds((prev) => {
          const next = new Set(prev);
          missing.forEach((id) => next.add(id));
          return next;
        });
      });
    return () => controller.abort();
  }, [productsEndpoint, missingKey]);

  const { dragIndex, startDrag } = useSmoothReorder(dragGroup, (from, to) => {
    if (mode === "multi" && onChange) {
      onChange(reorderProductIds(selectedIds, from, to));
    }
  });

  const handleCreated = (created: PickerProductLike) => {
    const asPicker: PickerProduct = {
      id: created.id,
      name: created.name,
      category_id: created.category_id ?? null,
      price: created.price ?? null,
      image_urls: created.image_urls ?? [],
      active: created.active ?? true,
      status: created.status ?? "active",
      stock: created.stock ?? 10,
      product_variants: created.product_variants ?? [],
      product_categories: created.product_categories ?? [],
    };
    setFetchedById((prev) => ({ ...prev, [asPicker.id]: asPicker }));
    onProductCreated?.(asPicker);
    if (mode === "single") {
      onChangeSingle?.(asPicker.id);
      setSingleOpen(false);
    } else {
      onChange?.(addProductId(selectedIds, asPicker.id));
    }
  };

  const selectedProducts = selectedIds.map((id) => ({ id, product: byId.get(id) }));

  const available = useMemo(() => {
    const selected = mode === "multi" ? new Set(selectedIds) : null;
    const typed = query.trim();
    const source = productsEndpoint && typed ? searchResults : products;
    return source
      .filter((p) => (selected ? !selected.has(p.id) : true))
      .filter((p) => (effectiveCategoryId && source === products ? productInCategory(p, effectiveCategoryId) : true))
      .filter((p) => (typed && source === products ? p.name.toLowerCase().includes(typed.toLowerCase()) : true));
  }, [products, searchResults, productsEndpoint, selectedIds, effectiveCategoryId, query, mode]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.active !== false),
    [categories]
  );

  // ── Single-product mode (`product_pick`) ──
  if (mode === "single") {
    const trimmedValue = value.trim();
    const picked = trimmedValue ? byId.get(trimmedValue) : undefined;
    const isLoadingPicked = Boolean(trimmedValue && !picked && productsEndpoint && !settledIds.has(trimmedValue));
    const isMissing = Boolean(trimmedValue && !picked && !isLoadingPicked);
    const isDraft = Boolean(picked && !isProductLive(picked));

    return (
      <div className="space-y-2" data-testid="product-picker-single">
        {isMissing ? (
          <div
            className="flex items-start justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950"
            role="status"
            data-testid="product-missing-warning"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium">{PRODUCT_REMOVED_WARNING}</p>
                <p className="text-[11px] text-amber-900/80">Hidden on your live {liveWord} until you pick another.</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 text-xs bg-background"
                onClick={() => setSingleOpen((v) => !v)}
              >
                Pick
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onChangeSingle?.("")}
                aria-label="Clear removed product"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : picked || isLoadingPicked ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-2">
              <Thumb product={picked} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="truncate text-xs font-medium">
                    {picked?.name ?? "Loading product…"}
                  </p>
                  <ProductStatusBadge product={picked} />
                </div>
                <PriceText product={picked} currency={currency} />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2.5 text-xs shrink-0"
                onClick={() => setSingleOpen((v) => !v)}
              >
                Change
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                onClick={() => onChangeSingle?.("")}
                aria-label={`Clear ${picked?.name ?? "product"}`}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            {isDraft && picked && (
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-amber-800" role="status">
                <span>{PRODUCT_HIDDEN_WARNING}</span>
                <Link
                  href={`/dashboard/products/${picked.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline hover:text-amber-950"
                >
                  Add details in Products
                </Link>
              </p>
            )}
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full justify-between text-xs font-normal text-muted-foreground hover:text-foreground"
            onClick={() => setSingleOpen((v) => !v)}
            data-testid="product-picker-trigger"
          >
            <span className="flex items-center gap-2 truncate">
              <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
              {PICK_PRODUCT_LABEL}
            </span>
            <span className="text-[11px] font-medium text-foreground">Choose</span>
          </Button>
        )}

        {singleOpen && (
          <div className="rounded-lg border bg-popover p-2.5 shadow-sm space-y-2" data-testid="product-picker-panel">
            <div className="space-y-1.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search your products…"
                  aria-label="Search your products"
                  className="h-8 pl-8 text-xs"
                />
              </div>
              {!categoryId && activeCategories.length > 0 && (
                <Select value={filterCategoryId} onValueChange={setFilterCategoryId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Filter by category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All categories</SelectItem>
                    {activeCategories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {productsEndpoint && query.trim() && (searching || query.trim() !== debouncedQuery) && available.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">Searching…</p>
            ) : available.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">
                {products.length === 0 ? "This store has no products yet." : "No products match your search."}
              </p>
            ) : (
              <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                {available.slice(0, MAX_ROWS).map((p) => {
                  const selected = p.id === trimmedValue;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeSingle?.(p.id);
                          setSingleOpen(false);
                          setQuery("");
                        }}
                        className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-muted/70 ${
                          selected ? "bg-muted" : ""
                        }`}
                      >
                        <Thumb product={p} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate text-xs font-medium text-foreground">{p.name}</span>
                            <ProductStatusBadge product={p} />
                          </div>
                          <PriceText product={p} currency={currency} />
                        </div>
                        {selected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {productsEndpoint && (
              <div className="border-t pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 w-full text-xs"
                  onClick={() => setCreateOpen(true)}
                  data-testid="new-product-button"
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  New product
                </Button>
              </div>
            )}
          </div>
        )}

        {productsEndpoint && (
          <QuickCreateProductDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            productsEndpoint={productsEndpoint}
            uploadEndpoint={uploadEndpoint}
            currency={currency}
            categories={categories}
            defaultCategoryId={effectiveCategoryId}
            onCreated={handleCreated}
          />
        )}
      </div>
    );
  }

  // ── Multi-product mode (`product_multi`) ──
  if (products.length === 0 && selectedIds.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-center space-y-2">
        <p className="text-xs text-muted-foreground">This store has no products yet.</p>
        {productsEndpoint ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCreateOpen(true)}
              data-testid="new-product-button"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              New product
            </Button>
            <QuickCreateProductDialog
              open={createOpen}
              onOpenChange={setCreateOpen}
              productsEndpoint={productsEndpoint}
              uploadEndpoint={uploadEndpoint}
              currency={currency}
              categories={categories}
              defaultCategoryId={effectiveCategoryId}
              onCreated={handleCreated}
            />
          </>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link href={addProductHref}>
              <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Add product
            </Link>
          </Button>
        )}
      </div>
    );
  }

  const canBulkAdd = available.length > 1 && !(enforceLimit && limit && selectedIds.length >= limit);
  const atLimit = Boolean(enforceLimit && limit && selectedIds.length >= limit);
  const itemNoun = liveWord === "stall" ? "item" : "product";

  const handleOverrideUpload = async (productId: string, file: File | undefined) => {
    if (!file || !uploadEndpoint || !onPhotoOverrideChange) return;
    setUploadingOverrideId(productId);
    setOverrideError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(uploadEndpoint, { method: "POST", body: formData });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Upload failed");
      }
      onPhotoOverrideChange(productId, data.url);
    } catch (err) {
      setOverrideError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingOverrideId(null);
    }
  };

  return (
    <div className="space-y-3" data-testid="product-picker-multi">
      {/* Selected, in shelf order (drag-to-reorder + Up/Down) */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">
          {limit
            ? `Shown in this order (${selectedIds.length} of ${limit} chosen)`
            : `Shown in this order (${selectedIds.length} chosen)`}
        </p>
        {selectedProducts.length === 0 ? (
          <p className="text-xs text-muted-foreground rounded-md border border-dashed px-3 py-2">
            {liveWord === "stall"
              ? "Nothing picked yet — your newest items show automatically. Search below and press Add to choose your own."
              : "No products chosen yet. Search below and press Add."}
          </p>
        ) : (
          <ul className="space-y-1.5">
            {selectedProducts.map(({ id, product }, index) => {
              const loading = !product && Boolean(productsEndpoint && !settledIds.has(id));
              const missing = !product && !loading;
              const overrideUrl = photoOverrides?.[id] ?? "";
              const isUploading = uploadingOverrideId === id;
              return (
                <li
                  key={id}
                  data-drag-group={dragGroup}
                  className={`rounded-md border p-1.5 ${
                    missing
                      ? "border-amber-300 bg-amber-50/70"
                      : dragIndex === index
                        ? "bg-background shadow-md"
                        : "bg-muted/30"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onPointerDown={startDrag(index)}
                    className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:text-foreground active:cursor-grabbing touch-none"
                    aria-label={`Drag to reorder ${product?.name ?? itemNoun}`}
                  >
                    <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <Thumb product={product} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className={`truncate text-xs font-medium ${missing ? "text-amber-900" : ""}`}>
                        {product?.name ?? (loading ? `Loading ${itemNoun}…` : PRODUCT_REMOVED_WARNING)}
                      </p>
                      <ProductStatusBadge product={product} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <PriceText product={product} currency={currency} />
                      {product && !isProductLive(product) && (
                        <Link
                          href={`/dashboard/products/${product.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium text-amber-800 underline hover:text-amber-950"
                        >
                          Add details in Products
                        </Link>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    disabled={index === 0}
                    onClick={() => onChange?.(moveProductId(selectedIds, index, -1))}
                    aria-label={`Move ${product?.name ?? itemNoun} up`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    disabled={index === selectedProducts.length - 1}
                    onClick={() => onChange?.(moveProductId(selectedIds, index, 1))}
                    aria-label={`Move ${product?.name ?? itemNoun} down`}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    onClick={() => onChange?.(removeProductId(selectedIds, id))}
                    aria-label={`Remove ${product?.name ?? itemNoun}`}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  </div>
                  {onPhotoOverrideChange && uploadEndpoint && !missing && (
                    <div className="mt-1.5 flex items-center gap-2 border-t border-border/60 pt-1.5 pl-7">
                      {overrideUrl ? (
                        <img
                          src={overrideUrl}
                          alt={`Section photo for ${product?.name ?? itemNoun}`}
                          className="h-7 w-7 shrink-0 rounded-sm border object-cover"
                        />
                      ) : null}
                      <span className="truncate text-[11px] text-muted-foreground flex-1">
                        {overrideUrl ? "Custom photo for this section" : "Photo for this section (optional)"}
                      </span>
                      <input
                        ref={(el) => {
                          overrideFileRefs.current[id] = el;
                        }}
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        aria-label={`Upload section photo for ${product?.name ?? itemNoun}`}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          void handleOverrideUpload(id, file);
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[11px]"
                        disabled={isUploading}
                        onClick={() => overrideFileRefs.current[id]?.click()}
                      >
                        {isUploading ? "Uploading…" : overrideUrl ? "Swap photo" : "Upload photo"}
                      </Button>
                      {overrideUrl ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-[11px]"
                          onClick={() => onPhotoOverrideChange(id, "")}
                        >
                          Use item photo
                        </Button>
                      ) : null}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {overrideError ? (
          <p className="text-[11px] text-destructive" role="alert">
            {overrideError}
          </p>
        ) : null}
        {pickedCountExceedsLimit(selectedIds.length, limit) && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400">
            {enforceLimit
              ? `Only the first ${limit} selected ${itemNoun}s will show.`
              : `Only the first ${limit} selected products will show. Raise Number of products to show all ${selectedIds.length}.`}
          </p>
        )}
      </div>

      {/* Search, category filter, bulk add, and "+ New product" */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your products"
              aria-label="Search your products"
              className="pl-8"
            />
          </div>
          {canBulkAdd && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 px-2.5 text-xs"
              onClick={() =>
                onChange?.(
                  addPickerIdsBulk(
                    selectedIds,
                    available.slice(0, MAX_ROWS).map((p) => p.id),
                    limit ?? undefined
                  )
                )
              }
            >
              Add all
            </Button>
          )}
        </div>

        {!categoryId && activeCategories.length > 0 && (
          <Select value={filterCategoryId} onValueChange={setFilterCategoryId}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Filter by category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">All categories</SelectItem>
              {activeCategories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {categoryId && (
          <p className="text-[11px] text-muted-foreground">Showing products from the selected collection only.</p>
        )}
        {productsEndpoint && query.trim() && (searching || query.trim() !== debouncedQuery) && available.length === 0 ? (
          <p className="text-xs text-muted-foreground px-1 py-2">Searching…</p>
        ) : available.length === 0 ? (
          <p className="text-xs text-muted-foreground px-1 py-2">
            {query.trim() ? "No products match your search." : "All matching products are already chosen."}
          </p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto pr-1">
            {available.slice(0, MAX_ROWS).map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50">
                <Thumb product={p} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="truncate text-xs">{p.name}</p>
                    <ProductStatusBadge product={p} />
                  </div>
                  <PriceText product={p} currency={currency} />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs shrink-0"
                  disabled={atLimit}
                  onClick={() => {
                    if (atLimit) return;
                    onChange?.(addProductId(selectedIds, p.id));
                  }}
                  aria-label={`Add ${p.name}`}
                >
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  {atLimit ? "Max" : "Add"}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {available.length > MAX_ROWS && (
          <p className="text-[11px] text-muted-foreground">Showing the first {MAX_ROWS}. Search to find more.</p>
        )}

        {productsEndpoint && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full text-xs"
            onClick={() => setCreateOpen(true)}
            data-testid="new-product-button"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            New product
          </Button>
        )}
      </div>

      {productsEndpoint && (
        <QuickCreateProductDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          productsEndpoint={productsEndpoint}
          uploadEndpoint={uploadEndpoint}
          currency={currency}
          categories={categories}
          defaultCategoryId={effectiveCategoryId}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
