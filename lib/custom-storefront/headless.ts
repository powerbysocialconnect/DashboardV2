import { createAdminClient } from "@/lib/supabase/server"
import { slugifyProductName } from "@/lib/headless/utils"
import { getContentSchema } from "./registry"
import { loadGlobalContent } from "./server"
import { productBadge, relatedMode, resolveProductPage, type ProductForResolve } from "./resolve"
import type { ContentDoc, ResolvedProductCard, ResolvedProductPage } from "./types"

const CARD_SELECT = "id,name,price,compare_at_price,image_urls,new_arrival,custom_content"
const RELATED_COUNT = 4

interface CardRow {
  id: string
  name: string
  price: number
  compare_at_price: number | null
  image_urls: string[] | null
  new_arrival: boolean | null
  custom_content: ContentDoc | null
}

function toCard(r: CardRow): ResolvedProductCard {
  const badgeMode = (r.custom_content as { badge?: string } | null)?.badge
  return {
    id: r.id,
    name: r.name,
    slug: slugifyProductName(r.name) || r.id,
    price: r.price,
    compare_at_price: r.compare_at_price,
    image_url: r.image_urls?.[0] ?? null,
    badge: productBadge(badgeMode, r.price, r.compare_at_price, r.new_arrival),
  }
}

type Admin = ReturnType<typeof createAdminClient>

/** auto = same category, newest first, excluding self, filled to 4 with other newest. manual = the chosen ids in order. */
async function loadRelated(admin: Admin, storeId: string, product: ProductForResolve, content: ContentDoc | null): Promise<ResolvedProductCard[]> {
  const mode = relatedMode(content)
  if (mode.mode === "manual" && mode.ids.length) {
    const { data } = await admin.from("products").select(CARD_SELECT).eq("store_id", storeId).eq("active", true).eq("visibility", "visible").in("id", mode.ids.slice(0, RELATED_COUNT))
    const byId = new Map(((data ?? []) as CardRow[]).map((r) => [r.id, r]))
    return mode.ids.map((id) => byId.get(id)).filter((r): r is CardRow => !!r && r.id !== product.id).map(toCard)
  }
  const picked: CardRow[] = []
  if (product.category) {
    const { data } = await admin.from("products").select(CARD_SELECT).eq("store_id", storeId).eq("active", true).eq("visibility", "visible").eq("category", product.category).neq("id", product.id).order("created_at", { ascending: false }).limit(RELATED_COUNT)
    picked.push(...((data ?? []) as CardRow[]))
  }
  if (picked.length < RELATED_COUNT) {
    const { data } = await admin.from("products").select(CARD_SELECT).eq("store_id", storeId).eq("active", true).eq("visibility", "visible").neq("id", product.id).order("created_at", { ascending: false }).limit(RELATED_COUNT + picked.length)
    for (const row of (data ?? []) as CardRow[]) {
      if (picked.length >= RELATED_COUNT) break
      if (!picked.some((p) => p.id === row.id)) picked.push(row)
    }
  }
  return picked.map(toCard)
}

/** The resolved `page` object for a product, or null when the store has no content schema. */
export async function buildProductPage(
  store: { id: string; current_plan_name?: string | null },
  product: ProductForResolve,
  opts: { withRelated: boolean; globalContent?: ContentDoc }
): Promise<ResolvedProductPage | null> {
  if (!getContentSchema(store)) return null
  const admin = createAdminClient()
  const global = opts.globalContent ?? (await loadGlobalContent(admin, store.id))
  const related = opts.withRelated ? await loadRelated(admin, store.id, product, product.custom_content) : []
  return resolveProductPage(global, product, related)
}

export async function loadGlobalFor(store: { id: string; current_plan_name?: string | null }): Promise<ContentDoc | null> {
  if (!getContentSchema(store)) return null
  return loadGlobalContent(createAdminClient(), store.id)
}
