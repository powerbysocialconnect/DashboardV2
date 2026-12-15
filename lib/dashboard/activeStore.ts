"use client";

/**
 * Which store the owner dashboard works on, seen from the browser.
 *
 * Normally that is the signed-in user's own store (owner_id = user). When an
 * admin clicked "Edit this store" on /admin/stores/[id], the server (which
 * checks the admin flag on every call) answers with that client store instead.
 * The browser never decides this on its own: the cookie is httpOnly and only
 * /api/dashboard/active-store can read it.
 */

export type ActiveStoreTarget =
  | { mode: "owner" }
  | { mode: "admin"; storeId: string; storeName: string; subdomain: string };

let pending: Promise<ActiveStoreTarget> | null = null;

async function loadActiveStoreTarget(): Promise<ActiveStoreTarget> {
  const res = await fetch("/api/dashboard/active-store", { cache: "no-store", credentials: "same-origin" });
  // Signed out: there is no admin session, and the next sign-in must ask again.
  if (res.status === 401) {
    pending = null;
    return { mode: "owner" };
  }
  if (!res.ok) throw new Error("Could not check which store to open.");
  const body = (await res.json()) as Record<string, unknown> | null;
  if (body?.mode === "owner") return { mode: "owner" };
  if (body?.mode === "admin" && typeof body.storeId === "string") {
    return {
      mode: "admin",
      storeId: body.storeId,
      storeName: String(body.storeName ?? ""),
      subdomain: String(body.subdomain ?? ""),
    };
  }
  throw new Error("Could not check which store to open.");
}

/**
 * Rejects when the server cannot say which store this is. Never guess "owner"
 * then: an admin's next save would land on their own store. Failures are not
 * kept, so the next call asks again.
 */
export function getActiveStoreTarget(): Promise<ActiveStoreTarget> {
  if (!pending) {
    const request = loadActiveStoreTarget();
    pending = request;
    request.catch(() => {
      if (pending === request) pending = null;
    });
  }
  return pending;
}

export function resetActiveStoreTarget() {
  pending = null;
}

/**
 * The filter to find "the store" in a Supabase query:
 *   supabase.from("stores").select("*").eq(...(await activeStoreFilter(user.id)))
 */
export async function activeStoreFilter(userId: string): Promise<[string, string]> {
  const target = await getActiveStoreTarget();
  return target.mode === "admin" ? ["id", target.storeId] : ["owner_id", userId];
}

/** Leave admin editing and go back to the admin store page. */
export async function exitAdminEditMode(): Promise<void> {
  let redirect = "/admin/stores";
  try {
    const res = await fetch("/api/admin/edit-store", { method: "DELETE", credentials: "same-origin" });
    const body = await res.json().catch(() => ({}));
    if (typeof body?.redirect === "string" && body.redirect.startsWith("/")) redirect = body.redirect;
  } catch {
    // Fall through: the cookie expires on its own after 8 hours.
  }
  resetActiveStoreTarget();
  window.location.assign(redirect);
}

/** Start admin editing a client's store. Returns an error message or navigates. */
export async function startAdminEditMode(storeId: string): Promise<string | null> {
  try {
    const res = await fetch("/api/admin/edit-store", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return typeof body?.error === "string" ? body.error : "Could not open this store.";
    resetActiveStoreTarget();
    window.location.assign(typeof body?.redirect === "string" ? body.redirect : "/dashboard");
    return null;
  } catch {
    return "Could not reach the server. Try again.";
  }
}
