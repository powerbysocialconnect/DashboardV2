import { after, NextRequest } from "next/server";
import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { chatFailure, ipLimited, readBody, refuse, reply } from "@/lib/stalls/chatHttp";
import { ownsAnyStore, sessionBuyer } from "@/lib/stalls/buyer";
import { BUYER_COOKIE, sameOrigin } from "@/lib/stalls/buyerTokens";
import { closedPhotoRequests, purgePhotosNow } from "@/lib/issues/maintenance";

/**
 * Deletes a buyer's sign-in, profile and chats. Order records stay, no longer tied to an account.
 * Chats with an open report are kept for moderation with the buyer's name and email removed. Refund requests stay with
 * the order: photos of finished ones go now, the rest when the request is finished and its time has passed.
 */
export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return refuse("Please try again.", 403);
    const admin = createAdminClient();
    const buyer = await sessionBuyer(admin);
    if (!buyer) return refuse("Sign in again.", 401);
    if (await ipLimited(admin, request, "buyer-delete", 3)) return refuse("Please wait a minute and try again.", 429);
    if ((await readBody(request)).confirm !== "DELETE") return refuse("Type DELETE to confirm.");
    const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", buyer.userId).maybeSingle();
    if (profile?.is_admin || (await ownsAnyStore(admin, buyer.userId))) {
      return refuse("This account also runs a store or stall. Contact support to delete it.", 409);
    }

    const threads = await admin.from("stall_threads").select("id").eq("buyer_user_id", buyer.userId);
    if (threads.error) throw threads.error;
    const ids = ((threads.data ?? []) as Array<{ id: string }>).map((t) => t.id);
    const reports = ids.length
      ? await admin.from("stall_reports").select("thread_id").in("thread_id", ids)
      : { data: [], error: null };
    if (reports.error) throw reports.error;
    const reported = new Set(((reports.data ?? []) as Array<{ thread_id: string }>).map((r) => r.thread_id));

    // Read first: afterwards the requests no longer say whose they were.
    const finished = await closedPhotoRequests(admin, buyer.userId);

    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut({ scope: "local" });
    const { error } = await admin.auth.admin.deleteUser(buyer.userId);
    if (error) throw error;
    after(() => purgePhotosNow(admin, finished));

    for (const id of ids) {
      const done = reported.has(id)
        ? await admin
            .from("stall_threads")
            .update({ buyer_name: "Deleted account", buyer_email: `deleted-${id}@deleted.invalid`, token_version: 1000 })
            .eq("id", id)
        : await admin.from("stall_threads").delete().eq("id", id);
      if (done.error) console.error("[stall-buyer] chat cleanup failed", done.error.code);
    }
    const res = reply({ ok: true });
    res.cookies.set(BUYER_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch (err) {
    return chatFailure(err);
  }
}
