/** The daily refund request jobs. They run inside the existing payout job, so there is no extra cron. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { stripe } from "@/lib/stripe";
import { drainQueue } from "@/lib/stalls/cronRuns";
import { EVIDENCE_BUCKET, issueRpc, loadPolicy } from "./data";
import { sendIssueEmail } from "./emails";
import { executeIssueRefund } from "./refund";

const PAGE_SIZE = 50;
const DAY = 86_400_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

interface Row {
  id: string;
  order_id: string;
}
interface Photo {
  id: string;
  path: string;
}

/** Before payouts: a "no" the buyer did not take further becomes final, which lets the payout go. */
export function closeExpiredRejections(admin: SupabaseClient, deadlineMs: number) {
  return drainRequests(
    admin,
    deadlineMs,
    (q) => q.eq("status", "rejected").eq("final", false).lte("escalate_until", ago(0)),
    (row) => systemMove(admin, row.id, "expire")
  );
}

/** After payouts: hand late stall requests to PixeoCommerce, finish refunds that were cut off, delete old photos. */
export async function runIssueJobs(admin: SupabaseClient, deadlineMs: number) {
  const escalated = await drainRequests(
    admin,
    deadlineMs,
    (q) => q.in("status", ["requested", "under_review"]).is("escalated_at", null).eq("is_stall", true).lte("respond_by", ago(0)),
    async (row) => {
      const moved = await systemMove(admin, row.id, "escalate");
      if (moved) await sendIssueEmail(admin, row.id, "escalated");
      return moved;
    }
  );
  const refunds = await drainRequests(
    admin,
    deadlineMs,
    (q) => q.eq("status", "approved").lte("updated_at", ago(10 * 60_000)),
    async (row) => (await executeIssueRefund(admin, row.id)).state !== "processing"
  );
  const { evidence_retention_days: days } = await loadPolicy(admin);
  // Only requests nobody can reopen. Open, waiting and escalated ones are never final.
  const purged = await drainRequests(
    admin,
    deadlineMs,
    (q) =>
      q
        .eq("final", true)
        .in("status", ["rejected", "refunded", "cancelled"])
        .is("evidence_purged_at", null)
        .lte("resolved_at", ago(days * DAY)),
    (row) => purgeEvidence(admin, row)
  );
  // Uploads that never finished, and photos whose order or shop was deleted.
  const leftovers = await drainQueue<Photo>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data, error } = await admin
        .from("order_issue_photos")
        .select("id, path")
        .or("request_id.is.null,uploaded_at.is.null")
        .lte("created_at", ago(DAY))
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      if (error) throw error;
      return (data ?? []) as Photo[];
    },
    handle: (photo) => safely(photo.id, () => removePhotos(admin, [photo]).then(() => true)),
  });
  return { escalated, refunds, purged, leftovers };
}

async function systemMove(admin: SupabaseClient, id: string, action: "expire" | "escalate") {
  const res = await issueRpc(admin, "order_issue_transition", {
    p_request: id,
    p_action: action,
    p_role: "system",
    p_actor: null,
  });
  return res.ok;
}

function drainRequests(
  admin: SupabaseClient,
  deadlineMs: number,
   
  filter: (query: any) => any,
  handle: (row: Row) => Promise<boolean>
) {
  return drainQueue<Row>({
    pageSize: PAGE_SIZE,
    deadlineMs,
    fetchPage: async (offset, size) => {
      const { data, error } = await filter(admin.from("order_issue_requests").select("id, order_id"))
        .order("id", { ascending: true })
        .range(offset, offset + size - 1);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
    handle: (row) => safely(row.id, () => handle(row)),
  });
}

/** One bad row must not stop the rest. */
async function safely(id: string, work: () => Promise<boolean>): Promise<boolean> {
  try {
    return await work();
  } catch (err) {
    console.error("[issue-jobs]", id, err instanceof Error ? err.message : err);
    return false;
  }
}

async function purgeEvidence(admin: SupabaseClient, row: Row): Promise<boolean> {
  const { data: photos, error } = await admin.from("order_issue_photos").select("id, path").eq("request_id", row.id);
  if (error) throw error;
  if (photos?.length) {
    // The bank is still looking at this payment, so the photos may be needed.
    if (await hasOpenDispute(admin, row.order_id)) return false;
    await removePhotos(admin, photos as Photo[]);
    const logged = await admin.from("order_issue_events").insert({
      request_id: row.id,
      actor_role: "system",
      kind: "photos_deleted",
      note: `${photos.length} ${photos.length === 1 ? "photo" : "photos"} deleted`,
    });
    if (logged.error) throw logged.error;
  }
  const marked = await admin.from("order_issue_requests").update({ evidence_purged_at: ago(0) }).eq("id", row.id);
  if (marked.error) throw marked.error;
  return true;
}

/**
 * Asked of Stripe itself, because our own records miss some: Store orders do not record disputes, and an order that
 * was already refunded keeps that status. When Stripe cannot be reached this throws, and the photos stay for now.
 */
async function hasOpenDispute(admin: SupabaseClient, orderId: string): Promise<boolean> {
  const { data: order, error } = await admin
    .from("orders")
    .select("store_id, is_stall_order, stripe_payment_intent_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw error;
  if (!order?.stripe_payment_intent_id) return false;
  let on: { stripeAccount: string } | undefined;
  if (!order.is_stall_order) {
    const store = await admin.from("stores").select("stripe_account_id").eq("id", order.store_id).maybeSingle();
    if (store.error) throw store.error;
    if (!store.data?.stripe_account_id) throw new Error("Cannot check for a bank dispute: the store is not connected to Stripe");
    on = { stripeAccount: store.data.stripe_account_id };
  }
  const disputes = await stripe.disputes.list({ payment_intent: order.stripe_payment_intent_id, limit: 100 }, on);
  return disputes.data.some((d) => !["won", "lost", "warning_closed"].includes(d.status));
}

/** The file first, then its row, so a failure leaves something to retry from. */
async function removePhotos(admin: SupabaseClient, photos: Photo[]) {
  const removed = await admin.storage.from(EVIDENCE_BUCKET).remove(photos.map((p) => p.path));
  if (removed.error) throw removed.error;
  const { error } = await admin.from("order_issue_photos").delete().in("id", photos.map((p) => p.id));
  if (error) throw error;
}
