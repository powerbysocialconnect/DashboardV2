"use client";

import { useState } from "react";
import Link from "next/link";
import { BuyIcon, ItemPhoto } from "./BuyIcon";
import type { OrderGroup } from "./orderStatus";

export interface OrderRowView {
  id: string;
  title: string;
  stall: string;
  date: string;
  total: string;
  image: string | null;
  digital: boolean;
  status: string;
  tone: string;
  group: OrderGroup;
  canConfirm: boolean;
}

const FILTERS: Array<[OrderGroup | "all", string]> = [
  ["all", "All"],
  ["way", "On the way"],
  ["finished", "Finished"],
  ["problem", "Problems"],
];

export function OrdersList({ orders }: { orders: OrderRowView[] }) {
  const [filter, setFilter] = useState<OrderGroup | "all">("all");
  const shown = filter === "all" ? orders : orders.filter((o) => o.group === filter);

  return (
    <>
      <div className="pc-buy-filters" role="group" aria-label="Show orders">
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <section className="pc-buy-card pc-buy-empty" role="status">
          <h2>No orders here</h2>
          <p>None of your orders match this filter.</p>
          <button type="button" className="pc-buy-btn" onClick={() => setFilter("all")}>
            Clear filters
          </button>
        </section>
      ) : (
        <>
          <div className="pc-buy-cols" aria-hidden="true">
            <span>Item</span>
            <span>Date</span>
            <span>Total</span>
            <span>Status</span>
          </div>
          <ul className="pc-buy-card pc-buy-orders">
            {shown.map((order) => (
              <li key={order.id}>
                <ItemPhoto src={order.image} digital={order.digital} size={56} />
                <div className="pc-buy-order-name">
                  <Link href={`/buying/orders/${order.id}`} className="pc-buy-cover">
                    {order.title}
                  </Link>
                  <span>
                    {order.stall}
                    <span className="pc-buy-order-phone-date"> · {order.date}</span>
                  </span>
                </div>
                <span className="pc-buy-order-date">{order.date}</span>
                <strong className="pc-buy-order-total">{order.total}</strong>
                <span className={`pc-buy-status ${order.tone}`}>{order.status}</span>
                {order.canConfirm ? (
                  <Link href={`/buying/orders/${order.id}#arrived`} className="pc-buy-btn is-primary pc-buy-order-go">
                    Confirm it arrived
                  </Link>
                ) : (
                  <span className="pc-buy-order-chevron">
                    <BuyIcon name="chevron" size={17} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
