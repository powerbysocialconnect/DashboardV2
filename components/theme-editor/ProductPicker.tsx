"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Package, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/currency";
import {
  addProductId,
  moveProductId,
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
  addProductHref?: string;
}) {
  const [query, setQuery] = useState("");
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const selectedProducts = selectedIds.map((id) => ({ id, product: byId.get(id) }));

  const available = useMemo(() => {
    const selected = new Set(selectedIds);
    const q = query.trim().toLowerCase();
    return products
      .filter((p) => !selected.has(p.id))
      .filter((p) => (categoryId ? productInCategory(p, categoryId) : true))
      .filter((p) => (q ? p.name.toLowerCase().includes(q) : true));
  }, [products, selectedIds, categoryId, query]);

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
                    {product?.name ?? "Unavailable product"}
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
        {available.length === 0 ? (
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
