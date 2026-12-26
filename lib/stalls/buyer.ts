/** Who the signed-in buyer is. Server only: every read and write of buyer data starts here. */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import {
  BUYER_COOKIE,
  buyerCookieOptions,
  buyerCookieValue,
  cookieNeedsRenewal,
  provesEmail,
  readBuyerCookie,
  sessionClaims,
} from "./buyerTokens";
import { lockIfUnproven } from "./lockUnproven";
import { isStallStore } from "./plans";

export interface Buyer {
  userId: string;
  email: string;
  name: string;
}

/**
 * Records that this account owns this email, then brings in its past guest orders and chats.
 * `fromStall` is false on the dashboard sign-in, where a new account is there to sell.
 */
export async function proveBuyer(admin: SupabaseClient, user: Pick<User, "id" | "email" | "created_at">, fromStall = true) {
  const email = user.email!.toLowerCase();
  // A lock that has not run yet means an earlier password may still work.
  const lock = await admin.from("stall_buyer_locks").select("user_id").eq("user_id", user.id).maybeSingle();
  if (lock.error) throw lock.error;
  if (lock.data) throw new Error("Buyer account is waiting to be locked");
  const { data: existing } = await admin
    .from("stall_buyer_accounts")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (existing) {
    const { error } = await admin
      .from("stall_buyer_accounts")
      .update({ proven_email: email, proven_at: new Date().toISOString() })
      .eq("user_id", user.id);
    if (error) throw error;
  } else {
    // Made a few minutes ago with no store: this person came to buy, so they are not a seller.
    const fresh = fromStall && Date.now() - Date.parse(user.created_at) < 60 * 60_000 && !(await ownsAnyStore(admin, user.id));
    const { error } = await admin
      .from("stall_buyer_accounts")
      .upsert({ user_id: user.id, proven_email: email, created_as_buyer: fresh }, { onConflict: "user_id" });
    if (error) throw error;
  }
  await linkBuyerHistory(admin, user.id, email);
}

export async function linkBuyerHistory(admin: SupabaseClient, userId: string, email: string) {
  const { error } = await admin.rpc("stall_link_buyer", { p_user: userId, p_email: email });
  if (error) console.error("[stall-buyer] could not link history", error.code);
}

async function profileName(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("profiles").select("full_name").eq("id", userId).maybeSingle();
  return (data?.full_name as string | null)?.trim() || "";
}

const googleProves = (user: User) =>
  (user.identities ?? []).some(
    (i) =>
      i.provider === "google" &&
      i.identity_data?.email_verified === true &&
      String(i.identity_data?.email).toLowerCase() === user.email!.toLowerCase()
  );

/**
 * Remembers the password behind this sign-in as the email owner's own, so it is not asked for a code again.
 * Call only when the person holding the session has just shown both: the password and a code sent to the email.
 */
export async function provePassword(admin: SupabaseClient, userId: string, sessionId: string) {
  const { error } = await admin.rpc("stall_prove_password", { p_user: userId, p_session: sessionId });
  // Not remembered only means one more code next time.
  if (error) console.error("[stall-buyer] could not remember the password", error.code);
}

async function passwordProven(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin.rpc("stall_password_proven", { p_user: userId });
  if (error) console.error("[stall-buyer] could not check the password", error.code);
  return !error && data === true;
}

type SessionBuyer = Buyer & { sessionId: string };
/** `confirm`: signed in, but nothing yet shows that this person owns that email. One emailed code settles it. */
type SignIn<B> = { buyer: B | null; confirm: string | null };
const SIGNED_OUT = { buyer: null, confirm: null };

/**
 * The buyer from the pixeocommerce.com sign-in, only if this session shows who owns the email: made with an
 * emailed code or Google, or with a password whose user has once entered a code too (see provePassword).
 */
