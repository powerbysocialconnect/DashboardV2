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

export function getActiveStoreTarget(): Promise<ActiveStoreTarget> {
  if (!pending) {
    pending = fetch("/api/dashboard/active-store", { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return { mode: "owner" } as const;
        const body = (await res.json()) as Partial<ActiveStoreTarget> & Record<string, unknown>;
        if (body?.mode === "admin" && typeof body.storeId === "string") {
          return {
            mode: "admin",
            storeId: body.storeId,
            storeName: String(body.storeName ?? ""),
            subdomain: String(body.subdomain ?? ""),
          } as ActiveStoreTarget;
        }
        return { mode: "owner" } as const;
      })
      .catch(() => ({ mode: "owner" }) as const);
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
