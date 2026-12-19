"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StallLoadState, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import type { ThreadSummary } from "@/lib/stalls/messaging";
import { formatStallMoney, type StallCurrency } from "@/lib/stalls/currencies";
import "@/components/stalls/chat/chat.css";

function threadTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(d);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) {
    return "Yesterday";
  }
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(d);
}

type Tab = "buyers" | "support";
type Filter = "all" | "unread";

/** Unread replies from our team, so the support tab can say so before it is opened. */
function useSupportUnread(storeId: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/dashboard/messages?storeId=${encodeURIComponent(storeId)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { notes?: Array<{ sender_role: string; is_read: boolean }> } | null) => {
        if (!cancelled) setCount(json?.notes?.filter((n) => n.sender_role === "admin" && !n.is_read).length ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeId]);
  return [count, setCount] as const;
}

/** The support chat fills the screen below the tabs, so on a phone its composer stays above the bottom nav. */
function SupportPanel({ storeId }: { storeId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.style.setProperty("--support-top", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
  }, []);
  return (
    <div ref={ref} className="pc-chat-support" role="tabpanel" aria-labelledby="tab-support">
      <ProjectChatWidget storeId={storeId} mode="embedded" siteWord="stall" />
    </div>
  );
}

function InboxRow({
  thread,
  stallName,
  currency,
  needsAttention,
}: {
  thread: ThreadSummary;
  stallName: string;
  currency: StallCurrency;
  needsAttention: boolean;
}) {
  return (
    <li>
      <Link
        href={`/dashboard/stall/messages/${thread.id}`}
        className={`pc-desk-row${needsAttention ? " is-attention" : ""}`}
        aria-label={`Open thread with ${thread.buyerName} about ${thread.itemTitle ?? "your stall"}`}
      >
        {thread.image ? (
          <img src={thread.image} alt="" className="pc-desk-thumb" />
        ) : (
          <span className="pc-desk-thumb" aria-hidden="true">
            {thread.buyerName.slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="pc-desk-info">
          <strong>
            {thread.buyerName}
            {needsAttention ? <i className="pc-desk-dot" aria-label="Unread" /> : null}
          </strong>
          <span className="pc-desk-item">{thread.itemTitle ?? "About your stall"}</span>
          <span className="pc-desk-last">{thread.lastText || "Sent an offer"}</span>
          <span className="pc-desk-stall">{stallName}</span>
        </span>
        <span className="pc-desk-end">
          <time dateTime={thread.at}>{threadTime(thread.at)}</time>
          {thread.offerPence !== null ? (
            <span className="pc-chat-badge is-pending">Offer {formatStallMoney(thread.offerPence, currency)}</span>
          ) : thread.unread > 0 ? (
            <span className="pc-chat-badge is-new">New message</span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

export default function StallMessagesPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<{ threads: ThreadSummary[] }>(stall.id, "stall-messages");
  const [tab, setTab] = useState<Tab>("buyers");
  const [filter, setFilter] = useState<Filter>("all");
  const [supportUnread, setSupportUnread] = useSupportUnread(stall.id);

  const threads = data?.threads ?? [];
  const isAttention = (t: ThreadSummary) => t.unread > 0 || t.offerPence !== null;
  const attentionThreads = threads.filter(isAttention);
  const recentThreads = threads.filter((t) => !isAttention(t));
  const buyerUnread = attentionThreads.length;

  const tabs: Array<{ id: Tab; label: string; unread: number }> = [
    { id: "buyers", label: "Buyers", unread: buyerUnread },
    { id: "support", label: "PixeoCommerce support", unread: supportUnread },
  ];

  return (
    <>
      <StallPageHead title="Messages" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      <div className="pc-sd-column">
        <div className="pc-chat-tabs" role="tablist" aria-label="Messages">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                setTab(t.id);
                // Opening the support chat marks its replies read.
                if (t.id === "support") setSupportUnread(0);
              }}
            >
              {t.label}
              {t.unread ? (
                <span className="pc-sd-count" aria-label={`${t.unread} new`}>
                  {t.unread > 9 ? "9+" : t.unread}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {tab === "support" ? (
          <SupportPanel storeId={stall.id} />
        ) : !data ? (
          <StallLoadState error={error} onRetry={() => void reload()} />
        ) : threads.length === 0 ? (
          <section className="pc-sd-card pc-chat-empty">
            <MessageCircle aria-hidden="true" />
            <h2>No buyer messages yet</h2>
            <p className="pc-sd-hint">Questions and offers from your stall and item pages show here.</p>
          </section>
        ) : (
          <div className="pc-desk-wrap">
            <section className="pc-desk-card">
              <header className="pc-desk-heading">
                <div className="pc-chat-eyebrow">Stalls messages</div>
                <h1>Seller inbox</h1>
                <p>Buyer conversations and offers for {stall.name}.</p>
                <div className="pc-desk-filters">
                  <button
                    type="button"
                    className="pc-desk-filter-btn"
                    aria-pressed={filter === "all"}
                    onClick={() => setFilter("all")}
                  >
                    All threads
                  </button>
                  <button
                    type="button"
                    className="pc-desk-filter-btn"
                    aria-pressed={filter === "unread"}
                    onClick={() => setFilter("unread")}
                  >
                    Unread · {buyerUnread}
                  </button>
                </div>
              </header>

              <div className="pc-desk-inbox">
                <div>
                  <div className="pc-desk-list-title">
                    <h2>Needs attention</h2>
                    <span>{buyerUnread} unread</span>
                  </div>
                  <ul className="pc-desk-list" aria-label="Needs attention">
                    {attentionThreads.length > 0 ? (
                      attentionThreads.map((t) => (
                        <InboxRow key={t.id} thread={t} stallName={stall.name} currency={stall.currency ?? "GBP"} needsAttention />
                      ))
                    ) : (
                      <li className="pc-desk-empty-group">All caught up.</li>
                    )}
                  </ul>
                </div>

                {filter === "all" ? (
                  <div>
                    <div className="pc-desk-list-title">
                      <h2>Recent</h2>
                    </div>
                    <ul className="pc-desk-list" aria-label="Recent threads">
                      {recentThreads.length > 0 ? (
                        recentThreads.map((t) => (
                          <InboxRow key={t.id} thread={t} stallName={stall.name} currency={stall.currency ?? "GBP"} needsAttention={false} />
                        ))
                      ) : (
                        <li className="pc-desk-empty-group">No earlier threads yet.</li>
                      )}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
