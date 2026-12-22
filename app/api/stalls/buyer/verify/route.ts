import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { chatFailure, digest, ipLimited, overLimit, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail, cleanMessage } from "@/lib/stalls/messageRules";
import { loadChatStall } from "@/lib/stalls/messaging";
import { proveBuyer, provePassword } from "@/lib/stalls/buyer";
import { lockIfUnproven, markUnproven } from "@/lib/stalls/lockUnproven";
import {
  BUYER_COOKIE,
  buyerCookieOptions,
  buyerCookieValue,
  isStallOwnHost,
  requestHost,
  sameOrigin,
  sessionClaims,
} from "@/lib/stalls/buyerTokens";
import { getVerifiedStoreDomains } from "@/lib/stores/origin";

const WRONG = "That code is wrong or has expired. Check it, or ask for a new one.";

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
    if (
      (await ipLimited(admin, request, "buyer-verify", 10)) ||
      (await overLimit(admin, `buyer-verify:${digest(email)}`, 8, 900))
    ) {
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
    const supabase = ownHost
      ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : await createServerSupabaseClient();
    // Signed in with a password already: the code then shows that whoever knows the password also has the inbox.
    const before = ownHost ? null : (await supabase.auth.getSession()).data.session;
    const passwordSession = before ? sessionClaims(before.access_token) : null;
    await markUnproven(admin, email);
    const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
    const user = data?.user;
    if (error || !user?.email || !data.session) return refuse(WRONG, 400);
    const { sessionId } = sessionClaims(data.session.access_token);
    try {
      await lockIfUnproven(admin, user.id, sessionId);
    } catch (err) {
      // Never leave a sign-in behind an account that could not be locked. The mark makes the retry lock it.
      await supabase.auth.signOut({ scope: "local" });
      throw err;
    }

    const name = cleanMessage(body.name).replace(/\s+/g, " ").slice(0, 60);
    if (name) {
      const { data: profile } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      if (!profile?.full_name?.trim()) await admin.from("profiles").update({ full_name: name }).eq("id", user.id);
    }
    await proveBuyer(admin, user);
    // The database checks that this session belongs to this user and is alive, so an edited cookie proves nothing.
    if (before?.user.id === user.id && passwordSession?.methods.includes("password")) {
      await provePassword(admin, user.id, passwordSession.sessionId);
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
