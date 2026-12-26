import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isUuid } from "@/lib/products/handle";
import { getStallBuyer } from "./buyer";

/** True only when the signed-in, proven buyer is the one this stall order is saved to. */
export async function buyerOwnsOrder(admin: SupabaseClient, request: NextRequest, orderId: string) {
  if (!isUuid(orderId)) return false;
  const { data } = await admin
    .from("orders")
    .select("store_id, buyer_user_id")
    .eq("id", orderId)
    .eq("is_stall_order", true)
    .maybeSingle();
  if (!data?.buyer_user_id) return false;
  try {
    const buyer = await getStallBuyer(admin, request, data.store_id);
    return buyer?.userId === data.buyer_user_id;
  } catch {
    return false;
  }
}
