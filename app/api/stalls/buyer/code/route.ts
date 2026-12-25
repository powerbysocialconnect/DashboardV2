import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { codeClient, codeRequestLimited } from "@/lib/auth/emailCode";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { cleanEmail } from "@/lib/stalls/messageRules";
import { sameOrigin } from "@/lib/stalls/buyerTokens";

/** Emails a one-time sign-in code (6 digits once Auth is set to 6). The reply never says whether the address already has an account. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again from the page you were on.", 403);
    const email = cleanEmail((await readBody(request)).email);
    if (!email) return refuse("Enter a valid email address.");
    if (await codeRequestLimited(createAdminClient(), request, email)) {
      return refuse("Too many codes requested. Please wait a while and try again.", 429);
    }
    const { error } = await codeClient().auth.signInWithOtp({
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
