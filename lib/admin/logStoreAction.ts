import { SupabaseClient } from "@supabase/supabase-js";

interface StoreActionInput {
  store_id: string;
  action: string;
  details?: Record<string, unknown> | null;
  performed_by: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function logStoreAction(
  supabase: SupabaseClient,
  input: StoreActionInput
) {
  const isUuid = UUID_RE.test(input.performed_by);
  const actionDetails = isUuid
    ? input.details || null
    : { ...(input.details || {}), actor: input.performed_by };

  const { error } = await supabase.from("store_admin_actions").insert({
    store_id: input.store_id,
    action_type: input.action,
    action_details: actionDetails,
    admin_user_id: isUuid ? input.performed_by : null,
  });

  if (error) {
    console.error("Failed to log store action:", JSON.stringify(error, null, 2));
  }
}

export async function getStoreActions(
  supabase: SupabaseClient,
  storeId: string,
  limit = 50
) {
  const { data, error } = await supabase
    .from("store_admin_actions")
    .select("*")
    .eq("store_id", storeId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("Failed to fetch store actions:", error);
    return [];
  }

  return data || [];
}
