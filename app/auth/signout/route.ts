import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { markSignedOut } from "@/lib/supabase/middleware";
import { NextResponse } from "next/server";
import { isDevLoginEnabled } from "@/lib/dev-login/locks";
import { DEV_SIGNED_OUT_COOKIE } from "@/lib/dev-login/constants";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** Signs out this browser only. Answers JSON to signOutHere, and sends a plain form back to the home page. */
export async function POST(request: Request) {
  const json = request.headers.get("accept") === "application/json";
  const answer = (ok: boolean, status: number) =>
    json
      ? NextResponse.json({ ok }, { status, headers: { "Cache-Control": "no-store" } })
      : NextResponse.redirect(new URL(ok ? "/" : "/?error=sign-out", new URL(request.url).origin), { status: 303 });
  if (!sameOrigin(request)) return answer(false, 403);

  const supabase = await createServerSupabaseClient();
  const { data, error: unread } = await supabase.auth.getSession();
  // End it at Supabase before the cookie goes: afterwards nobody could, and stalls would still accept it.
  const { error } = data.session
    ? await createAdminClient().auth.admin.signOut(data.session.access_token, "local")
    : { error: unread };
  // 401, 403 and 404 mean it had already ended.
  if (error && !(error.status && error.status >= 400 && error.status < 500 && error.status !== 429)) {
    console.error("[sign-out] sign-in not ended", error.code ?? error.status);
    return answer(false, 503);
  }
  await supabase.auth.signOut({ scope: "local" });

  const response = answer(true, 200);
  markSignedOut(request, response);

  // Local dev only: remember the manual sign-out so /login does not sign straight back in.
  if (isDevLoginEnabled(request.headers)) {
    response.cookies.set(DEV_SIGNED_OUT_COOKIE, "1", { path: "/", sameSite: "lax" });
  }

  return response;
}
