import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { chatFailure, reply } from "@/lib/stalls/chatHttp";
import { loadChatStall } from "@/lib/stalls/messaging";
import { getStallSignIn, ownsAnyStore } from "@/lib/stalls/buyer";

/** The signed-in buyer, for forms. confirm is the email of a sign-in that still needs one emailed code. buyerOnly marks an account that came to buy and has no store. */
export async function GET(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const subdomain = request.nextUrl.searchParams.get("subdomain");
    const stall = subdomain ? await loadChatStall(admin, { subdomain }) : null;
    const { buyer, confirm } = await getStallSignIn(admin, request, stall?.id ?? null);
    if (!buyer) return reply({ buyer: null, confirm, buyerOnly: false });
    const { data } = await admin
      .from("stall_buyer_accounts")
      .select("created_as_buyer")
      .eq("user_id", buyer.userId)
      .maybeSingle();
    const buyerOnly = data?.created_as_buyer === true && !(await ownsAnyStore(admin, buyer.userId));
    return reply({ buyer: { email: buyer.email, name: buyer.name }, buyerOnly });
  } catch (err) {
    return chatFailure(err);
  }
}
