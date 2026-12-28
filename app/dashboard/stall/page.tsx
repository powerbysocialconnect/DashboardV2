"use client";

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ADMIN_ICON } from "@/components/stalls/StallAdminMenu";
import { OrderThumb, StageTag, orderDate, orderRef, orderTitle, orderTotal, type StallOrder } from "@/components/stalls/StallOrderUi";
import { StallSetupServiceCard } from "@/components/stalls/StallSetupServiceCard";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData, useStallSay } from "@/components/stalls/useActiveStall";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import { countStallItemStock } from "@/lib/stalls/itemState";
import { summarizeStallOrders } from "@/lib/stalls/orderSummary";
import { itemLimitsFor } from "@/lib/stalls/plans";

type ItemsData = { items: Array<{ status: string; stock: number }>; itemCount: number };
type OrdersData = { orders: StallOrder[]; summary?: ReturnType<typeof summarizeStallOrders> };
type ConnectData = {
  payoutsEnabled: boolean;
  currency: StallCurrency;
  balances: { heldMinor: number; releasedMinor: number };
  noHold?: boolean;
};
type SettingsData = { store: { subdomain: string; stall_open: boolean | null } };

const SEGMENTS = [
  { key: "onSale", label: "On sale", tone: "on" },
  { key: "low", label: "Low stock", tone: "low" },
  { key: "sold", label: "Sold out", tone: "sold" },
  { key: "draft", label: "Draft", tone: "draft" },
] as const;

