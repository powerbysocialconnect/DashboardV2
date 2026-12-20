import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/server";
import { ownsStall, sessionBuyer } from "@/lib/stalls/buyer";

export const dynamic = "force-dynamic";

/** Frame for the account pages. Each page does its own sign-in check. */
export default async function BuyingAccountLayout({ children }: { children: React.ReactNode }) {
  const admin = createAdminClient();
  const buyer = await sessionBuyer(admin);
  const seller = buyer ? await ownsStall(admin, buyer.userId) : false;

  return (
    <div className="pc-sd-wrap is-bare" style={{ minHeight: "100dvh", background: "#f7f6f4" }}>
      <header style={{ maxWidth: 680, margin: "0 auto", padding: "16px 16px 0", display: "grid", gap: 12 }}>
        <span className="pc-sd-brand">
          pixeo<b>stall</b>
        </span>
        <nav aria-label="Your buying" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Link className="pc-sd-btn" href="/buying">Orders</Link>
          <Link className="pc-sd-btn" href="/buying/messages">Messages</Link>
          <Link className="pc-sd-btn" href="/buying/details">Details</Link>
          {seller ? (
            <Link className="pc-sd-btn" href="/dashboard/stall">Switch to Selling</Link>
          ) : (
            <Link className="pc-sd-btn" href="/dashboard/stall/setup">Sell on Stalls</Link>
          )}
        </nav>
      </header>
      <main style={{ maxWidth: 680, margin: "0 auto", padding: "24px 16px 64px", display: "grid", gap: 14 }}>
        {children}
      </main>
    </div>
  );
}
