/**
 * Admin "Edit this store": a platform admin opens the normal owner dashboard
 * for a client's store. The chosen store id lives in an httpOnly cookie, and
 * every server check re-reads the admin flag, so the cookie alone grants nothing.
 *
 * This file is plain logic (no Next or Supabase imports) so it can be unit tested.
 */

export const ADMIN_EDIT_COOKIE = "pc_admin_edit_store";

/** One working session. After this the admin opens the store again from /admin. */
export const ADMIN_EDIT_MAX_AGE_SECONDS = 8 * 60 * 60;

/** Repeat saves on the same screen within this window count as one History entry. */
export const ADMIN_EDIT_LOG_WINDOW_MS = 10 * 60 * 1000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isStoreId(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** The store id held in the cookie, or null when it is missing or malformed. */
export function parseAdminEditCookie(value: string | null | undefined): string | null {
  const v = (value ?? "").trim();
  return isStoreId(v) ? v.toLowerCase() : null;
}

/** Shown when a screen and the server disagree about which store is being edited. */
export const STORE_CHANGED_ERROR =
  "You have switched to another store or website since this page was opened. Nothing was saved. Reload the page and try again.";

/**
 * APIs that find the store from the session must also be told which store the
 * screen is showing. A missing or different id means the save would land on the
 * wrong store, so it is refused.
 */
export function isStoreOnScreen(storeIdFromScreen: unknown, resolvedStoreId: string): boolean {
  return isStoreId(storeIdFromScreen) && storeIdFromScreen.toLowerCase() === resolvedStoreId.toLowerCase();
}

type ProfileLike = { id: string; is_admin?: boolean | null } | null | undefined;

export type AdminEditStartDecision =
  | { ok: true; storeId: string }
  | { ok: false; status: 400 | 401 | 403 | 404; error: string };

/** Who may start editing a store as admin. */
export function decideAdminEditStart(input: {
  profile: ProfileLike;
  storeId: unknown;
  store: { id: string; owner_id: string | null } | null | undefined;
}): AdminEditStartDecision {
  if (!input.profile) return { ok: false, status: 401, error: "Please sign in again." };
  if (!input.profile.is_admin) return { ok: false, status: 403, error: "Only admins can edit other stores." };
  if (!isStoreId(input.storeId)) return { ok: false, status: 400, error: "That store id is not valid." };
  if (!input.store) return { ok: false, status: 404, error: "Store not found." };
  return { ok: true, storeId: input.store.id };
}

export type ActiveStoreDecision<S> =
  | { mode: "admin"; store: S }
  | { mode: "owner"; clearCookie: boolean };

/**
 * Which store the dashboard works on. Admin mode only when the cookie is valid,
 * the user is an admin right now, and the store still exists. Anything else
 * falls back to the user's own store and asks to clear a stale cookie.
 */
export function decideActiveStore<S extends { id: string }>(input: {
  profile: ProfileLike;
  cookieValue: string | null | undefined;
  store: S | null | undefined;
}): ActiveStoreDecision<S> {
  const cookieStoreId = parseAdminEditCookie(input.cookieValue);
  const hadCookie = Boolean((input.cookieValue ?? "").trim());
  if (!cookieStoreId) return { mode: "owner", clearCookie: hadCookie };
  if (!input.profile?.is_admin) return { mode: "owner", clearCookie: true };
  if (!input.store || input.store.id.toLowerCase() !== cookieStoreId) {
    return { mode: "owner", clearCookie: true };
  }
  return { mode: "admin", store: input.store };
}

/** True when an admin is acting on a store they do not own (worth a History entry). */
export function isAdminActingOnClientStore(
  profile: ProfileLike,
  store: { owner_id: string | null } | null | undefined
): boolean {
  return Boolean(profile?.is_admin && store && store.owner_id !== profile.id);
}

/** Dashboard screens that stay with the owner: plan and billing. */
export const ADMIN_EDIT_OWNER_ONLY_PATHS = ["/dashboard/billing"];

/** Stall screens that stay with the owner: payouts/Connect, domains, messages, and plan billing. */
export const ADMIN_EDIT_STALL_OWNER_ONLY_PATHS = [
  "/dashboard/stall/payouts",
  "/dashboard/stall/plan",
  "/dashboard/stall/domain",
  "/dashboard/stall/messages",
];

/**
 * Screens an admin can read but not change: shipping, cancelling and refunding
 * an order email the buyer or move the owner's money.
 */
export const ADMIN_EDIT_VIEW_ONLY_PATHS = ["/dashboard/orders", "/dashboard/stall/orders"];

function matchesPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function isAdminEditOwnerOnlyPath(pathname: string): boolean {
  return ADMIN_EDIT_OWNER_ONLY_PATHS.some((p) => matchesPath(pathname, p));
}

export function isAdminEditStallOwnerOnlyPath(pathname: string): boolean {
  return ADMIN_EDIT_STALL_OWNER_ONLY_PATHS.some((p) => matchesPath(pathname, p));
}

export function isAdminEditViewOnlyPath(pathname: string): boolean {
  return ADMIN_EDIT_VIEW_ONLY_PATHS.some((p) => matchesPath(pathname, p));
}

/** Short plain label for the History entry, from the API path that saved. */
export function describeAdminEdit(area: string, detail?: string | null): string {
  const clean = (s: string) => s.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 120);
  const a = clean(area) || "Store";
  const d = detail ? clean(detail) : "";
  return d ? `${a}: ${d}` : a;
}
