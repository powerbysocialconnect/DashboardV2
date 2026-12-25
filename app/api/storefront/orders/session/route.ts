import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { chatFailure, ipLimited, refuse, reply } from "@/lib/stalls/chatHttp";
import { loadBuyerShop } from "@/lib/stalls/buyerShop";
import { sameOrigin } from "@/lib/stalls/buyerTokens";
import { loadClaimableOrderBySession } from "@/lib/storefront/loadOrderBySession";

/**
 * Resolves a just-paid Stripe Checkout session_id on the store success page into the orderId + private token
 * needed by SaveOrderToAccount, only after the verified Stripe webhook has recorded the paid order for this store.
 */
export async function GET(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from your order page.", 403);
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "store-session-order", 20)) {
      return refuse("Please wait a minute and try again.", 429);
    }
    const subdomain = request.nextUrl.searchParams.get("subdomain");
    const sessionId = request.nextUrl.searchParams.get("session_id");
    const shop = await loadBuyerShop(admin, subdomain);
    if (!shop || shop.isStall) return reply({ order: null });
    const order = await loadClaimableOrderBySession(admin, shop.id, sessionId);
    return reply({ order });
  } catch (err) {
    return chatFailure(err);
  }
}
