import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { verifyOrderBuyerToken } from "@/lib/stalls/money";
import { getStallBuyer } from "@/lib/stalls/buyer";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** "Save this order to an account": needs the private order link and a signed-in, proven buyer. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "buyer-claim", 10)) return refuse("Please wait a minute and try again.", 429);
    const body = await readBody(request);
    const orderId = String(body.orderId ?? "");
    if (!isUuid(orderId) || typeof body.token !== "string" || !(await verifyOrderBuyerToken(admin, orderId, body.token))) {
      return refuse("This order link is not valid.", 404);
    }
    const { data: order } = await admin
      .from("orders")
      .select("store_id")
      .eq("id", orderId)
      .eq("is_stall_order", true)
      .maybeSingle();
    if (!order) return refuse("This order link is not valid.", 404);
    const buyer = await getStallBuyer(admin, request, order.store_id);
    if (!buyer) return reply({ error: "Sign in to save this order.", code: "sign_in" }, 401);
    const { data, error } = await admin
      .from("orders")
      .update({ buyer_user_id: buyer.userId })
      .eq("id", orderId)
      .or(`buyer_user_id.is.null,buyer_user_id.eq.${buyer.userId}`)
      .select("id");
    if (error) throw error;
    if (!data?.length) return refuse("This order is already saved to another account.", 409);
    return reply({ ok: true, email: buyer.email });
  } catch (err) {
    return chatFailure(err);
  }
}
