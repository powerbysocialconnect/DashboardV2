/** Emailed sign-in codes, shared by stalls and the dashboard sign-in, so both have the same limits and locks. Server only. */
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { proveBuyer, provePassword } from "@/lib/stalls/buyer";
import { sessionClaims } from "@/lib/stalls/buyerTokens";
import { digest, ipLimited, overLimit } from "@/lib/stalls/chatHttp";
import { lockIfUnproven, markUnproven } from "@/lib/stalls/lockUnproven";

export const WRONG_CODE = "That code is wrong or has expired. Check it, or ask for a new one.";

/** How long after entering a code someone may set a new password without entering another. */
export const NEW_PASSWORD_SECONDS = 15 * 60;

/** Supabase client that keeps nothing: what it signs in is not stored in a cookie. */
export const codeClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** The email limit is shared: a code asked for on one page works on the other, so its sends and guesses count together. */
export const codeRequestLimited = async (admin: SupabaseClient, request: NextRequest, email: string) =>
  (await ipLimited(admin, request, "buyer-code", 5)) ||
  (await overLimit(admin, `buyer-code:${digest(email)}`, 5, 3600));

export const codeCheckLimited = async (admin: SupabaseClient, request: NextRequest, email: string) =>
  (await ipLimited(admin, request, "buyer-verify", 10)) ||
  (await overLimit(admin, `buyer-verify:${digest(email)}`, 8, 900));

/**
 * Signs in with an emailed code. An account that was never confirmed loses any password or sign-in someone else
 * set on it first (lockUnproven.ts). Null when the code is wrong.
 */
export async function signInWithCode(
  admin: SupabaseClient,
  supabase: SupabaseClient,
  { email, code, fromStall }: { email: string; code: string; fromStall: boolean }
): Promise<{ user: User; sessionId: string } | null> {
  // Signed in with a password already: the code then shows that whoever knows the password also has the inbox.
  const before = (await supabase.auth.getSession()).data.session;
  const passwordSession = before ? sessionClaims(before.access_token) : null;
  await markUnproven(admin, email);
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  const user = data?.user;
  if (error || !user?.email || !data.session) return null;
  const { sessionId } = sessionClaims(data.session.access_token);
  try {
    await lockIfUnproven(admin, user.id, sessionId);
  } catch (err) {
    // Never leave a sign-in behind an account that could not be locked. The mark makes the retry lock it.
    await supabase.auth.signOut({ scope: "local" });
    throw err;
  }
  await proveBuyer(admin, user, fromStall);
  // The database checks that this session belongs to this user and is alive, so an edited cookie proves nothing.
  if (before?.user.id === user.id && passwordSession?.methods.includes("password")) {
    await provePassword(admin, user.id, passwordSession.sessionId);
  }
  return { user, sessionId };
}
