import Link from "next/link";
import { requireBuyer } from "@/lib/stalls/buyer";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { stallNames } from "../stallNames";

export const dynamic = "force-dynamic";

type Order = {
  id: string;
  store_id: string;
  created_at: string;
  total: number;
  currency: string;
  products: Array<{ name?: string }> | null;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
};

function status(order: Order) {
  if (order.payment_status === "refunded") return "Refunded";
  if (order.payout_status === "frozen" || order.payout_status === "disputed") return "Under review";
  if (order.payout_status === "released") return "Completed";
  if (order.fulfillment_status === "delivered") return "Delivered";
  if (order.fulfillment_status === "shipped") return "Shipped";
  return "Preparing to ship";
}

export default async function BuyingOrdersPage() {
  const { admin, buyer } = await requireBuyer("/buying");
  const { data, error } = await admin
    .from("orders")
    .select("id, store_id, created_at, total, currency, products, payment_status, fulfillment_status, payout_status")
    .eq("buyer_user_id", buyer.userId)
    .eq("is_stall_order", true)
    .not("payment_status", "in", "(pending,failed)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const orders = (data ?? []) as Order[];
  const stalls = await stallNames(admin, orders.map((o) => o.store_id));

  return (
    <>
      <h1 style={{ margin: 0 }}>Orders</h1>
      {orders.length === 0 ? (
        <section className="pc-sd-card">
          <p style={{ margin: 0 }}>
            No orders yet. Orders paid with {buyer.email} show here, from any stall.
          </p>
        </section>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {orders.map((order) => (
            <li key={order.id} className="pc-sd-card">
              <Link href={`/buying/orders/${order.id}`} style={{ display: "grid", gap: 4, color: "inherit" }}>
                <strong>{stalls.get(order.store_id)?.name || "Stall"}</strong>
                <span>
                  {(order.products ?? []).map((p) => p.name).filter(Boolean).join(", ")}
                </span>
                <span className="pc-sd-hint">
                  {new Date(order.created_at).toLocaleDateString("en-GB")} ·{" "}
                  {formatStallMoney(Math.round(Number(order.total) * 100), String(order.currency).toUpperCase() as StallCurrency)} ·{" "}
                  {status(order)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
