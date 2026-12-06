import { getPath } from "./paths"
import type { ContentDoc, ProductPickerValue, ResolvedProductCard, ResolvedProductPage, TableValue } from "./types"

export interface ProductForResolve {
  id: string
  price: number
  compare_at_price: number | null
  new_arrival: boolean | null
  category: string | null
  custom_content: ContentDoc | null
}

export function discountPercent(price: number, compareAt: number | null | undefined): number | null {
  if (!compareAt || compareAt <= price || price < 0) return null
  return Math.round(((compareAt - price) / compareAt) * 100)
}

/** auto = SALE if compare_at > price, else NEW if new_arrival, else none. */
export function productBadge(mode: unknown, price: number, compareAt: number | null | undefined, newArrival: boolean | null | undefined): "sale" | "new" | null {
  if (mode === "none") return null
  if (mode === "sale") return "sale"
  if (mode === "new") return "new"
  if (discountPercent(price, compareAt) !== null) return "sale"
  return newArrival ? "new" : null
}

/** Product value if the key is present, otherwise the store default. Missing key = inherit. */
export function inherit<T>(product: ContentDoc | null | undefined, global: ContentDoc | null | undefined, key: string): T | undefined {
  const own = getPath(product, key)
  if (own !== undefined && own !== null) return own as T
  const fallback = getPath(global, key)
  return fallback === undefined || fallback === null ? undefined : (fallback as T)
}

export function relatedMode(content: ContentDoc | null | undefined): ProductPickerValue {
  const v = getPath(content, "related") as ProductPickerValue | undefined
  return v && (v.mode === "auto" || v.mode === "manual") ? { mode: v.mode, ids: Array.isArray(v.ids) ? v.ids : [] } : { mode: "auto", ids: [] }
}

/** Builds the `page` object the headless API returns. `related` is chosen by the caller (query by mode). */
export function resolveProductPage(
  global: ContentDoc | null | undefined,
  product: ProductForResolve,
  related: ResolvedProductCard[]
): ResolvedProductPage {
  const cc = product.custom_content ?? {}
  const pick = <T,>(key: string): T | undefined => inherit<T>(cc, global, key)
  const collection = (getPath(cc, "collection_label") as string | undefined)?.trim() || product.category?.trim() || null
  return {
    badge: productBadge(getPath(cc, "badge"), product.price, product.compare_at_price, product.new_arrival),
    discountPercent: discountPercent(product.price, product.compare_at_price),
    collectionLabel: collection,
    swatches: (getPath(cc, "swatches") as Record<string, string> | undefined) ?? {},
    tabs: {
      details: {
        intro: pick<string>("tabs.details.intro") ?? "",
        bullets: pick<string[]>("tabs.details.bullets") ?? [],
      },
      materials: pick<string>("tabs.materials") ?? "",
      sizeFit: pick<string>("tabs.size_fit") ?? "",
      shippingReturns: pick<string>("tabs.shipping_returns") ?? "",
    },
    sizeGuide: pick<TableValue>("size_guide") ?? null,
    archiveBanner: pick<string>("archive_banner") ?? null,
    related,
  }
}
