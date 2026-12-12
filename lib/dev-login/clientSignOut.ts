import { DEV_SIGNED_OUT_COOKIE } from "@/lib/dev-login/constants";
import { isLocalHostHeader } from "@/lib/dev-login/locks";

/**
 * Called by the dashboard and admin sign-out buttons after supabase.auth.signOut().
 * On a local page it marks the manual sign-out, so /login shows the local button
 * instead of signing straight back in. The server still checks every lock; on any
 * other host this does nothing.
 */
export function markLocalManualSignOut(hostname: string = window.location.hostname): void {
  if (!isLocalHostHeader(hostname)) return;
  document.cookie = `${DEV_SIGNED_OUT_COOKIE}=1; path=/; samesite=lax`;
}
