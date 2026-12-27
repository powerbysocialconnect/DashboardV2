"use client";

/**
 * The shop loads its newest 200 products with the page. Past that, "Show more" asks the
 * shop's own product list for the rest.
 */
import { useRef, useState } from "react";

const LOADED_LIMIT = 200;
const PER_REQUEST = 100;

/** The list names each variant's choices; the size filter reads them as option groups. */
const sizeGroups = (variants: any[]) => {
  const groups = new Map<string, { name: string; values: Set<string> }>();
  for (const variant of variants) {
    for (const [name, value] of Object.entries(variant.option_values ?? {})) {
      // Each name arrives twice, as written and in lower case.
      const key = name.toLowerCase().trim();
      if (!/size/.test(key)) continue;
      const group = groups.get(key) ?? { name, values: new Set<string>() };
      group.values.add(String(value));
      groups.set(key, group);
    }
  }
  return [...groups.values()].map((g) => ({ name: g.name, product_option_values: [...g.values].map((value) => ({ value })) }));
};

export const asProduct = (row: any) => ({
  ...row,
  product_option_groups: sizeGroups(row.variants ?? []),
  active: true,
  // The list only says whether a product with options has any stock at all.
  stock: row.has_variants ? (row.in_stock ? 1 : 0) : row.stock,
  product_categories: (row.categories ?? []).map((c: any) => ({ category_id: c.id })),
});

export function useMoreProducts({ storeId, loaded, categoryId }: { storeId?: string; loaded: number; categoryId?: string | null }) {
  const [extra, setExtra] = useState<any[]>([]);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // A category is counted from its first product; the whole shop from the first one not loaded.
  const page = useRef(categoryId ? 1 : LOADED_LIMIT / PER_REQUEST + 1);

  // categoryId null = this listing cannot be asked for.
  const possible = Boolean(storeId) && categoryId !== null && loaded >= LOADED_LIMIT && !done;

  async function load(have: Set<string>): Promise<boolean> {
    if (!possible || loading) return false;
    setLoading(true);
    setFailed(false);
    try {
      const found: any[] = [];
      let finished = false;
      while (!found.length && !finished) {
        const query = new URLSearchParams({ page: String(page.current), limit: String(PER_REQUEST), include: "variants" });
        if (categoryId) query.set("category_id", categoryId);
        const response = await fetch(`/api/headless/stores/${storeId}/products?${query}`);
        if (!response.ok) throw new Error(String(response.status));
        const body = await response.json();
        found.push(...(body.products ?? []).filter((row: any) => !have.has(row.id)).map(asProduct));
        finished = page.current >= Number(body.pagination?.totalPages ?? 0);
        page.current += 1;
      }
      setExtra((previous) => [...previous, ...found]);
      setDone(finished);
      return found.length > 0;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setLoading(false);
    }
  }

  return { extra, possible, loading, failed, load };
}
