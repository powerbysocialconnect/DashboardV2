import Link from "next/link";
import { ChevronRight, MessageSquare, Package, RotateCcw, UserRound } from "lucide-react";
import { ItemPhoto } from "@/components/stalls/buyer/BuyIcon";
import { formatOrderDate } from "@/components/stalls/buyer/orderActions";
import { orderStatus } from "@/components/stalls/buyer/orderStatus";
import { requireBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

type RecentOrderRow = {
  id: string;
  created_at: string;
  products: Array<{ name?: string; image_url?: string | null; digital?: boolean }> | null;
  payment_status: string;
  fulfillment_status: string | null;
  payout_status: string | null;
  withdrawal_status: string | null;
};

function firstNameOf(name: string | null | undefined, email: string): string {
  const clean = String(name ?? "").trim();
  if (clean) return clean.split(/\s+/)[0]!;
  return email.split("@")[0] || "there";
}

export default async function BuyingAccountHubPage() {
  const { admin, buyer } = await requireBuyer("/buying/account");

  // Batch queries: buyer threads + latest 3 orders in parallel, then unread count.
  const [threadsRes, recentRes] = await Promise.all([
    admin.from("stall_threads").select("id").eq("buyer_user_id", buyer.userId).limit(100),
    admin
      .from("orders")
      .select("id, created_at, products, payment_status, fulfillment_status, payout_status, withdrawal_status")
      .eq("buyer_user_id", buyer.userId)
      .not("payment_status", "in", "(pending,failed)")
      .order("created_at", { ascending: false })
      .limit(3),
  ]);

  const threadIds = ((threadsRes.data ?? []) as Array<{ id: string }>).map((t) => t.id);
  let unreadCount = 0;
  if (threadIds.length > 0) {
    const { count } = await admin
      .from("project_notes")
      .select("id", { count: "exact", head: true })
      .in("stall_thread_id", threadIds)
      .eq("sender_role", "seller")
      .eq("is_read", false);
    unreadCount = count ?? 0;
  }

  const recentOrders = (recentRes.data ?? []) as RecentOrderRow[];
  const firstName = firstNameOf(buyer.name, buyer.email);

  return (
    <div className="pc-buy-hub">
      <header className="pc-buy-hub-head">
        <h1>Your account</h1>
        <p className="pc-buy-hub-greet">Hello, {firstName}</p>
      </header>

      <div className="pc-buy-hub-grid">
        <Link href="/buying" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <Package size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Your orders</h2>
            <p>See purchases, tracking and receipts.</p>
          </div>
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="pc-buy-hub-chev" />
        </Link>

        <Link href="/buying/messages" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <MessageSquare size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>
              Messages
              {unreadCount > 0 ? (
                <span className="pc-buy-hub-count" aria-label={`${unreadCount} unread`}>
                  {unreadCount}
                </span>
              ) : null}
            </h2>
            <p>Read and reply to messages from sellers.</p>
          </div>
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="pc-buy-hub-chev" />
        </Link>

        <Link href="/buying/details" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <UserRound size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Your details &amp; sign-in</h2>
            <p>Edit your profile and email settings.</p>
          </div>
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="pc-buy-hub-chev" />
        </Link>

        <Link href="/buying?tab=problem" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <RotateCcw size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Problems &amp; returns</h2>
            <p>Check your requests and returns.</p>
          </div>
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="pc-buy-hub-chev" />
        </Link>
      </div>

      {recentOrders.length > 0 ? (
        <section className="pc-buy-recent" aria-label="Recent orders">
          <div className="pc-buy-recent-head">
            <h2>Recent orders</h2>
            <Link href="/buying" className="pc-buy-link">
              See all orders
            </Link>
          </div>
          <div className="pc-buy-recent-grid">
            {recentOrders.map((order) => {
              const first = (order.products ?? [])[0];
              const state = orderStatus({
                paymentStatus: order.payment_status,
                payoutStatus: order.payout_status,
                fulfillmentStatus: order.fulfillment_status,
                withdrawalStatus: order.withdrawal_status,
              });
              return (
                <Link key={order.id} href={`/buying/orders/${order.id}`} className="pc-buy-recent-card">
                  <ItemPhoto src={first?.image_url ?? null} digital={Boolean(first?.digital)} />
                  <div className="pc-buy-recent-info">
                    <strong>{first?.name || "Order"}</strong>
                    <div className="pc-buy-recent-meta">
                      <span className={`pc-buy-badge ${state.tone}`}>{state.label}</span>
                      <span>{formatOrderDate(order.created_at)}</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
