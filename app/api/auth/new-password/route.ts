import { NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { NEW_PASSWORD_SECONDS } from "@/lib/auth/emailCode";
import { provePassword } from "@/lib/stalls/buyer";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { isStallOwnHost, requestHost, sameOrigin, sessionClaims } from "@/lib/stalls/buyerTokens";

/**
 * Sets a new password for someone who has just entered an emailed code. Being signed in is not enough: the code
 * shows that this person has the inbox. Supabase then ends every other sign-in of the account.
 */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request) || isStallOwnHost(requestHost(request))) {
      return refuse("Please try again from the sign-in page.", 403);
    }
    const body = await readBody(request);
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8) return refuse("Use at least 8 characters.");
    // Supabase reads only the first 72 bytes.
    if (Buffer.byteLength(password) > 72) return refuse("Use a shorter password, up to 72 characters.");
    const admin = createAdminClient();
    if (await ipLimited(admin, request, "new-password", 10)) {
      return refuse("Too many tries. Please wait a minute and try again.", 429);
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    // Supabase checks this exact token, so its claims can be trusted.
    const user = session ? (await supabase.auth.getUser(session.access_token)).data.user : null;
    const claims = user && session ? sessionClaims(session.access_token) : null;
    if (!user || !claims?.codeAt || Date.now() / 1000 - claims.codeAt > NEW_PASSWORD_SECONDS) {
      return reply({ error: "For your safety, please ask for a new code first.", expired: true }, 403);
    }
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (error.code === "weak_password") return refuse("Please choose a longer or less common password.");
      if (error.code === "same_password") return refuse("That is already your password. Choose a new one.");
      console.error("[sign-in] password not changed", error.code ?? error.status);
      return refuse("We could not save your password. Please try again.", 500);
    }
    // The person choosing it has just shown they own the email, so it also counts on stalls.
    await provePassword(admin, user.id, claims.sessionId);
    return reply({ ok: true });
  } catch (err) {
    return chatFailure(err);
  }
}
