import { after, NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { codeClient, codeRequestLimited } from "@/lib/auth/emailCode";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallOwnHost, requestHost, sameOrigin } from "@/lib/stalls/buyerTokens";
import { cleanEmail } from "@/lib/stalls/messageRules";

/**
 * Dashboard sign-in: emails a code to an existing account and never makes a new one. The code is sent after the
 * reply, so neither the words, the errors nor the time taken show whether the email has an account.
 */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request) || isStallOwnHost(requestHost(request))) {
      return refuse("Please try again from the sign-in page.", 403);
    }
    const email = cleanEmail((await readBody(request)).email);
    if (!email) return refuse("Enter a valid email address.");
    if (await codeRequestLimited(createAdminClient(), request, email)) {
      return refuse("Too many codes requested. Please wait a while and try again.", 429);
    }
    after(async () => {
      const { error } = await codeClient().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (error && error.code !== "otp_disabled") {
        console.error("[sign-in] code not sent", error.code ?? error.status);
      }
    });
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
