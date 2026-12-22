import { requireBuyer } from "@/lib/stalls/buyer";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { OrdersEmpty } from "@/components/stalls/buyer/OrdersEmpty";
import { OrdersList, type OrderRowView } from "@/components/stalls/buyer/OrdersList";
import { orderStatus } from "@/components/stalls/buyer/orderStatus";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { stallNames } from "../stallNames";

export const dynamic = "force-dynamic";

type Order = {
  id: string;
  store_id: string;
  created_at: string;
  total: number;
  currency: string;
  products: Array<{
    name?: string;
    quantity?: number;
    variant_label?: string;
    meta?: string;
    image_url?: string | null;
    digital?: boolean;
  }> | null;
  is_stall_order: boolean;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
  problem_reported_at: string | null;
  withdrawal_status: string | null;
  buyer_confirmed_at: string | null;
};

export default async function BuyingOrdersPage() {
  const { admin, buyer } = await requireBuyer("/buying");
  const { data, error } = await admin
    .from("orders")
    .select(
      "id, store_id, created_at, total, currency, products, payment_status, fulfillment_status, payout_status, problem_reported_at, withdrawal_status, buyer_confirmed_at, is_stall_order"
    )
    .eq("buyer_user_id", buyer.userId)
    .not("payment_status", "in", "(pending,failed)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const orders = (data ?? []) as Order[];
  if (orders.length === 0) return <OrdersEmpty email={buyer.email} />;
  const stalls = await stallNames(admin, orders.map((o) => o.store_id));

  const rows = orders.map((order): OrderRowView => {
    const products = order.products ?? [];
    const noHold = order.is_stall_order && isNoHoldStall(order.store_id);
    const status = orderStatus({
      paymentStatus: order.payment_status,
      payoutStatus: order.payout_status,
      fulfillmentStatus: order.fulfillment_status,
      withdrawalStatus: order.withdrawal_status,
      noHold,
      buyerConfirmedAt: order.buyer_confirmed_at,
    });
    const digital = products.length > 0 && products.every((p) => p.digital);
    const [first] = products;
    const count = products.reduce((sum, p) => sum + (Number(p.quantity) || 1), 0);
    const choice = first?.variant_label || first?.meta || (first?.digital ? "Digital download" : "");
    return {
      id: order.id,
      title: `${first?.name || "Order"}${products.length > 1 ? ` + ${products.length - 1} more` : ""}`,
      choice: [choice, count > 1 ? `${count} items` : ""].filter(Boolean).join(" · "),
      seller: `${stalls.get(order.store_id)?.name || "Seller"} · ${order.is_stall_order ? "stall" : "store"}`,
      date: new Date(order.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      total: formatStallMoney(
        Math.round(Number(order.total) * 100),
        String(order.currency).toUpperCase() as StallCurrency
      ),
      photos: (products.length ? products : [{} as NonNullable<Order["products"]>[number]])
        .slice(0, 2)
        .map((p) => ({ src: p.image_url ?? null, digital: Boolean(p.digital) })),
      status: status.label,
      tone: status.tone,
      group: status.group,
      // Opens the order, where the buyer confirms. The server decides again there.
      canConfirm:
        !digital &&
        status.label === "Delivered" &&
        order.payment_status === "paid" &&
        (order.payout_status === "held" || (noHold && order.payout_status === "released")) &&
        !order.problem_reported_at &&
        !order.withdrawal_status,
    };
  });

  return (
    <>
      <h1>Orders</h1>
      <OrdersList orders={rows} />
    </>
  );
}
