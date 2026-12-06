import { NextRequest, NextResponse } from "next/server"
import { assertContentAccess, loadGlobalContent, validationContext } from "@/lib/custom-storefront/server"
import { validateContent } from "@/lib/custom-storefront/validate"

/**
 * GET  /api/dashboard/stores/[id]/custom-content -> { schemaKey, content }   (store-wide defaults)
 * PUT  /api/dashboard/stores/[id]/custom-content  body { content } -> { schemaKey, content } | 422 { issues }
 * Owner or admin only; 404 when the store has no content schema.
 */
export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const access = await assertContentAccess(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })
  const content = await loadGlobalContent(access.admin, id)
  if (req.nextUrl.searchParams.get("withProducts") === "1") {
    const { data: products } = await access.admin.from("products").select("id, name").eq("store_id", id).order("created_at", { ascending: false }).limit(200)
    return NextResponse.json({ schemaKey: access.schema.key, content, products: products ?? [] })
  }
  return NextResponse.json({ schemaKey: access.schema.key, content })
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const access = await assertContentAccess(id)
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  const body = (await req.json().catch(() => null)) as { content?: unknown } | null
  const result = validateContent(access.schema, "global", body?.content, validationContext(id))
  if (!result.ok) return NextResponse.json({ error: "Invalid content", issues: result.issues }, { status: 422 })

  const { error } = await access.admin.from("store_custom_content").upsert(
    { store_id: id, schema_key: access.schema.key, content: result.content, updated_at: new Date().toISOString(), updated_by: access.user.id },
    { onConflict: "store_id" }
  )
  if (error) {
    console.error("[CUSTOM CONTENT SAVE ERROR]", error.code)
    return NextResponse.json({ error: "Could not save content" }, { status: 500 })
  }
  return NextResponse.json({ schemaKey: access.schema.key, content: result.content })
}
