import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server"
import { getContentSchema } from "./registry"
import type { ContentDoc, ContentSchema, ValidationContext } from "./types"

export function storageOrigin(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "")
}

/** Never validate image URLs against a relative/empty prefix: without the Supabase URL, saving must fail. */
export function validationContext(storeId: string): ValidationContext {
  if (!storageOrigin()) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured")
  return { storeId, storageOrigin: storageOrigin() }
}

type AdminClient = ReturnType<typeof createAdminClient>

export interface ContentStore {
  id: string
  owner_id: string
  current_plan_name: string | null
}

export type AccessResult =
  | { ok: true; user: { id: string }; admin: AdminClient; store: ContentStore; schema: ContentSchema }
  | { ok: false; status: 401 | 403 | 404 | 500; error: string }

/** Store owner or admin, and the store must have a content schema (otherwise 404, as if the feature did not exist). */
export async function assertContentAccess(storeId: string): Promise<AccessResult> {
  if (!storageOrigin()) return { ok: false, status: 500, error: "Storefront content is not configured" }
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return { ok: false, status: 401, error: "Unauthorized" }
  const admin = createAdminClient()
  const [{ data: store }, { data: profile }] = await Promise.all([
    admin.from("stores").select("id, owner_id, current_plan_name").eq("id", storeId).maybeSingle(),
    admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
  ])
  if (!store) return { ok: false, status: 404, error: "Store not found" }
  if (store.owner_id !== user.id && !profile?.is_admin) return { ok: false, status: 403, error: "Forbidden" }
  const schema = getContentSchema(store)
  if (!schema) return { ok: false, status: 404, error: "This store has no custom content" }
  return { ok: true, user, admin, store: store as ContentStore, schema }
}

export async function loadGlobalContent(admin: AdminClient, storeId: string): Promise<ContentDoc> {
  const { data } = await admin.from("store_custom_content").select("content").eq("store_id", storeId).maybeSingle()
  return (data?.content as ContentDoc | undefined) ?? {}
}
