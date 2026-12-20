/**
 * Someone can sign up with a password on an email that is not theirs. When the real owner later proves
 * the address with a code, that password must stop working. Server only.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** Call before the code is checked: remembers that this address was not proven yet. */
export async function markUnproven(admin: SupabaseClient, email: string) {
  const { error } = await admin.rpc("stall_mark_unproven", { p_email: email });
  if (error) throw error;
}

/** Call once the address is proven. Does nothing unless the account is marked. */
export async function lockIfUnproven(admin: SupabaseClient, userId: string, sessionId: string) {
  const { error } = await admin.rpc("stall_lock_unproven_signins", { p_user: userId, p_keep_session: sessionId });
  if (error) throw error;
}
