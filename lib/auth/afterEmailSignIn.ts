/**
 * Reloads the current page after a successful email/password sign-in so the
 * server component re-reads the updated Supabase auth cookies.
 */
export function reloadAfterSignIn(
  loc: Pick<Location, "reload"> = window.location
): void {
  loc.reload();
}
