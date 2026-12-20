/**
 * Someone can sign up with a password on an email that is not theirs. When the real owner later proves
 * the address with a code, that password must stop working. Server only.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";

/** True only when the sign-in that just happened is also what confirmed the address. */
export function confirmedByThisSignIn(user: Pick<User, "email_confirmed_at" | "last_sign_in_at">) {
  const gap = Date.parse(user.last_sign_in_at ?? "") - Date.parse(user.email_confirmed_at ?? "");
  return Math.abs(gap) < 5000;
}

/** Call straight after a successful code check, with that check's user and access token. */
export async function lockEarlierSignIns(admin: SupabaseClient, user: User, accessToken: string) {
  if (!confirmedByThisSignIn(user)) return;
  const claims = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64url").toString());
  const { error } = await admin.rpc("stall_lock_unproven_signins", {
    p_user: user.id,
    p_keep_session: claims.session_id,
  });
  if (error) throw error;
}
