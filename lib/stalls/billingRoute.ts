import { NextResponse } from "next/server";
import { assertStoreOwnerOrAdmin } from "@/lib/themes/themeEditorAccess";
import { isUuid } from "@/lib/products/handle";
import { isStallStore } from "./plans";
import { StallBillingError, type StallBillingStore } from "./stallBilling";

export const billingFail = (error: string, status: number, code?: string) =>
  NextResponse.json({ error, ...(code ? { code } : {}) }, { status });

export function billingErrorResponse(err: unknown) {
  if (err instanceof StallBillingError) return billingFail(err.message, err.status, err.code);
  console.error("[stall-billing] unexpected", err instanceof Error ? err.message : "unknown");
  return billingFail("Something went wrong. Nothing was charged. Please try again.", 500);
}

export const STALL_STORE_COLUMNS =
  "id, name, subdomain, lane, owner_id, country, stall_shipping_config, current_plan_name, plan_source, gifted_until, branding, seller_type, business_contact";

/** Owner (or admin) of a stall, or a ready error response. */
export async function openBillingStall(storeId: string) {
  if (!isUuid(storeId)) return { error: billingFail("Stall not found.", 404) } as const;
  const access = await assertStoreOwnerOrAdmin(storeId);
  if ("error" in access) return { error: billingFail(access.error ?? "Not allowed.", access.status ?? 403) } as const;
  // Billing uses the owner's Stripe customer: never a co-owner (second lock; the guard above already refuses).
  if (access.memberRole === "co_owner") {
    return { error: billingFail("Only the stall owner can manage billing.", 403, "STALL_OWNER_ONLY") } as const;
  }
  const { data: store } = await access.admin.from("stores").select(STALL_STORE_COLUMNS).eq("id", storeId).maybeSingle();
  if (!store || !isStallStore(store)) return { error: billingFail("This is not a stall.", 404) } as const;
  return { access, store: store as StallBillingStore & Record<string, unknown> } as const;
}
