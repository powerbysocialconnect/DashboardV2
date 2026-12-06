import type { ContentSchema } from "./types"
import { DRIPTONIA_STORE_ID, drip } from "./schemas/driptonia"

const ENV_DRIPTONIA_STORE_ID =
  process.env.DRIPTONIA_STORE_ID ?? process.env.NEXT_PUBLIC_DRIPTONIA_STORE_ID

/** store id -> schema. Adding the next custom site = one schema file plus one line here. */
const SCHEMAS_BY_STORE: Record<string, ContentSchema> = {
  [DRIPTONIA_STORE_ID]: drip,
  ...(ENV_DRIPTONIA_STORE_ID ? { [ENV_DRIPTONIA_STORE_ID]: drip } : {}),
}

interface StoreLike {
  id: string
  current_plan_name?: string | null
}

/** True for the plan name stored as "custom-store" (and the legacy "Custom Store" spellings). */
export function isCustomStorePlan(planName: string | null | undefined): boolean {
  const n = (planName ?? "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "")
  return n === "custom-store" || n === "custom"
}

/**
 * The content schema for a store, or null. Both conditions must hold: the store is mapped AND it is on the
 * custom-store plan. Anything else gets no schema, so the new UI/API never appear for other stores.
 */
export function getContentSchema(store: StoreLike | null | undefined): ContentSchema | null {
  if (!store) return null
  const schema = SCHEMAS_BY_STORE[store.id]
  if (!schema || !isCustomStorePlan(store.current_plan_name)) return null
  return schema
}

export function fieldsFor(schema: ContentSchema, scope: "global" | "product") {
  return scope === "global" ? schema.global : schema.product
}
