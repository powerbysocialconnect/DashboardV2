import Link from "next/link";
import { notFound } from "next/navigation";
import { formatOrderDate } from "@/components/stalls/buyer/orderActions";
import { shortOrderId } from "@/components/stalls/buyer/orderStatus";
import { isUuid } from "@/lib/products/handle";
import { requireBuyer } from "@/lib/stalls/buyer";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { PrintReceiptButton } from "./PrintReceiptButton";

export const dynamic = "force-dynamic";

type Address = Partial<
  Record<"name" | "line1" | "line2" | "city" | "state" | "postal_code" | "country", string | null>
>;

type ReceiptItem = {
  name?: string;
  quantity?: number;
  price?: number;
  variant_label?: string;
  meta?: string;
  digital?: boolean;
};

function addressLines(address: Address | null) {
  if (!address?.line1) return [];
  let country = address.country || "";
  try {
    country = new Intl.DisplayNames(["en-GB"], { type: "region" }).of(country) || country;
  } catch {
    // Keep saved value if not an ISO region code.
  }
  return [
    address.name,
    address.line1,
    address.line2,
    address.city,
    address.state,
    address.postal_code,
    country,
  ].filter((line): line is string => Boolean(line));
}

export default async function BuyingOrderReceiptPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  if (!isUuid(orderId)) notFound();

  const { admin, buyer } = await requireBuyer(`/buying/orders/${orderId}/receipt`);
  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, store_id, is_stall_order, created_at, currency, subtotal, shipping_cost, tax_minor, discount_amount, discount_minor, buyer_protection_fee_minor, total, refunded_amount, payment_status, products, address"
    )
    .eq("id", orderId)
    .eq("buyer_user_id", buyer.userId)
    .maybeSingle();
  if (error) throw error;
  if (!order) notFound();

  const { data: store } = await admin
    .from("stores")
    .select("name, subdomain")
    .eq("id", order.store_id)
    .maybeSingle();

  const currency = String(order.currency || "GBP").toUpperCase() as StallCurrency;
  const minor = (amount: number | string | null | undefined) => Math.round(Number(amount ?? 0) * 100);
  const fmtMinor = (value: number) => formatStallMoney(value, currency);
  const items = (order.products ?? []) as ReceiptItem[];
  const digitalOnly = items.length > 0 && items.every((it) => it.digital);
  const address = addressLines(order.address as Address | null);
  const orderNumber = shortOrderId(order.id);
  const discountMinor =
    Number(order.discount_minor ?? 0) > 0
      ? Math.round(Number(order.discount_minor))
      : minor(order.discount_amount);
  const bpMinor = Math.round(Number(order.buyer_protection_fee_minor ?? 0));
  const taxMinor = Math.round(Number(order.tax_minor ?? 0));
  const shippingMinor = minor(order.shipping_cost);
  const subtotalMinor =
    order.subtotal != null
      ? minor(order.subtotal)
      : items.reduce((sum, it) => sum + minor(it.price) * (Number(it.quantity) || 1), 0);
  const totalMinor = minor(order.total);
  const refundedMinor = minor(order.refunded_amount);
  const sellerKind = order.is_stall_order ? "stall" : "store";
  const sellerName = store?.name || (order.is_stall_order ? "Stall" : "Store");

  return (
    <article className="pc-buy-receipt">
      <div className="pc-buy-receipt-bar">
        <nav className="pc-buy-crumb" aria-label="Breadcrumb">
          <Link href="/buying/account">Account</Link>
          <span aria-hidden="true">/</span>
          <Link href="/buying">Orders</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/buying/orders/${order.id}`}>Order {orderNumber}</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Receipt</span>
        </nav>
        <PrintReceiptButton />
      </div>

      <section className="pc-buy-receipt-sheet">
        <header className="pc-buy-receipt-head">
          <div className="pc-buy-receipt-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/buying/pixeo-mark.png" alt="" width={28} height={28} />
            <div>
              <strong>PixeoCommerce.</strong>
              <span>Order receipt</span>
            </div>
          </div>
          <div className="pc-buy-receipt-id">
            <span className="pc-buy-receipt-label">Order #</span>
            <strong>{orderNumber}</strong>
            <span>{formatOrderDate(order.created_at)}</span>
          </div>
        </header>

        <div className="pc-buy-receipt-parties">
          <div>
            <h2>Sold by</h2>
            <p className="pc-buy-receipt-strong">{sellerName}</p>
            <p className="pc-buy-receipt-muted">PixeoCommerce {sellerKind}</p>
          </div>
          <div>
            <h2>Buyer</h2>
            <p className="pc-buy-receipt-strong">{buyer.name || buyer.email}</p>
            {buyer.name ? <p className="pc-buy-receipt-muted">{buyer.email}</p> : null}
          </div>
          {!digitalOnly && address.length > 0 ? (
            <div>
              <h2>Delivery address</h2>
              <address>
                {address.map((line, i) => (
                  <span key={i}>{line}</span>
                ))}
              </address>
            </div>
          ) : null}
        </div>

        <div className="pc-buy-receipt-items">
          <h2>Items</h2>
          <table>
            <thead>
              <tr>
                <th>Item</th>
                <th>Qty</th>
                <th className="is-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => {
                const qty = Number(it.quantity) || 1;
                const lineMinor = minor(it.price) * qty;
                const detail = it.variant_label || it.meta || (it.digital ? "Digital download" : "");
                return (
                  <tr key={i}>
                    <td>
                      <strong>{it.name || "Item"}</strong>
                      {detail ? <span className="pc-buy-receipt-muted">{detail}</span> : null}
                    </td>
                    <td className="pc-buy-num">{qty}</td>
                    <td className="is-right pc-buy-num">{fmtMinor(lineMinor)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pc-buy-receipt-totals">
          <dl className="pc-buy-price">
            <div>
              <dt>Items</dt>
              <dd className="pc-buy-num">{fmtMinor(subtotalMinor)}</dd>
            </div>
            {discountMinor > 0 ? (
              <div>
                <dt>Discount</dt>
                <dd className="pc-buy-num">-{fmtMinor(discountMinor)}</dd>
              </div>
            ) : null}
            {!digitalOnly || shippingMinor > 0 ? (
              <div>
                <dt>Postage</dt>
                <dd className="pc-buy-num">{fmtMinor(shippingMinor)}</dd>
              </div>
            ) : null}
            {bpMinor > 0 ? (
              <div>
                <dt>Buyer Protection</dt>
                <dd className="pc-buy-num">{fmtMinor(bpMinor)}</dd>
              </div>
            ) : null}
            {taxMinor > 0 ? (
              <div>
                <dt>Tax</dt>
                <dd className="pc-buy-num">{fmtMinor(taxMinor)}</dd>
              </div>
            ) : null}
            <div className="is-total">
              <dt>Total</dt>
              <dd className="pc-buy-num">{fmtMinor(totalMinor)}</dd>
            </div>
            {refundedMinor > 0 ? (
              <div className="is-refund">
                <dt>Refunded</dt>
                <dd className="pc-buy-num">-{fmtMinor(refundedMinor)}</dd>
              </div>
            ) : null}
          </dl>
        </div>

        <footer className="pc-buy-receipt-foot">
          <p>
            Payment status: {order.payment_status === "refunded" ? "Refunded" : "Paid"}. This receipt summarises your
            PixeoCommerce order for your records and is not a VAT invoice.
          </p>
        </footer>
      </section>
    </article>
  );
}
