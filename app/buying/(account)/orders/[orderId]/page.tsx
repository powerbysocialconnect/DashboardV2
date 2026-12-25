import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { BuyerIssues } from "@/components/issues/BuyerIssues";
import { BuyIcon, ItemPhoto } from "@/components/stalls/buyer/BuyIcon";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import BuyerStallOrderClient from "@/app/stall-order/[orderId]/BuyerStallOrderClient";
import { buildTrackingUrl } from "@/lib/commerce/carriers";
import { isUuid } from "@/lib/products/handle";
import { requireBuyer } from "@/lib/stalls/buyer";
import { PAID_ORDER_STATUS_OR } from "@/lib/stalls/buyerShop";
import { buildStorefrontUrl } from "@/lib/stores/routing";
import { stallNames } from "../../../stallNames";

export const dynamic = "force-dynamic";

type Address = Partial<Record<"name" | "line1" | "line2" | "city" | "state" | "postal_code" | "country", string | null>>;

function addressLines(address: Address | null) {
  if (!address?.line1) return [];
  let country = address.country || "";
  try {
    country = new Intl.DisplayNames(["en-GB"], { type: "region" }).of(country) || country;
  } catch {
    // Not a country code: show it as it was saved.
  }
  return [address.name, address.line1, address.line2, address.city, address.state, address.postal_code, country].filter(
    (line): line is string => Boolean(line)
  );
}

export default async function BuyingOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!isUuid(orderId)) notFound();
  const [reqHeaders, { admin, buyer }] = await Promise.all([
    headers(),
    requireBuyer(`/buying/orders/${orderId}`),
  ]);
  const { data } = await admin
    .from("orders")
    .select("id, store_id, address, is_stall_order, products, currency, total, subtotal, shipping_cost, discount_amount, refunded_amount, payment_status, fulfillment_status, status, created_at, tracking_number, shipping_carrier")
    .eq("id", orderId)
    .eq("buyer_user_id", buyer.userId)
    .not("payment_status", "in", "(pending,failed,unpaid)")
    .or(PAID_ORDER_STATUS_OR)
    .maybeSingle();
  if (!data) notFound();
  if (!data.is_stall_order) {
    const currentHost = reqHeaders.get("x-forwarded-host") || reqHeaders.get("host");
    const store = (await stallNames(admin, [data.store_id])).get(data.store_id) ?? null;
    const storeHref =
      store && store.open !== false
        ? buildStorefrontUrl({ subdomain: store.subdomain, customDomain: store.custom_domain, currentHost })
        : null;
    const contactHref = storeHref && store?.contactPath ? `${storeHref}${store.contactPath}` : null;
    return <StoreOrder order={data} storeName={store?.name ?? "the store"} storeHref={storeHref} contactHref={contactHref} />;
  }
  // The latest chat with this stall, if there is one, is where "Message seller" goes.
  const { data: thread } = await admin
    .from("stall_threads")
    .select("id")
    .eq("buyer_user_id", buyer.userId)
    .eq("store_id", data.store_id)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  // The order actions and downloads check the signed-in buyer on the server, so no token is needed.
  return (
    <>
      <OrderNav orderId={data.id} paymentStatus={data.payment_status} />
      <BuyerStallOrderClient
        embedded
        address={addressLines(data.address as Address | null)}
        messageHref={thread ? `/buying/messages/${thread.id}` : undefined}
      />
    </>
  );
}

type StoreOrderRow = {
  id: string;
  address: unknown;
  products: Array<{ name?: string; quantity?: number; price?: number; unit_price?: number | null; variant_label?: string; image?: string | null; image_url?: string | null }> | null;
  currency: string | null;
  total: number | string | null;
  subtotal: number | string | null;
  shipping_cost: number | string | null;
  discount_amount: number | string | null;
  refunded_amount: number | string | null;
  payment_status: string | null;
  fulfillment_status: string | null;
  status: string | null;
  created_at: string;
  tracking_number: string | null;
  shipping_carrier: string | null;
};