export default function StallOverviewPage() {
  const stall = useActiveStall();
  const say = useStallSay();
  const items = useStallData<ItemsData>(stall.id, "stall-items", { cache: true });
  const settings = useStallData<SettingsData>(stall.id, "stall-settings", { cache: true });
  const orders = useStallData<OrdersData>(stall.id, "stall-orders", { cache: true });
  const connect = useStallData<ConnectData>(stall.id, "stall-connect", { cache: true });
  const [copied, setCopied] = useState<string | null>(null);
  const limits = itemLimitsFor(stall.planName, stall.itemRoom);

  const ready = items.data && settings.data;
  const counts = countStallItemStock(items.data?.items ?? []);
  // The server counts every order. The fallback covers a cached reply from before it did.
  const summary = orders.data?.summary ?? summarizeStallOrders(orders.data?.orders);
  const recent = (orders.data?.orders ?? [])
    .filter((o) => o.payment_status === "paid")
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
    .slice(0, 3);
  const store = settings.data?.store;
  const itemCount = items.data?.itemCount ?? counts.total;
  const unlimited = stall.unlimitedItems === true;
  const currency = connect.data?.currency ?? stall.currency ?? "GBP";

  async function copyLink() {
    if (!stall.url) return;
    try {
      await navigator.clipboard.writeText(stall.url);
      setCopied("Link copied.");
    } catch {
      setCopied("Your browser blocked copying. Select the link above instead.");
    }
  }

  return (
    <>
      <div className="pc-owner-head is-overview">
        <div className="pc-owner-head-text">
          <h1>Overview</h1>
        </div>
        <Link href="/dashboard/stall/items/new" className="pc-owner-btn is-primary">
          <Plus {...ADMIN_ICON} aria-hidden="true" />
          <span>Add item</span>
        </Link>
      </div>

      {!ready ? (
        <StallLoadState
          error={items.error ?? settings.error}
          onRetry={() => {
            void items.reload();
            void settings.reload();
          }}
        />
      ) : (
        <div className="pc-owner-overview">
          <section className="pc-owner-card pc-owner-stat" aria-label="Sales">
            <p className="pc-owner-stat-label">Sales</p>
            <p className="pc-owner-stat-num">{summary.itemsSold}</p>
            <p className="pc-owner-stat-sub">
              Items sold{summary.itemsRefunded > 0 ? ` (${summary.itemsRefunded} refunded)` : ""}
            </p>
          </section>
          <section className="pc-owner-card pc-owner-stat" aria-label="Orders">
            <p className="pc-owner-stat-label">Orders</p>
            <p className="pc-owner-stat-num">{summary.paidOrderCount}</p>
            <p className="pc-owner-stat-sub">
              Paid orders{summary.refundedOrderCount > 0 ? ` (${summary.refundedOrderCount} refunded)` : ""}
            </p>
          </section>
          <section className="pc-owner-card pc-owner-stat is-wide" aria-label="Items">
            <p className="pc-owner-stat-title">
              {counts.total} {counts.total === 1 ? "item" : "items"}
            </p>
            <div className="pc-owner-segbar" role="img" aria-label={SEGMENTS.map((s) => `${s.label}: ${counts[s.key]}`).join(", ")}>
              {counts.total === 0 ? (
                <i className="is-empty" style={{ flexGrow: 1 }} />
              ) : (
                SEGMENTS.map((s) => (counts[s.key] > 0 ? <i key={s.key} className={`is-${s.tone}`} style={{ flexGrow: counts[s.key] }} /> : null))
              )}
            </div>
            <ul className="pc-owner-seglegend">
              {SEGMENTS.map((s) => (
                <li key={s.key}>
                  <i className={`is-${s.tone}`} aria-hidden="true" />
                  {s.label}: {counts[s.key]}
                </li>
              ))}
            </ul>
          </section>

          <div className="pc-owner-overview-main">
            <section className="pc-owner-card pc-owner-recent">
              <div className="pc-owner-card-head">
                <h2>Recent orders</h2>
                <Link href="/dashboard/stall/orders" className="pc-owner-link-accent">
                  View orders
                </Link>
              </div>
              {recent.length === 0 ? (
                <p className="pc-owner-note pc-owner-pad">Your orders show here once buyers check out.</p>
              ) : (
                <ul className="pc-owner-recent-list">
                  {recent.map((o) => (
                    <li key={o.id}>
                      <OrderThumb order={o} />
                      <div className="pc-owner-recent-name">
                        <strong>{orderTitle(o)}</strong>
                        <span>
                          {orderRef(o)} · {orderDate(o.created_at)}
                        </span>
                      </div>
                      <div className="pc-owner-recent-tag">
                        <StageTag order={o} />
                      </div>
                      <strong className="pc-owner-recent-total">{orderTotal(o)}</strong>
                      <Link href={`/dashboard/stall/orders?order=${o.id}`} className="pc-owner-link-accent pc-owner-recent-view">
                        View order
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="pc-owner-side">
              {stall.coOwner ? null : (
                <section className="pc-owner-card pc-owner-pad">
                  <h2>Payout status</h2>
                  <p>
                    <span className={`pc-owner-tag ${connect.data?.payoutsEnabled ? "is-on-sale" : "is-draft"}`}>
                      <i aria-hidden="true" />
                      {connect.data?.payoutsEnabled ? "Connected" : "Setup incomplete"}
                    </span>
                  </p>
                  <p className="pc-owner-line">
                    {formatStallMoney(connect.data?.balances.heldMinor ?? 0, currency)} {connect.data?.noHold ? "sending" : "held"} ·{" "}
                    {formatStallMoney(connect.data?.balances.releasedMinor ?? 0, currency)} released
                  </p>
                  <Link href="/dashboard/stall/payouts" className="pc-owner-link-accent">
                    View payouts
                  </Link>
                </section>
              )}
              <section className="pc-owner-card pc-owner-pad">
                <h2>{stall.itemRoom ? "Store" : limits.shortLabel} plan</h2>
                {unlimited ? (
                  <StallItemMeter variant="head" planName={stall.planName} count={itemCount} unlimited />
                ) : (
                  <p className="pc-owner-note">
                    {itemCount} of {limits.maxItems} items on your plan
                  </p>
                )}
                {unlimited ? null : (
                  <div className="pc-owner-meter-bar is-full" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (itemCount / Math.max(1, limits.maxItems)) * 100)}%` }} />
                  </div>
                )}
                {stall.coOwner ? null : (
                  <Link href="/dashboard/stall/plan" className="pc-owner-link-accent">
                    View plan
                  </Link>
                )}
              </section>
            </div>
          </div>

          <section className="pc-owner-card pc-owner-pad pc-owner-yourstall">
            <div className="pc-owner-card-head">
              <h2>{say("Your stall")}</h2>
              <span className={`pc-owner-tag ${store?.stall_open === false ? "is-draft" : "is-on-sale"}`}>
                <i aria-hidden="true" />
                {store?.stall_open === false ? "Closed" : "Open"}
              </span>
            </div>
            <p className="pc-owner-note">{store?.subdomain}.pixeocommerce.com</p>
            <div className="pc-owner-actions">
              <button type="button" className="pc-owner-btn" onClick={copyLink}>
                <span>Copy link</span>
              </button>
              <Link href="/dashboard/stall/settings" className="pc-owner-link-accent">
                {store?.stall_open === false ? say("Open your stall") : "Change link or hours"}
              </Link>
            </div>
            <p className="pc-owner-hint" role="status">
              {copied}
            </p>
          </section>
          {stall.coOwner ? null : (
            <div className="pc-owner-span">
              <StallSetupServiceCard />
            </div>
          )}
        </div>
      )}
    </>
  );
}
