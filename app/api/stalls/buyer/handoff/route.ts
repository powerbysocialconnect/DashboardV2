import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { loadChatStall } from "@/lib/stalls/messaging";
import { sessionBuyer } from "@/lib/stalls/buyer";
import {
  BUYER_COOKIE,
  BUYER_COOKIE_SECONDS,
  HANDOFF_COOKIE,
  HANDOFF_SECONDS,
  buyerCookieValue,
  handoffTarget,
  requestHost,
  rootDomain,
  sameOrigin,
  sha,
} from "@/lib/stalls/buyerTokens";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";
import { getBuyerPagesOrigin } from "@/lib/stores/routing";
import { sanitizeCallbackNextPath } from "@/lib/auth/callbackNext";

/*
 * A stall on its own domain cannot see the pixeocommerce.com sign-in, so:
 *   1. GET ?start=<subdomain> on the stall domain: keeps a one-time value in a cookie, sends the buyer to sign in.
 *   2. POST on pixeocommerce.com, signed in: makes a 60-second single-use code for a verified domain of that stall.
 *   3. GET ?code= back on the stall domain: the same browser swaps it for a cookie that works for that stall only.
 */

const secure = () => process.env.NODE_ENV === "production";
const EXPIRED = "This sign-in link has expired or was already used. Go back to the stall and try again.";

export async function GET(request: NextRequest) {
  try {
    const host = requestHost(request);
    const protocol = secure() ? "https" : "http";
    const params = request.nextUrl.searchParams;
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "buyer-handoff", 20)) return refuse("Please wait a minute and try again.", 429);

    const start = params.get("start");
    if (start) {
      const state = randomBytes(24).toString("base64url");
      const platform = getBuyerPagesOrigin(host, {
        protocol,
        rootDomain: rootDomain(),
      });
      const back = `${protocol}://${host}${sanitizeCallbackNextPath(params.get("next")) ?? "/"}`;
      const url = new URL("/buying/sign-in", platform);
      url.search = new URLSearchParams({ handoff: start, return: back, state: sha(state) }).toString();
      const res = NextResponse.redirect(url, 303);
      res.cookies.set(HANDOFF_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: secure(), path: "/", maxAge: 900 });
      return res;
    }

    const code = params.get("code") ?? "";
    const state = request.cookies.get(HANDOFF_COOKIE)?.value;
    if (!code || !state) return refuse(EXPIRED, 400);
    // One conditional update: wrong domain, wrong browser, used or expired all match nothing.
    const { data: row, error } = await admin
      .from("stall_buyer_handoffs")
      .update({ used_at: new Date().toISOString() })
      .eq("code_hash", sha(code))
      .eq("host", host)
      .eq("state", sha(state))
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("user_id, store_id, return_path, session_id")
      .maybeSingle();
    if (error) throw error;
    if (!row?.session_id) return refuse(EXPIRED, 400);
    const verified = (await getVerifiedStoreDomains(admin, row.store_id)).domains;
    if (!verified.includes(host.split(":")[0])) return refuse(EXPIRED, 400);

    const res = NextResponse.redirect(`${protocol}://${host}${row.return_path}`, 303);
    res.cookies.set(BUYER_COOKIE, buyerCookieValue(row.user_id, row.store_id, row.session_id), {
      httpOnly: true,
      sameSite: "lax",
      secure: secure(),
      path: "/",
      maxAge: BUYER_COOKIE_SECONDS,
    });
    res.cookies.set(HANDOFF_COOKIE, "", { path: "/", maxAge: 0 });
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  } catch (err) {
    return chatFailure(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const admin = createAdminClient();
    const buyer = await sessionBuyer(admin);
    if (!buyer) return refuse("Sign in first.", 401);
    if (await ipLimited(admin, request, "buyer-handoff", 20)) return refuse("Please wait a minute and try again.", 429);
    const body = await readBody(request);
    const stall = await loadChatStall(admin, { subdomain: body.subdomain });
    const domains = stall ? (await getVerifiedStoreDomains(admin, stall.id)).domains : [];
    const target = handoffTarget(body.returnUrl, domains);
    const state = typeof body.state === "string" && /^[0-9a-f]{64}$/.test(body.state) ? body.state : "";
    if (!stall || !target || !state) return refuse("That return address does not belong to this stall.", 400);

    const code = randomBytes(32).toString("base64url");
    const { error } = await admin.from("stall_buyer_handoffs").insert({
      code_hash: sha(code),
      user_id: buyer.userId,
      session_id: buyer.sessionId,
      store_id: stall.id,
      host: target.host,
      return_path: target.path,
      state,
      expires_at: new Date(Date.now() + HANDOFF_SECONDS * 1000).toISOString(),
    });
    if (error) throw error;
    return reply({ redirect: `${target.origin}/api/stalls/buyer/handoff?code=${code}` });
  } catch (err) {
    return chatFailure(err);
  }
}