/** An order from a Store, in the buyer account: what was bought, its state, and the problem form. */
function StoreOrder({
  order,
  storeName,
  storeHref,
  contactHref,
}: {
  order: StoreOrderRow;
  storeName: string;
  storeHref: string | null;
  contactHref: string | null;
}) {
  const cur = String(order.currency || "GBP").toUpperCase() as StallCurrency;
  const money = (v: number | string | null) => formatStallMoney(Math.round(Number(v || 0) * 100), cur);
  const state =
    order.payment_status === "refunded"
      ? "Refunded"
      : order.fulfillment_status === "cancelled" || order.status === "cancelled"
        ? "Cancelled"
        : order.fulfillment_status === "delivered"
          ? "Delivered"
          : order.fulfillment_status === "shipped"
            ? "Posted"
            : "Paid";
  const tone = state === "Delivered" ? "is-delivered" : state === "Posted" ? "is-posted" : "";
  const address = addressLines(order.address as Address | null);
  const trackingUrl = buildTrackingUrl(order.shipping_carrier, order.tracking_number);
  return (
    <>
      <OrderNav orderId={order.id} paymentStatus={order.payment_status} />
      <h1>Order {order.id.slice(0, 8).toUpperCase()}</h1>
      <div className="pc-buy-band pc-buy-od-band">
        <strong className={`pc-buy-status ${tone}`}>{state}</strong>
        <span>{new Date(order.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
      </div>
      <div className="pc-buy-od">
        {order.tracking_number ? (
          <div className="pc-buy-od-top">
            <section className="pc-buy-sec">
              <h2>Delivery</h2>
              <p className="pc-buy-text">
                {order.shipping_carrier || "Tracked delivery"} · Tracking number {order.tracking_number}
              </p>
              {trackingUrl ? (
                <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="pc-buy-link">
                  Track package
                </a>
              ) : null}
            </section>
          </div>
        ) : null}
        <section className="pc-buy-sec pc-buy-od-items">
          <h2>Items</h2>
          <ul>
            {(order.products ?? []).map((it, i) => (
              <li key={i}>
                <ItemPhoto src={it.image_url ?? it.image} />
                <div>
                  <h3>{it.name || "Item"}</h3>
                  <p>{[it.variant_label, `Qty ${Number(it.quantity) || 1}`].filter(Boolean).join(" · ")}</p>
                  <p className="pc-buy-od-seller">
                    {storeHref ? (
                      <a href={storeHref} target="_blank" rel="noopener noreferrer" className="pc-buy-link">
                        {storeName}
                      </a>
                    ) : (
                      storeName
                    )}
                    {" · store"}
                  </p>
                </div>
                <strong>
                  {money(it.unit_price != null ? Number(it.price) || 0 : (Number(it.price) || 0) * (Number(it.quantity) || 1))}
                </strong>
              </li>
            ))}
          </ul>
        </section>
        <div className="pc-buy-od-side">
          <section className="pc-buy-sec">
            <h2>Order total</h2>
            <dl className="pc-buy-price">
              {order.subtotal != null ? (
                <div>
                  <dt>Items</dt>
                  <dd>{money(order.subtotal)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Shipping</dt>
                <dd>{money(order.shipping_cost)}</dd>
              </div>
              {Number(order.discount_amount) > 0 ? (
                <div>
                  <dt>Discount</dt>
                  <dd>-{money(order.discount_amount)}</dd>
                </div>
              ) : null}
              <div className="is-total">
                <dt>Total</dt>
                <dd>{money(order.total)}</dd>
              </div>
              {Number(order.refunded_amount) > 0 ? (
                <div>
                  <dt>Refunded</dt>
                  <dd>-{money(order.refunded_amount)}</dd>
                </div>
              ) : null}
            </dl>
          </section>
          {address.length > 0 ? (
            <section className="pc-buy-sec">
              <h2>Delivery address</h2>
              <address>
                {address.map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </address>
            </section>
          ) : null}
          {contactHref ? (
            <section className="pc-buy-sec">
              <h2>Need to reach the store?</h2>
              <a href={contactHref} target="_blank" rel="noopener noreferrer" className="pc-buy-btn is-wide">
                Contact store
              </a>
            </section>
          ) : null}
        </div>
        <div id="issues" className="pc-buy-od-issues">
          <BuyerIssues orderId={order.id} kind="store" />
        </div>
      </div>
    </>
  );
}

function OrderNav({ orderId, paymentStatus }: { orderId: string; paymentStatus: string | null }) {
  const paid = paymentStatus !== "pending" && paymentStatus !== "failed";
  return (
    <div className="pc-buy-od-nav">
      <Link href="/buying" className="pc-buy-back">
        <BuyIcon name="back" size={12} />
        Orders
      </Link>
      {paid ? (
        <Link href={`/buying/orders/${orderId}/receipt`} className="pc-buy-link">
          Receipt
        </Link>
      ) : null}
    </div>
  );
}
