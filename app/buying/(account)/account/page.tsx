import Link from "next/link";
import { MessageSquare, Package, RotateCcw, UserRound } from "lucide-react";
import { requireBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

export default async function BuyingAccountHubPage() {
  const { admin, buyer } = await requireBuyer("/buying/account");

  // One lightweight query for threads, then one for unread seller notes across those threads.
  const { data: threads } = await admin
    .from("stall_threads")
    .select("id")
    .eq("buyer_user_id", buyer.userId)
    .limit(100);

  const threadIds = ((threads ?? []) as Array<{ id: string }>).map((t) => t.id);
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

  return (
    <div className="pc-buy-hub">
      <header className="pc-buy-hub-head">
        <h1>Your account</h1>
        <p className="pc-buy-lede">
          Signed in as <strong>{buyer.email}</strong>
        </p>
      </header>

      <div className="pc-buy-hub-grid">
        <Link href="/buying" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <Package size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Your orders</h2>
            <p>Track parcels, download digital items, view receipts, and confirm delivery.</p>
          </div>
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
            <p>View replies and price offers from stalls you have messaged.</p>
          </div>
        </Link>

        <Link href="/buying/details" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <UserRound size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Your details &amp; sign-in</h2>
            <p>Update your name, manage message email notifications, or delete your account.</p>
          </div>
        </Link>

        <Link href="/buying?tab=problem" className="pc-buy-hub-card">
          <span className="pc-buy-hub-icon" aria-hidden="true">
            <RotateCcw size={22} strokeWidth={1.8} />
          </span>
          <div className="pc-buy-hub-copy">
            <h2>Problems &amp; returns</h2>
            <p>Check open problems, EU 14-day return requests, and refund status.</p>
          </div>
        </Link>
      </div>
    </div>
  );
}
