import { NextRequest } from "next/server"
import { getStoreCorsHeaders, handleHeadlessOptions, HEADLESS_READ_CACHE_HEADER, headlessJson } from "@/lib/headless/http"
import { assertStorePublic } from "@/lib/headless/storeGate"
import { createAdminClient } from "@/lib/supabase/server"
import { getContentSchema } from "@/lib/custom-storefront/registry"
import { loadGlobalContent } from "@/lib/custom-storefront/server"

export async function OPTIONS(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params
  return handleHeadlessOptions(request, params.id)
}

/** GET /api/headless/stores/[id]/content -> { content } (store-wide content), 404 when the store has no schema. */
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params
  const gate = await assertStorePublic(request, id)
  if (!gate.ok) return gate.response
  const corsHeaders = await getStoreCorsHeaders(request, id)
  const schema = getContentSchema(gate.store)
  if (!schema) {
    return headlessJson({ error: { code: "NOT_FOUND", message: "No custom content for this store" } }, { status: 404, corsHeaders })
  }
  const content = await loadGlobalContent(createAdminClient(), id)
  return headlessJson({ schemaKey: schema.key, content }, { cacheControl: HEADLESS_READ_CACHE_HEADER, corsHeaders })
}
