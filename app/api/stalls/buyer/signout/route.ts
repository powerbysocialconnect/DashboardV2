import { NextRequest } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { chatFailure, refuse, reply } from "@/lib/stalls/chatHttp";
import { BUYER_COOKIE, sameOrigin } from "@/lib/stalls/buyerTokens";

/** Signs this browser out on this host. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut({ scope: "local" });
    const res = reply({ ok: true });
    res.cookies.set(BUYER_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch (err) {
    return chatFailure(err);
  }
}
