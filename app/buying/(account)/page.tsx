import { requireBuyer } from "@/lib/stalls/buyer";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { BuyIcon } from "@/components/stalls/buyer/BuyIcon";
import { OrdersList, type OrderRowView } from "@/components/stalls/buyer/OrdersList";
import { orderStatus } from "@/components/stalls/buyer/orderStatus";
import { stallNames } from "../stallNames";

export const dynamic = "force-dynamic";

type Order = {
  id: string;
  store_id: string;
  created_at: string;
  total: number;
  currency: string;
  products: Array<{ name?: string; variant_label?: string; image_url?: string | null; digital?: boolean }> | null;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
  problem_reported_at: string | null;
  withdrawal_status: string | null;
};

export default async function BuyingOrdersPage() {
  const { admin, buyer } = await requireBuyer("/buying");
  const { data, error } = await admin
    .from("orders")
    .select(
      "id, store_id, created_at, total, currency, products, payment_status, fulfillment_status, payout_status, problem_reported_at, withdrawal_status"
    )
    .eq("buyer_user_id", buyer.userId)
    .not("payment_status", "in", "(pending,failed)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const orders = (data ?? []) as Order[];
  const stalls = await stallNames(admin, orders.map((o) => o.store_id));

  const rows = orders.map((order): OrderRowView => {
    const products = order.products ?? [];
    const status = orderStatus({
      paymentStatus: order.payment_status,
      payoutStatus: order.payout_status,
      fulfillmentStatus: order.fulfillment_status,
      withdrawalStatus: order.withdrawal_status,
    });
    const digital = products.length > 0 && products.every((p) => p.digital);
    return {
      id: order.id,
      title: products.map((p) => (p.name && p.variant_label ? `${p.name} (${p.variant_label})` : p.name)).filter(Boolean).join(", ") || "Order",
      stall: stalls.get(order.store_id)?.name || "Seller",
      date: new Date(order.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      total: formatStallMoney(
        Math.round(Number(order.total) * 100),
        String(order.currency).toUpperCase() as StallCurrency
      ),
      image: products.find((p) => p.image_url)?.image_url ?? null,
      digital,
      status: status.label,
      tone: status.tone,
      group: status.group,
      // Opens the order, where the buyer confirms. The server decides again there.
      canConfirm:
        !digital &&
        status.label === "Delivered" &&
        order.payment_status === "paid" &&
        order.payout_status === "held" &&
        !order.problem_reported_at &&
        !order.withdrawal_status,
    };
  });

  return (
    <>
      <h1>Orders</h1>
      {rows.length === 0 ? (
        <section className="pc-buy-card pc-buy-empty">
          <span className="pc-buy-empty-icon">
            <BuyIcon name="box" size={22} />
          </span>
          <h2>No orders yet</h2>
          <p>When you buy from a stall or store, you’ll find your order here.</p>
        </section>
      ) : (
        <>
          <p className="pc-buy-lede">Track everything you buy from stalls and stores.</p>
          <OrdersList orders={rows} />
        </>
      )}
    </>
  );
}
