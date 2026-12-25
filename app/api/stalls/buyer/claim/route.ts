import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/products/handle";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { verifyOrderBuyerToken } from "@/lib/stalls/money";
import { getStallBuyer } from "@/lib/stalls/buyer";
import { isPaidOrderStatus, loadBuyerShop, verifyStoreOrderToken } from "@/lib/stalls/buyerShop";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** "Save this order to your account": needs the private order link, a paid order, and a signed-in, proven buyer. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "buyer-claim", 10)) return refuse("Please wait a minute and try again.", 429);
    const body = await readBody(request);
    const orderId = String(body.orderId ?? "");
    const token = typeof body.token === "string" ? body.token : "";
    if (!isUuid(orderId) || token.trim().length < 16 || token.trim().length > 200) {
      return refuse("This order link is not valid.", 404);
    }
    const { data: order } = await admin
      .from("orders")
      .select("id, store_id, is_stall_order, payment_status, status, status_token")
      .eq("id", orderId)
      .maybeSingle();
    if (!order || !isPaidOrderStatus(order.payment_status, order.status)) {
      return refuse("This order link is not valid.", 404);
    }

    if (body.subdomain !== undefined && body.subdomain !== null && body.subdomain !== "") {
      const shop = await loadBuyerShop(admin, body.subdomain);
      if (!shop || shop.id !== order.store_id) return refuse("This order link is not valid.", 404);
    } else if (!order.is_stall_order) {
      // Store order claims always identify the store so a token is bound to both order and store.
      return refuse("This order link is not valid.", 404);
    }

    const tokenValid = order.is_stall_order
      ? await verifyOrderBuyerToken(admin, orderId, token)
      : verifyStoreOrderToken(order.status_token, token);
    if (!tokenValid) return refuse("This order link is not valid.", 404);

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

    await admin
      .from("order_issue_requests")
      .update({ buyer_user_id: buyer.userId })
      .eq("order_id", orderId)
      .is("buyer_user_id", null);

    return reply({ ok: true, email: buyer.email });
  } catch (err) {
    return chatFailure(err);
  }
}
