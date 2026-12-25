import { createHash, timingSafeEqual } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isStallStore } from "./plans";

export interface BuyerShop {
  id: string;
  name: string;
  subdomain: string;
  isStall: boolean;
}

const SLUG_RE = /^[a-z0-9-]{1,63}$/i;

/** Loads any non-trashed store or stall by subdomain for buyer sign-in, hand-off, and order claim checks. */
export async function loadBuyerShop(admin: SupabaseClient, subdomain: unknown): Promise<BuyerShop | null> {
  if (typeof subdomain !== "string" || !SLUG_RE.test(subdomain)) return null;
  const { data: row } = await admin
    .from("stores")
    .select("*")
    .eq("subdomain", subdomain.toLowerCase())
    .maybeSingle();
  if (!row || row.public_status === "trashed") return null;
  return {
    id: row.id as string,
    name: row.name as string,
    subdomain: row.subdomain as string,
    isStall: isStallStore(row),
  };
}

/** PostgREST filter for `orders.status` that excludes unpaid pending/failed rows while keeping NULL status rows. */
export const PAID_ORDER_STATUS_OR = "status.is.null,status.not.in.(pending,failed)";

/** True only when an order has been paid (including later refunds/partial refunds). Never true for pending/failed/unpaid. */
export function isPaidOrderStatus(paymentStatus: string | null | undefined, status?: string | null): boolean {
  const pay = String(paymentStatus ?? "").trim().toLowerCase();
  if (!pay || pay === "pending" || pay === "failed" || pay === "unpaid") return false;
  const ord = String(status ?? "").trim().toLowerCase();
  if (ord === "pending" || ord === "failed") return false;
  return true;
}

const shaBuf = (text: string) => createHash("sha256").update(text).digest();

/** Constant-time check for a store order's private status_token. Never use this for stall orders. */
export function verifyStoreOrderToken(storedToken: unknown, givenToken: unknown): boolean {
  if (typeof storedToken !== "string" || typeof givenToken !== "string") return false;
  const expected = storedToken.trim();
  const given = givenToken.trim();
  if (expected.length < 16 || given.length < 16 || given.length > 200) return false;
  return timingSafeEqual(shaBuf(expected), shaBuf(given));
}
