import { NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { DomainServiceError } from "@/lib/domains/service";
import { isStallStore } from "./plans";
import { stallDomainGate, storeDomainGate, type StallDomainGate } from "./domains";
import { domainLaneOf, type DomainLane } from "./domainLane";
import { getStoreEntitlements } from "@/lib/billing/enforcement";

// "*": the closed/paused columns come with B4a and may not exist here yet; isStallBlocked reads them if present.
const COLUMNS = "*";

const fail = (error: string, status: number, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status });

export function gateResponse(gate: Extract<StallDomainGate, { allowed: false }>) {
  return fail(gate.message, 403, { code: gate.code, upgradeUrl: gate.upgradeUrl });
}

export function domainFail(err: unknown) {
  if (err instanceof DomainServiceError) return fail(err.message, err.status, { code: err.code });
  console.error("[stall-domains] unexpected", err instanceof Error ? err.message : "unknown");
  return fail("Something went wrong. Please try again.", 500);
}

/** Owner of a stall, with the plan gate result. `requireAllowed` refuses Basic and blocked stalls.
 * Domains are account-level (like buying them), so non-owners (including admins in setup mode) are refused.
 */
export async function openDomainStall(storeId: string, opts: { requireAllowed: boolean }) {
  if (!isUuid(storeId)) return { error: fail("Stall not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) return { error: fail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  const { data: store } = await access.admin.from("stores").select(COLUMNS).eq("id", storeId).maybeSingle();
  if (!store || !isStallStore(store)) return { error: fail("This is not a stall.", 404) } as const;
  if (store.owner_id !== access.user.id) {
    return { error: fail("Only the stall owner can manage custom domains.", 403) } as const;
  }
  const gate = stallDomainGate(store);
  if (opts.requireAllowed && !gate.allowed) return { error: gateResponse(gate) } as const;
  return { access, store, gate } as const;
}

/** The domain row must belong to this stall, or a seller could act on another stall's domain. */
export async function ownedDomainId(admin: { from: (t: string) => any }, storeId: string, domainId: string) {
  if (!isUuid(domainId)) return false;
  const { data } = await admin.from("store_domains").select("id").eq("id", domainId).eq("store_id", storeId).maybeSingle();
  return Boolean(data);
}

/**
 * Owner (or admin) of a stall, store or website, with its lane and the plan gate. Stalls use the Stall Plus/Pro
 * rule, stores and websites use the same custom-domain rule as connecting your own domain (getStoreEntitlements).
 * `requireAllowed` refuses plans without a custom domain and blocked stalls.
 */
export async function openDomainStore(storeId: string, opts: { requireAllowed: boolean }) {
  if (!isUuid(storeId)) return { error: fail("Not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) return { error: fail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  // Domains are bought on the owner's account: never a co-owner (second lock; the guard above already refuses).
  if (access.memberRole === "co_owner") {
    return { error: fail("Only the stall owner can manage custom domains.", 403, { code: "STALL_OWNER_ONLY" }) } as const;
  }
  const { data: store } = await access.admin.from("stores").select(COLUMNS).eq("id", storeId).maybeSingle();
  if (!store) return { error: fail("Not found.", 404) } as const;
  const lane: DomainLane = domainLaneOf(store);
  let gate: StallDomainGate;
  if (lane === "stall") {
    gate = stallDomainGate(store);
  } else {
    const entitlements = await getStoreEntitlements(access.admin, storeId);
    // One source of truth: the lane comes from domainLaneOf (record lane, plan mode, site mode), so search,
    // buy and the stored order always agree.
    gate = storeDomainGate(entitlements, lane);
  }
  if (opts.requireAllowed && !gate.allowed) return { error: gateResponse(gate) } as const;
  return { access, store, gate, lane } as const;
}
