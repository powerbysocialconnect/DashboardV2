"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Package, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/currency";
import {
  addProductId,
  moveProductId,
  missingPickerIds,
  pickedCountExceedsLimit,
  pickerPrice,
  removeProductId,
} from "@/lib/themes/productPickerOrder";

export type PickerProduct = {
  id: string;
  name: string;
  category_id?: string | null;
  product_categories?: Array<{ category_id?: string | null }> | null;
  price?: number | null;
  image_urls?: string[] | null;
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
  const qs = new URLSearchParams(params).toString();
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
 * Picks hand-picked products from the store's existing catalogue.
 * The owner searches, adds, reorders and removes. The shelf shows them in this order.
 */
export function ProductPicker({
  products,
  selectedIds,
  onChange,
  categoryId,
  limit,
  currency,
  productsEndpoint,
  addProductHref = "/dashboard/products/new",
}: {
  products: PickerProduct[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** When set, the list only offers products from this collection (the existing filter). */
  categoryId?: string;
  /** The section's "Number of products"; hand-picked items beyond it are not shown. */
  limit?: number | null;
  currency: string;
  /** Owner product search and id lookup, e.g. `.../theme-config/products`. Without it the picker only uses `products`. */
  productsEndpoint?: string;
  addProductHref?: string;
}) {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query.trim(), SEARCH_DEBOUNCE_MS);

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

  // Typed text: ask the server for matching store products (active only, store-scoped).
  useEffect(() => {
    if (!productsEndpoint || !debouncedQuery) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const params: Record<string, string> = { q: debouncedQuery };
    if (categoryId) params.categoryId = categoryId;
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
  }, [productsEndpoint, debouncedQuery, categoryId]);

  // Hand-picked ids the picker has not seen yet. The effect keys on this string, so it
  // runs once per change, and an id that the server does not return is settled, not re-asked.
  const missingKey = useMemo(
    () => missingPickerIds(selectedIds, (id) => byId.has(id), settledIds).join(","),
    [selectedIds, byId, settledIds]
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
        // Failed lookups are settled below and shown as unavailable.
      })
      .finally(() => {
        // An aborted lookup is not settled, so its ids are asked again with the next change.
        if (controller.signal.aborted) return;
        setSettledIds((prev) => {
          const next = new Set(prev);
          missing.forEach((id) => next.add(id));
          return next;
        });
      });
    return () => controller.abort();
  }, [productsEndpoint, missingKey]);

  const selectedProducts = selectedIds.map((id) => ({ id, product: byId.get(id) }));

  const available = useMemo(() => {
    const selected = new Set(selectedIds);
    const typed = query.trim();
    const source = productsEndpoint && typed ? searchResults : products;
    return source
      .filter((p) => !selected.has(p.id))
      .filter((p) => (categoryId && source === products ? productInCategory(p, categoryId) : true))
      .filter((p) => (typed && source === products ? p.name.toLowerCase().includes(typed.toLowerCase()) : true));
  }, [products, searchResults, productsEndpoint, selectedIds, categoryId, query]);

  if (products.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-4 text-center space-y-2">
        <p className="text-xs text-muted-foreground">This store has no products yet.</p>
        <Button asChild variant="outline" size="sm">
          <Link href={addProductHref}>
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Add product
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Selected, in shelf order */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">
          Shown in this order ({selectedIds.length} chosen)
        </p>
        {selectedProducts.length === 0 ? (
          <p className="text-xs text-muted-foreground rounded-md border border-dashed px-3 py-2">
            No products chosen yet. Search below and press Add.
          </p>
        ) : (
          <ul className="space-y-1">
            {selectedProducts.map(({ id, product }, index) => (
              <li key={id} className="flex items-center gap-2 rounded-md border bg-muted/30 p-1.5">
                <Thumb product={product} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">
                    {product?.name ??
                      (productsEndpoint && !settledIds.has(id) ? "Loading product…" : "Unavailable product")}
                  </p>
                  <PriceText product={product} currency={currency} />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={index === 0}
                  onClick={() => onChange(moveProductId(selectedIds, index, -1))}
                  aria-label={`Move ${product?.name ?? "product"} up`}
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  disabled={index === selectedProducts.length - 1}
                  onClick={() => onChange(moveProductId(selectedIds, index, 1))}
                  aria-label={`Move ${product?.name ?? "product"} down`}
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => onChange(removeProductId(selectedIds, id))}
                  aria-label={`Remove ${product?.name ?? "product"}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {pickedCountExceedsLimit(selectedIds.length, limit) && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400">
            Only the first {limit} selected products will show. Raise Number of products to show all {selectedIds.length}.
          </p>
        )}
      </div>

      {/* Search and add */}
      <div className="space-y-1.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your products"
            aria-label="Search your products"
            className="pl-8"
          />
        </div>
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
                  <p className="truncate text-xs">{p.name}</p>
                  <PriceText product={p} currency={currency} />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => onChange(addProductId(selectedIds, p.id))}
                  aria-label={`Add ${p.name}`}
                >
                  <Plus className="mr-1 h-3 w-3" aria-hidden="true" />
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
        {available.length > MAX_ROWS && (
          <p className="text-[11px] text-muted-foreground">Showing the first {MAX_ROWS}. Search to find more.</p>
        )}
      </div>
    </div>
  );
}
