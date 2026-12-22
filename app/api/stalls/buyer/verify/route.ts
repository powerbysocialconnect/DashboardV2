import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { codeCheckLimited, codeClient, signInWithCode, WRONG_CODE } from "@/lib/auth/emailCode";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail, cleanMessage } from "@/lib/stalls/messageRules";
import { loadChatStall } from "@/lib/stalls/messaging";
import {
  BUYER_COOKIE,
  buyerCookieOptions,
  buyerCookieValue,
  isStallOwnHost,
  requestHost,
  sameOrigin,
} from "@/lib/stalls/buyerTokens";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";

/**
 * Checks the emailed code. On pixeocommerce.com this signs the person in. On a stall's own domain it only
 * sets a cookie for that stall, never a full sign-in.
 */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from the stall page.", 403);
    const body = await readBody(request);
    const email = cleanEmail(body.email);
    const code = String(body.code ?? "").replace(/\s/g, "");
    if (!email || !/^\d{6,10}$/.test(code)) return refuse("Enter the code from the email.");
    const admin = createAdminClient();
    if (await codeCheckLimited(admin, request, email)) {
      return refuse("Too many tries. Please wait 15 minutes and ask for a new code.", 429);
    }

    const host = requestHost(request);
    const ownHost = isStallOwnHost(host);
    let storeId: string | null = null;
    if (ownHost) {
      const stall = await loadChatStall(admin, { subdomain: body.subdomain });
      const verified = stall ? (await getVerifiedStoreDomains(admin, stall.id)).domains : [];
      if (!stall || !verified.includes(host.split(":")[0])) return refuse("Please try again from the stall page.", 403);
      storeId = stall.id;
    }
    const supabase = ownHost ? codeClient() : await createServerSupabaseClient();
    const signedIn = await signInWithCode(admin, supabase, { email, code, fromStall: true });
    if (!signedIn) return refuse(WRONG_CODE);
    const { user, sessionId } = signedIn;

    const name = cleanMessage(body.name).replace(/\s+/g, " ").slice(0, 60);
    if (name) {
      const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      if (!profile?.full_name?.trim()) await admin.from("profiles").update({ full_name: name }).eq("id", user.id);
    }

    const res = reply({ ok: true, email: user.email });
    if (storeId) {
      res.cookies.set(BUYER_COOKIE, buyerCookieValue(user.id, storeId, sessionId), buyerCookieOptions());
    }
    return res;
  } catch (err) {
    return chatFailure(err);
  }
}
