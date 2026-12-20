import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/server";
import { chatFailure, digest, ipLimited, overLimit, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail } from "@/lib/stalls/messageRules";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** Emails a one-time sign-in code (6 digits once Auth is set to 6). The reply never says whether the address already has an account. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from the stall page.", 403);
    const email = cleanEmail((await readBody(request)).email);
    if (!email) return refuse("Enter a valid email address.");
    const admin = createAdminClient();
    if (
      (await ipLimited(admin, request, "buyer-code", 5)) ||
      (await overLimit(admin, `buyer-code:${digest(email)}`, 5, 3600))
    ) {
      return refuse("Too many codes requested. Please wait a while and try again.", 429);
    }
    const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await auth.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, data: { signup_as: "buyer" } },
    });
    if (error) {
      console.error("[stall-buyer] code not sent", error.code ?? error.status);
      // Outages and send limits happen with or without an account, so saying so gives nothing away.
      if (error.status === 429 || (error.status ?? 0) >= 500) {
        return refuse("We could not send a code right now. Please try again in a few minutes.", 503);
      }
    }
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
