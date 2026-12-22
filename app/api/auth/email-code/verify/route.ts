import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { codeCheckLimited, signInWithCode, WRONG_CODE } from "@/lib/auth/emailCode";
import { chatFailure, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallOwnHost, requestHost, sameOrigin } from "@/lib/stalls/buyerTokens";
import { cleanEmail } from "@/lib/stalls/messageRules";

/** Dashboard sign-in: checks the emailed code and signs the person in. */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request) || isStallOwnHost(requestHost(request))) {
      return refuse("Please try again from the sign-in page.", 403);
    }
    const body = await readBody(request);
    const email = cleanEmail(body.email);
    const code = String(body.code ?? "").replace(/\s/g, "");
    if (!email || !/^\d{6,10}$/.test(code)) return refuse("Enter the code from the email.");
    const admin = createAdminClient();
    if (await codeCheckLimited(admin, request, email)) {
      return refuse("Too many tries. Please wait 15 minutes and ask for a new code.", 429);
    }
    const supabase = await createServerSupabaseClient();
    const signedIn = await signInWithCode(admin, supabase, { email, code, fromStall: false });
    return signedIn ? reply({ ok: true }) : refuse(WRONG_CODE);
  } catch (err) {
    return chatFailure(err);
  }
}
