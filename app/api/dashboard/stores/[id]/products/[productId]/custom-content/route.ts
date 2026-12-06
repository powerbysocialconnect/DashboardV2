import { NextRequest, NextResponse } from "next/server"
import { assertContentAccess, loadGlobalContent, validationContext } from "@/lib/custom-storefront/server"
import { validateContent } from "@/lib/custom-storefront/validate"
import type { ContentDoc } from "@/lib/custom-storefront/types"

/**
 * GET /api/dashboard/stores/[id]/products/[productId]/custom-content
 *   -> { schemaKey, content, defaults, products }  (product overrides, store defaults for preview, other products for the related picker)
 * PUT same path, body { content } -> { content } | 422 { issues }
 * Owner or admin only; 404 when the store has no schema or the product is not in the store.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Params = { params: Promise<{ id: string; productId: string }> }

export async function GET(_req: NextRequest, props: Params) {
  const { id, productId } = await props.params
  if (!UUID.test(productId)) return NextResponse.json({ error: "Product not found" }, { status: 404 })
  const access = await assertContentAccess(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  const { data: product } = await access.admin.from("products").select("id, custom_content").eq("id", productId).eq("store_id", id).maybeSingle()
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 })

  const [defaults, { data: others }] = await Promise.all([
    loadGlobalContent(access.admin, id),
    access.admin.from("products").select("id, name").eq("store_id", id).neq("id", productId).order("created_at", { ascending: false }).limit(200),
  ])
  return NextResponse.json({
    schemaKey: access.schema.key,
    content: (product.custom_content as ContentDoc | null) ?? {},
    defaults,
    products: others ?? [],
  })
}

export async function PUT(req: NextRequest, props: Params) {
  const { id, productId } = await props.params
  if (!UUID.test(productId)) return NextResponse.json({ error: "Product not found" }, { status: 404 })
  const access = await assertContentAccess(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  const { data: product } = await access.admin.from("products").select("id").eq("id", productId).eq("store_id", id).maybeSingle()
  if (!product) return NextResponse.json({ error: "Product not found" }, { status: 404 })

  const body = (await req.json().catch(() => null)) as { content?: unknown } | null
  const result = validateContent(access.schema, "product", body?.content, validationContext(id))
  if (!result.ok) return NextResponse.json({ error: "Invalid content", issues: result.issues }, { status: 422 })

  // Related products must be real products of this store (and not the product itself).
  const related = (result.content as { related?: { ids?: string[] } }).related
  if (related?.ids?.length) {
    const { data: found } = await access.admin.from("products").select("id").eq("store_id", id).in("id", related.ids)
    const ok = new Set(((found ?? []) as { id: string }[]).map((p) => p.id))
    if (related.ids.some((rid) => rid === productId || !ok.has(rid))) {
      return NextResponse.json({ error: "Invalid content", issues: [{ key: "related", message: "Choose products from this store." }] }, { status: 422 })
    }
  }

  const { error } = await access.admin.from("products").update({ custom_content: result.content }).eq("id", productId).eq("store_id", id)
  if (error) {
    console.error("[PRODUCT CUSTOM CONTENT SAVE ERROR]", error.code)
    return NextResponse.json({ error: "Could not save content" }, { status: 500 })
  }
  return NextResponse.json({ schemaKey: access.schema.key, content: result.content })
}
