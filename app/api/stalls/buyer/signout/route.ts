import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { chatFailure, refuse, reply } from "@/lib/stalls/chatHttp";
import { markSignedOut } from "@/lib/supabase/middleware";
import { BUYER_COOKIE, sameOrigin, verifyBuyerCookie } from "@/lib/stalls/buyerTokens";

function forgetCookie(res: NextResponse) {
  res.cookies.set(BUYER_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

/** Signs this browser out. On a stall's own domain it also ends the sign-in the cookie came from, so copies stop working. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const supabase = await createServerSupabaseClient();
    const { error: notEnded } = await supabase.auth.signOut({ scope: "local" });
    if (notEnded) return forgetCookie(chatFailure(notEnded));
    const cookie = verifyBuyerCookie(request.cookies.get(BUYER_COOKIE)?.value);
    if (cookie) {
      const { error } = await createAdminClient().rpc("stall_end_session", {
        p_user: cookie.userId,
        p_session: cookie.sessionId,
      });
      // The browser forgets the cookie even when the session could not be ended.
      if (error) return forgetCookie(chatFailure(error));
    }
    const response = forgetCookie(reply({ ok: true }));
    markSignedOut(request, response);
    return response;
  } catch (err) {
    return chatFailure(err);
  }
}
