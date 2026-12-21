"use client";

import Link from "next/link";
import { useState } from "react";
import { DashIcon } from "@/components/stalls/StallIcon";
import { StallItemMeter } from "@/components/stalls/StallItemMeter";
import { StallSetupServiceCard } from "@/components/stalls/StallSetupServiceCard";
import { StallLoadState, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { summarizeStallOrders, type StallOrderSummaryInput } from "@/lib/stalls/orderSummary";
import { getStallPlanLimits } from "@/lib/stalls/plans";

type ItemsData = { items: Array<{ status: string; stock: number }>; itemCount: number };
type OrdersData = { orders: StallOrderSummaryInput[] };
type SettingsData = {
  store: {
    subdomain: string;
    stall_open: boolean | null;
    stall_bio: string | null;
    stall_social_config: { items?: unknown[] } | null;
  };
};

export default function StallOverviewPage() {
  const stall = useActiveStall();
  const items = useStallData<ItemsData>(stall.id, "stall-items");
  const settings = useStallData<SettingsData>(stall.id, "stall-settings");
  const orders = useStallData<OrdersData>(stall.id, "stall-orders");
  const [copied, setCopied] = useState<string | null>(null);
  const limits = getStallPlanLimits(stall.planName);

  const ready = items.data && settings.data;
  const live = items.data?.items.filter((i) => i.status === "active" && i.stock > 0).length ?? 0;
  const drafts = items.data?.items.filter((i) => i.status !== "active").length ?? 0;
  const orderSummary = summarizeStallOrders(orders.data?.orders);
  const itemsSold = orderSummary.itemsSold;
  const store = settings.data?.store;

  const steps = [
    { done: live + itemsSold > 0, label: "Publish your first item", href: "/dashboard/stall/items/new" },
    { done: Boolean(store?.stall_bio), label: "Write a short bio", href: "/dashboard/stall/settings" },
    {
      done: Boolean(store?.stall_social_config?.items?.length),
      label: "Add your social links",
      href: "/dashboard/stall/social-icons",
    },
    { done: false, label: "Make the theme yours", href: "/dashboard/stall/theme", optional: true },
  ];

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
      <StallPageHead
        title="Overview"
        badge={`${stall.name} · ${limits.shortLabel}`}
        action={
          <Link href="/dashboard/stall/items/new" className="pc-sd-btn is-primary">
            <DashIcon name="plus" />
            <span>Add item</span>
          </Link>
        }
      />
      {!ready ? (
        <StallLoadState
          error={items.error ?? settings.error}
          onRetry={() => {
            void items.reload();
            void settings.reload();
          }}
        />
      ) : (
        <div className="pc-sd-columns">
          <div className="pc-sd-column">
            <section className="pc-sd-card">
              <div className="pc-sd-feature-head">
                <h2>Your stall</h2>
                <span className={`pc-sd-badge${store?.stall_open === false ? "" : " is-ok"}`}>
                  {store?.stall_open === false ? "Closed" : "Open"}
                </span>
              </div>
              <p className="pc-sd-stall-url">{store?.subdomain}.pixeocommerce.com</p>
              <div className="pc-sd-row">
                <button type="button" className="pc-sd-btn" onClick={copyLink}>
                  <DashIcon name="copy" />
                  <span>Copy link</span>
                </button>
                <Link href="/dashboard/stall/settings" className="pc-sd-btn">
                  {store?.stall_open === false ? "Open your stall" : "Change link or hours"}
                </Link>
              </div>
              <p className="pc-sd-hint" role="status">
                {copied}
              </p>
            </section>
            <section className="pc-sd-card">
              <h2>Get your stall ready</h2>
              <ul className="pc-sd-steps">
                {steps.map((step) => (
                  <li key={step.label}>
                    <Link href={step.href} className={step.done ? "is-done" : undefined}>
                      <span className="pc-sd-step-mark">{step.done ? <DashIcon name="check" /> : null}</span>
                      <span>
                        {step.label}
                        {step.done ? <span className="sr-only"> (done)</span> : null}
                        {step.optional ? <small>Optional</small> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="pc-sd-column">
            <section className="pc-sd-card">
              <h2>Items</h2>
              <dl className="pc-sd-stats">
                <div>
                  <dt>For sale</dt>
                  <dd>{live}</dd>
                </div>
                <div>
                  <dt>Drafts</dt>
                  <dd>{drafts}</dd>
                </div>
                <div>
                  <dt>Items sold</dt>
                  <dd>{itemsSold}</dd>
                </div>
              </dl>
              <StallItemMeter planName={stall.planName} count={items.data?.itemCount ?? 0} unlimited={stall.unlimitedItems === true} />
              {stall.coOwner ? null : (
                <Link href="/dashboard/stall/plan" className="pc-sd-btn is-text">
                  See plans
                </Link>
              )}
            </section>
            <section className="pc-sd-card">
              <h2>Sales</h2>
              {orders.data && orderSummary.paidOrderCount > 0 ? (
                <dl className="pc-sd-stats">
                  <div>
                    <dt>Paid orders</dt>
                    <dd>{orderSummary.paidOrderCount}</dd>
                  </div>
                  <div>
                    <dt>Items sold</dt>
                    <dd>{orderSummary.itemsSold}</dd>
                  </div>
                  <div>
                    <dt>To ship</dt>
                    <dd>{orderSummary.toShipCount}</dd>
                  </div>
                </dl>
              ) : (
                <p className="pc-sd-hint">Your orders and payouts show here.</p>
              )}
              <Link href="/dashboard/stall/orders" className="pc-sd-btn is-text">
                View orders
              </Link>
            </section>
            {stall.coOwner ? null : <StallSetupServiceCard />}
          </div>
        </div>
      )}
    </>
  );
}
