/** Emails about refund requests. They never include the other side's address, photos or internal notes. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getPrimaryStoreOrigin } from "@/lib/stores/origin";
import { formatMoney, renderStallEmail, shortOrderNumber } from "@/lib/email/render";
import { sendResendEmail } from "@/lib/email/resend";
import { loadActiveCoOwnerEmails } from "@/lib/stalls/members";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { appUrl } from "@/lib/stalls/notifyStall";
import { loadIssue, type IssueRow } from "./data";
import { ISSUE_REASONS } from "./rules";

const TO = {
  opened: "seller",
  buyer_replied: "seller",
  platform_replied: "seller",
  settled: "seller",
  received: "buyer",
  withdrawn: "buyer",
  seller_replied: "buyer",
  rejected: "buyer",
  refunded: "buyer",
  escalated: "platform",
  stuck: "platform",
} as const;
type IssueEmail = keyof typeof TO;

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** Never throws: the change is saved already and must not fail because of an email. */
export async function sendIssueEmail(
  admin: SupabaseClient,
  requestId: string,
  kind: IssueEmail,
  opts: { note?: string; key?: string } = {}
): Promise<void> {
  try {
    const request = await loadIssue(admin, requestId);
    if (!request) return;
    const { data: store } = await admin.from("stores").select("id, name, owner_id, subdomain, custom_storefront_url").eq("id", request.store_id).maybeSingle();
    if (!store) return;
    const audience = TO[kind];
    const recipients = await recipientsFor(admin, request, store.owner_id, audience);
    if (recipients.length === 0) {
      console.error("[issue-email] nobody to send to", kind, requestId);
      return;
    }

    const toBuyer = audience === "buyer";
    const shop = String(store.name || "PixeoCommerce");
    const order = shortOrderNumber(request.order_id);
    const url =
      audience === "buyer"
        ? request.is_stall
          ? `${appUrl()}/buying/orders/${request.order_id}`
          : await storeOrderUrl(admin, store, request.order_id)
        : audience === "platform"
          ? `${appUrl()}/admin/stalls/money`
          : request.is_stall
            ? `${appUrl()}/dashboard/stall/orders`
            : `${appUrl()}/dashboard/orders/${request.order_id}`;
    const words = wording(kind, request, shop, order);
    const amount = kind === "refunded" ? request.refund_minor ?? 0 : request.requested_minor;
    const rendered = renderStallEmail({
      brand: { name: toBuyer ? shop : "PixeoCommerce", isStall: request.is_stall },
      subject: words.subject,
      preheader: words.intro,
      headline: words.headline,
      intro: words.intro,
      cta: { label: "View the request", url },
      quote: opts.note ? { label: "Message", text: opts.note } : null,
      facts: [
        ["Order", order],
        ["Reason", ISSUE_REASONS[request.reason]],
        [kind === "refunded" ? "Refund" : "Amount asked for", formatMoney(amount / 100, request.currency)],
      ],
      note: words.note,
      unsubscribeUrl: toBuyer && request.is_stall ? `${appUrl()}/buying` : url,
      unsubscribeLabel: !toBuyer ? "Open PixeoCommerce" : request.is_stall ? "See all your orders" : "See your order",
    });
    const address = process.env.RESEND_ORDERS_FROM_EMAIL || "orders@pixeocommerce.com";
    const from = (toBuyer ? shop : "PixeoCommerce").replace(/["<>\r\n\\]/g, "").trim() || "PixeoCommerce";
    await Promise.all(
      recipients.map((to, i) =>
        sendResendEmail({
          to,
          from: `"${from}" <${address}>`,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          idempotencyKey: `issue-${kind}-${request.id}-${opts.key ?? request.refund_attempt}-${i}`,
        })
      )
    );
  } catch (err) {
    console.error("[issue-email] failed", kind, requestId, err instanceof Error ? err.message : "unknown");
  }
}

/** The order's own page at the shop, the same link as in the order email. */
async function storeOrderUrl(
  admin: SupabaseClient,
  store: { id: string; subdomain: string; custom_storefront_url: string | null },
  orderId: string
) {
  const { data, error } = await admin.from("orders").select("status_token").eq("id", orderId).single();
  if (error) throw error;
  const shop = store.custom_storefront_url || (await getPrimaryStoreOrigin(admin, store));
  return `${shop.replace(/\/$/, "")}/orders/${data.status_token}`;
}

/** Their proven address, or the one given at checkout when they have no account. */
async function buyerEmail(admin: SupabaseClient, request: IssueRow): Promise<string | null> {
  if (request.buyer_user_id) {
    const { data } = await admin
      .from("stall_buyer_accounts")
      .select("proven_email")
      .eq("user_id", request.buyer_user_id)
      .maybeSingle();
    if (data?.proven_email) return data.proven_email;
  }
  const { data: order } = await admin.from("orders").select("address, customer_id").eq("id", request.order_id).maybeSingle();
  const typed = request.is_stall ? (order?.address as { email?: unknown } | null)?.email : null;
  if (typeof typed === "string" && typed.includes("@")) return typed.trim();
  if (!order?.customer_id) return null;
  const { data: customer } = await admin.from("customers").select("email").eq("id", order.customer_id).maybeSingle();
  return customer?.email ?? null;
}

async function recipientsFor(
  admin: SupabaseClient,
  request: IssueRow,
  ownerId: string | null,
  audience: (typeof TO)[IssueEmail]
): Promise<string[]> {
  if (audience === "platform") {
    const platform = process.env.ADMIN_NOTIFICATION_EMAIL?.trim();
    return platform ? [platform] : [];
  }
  if (audience === "buyer") {
    const email = await buyerEmail(admin, request);
    return email ? [email] : [];
  }
  const owner = ownerId ? (await admin.auth.admin.getUserById(ownerId)).data.user?.email?.toLowerCase() : null;
  const others = request.is_stall ? await loadActiveCoOwnerEmails(admin, request.store_id) : [];
  return [...new Set([...(owner ? [owner] : []), ...others])];
}

function wording(
  kind: IssueEmail,
  r: IssueRow,
  shop: string,
  order: string
): { subject: string; headline: string; intro: string; note: string | null } {
  switch (kind) {
    case "opened":
      return {
        subject: `Refund request for order ${order}`,
        headline: "A buyer asked for a refund",
        intro: r.is_stall
          ? `Please answer by ${day(r.respond_by)}. After that, PixeoCommerce decides.${isNoHoldStall(r.store_id) ? "" : " If the payout has not gone out yet, it waits until this is settled."}`
          : `Please answer by ${day(r.respond_by)}. The decision is yours. If you do not answer, the buyer can ask PixeoCommerce to take a look.`,
        note: null,
      };
    case "buyer_replied":
      return {
        subject: `New message about order ${order}`,
        headline: "The buyer replied",
        intro: "There is a new message on a refund request.",
        note: null,
      };
    case "platform_replied":
      return {
        subject: `PixeoCommerce wrote about order ${order}`,
        headline: "A message from PixeoCommerce",
        intro: r.is_stall
          ? "There is a new message on a refund request."
          : "There is a new message on a refund request. The decision is still yours.",
        note: null,
      };
    case "settled":
      return {
        subject: `Refund request settled for order ${order}`,
        headline: "PixeoCommerce made a decision",
        intro:
          r.status === "refunded"
            ? `The buyer was refunded ${formatMoney((r.refund_minor ?? 0) / 100, r.currency)}. ${formatMoney((r.seller_deduction_minor ?? 0) / 100, r.currency)} of it comes out of your payout.`
            : "The request was not approved, so this order is not refunded.",
        note: null,
      };
    case "received":
      return {
        subject: `We got your refund request for order ${order}`,
        headline: "Your request was sent",
        intro: r.is_stall
          ? `${shop} has until ${day(r.respond_by)} to answer. If they do not, PixeoCommerce decides.`
          : `${shop} has until ${day(r.respond_by)} to answer. If they do not, you can ask PixeoCommerce to take a look.`,
        note: "If you did not ask for this, open the request and withdraw it.",
      };
    case "withdrawn":
      return {
        subject: `Refund request withdrawn for order ${order}`,
        headline: "Your request was withdrawn",
        intro: "This refund request is closed and nothing was refunded.",
        note: "If you did not do this, open your order and ask again.",
      };
    case "seller_replied":
      return {
        subject: `New message about order ${order}`,
        headline: "You have a reply",
        intro: `There is a new message on your refund request for ${shop}.`,
        note: null,
      };
    case "rejected":
      return {
        subject: `Your refund request for order ${order}`,
        headline: "Your request was not approved",
        intro:
          r.decided_role === "admin"
            ? "PixeoCommerce looked at your request and decided not to refund this order."
            : `${shop} decided not to refund this order.`,
        note:
          r.final || !r.escalate_until
            ? null
            : `If you disagree, you can ask PixeoCommerce to look at it until ${day(r.escalate_until)}.`,
      };
    case "refunded":
      return {
        subject: `Your refund for order ${order}`,
        headline: "Your refund is on its way",
        intro: "The money goes back to the card or account you paid with.",
        note: "Banks usually take 5 to 10 business days to show it.",
      };
    case "escalated":
      return {
        subject: `Refund request to review: ${shop}, order ${order}`,
        headline: "A refund request needs you",
        intro: r.refund_error
          ? `The seller approved it, but the refund could not be sent: ${r.refund_error}`
          : r.is_stall
            ? "The buyer asked for a review, or the seller did not answer in time. The payout is paused if it has not gone out yet."
            : "The buyer asked for your view. The store owner keeps the final decision.",
        note: null,
      };
    case "stuck":
      return {
        subject: `Refund stuck: ${shop}, order ${order}`,
        headline: "A refund needs a person",
        intro: `The seller's part is back with PixeoCommerce, but the refund to the buyer was not accepted: ${r.refund_error ?? "no reason given"}`,
        note: "It is tried again every day.",
      };
  }
}
