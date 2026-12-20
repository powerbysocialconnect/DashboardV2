/** Who the signed-in buyer is. Server only: every read and write of buyer data starts here. */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { BUYER_COOKIE, readBuyerCookie } from "./buyerTokens";
import { isStallStore } from "./plans";

export interface Buyer {
  userId: string;
  email: string;
  name: string;
}

/** Records that this account owns this email, then brings in its past guest orders and chats. */
export async function proveBuyer(admin: SupabaseClient, user: Pick<User, "id" | "email" | "created_at">) {
  const email = user.email!.toLowerCase();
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
 * The buyer from the pixeocommerce.com sign-in, only once their email is proven (code or Google).
 * A password sign-in alone is not proof.
 */
export async function sessionBuyer(admin: SupabaseClient = createAdminClient()): Promise<Buyer | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return null;
  const email = user.email.toLowerCase();
  const { data } = await admin.from("stall_buyer_accounts").select("proven_email").eq("user_id", user.id).maybeSingle();
  if (data?.proven_email !== email) {
    if (!googleProves(user)) return null;
    await proveBuyer(admin, user);
  }
  return { userId: user.id, email, name: await profileName(admin, user.id) };
}

/** The sign-in cookie, or on a stall's own domain the cookie that works for that stall only. */
export async function getStallBuyer(
  admin: SupabaseClient,
  request: NextRequest,
  storeId: string | null
): Promise<Buyer | null> {
  const fromStall = storeId ? readBuyerCookie(request.cookies.get(BUYER_COOKIE)?.value, storeId) : null;
  if (fromStall) {
    const { data } = await admin
      .from("stall_buyer_accounts")
      .select("proven_email")
      .eq("user_id", fromStall)
      .maybeSingle();
    if (data) return { userId: fromStall, email: data.proven_email, name: await profileName(admin, fromStall) };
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
