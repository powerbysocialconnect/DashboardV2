import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { chatFailure, refuse, reply } from "@/lib/stalls/chatHttp";
import { BUYER_COOKIE, sameOrigin, verifyBuyerCookie } from "@/lib/stalls/buyerTokens";

/** Signs this browser out. On a stall's own domain it also ends the sign-in the cookie came from, so copies stop working. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut({ scope: "local" });
    const cookie = verifyBuyerCookie(request.cookies.get(BUYER_COOKIE)?.value);
    if (cookie) {
      const { error } = await createAdminClient().rpc("stall_end_session", {
        p_user: cookie.userId,
        p_session: cookie.sessionId,
      });
      if (error) throw error;
    }
    const res = reply({ ok: true });
    res.cookies.set(BUYER_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch (err) {
    return chatFailure(err);
  }
}
