import Link from "next/link";
import { notFound } from "next/navigation";
import { BuyerIssues } from "@/components/issues/BuyerIssues";
import { ItemPhoto } from "@/components/stalls/buyer/BuyIcon";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import BuyerStallOrderClient from "@/app/stall-order/[orderId]/BuyerStallOrderClient";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";
import { isUuid } from "@/lib/products/handle";
import { requireBuyer } from "@/lib/stalls/buyer";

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
  const { admin, buyer } = await requireBuyer(`/buying/orders/${orderId}`);
  const { data } = await admin
    .from("orders")
    .select("id, store_id, address, is_stall_order, products, currency, total, subtotal, shipping_cost, discount_amount, refunded_amount, payment_status, fulfillment_status, created_at, tracking_number, shipping_carrier")
    .eq("id", orderId)
    .eq("buyer_user_id", buyer.userId)
    .maybeSingle();
  if (!data) notFound();
  if (!data.is_stall_order) {
    const { data: store } = await admin.from("stores").select("name").eq("id", data.store_id).maybeSingle();
    return <StoreOrder order={data} storeName={store?.name ?? "the store"} />;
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
      <Link href="/buying" className="pc-buy-back">
        <BuyIcon name="left" size={16} />
        Orders
      </Link>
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
  products: Array<{ name?: string; quantity?: number; price?: number; image?: string | null; image_url?: string | null }> | null;
  currency: string | null;
  total: number | string | null;
  subtotal: number | string | null;
  shipping_cost: number | string | null;
  discount_amount: number | string | null;
  refunded_amount: number | string | null;
  payment_status: string | null;
  fulfillment_status: string | null;
  created_at: string;
  tracking_number: string | null;
  shipping_carrier: string | null;
};

/** An order from a Store, in the buyer account: what was bought, its state, and the problem form. */
function StoreOrder({ order, storeName }: { order: StoreOrderRow; storeName: string }) {
  const cur = String(order.currency || "GBP").toUpperCase() as StallCurrency;
  const money = (v: number | string | null) => formatStallMoney(Math.round(Number(v || 0) * 100), cur);
  const state =
    order.payment_status === "refunded"
      ? "Refunded"
      : order.fulfillment_status === "delivered"
        ? "Delivered"
        : order.fulfillment_status === "shipped"
          ? "Posted"
          : "Paid";
  return (
    <>
      <Link href="/buying" className="pc-buy-back">
        <BuyIcon name="left" size={16} />
        Orders
      </Link>
      <h1>Order {order.id.slice(0, 8).toUpperCase()}</h1>
      <div className="pc-buy-order">
        <div>
          <section className="pc-buy-card pc-buy-order-items">
            {(order.products ?? []).map((it, i) => (
              <div key={i}>
                <ItemPhoto src={it.image_url ?? it.image} size={84} />
                <div>
                  <h2>{it.name || "Item"}</h2>
                  <p>{[storeName, Number(it.quantity) > 1 ? `Quantity ${it.quantity}` : ""].filter(Boolean).join(" · ")}</p>
                  <span className="pc-buy-status">{state}</span>
                </div>
              </div>
            ))}
          </section>
          {order.tracking_number ? (
            <section className="pc-buy-card">
              <h2>Delivery</h2>
              <p className="pc-buy-text">
                {order.shipping_carrier || "Tracked delivery"}, tracking number {order.tracking_number}
              </p>
            </section>
          ) : null}
          <BuyerIssues orderId={order.id} kind="store" />
        </div>
        <div>
          <section className="pc-buy-card">
            <h2>Price breakdown</h2>
            <dl className="pc-buy-price">
              {order.subtotal != null ? (
                <div>
                  <dt>Items</dt>
                  <dd>{money(order.subtotal)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Postage</dt>
                <dd>{money(order.shipping_cost)}</dd>
              </div>
              {Number(order.discount_amount) > 0 ? (
                <div>
                  <dt>Discount</dt>
                  <dd>-{money(order.discount_amount)}</dd>
                </div>
              ) : null}
              <div>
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
        </div>
      </div>
    </>
  );
}
