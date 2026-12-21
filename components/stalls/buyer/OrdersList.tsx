"use client";

import { useState } from "react";
import Link from "next/link";
import { ItemPhoto } from "./BuyIcon";
import type { OrderGroup, OrderTone } from "./orderStatus";

export interface OrderRowView {
  id: string;
  title: string;
  /** Size, colour or download, and how many when there is more than one. */
  choice: string;
  seller: string;
  date: string;
  total: string;
  /** One entry per photo shown: two at most, one on phones. */
  photos: Array<{ src: string | null; digital: boolean }>;
  status: string;
  tone: OrderTone;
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
        <section className="pc-buy-none" role="status">
          <h2>No orders here</h2>
          <p>None of your orders match this filter.</p>
          <button type="button" className="pc-buy-btn" onClick={() => setFilter("all")}>
            Clear filters
          </button>
        </section>
      ) : (
        <ul className="pc-buy-orders">
          {shown.map((order) => (
            <li key={order.id}>
              <div className="pc-buy-band">
                <strong className={`pc-buy-status ${order.tone}`}>{order.status}</strong>
                <span>{order.date}</span>
              </div>
              <div className="pc-buy-order-row">
                <div className="pc-buy-order-photos">
                  {order.photos.map((photo, i) => (
                    <ItemPhoto key={i} src={photo.src} digital={photo.digital} />
                  ))}
                </div>
                <div className="pc-buy-order-name">
                  <h2>{order.title}</h2>
                  {order.choice ? <p>{order.choice}</p> : null}
                  <p className="pc-buy-order-seller">{order.seller}</p>
                </div>
                <div className="pc-buy-order-money">
                  <strong>{order.total}</strong>
                  <Link href={`/buying/orders/${order.id}`} className="pc-buy-cover" aria-label={`View order: ${order.title}`}>
                    View order
                  </Link>
                </div>
                {order.canConfirm ? (
                  <Link href={`/buying/orders/${order.id}#arrived`} className="pc-buy-btn is-primary pc-buy-order-go">
                    Confirm it arrived
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
