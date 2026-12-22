"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { ItemPhoto } from "./BuyIcon";
import {
  buildDateRangeOptions,
  filterOrders,
  type DateRangeKey,
  type ProblemActionKind,
} from "./orderActions";
import type { OrderGroup, OrderTone } from "./orderStatus";

export interface OrderRowView {
  id: string;
  orderNumber: string;
  title: string;
  choice: string;
  sellerName: string;
  sellerKind: "stall" | "store";
  sellerHref: string | null;
  createdAt: string;
  date: string;
  total: string;
  photos: Array<{ src: string | null; digital: boolean }>;
  status: string;
  tone: OrderTone;
  group: OrderGroup;
  milestone: string;
  canConfirm: boolean;
  trackUrl: string | null;
  messageHref: string | null;
  problemAction: ProblemActionKind;
  problemHref: string | null;
  buyAgainHref: string | null;
}

const FILTERS: Array<[OrderGroup | "all", string]> = [
  ["all", "All"],
  ["way", "On the way"],
  ["finished", "Finished"],
  ["problem", "Problems"],
];

export function OrdersList({
  orders,
  initialFilter = "all",
}: {
  orders: OrderRowView[];
  initialFilter?: OrderGroup | "all";
}) {
  const [filter, setFilter] = useState<OrderGroup | "all">(initialFilter);
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<DateRangeKey>("all");
  const [dateOpen, setDateOpen] = useState(false);
  const dateRef = useRef<HTMLDivElement>(null);

  const dateOptions = useMemo(() => buildDateRangeOptions(), []);
  const activeDateLabel = dateOptions.find((o) => o.value === range)?.label ?? "All time";

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (!dateOpen) return;
    function onPointerDown(e: MouseEvent) {
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) {
        setDateOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDateOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [dateOpen]);

  const shown = useMemo(
    () => filterOrders(orders, { group: filter, range, query }),
    [orders, filter, range, query]
  );

  const hasSearchOrDate = query.trim().length > 0 || range !== "all";
  const countLabel = `${shown.length} ${shown.length === 1 ? "order" : "orders"}`;

  function clearAll() {
    setFilter("all");
    setQuery("");
    setRange("all");
  }

  return (
    <>
      <div className="pc-buy-orders-head">
        <h1>Orders</h1>
        <div className="pc-buy-search">
          <Search size={16} strokeWidth={1.9} aria-hidden="true" className="pc-buy-search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search item, stall or order number"
            aria-label="Search orders by item, stall, or order number"
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              className="pc-buy-search-clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="pc-buy-tabs-bar">
        <div className="pc-buy-filters" role="group" aria-label="Show orders">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>

        <div className="pc-buy-date-row">
          <span className="pc-buy-count">{countLabel}</span>
          <div className="pc-buy-select" ref={dateRef}>
            <button
              type="button"
              className="pc-buy-select-btn"
              aria-haspopup="listbox"
              aria-expanded={dateOpen}
              aria-label={`Date range: ${activeDateLabel}`}
              onClick={() => setDateOpen((open) => !open)}
            >
              <span>{activeDateLabel}</span>
              <ChevronDown size={16} strokeWidth={1.9} aria-hidden="true" />
            </button>
            {dateOpen ? (
              <ul className="pc-buy-select-menu" role="listbox" aria-label="Date range">
                {dateOptions.map((opt) => {
                  const selected = range === opt.value;
                  return (
                    <li key={opt.value} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        className={selected ? "is-selected" : undefined}
                        onClick={() => {
                          setRange(opt.value);
                          setDateOpen(false);
                        }}
                      >
                        <span>{opt.label}</span>
                        {selected ? <Check size={15} strokeWidth={2.2} aria-hidden="true" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <section className="pc-buy-none" role="status">
          <h2>{hasSearchOrDate ? "No matching orders" : "No orders here"}</h2>
          <p>
            {hasSearchOrDate
              ? "Try a different item name, stall, order number, or date range."
              : "None of your orders match this filter."}
          </p>
          <button type="button" className="pc-buy-btn" onClick={clearAll}>
            Clear filters
          </button>
        </section>
      ) : (
        <ul className="pc-buy-orders-v2">
          {shown.map((order) => {
            const isRefunded = order.status === "Refunded";
            return (
              <li key={order.id} className="pc-buy-ocard">
                <header className="pc-buy-ocard-head">
                  <dl className="pc-buy-ocard-meta">
                    <div>
                      <dt>Order placed</dt>
                      <dd>{order.date}</dd>
                    </div>
                    <div>
                      <dt>Total</dt>
                      <dd className="pc-buy-num">{order.total}</dd>
                    </div>
                    <div className="pc-buy-ocard-seller-meta">
                      <dt>{order.sellerKind === "stall" ? "Stall" : "Store"}</dt>
                      <dd>
                        {order.sellerHref ? (
                          <a href={order.sellerHref} target="_blank" rel="noopener noreferrer" className="pc-buy-link">
                            {order.sellerName}
                          </a>
                        ) : (
                          order.sellerName
                        )}
                      </dd>
                    </div>
                  </dl>
                  <div className="pc-buy-ocard-ref">
                    <span className="pc-buy-ocard-num">Order # {order.orderNumber}</span>
                    <div className="pc-buy-ocard-links">
                      <Link href={`/buying/orders/${order.id}`} className="pc-buy-link">
                        View order details
                      </Link>
                      <Link href={`/buying/orders/${order.id}/receipt`} className="pc-buy-link">
                        Receipt
                      </Link>
                    </div>
                  </div>
                </header>

                <div className="pc-buy-ocard-body">
                  <div className="pc-buy-order-photos">
                    <ItemPhoto
                      src={order.photos[0]?.src ?? null}
                      digital={Boolean(order.photos[0]?.digital)}
                    />
                  </div>

                  <div className="pc-buy-ocard-info">
                    <div className="pc-buy-ocard-state">
                      <span className={`pc-buy-badge ${order.tone}`}>{order.status}</span>
                      <span className="pc-buy-milestone">{order.milestone}</span>
                    </div>
                    <div className="pc-buy-ocard-text">
                      <h2>
                        <Link href={`/buying/orders/${order.id}`}>{order.title}</Link>
                      </h2>
                      {order.choice ? <p className="pc-buy-ocard-choice">{order.choice}</p> : null}
                      <p className="pc-buy-ocard-seller">
                        {order.sellerHref ? (
                          <a href={order.sellerHref} target="_blank" rel="noopener noreferrer">
                            {order.sellerName}
                          </a>
                        ) : (
                          order.sellerName
                        )}
                        {" · "}
                        {order.sellerKind}
                      </p>
                    </div>
                  </div>

                  <div className="pc-buy-ocard-actions">
                    {order.canConfirm ? (
                      <Link
                        href={`/buying/orders/${order.id}#arrived`}
                        className="pc-buy-btn is-primary pc-buy-act-primary"
                      >
                        Confirm it arrived
                      </Link>
                    ) : null}
                    {isRefunded ? (
                      <Link href={`/buying/orders/${order.id}`} className="pc-buy-btn">
                        View refund
                      </Link>
                    ) : null}
                    {order.trackUrl ? (
                      <a
                        href={order.trackUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pc-buy-btn"
                      >
                        Track package
                      </a>
                    ) : null}
                    {order.messageHref ? (
                      <Link href={order.messageHref} className="pc-buy-btn">
                        Message seller
                      </Link>
                    ) : null}
                    {order.buyAgainHref ? (
                      <a
                        href={order.buyAgainHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pc-buy-btn"
                      >
                        Buy again
                      </a>
                    ) : null}
                    {!order.canConfirm && !isRefunded && !order.trackUrl && !order.messageHref && !order.buyAgainHref ? (
                      <Link href={`/buying/orders/${order.id}`} className="pc-buy-btn">
                        View order
                      </Link>
                    ) : null}
                    {order.problemAction && order.problemHref ? (
                      <Link href={order.problemHref} className="pc-buy-btn">
                        {order.problemAction === "view" ? "View problem" : "Report a problem"}
                      </Link>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