async function sessionSignIn(admin: SupabaseClient): Promise<SignIn<SessionBuyer>> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return SIGNED_OUT;
  // Supabase checks this exact token, so its claims can be trusted.
  const {
    data: { user },
  } = await supabase.auth.getUser(session.access_token);
  if (!user?.email) return SIGNED_OUT;
  const { sessionId, methods } = sessionClaims(session.access_token);
  if (!sessionId) return SIGNED_OUT;
  const email = user.email.toLowerCase();
  const unproven = { buyer: null, confirm: email };
  if (provesEmail(methods)) {
    // Without an emailed code, only Google's own word for this address counts, on every request.
    if (!methods.includes("otp") && !googleProves(user)) return unproven;
  } else if (!methods.includes("password") || !(await passwordProven(admin, user.id))) {
    return unproven;
  }
  const { data } = await admin.from("stall_buyer_accounts").select("proven_email").eq("user_id", user.id).maybeSingle();
  if (data?.proven_email !== email) {
    if (!methods.includes("oauth") || !googleProves(user)) return unproven;
    await lockIfUnproven(admin, user.id, sessionId);
    await proveBuyer(admin, user);
  }
  return { buyer: { userId: user.id, email, name: await profileName(admin, user.id), sessionId }, confirm: null };
}

export async function sessionBuyer(admin: SupabaseClient = createAdminClient()): Promise<SessionBuyer | null> {
  return (await sessionSignIn(admin)).buyer;
}

/** Starts the stall cookie's time again, so a returning visitor stays signed in. Only for a session that is alive. */
async function renewBuyerCookie(value: string, userId: string, storeId: string, sessionId: string) {
  if (!cookieNeedsRenewal(value)) return;
  try {
    (await cookies()).set(BUYER_COOKIE, buyerCookieValue(userId, storeId, sessionId), buyerCookieOptions());
  } catch {
    // Cookies cannot be written here. The next request renews it.
  }
}

/** The sign-in cookie, or on a stall's own domain the cookie that works for that stall only. */
export async function getStallSignIn(
  admin: SupabaseClient,
  request: NextRequest,
  storeId: string | null
): Promise<SignIn<Buyer>> {
  const cookie = request.cookies.get(BUYER_COOKIE)?.value;
  const fromStall = storeId ? readBuyerCookie(cookie, storeId) : null;
  if (cookie && fromStall) {
    const { userId, sessionId } = fromStall;
    // Signing out, a password change, the lock and account deletion all end the session.
    const alive = await admin.rpc("stall_session_alive", { p_user: userId, p_session: sessionId });
    if (alive.error) throw alive.error;
    if (alive.data) {
      const { data, error } = await admin.from("stall_buyer_accounts").select("proven_email").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (data) {
        await renewBuyerCookie(cookie, userId, fromStall.storeId, sessionId);
        return { buyer: { userId, email: data.proven_email, name: await profileName(admin, userId) }, confirm: null };
      }
    }
  }
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return SIGNED_OUT;
  return sessionSignIn(admin);
}

export async function getStallBuyer(admin: SupabaseClient, request: NextRequest, storeId: string | null) {
  return (await getStallSignIn(admin, request, storeId)).buyer;
}

export async function ownsAnyStore(admin: SupabaseClient, userId: string) {
  const { count, error } = await admin.from("stores").select("id", { count: "exact", head: true }).eq("owner_id", userId);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function ownsStall(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("stores").select("*").eq("owner_id", userId).neq("public_status", "trashed");
  return (data ?? []).some((store) => isStallStore(store));
}

/** For /buying pages: the buyer, or off to sign in. Also picks up guest orders placed since last time. */
export async function requireBuyer(next: string) {
  const admin = createAdminClient();
  const buyer = await sessionBuyer(admin);
  if (!buyer) redirect(`/buying/sign-in?next=${encodeURIComponent(next)}`);
  await linkBuyerHistory(admin, buyer.userId, buyer.email);
  return { admin, buyer };
}
