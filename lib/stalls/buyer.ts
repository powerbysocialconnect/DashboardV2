/** Who the signed-in buyer is. Server only: every read and write of buyer data starts here. */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { BUYER_COOKIE, provesEmail, readBuyerCookie, sessionClaims } from "./buyerTokens";
import { lockIfUnproven } from "./lockUnproven";
import { isStallStore } from "./plans";

export interface Buyer {
  userId: string;
  email: string;
  name: string;
}

/** Records that this account owns this email, then brings in its past guest orders and chats. */
export async function proveBuyer(admin: SupabaseClient, user: Pick<User, "id" | "email" | "created_at">) {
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
    const fresh = Date.now() - Date.parse(user.created_at) < 60 * 60_000 && !(await ownsAnyStore(admin, user.id));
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
 * The buyer from the pixeocommerce.com sign-in, only if this session was made with an emailed code or
 * Google and the account's email is proven. A password session never counts, whatever the account.
 */
export async function sessionBuyer(
  admin: SupabaseClient = createAdminClient()
): Promise<(Buyer & { sessionId: string }) | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;
  // Supabase checks this exact token, so its claims can be trusted.
  const {
    data: { user },
  } = await supabase.auth.getUser(session.access_token);
  if (!user?.email) return null;
  const { sessionId, methods } = sessionClaims(session.access_token);
  if (!sessionId || !provesEmail(methods)) return null;
  // Without an emailed code, only Google's own word for this address counts, on every request.
  if (!methods.includes("otp") && !googleProves(user)) return null;
  const email = user.email.toLowerCase();
  const { data } = await admin.from("stall_buyer_accounts").select("proven_email").eq("user_id", user.id).maybeSingle();
  if (data?.proven_email !== email) {
    if (!googleProves(user)) return null;
    await lockIfUnproven(admin, user.id, sessionId);
    await proveBuyer(admin, user);
  }
  return { userId: user.id, email, name: await profileName(admin, user.id), sessionId };
}

/** The sign-in cookie, or on a stall's own domain the cookie that works for that stall only. */
export async function getStallBuyer(
  admin: SupabaseClient,
  request: NextRequest,
  storeId: string | null
): Promise<Buyer | null> {
  const fromStall = storeId ? readBuyerCookie(request.cookies.get(BUYER_COOKIE)?.value, storeId) : null;
  if (fromStall) {
    const { userId, sessionId } = fromStall;
    // Signing out, a password change, the lock and account deletion all end the session.
    const alive = await admin.rpc("stall_session_alive", { p_user: userId, p_session: sessionId });
    if (alive.error) throw alive.error;
    if (alive.data) {
      const { data } = await admin.from("stall_buyer_accounts").select("proven_email").eq("user_id", userId).maybeSingle();
      if (data) return { userId, email: data.proven_email, name: await profileName(admin, userId) };
    }
  }
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return null;
  return sessionBuyer(admin);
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
