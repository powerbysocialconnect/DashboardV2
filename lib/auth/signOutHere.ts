import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Signs out this browser only: other devices stay signed in. The server ends the sign-in first, because stalls on
 * their own domain ask it whether the sign-in is still alive. Throws, still signed in, when that did not work.
 */
export async function signOutHere(supabase: SupabaseClient) {
  const res = await fetch("/auth/signout", { method: "POST", headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("Could not sign out");
  // Clears what this page remembers, and any older cookie for this address only.
  await supabase.auth.signOut({ scope: "local" });
}
