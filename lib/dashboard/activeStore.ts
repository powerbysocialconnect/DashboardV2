"use client";

/**
 * Which store the owner dashboard works on, seen from the browser.
 *
 * Normally that is the signed-in user's own site. An owner with several sites
 * picks one in the sidebar; the server remembers it and checks it is theirs on
 * every call (see ownerSites.ts). When an
 * admin clicked "Edit this store" on /admin/stores/[id], the server (which
 * checks the admin flag on every call) answers with that client store instead.
 * The browser never decides this on its own: the cookie is httpOnly and only
 * /api/dashboard/active-store can read it.
 */

import type { DashboardSite } from "./ownerSites";
import { invalidateStallDataCache } from "@/lib/stalls/stallDataCache";

export type ActiveStoreTarget =
  | { mode: "owner"; storeId?: string; role?: "owner" | "co_owner"; sites?: DashboardSite[] }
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
  if (body?.mode === "owner") {
    // No storeId: this owner has no site yet.
    if (typeof body.storeId !== "string") return { mode: "owner" };
    return {
      mode: "owner",
      storeId: body.storeId,
      ...(body.role === "owner" || body.role === "co_owner" ? { role: body.role } : {}),
      sites: Array.isArray(body.sites) ? (body.sites as DashboardSite[]) : [],
    };
  }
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
  invalidateStallDataCache();
}

/**
 * The filter to find "the store" in a Supabase query:
 *   supabase.from("stores").select("*").eq(...(await activeStoreFilter(user.id)))
 */
export async function activeStoreFilter(userId: string): Promise<[string, string]> {
  const target = await getActiveStoreTarget();
  return target.storeId ? ["id", target.storeId] : ["owner_id", userId];
}

/** Open another of the owner's own sites. Returns an error message or loads the dashboard (or `destination`). */
export async function switchActiveSite(storeId: string, destination = "/dashboard"): Promise<string | null> {
  try {
    const res = await fetch("/api/dashboard/active-store", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return typeof body?.error === "string" ? body.error : "Could not switch. Try again.";
    // A full load, so nothing from the previous site stays on screen or in memory.
    resetActiveStoreTarget();
    window.location.assign(destination);
    return null;
  } catch {
    return "Could not reach the server. Try again.";
  }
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
