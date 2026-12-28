"use client";

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StallLoadState } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData, useStallSay } from "@/components/stalls/useActiveStall";
import { ChatThreadView } from "@/components/stalls/chat/ChatThreadView";
import { useChat } from "@/components/stalls/chat/useChat";
import type { ThreadSummary } from "@/lib/stalls/messaging";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { poundsToPence } from "@/lib/stalls/pricing";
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
    <div ref={ref} className="pc-owner-support" role="tabpanel" aria-labelledby="tab-support">
      <ProjectChatWidget storeId={storeId} mode="embedded" siteWord="stall" />
    </div>
  );
}

function ThreadPane({
  stallId,
  threadId,
  onLoaded,
}: {
  stallId: string;
  threadId: string;
  onLoaded: () => void;
}) {
  const { chat, error, load, act } = useChat(`/api/dashboard/stores/${stallId}/stall-messages/${threadId}`);
  const loadedId = chat?.threadId;
  useEffect(() => {
    // Opening a thread marks it read, so the inbox dot clears.
    if (loadedId) onLoaded();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedId]);
  return (
    <section className="pc-owner-card pc-owner-thread" aria-label="Conversation">
      {!chat ? (
        <StallLoadState error={error || null} onRetry={() => void load()} />
      ) : (
        <>
          <h2 className="pc-owner-pane-title">{chat.buyerName}</h2>
          {chat.item ? (
            <div className="pc-owner-pinned">
              {chat.item.image ? (
                <img src={chat.item.image} alt="" className="pc-owner-thumb is-photo" />
              ) : (
                <span className="pc-owner-thumb is-photo is-empty" aria-hidden="true" />
              )}
              <div>
                <strong>{chat.item.title}</strong>
                <span>
                  {formatStallMoney(poundsToPence(chat.item.pricePounds), chat.currency)}
                  {chat.item.sold ? " · Sold" : ""}
                </span>
              </div>
            </div>
          ) : null}
          <div className="pc-owner-thread-body">
            <ChatThreadView chat={chat} role="seller" act={act} sendLabel="Send" />
          </div>
        </>
      )}
    </section>
  );
}

function MessagesInner() {
  const stall = useActiveStall();
  const say = useStallSay();
  const params = useSearchParams();
  const wantBuyer = params.get("buyer")?.trim().toLowerCase() ?? "";
  const wantThread = params.get("thread") ?? "";
  const { data, error, reload } = useStallData<{ threads: ThreadSummary[] }>(stall.id, "stall-messages");
  const [tab, setTab] = useState<Tab>("buyers");
  const [supportUnread, setSupportUnread] = useSupportUnread(stall.id);
  const [picked, setPicked] = useState<string | null>(null);
  // On a phone the inbox is its own screen; a thread opens only when chosen or linked.
  const [opened, setOpened] = useState(Boolean(wantBuyer || wantThread));
  const [filter, setFilter] = useState<Filter>("all");

  const threads = data?.threads ?? [];
  const isAttention = (t: ThreadSummary) => t.unread > 0 || t.offerPence !== null;

  // Orders only know the buyer's name, so a name shared by several threads opens none of them.
  const named = wantBuyer ? threads.filter((t) => t.buyerName.trim().toLowerCase() === wantBuyer) : [];
  const linked = (wantThread && threads.find((t) => t.id === wantThread)) || (named.length === 1 ? named[0] : null);
  // Nothing opens by itself: opening a thread marks it read, and a link must never land on another buyer.
  const selectedId = picked ?? linked?.id ?? null;
  const missedLink = Boolean(data && (wantBuyer || wantThread) && !linked && !picked);
  const missedText =
    named.length > 1 ? "More than one buyer conversation has that name." : "No conversation with that buyer yet.";
  // The thread is mounted only while it is on screen, so nothing is marked read behind the phone inbox.
  const openId = opened ? selectedId : null;
  const unreadCount = threads.filter(isAttention).length;
  const shown = filter === "unread" ? threads.filter(isAttention) : threads;

  const tabs: Array<{ id: Tab; label: string; unread: number }> = [
    { id: "buyers", label: "Buyers", unread: unreadCount },
    { id: "support", label: "PixeoCommerce support", unread: supportUnread },
  ];

  return (
    <>
      <div className="pc-owner-head is-plain">
        <div className="pc-owner-head-text">
          <h1>Messages</h1>
        </div>
      </div>
      {/* A store has its own support chat on its Messages page. */}
      {stall.upgraded && !stall.coOwner ? null : (
        <div className="pc-owner-utabs is-page" role="tablist" aria-label="Messages">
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
                <span className="pc-owner-count is-inline" aria-label={`${t.unread} new`}>
                  {t.unread > 9 ? "9+" : t.unread}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      )}

      {tab === "support" ? (
        <SupportPanel storeId={stall.id} />
      ) : !data ? (
        <StallLoadState error={error} onRetry={() => void reload()} />
      ) : threads.length === 0 ? (
        <section className="pc-owner-card pc-owner-msg-empty">
          <MessageCircle size={20} strokeWidth={1.6} aria-hidden="true" />
          <h2>No buyer messages yet</h2>
          <p>Questions and offers from your {stall.upgraded ? "store" : "stall"} and item pages show here.</p>
        </section>
      ) : (
        <div className={`pc-owner-msgs${openId ? " is-thread" : " is-list"}`}>
          <section className="pc-owner-card pc-owner-inbox" aria-label="Seller inbox">
            <div className="pc-owner-inbox-head">
              <h2 className="pc-owner-pane-title">Seller inbox</h2>
              <div className="pc-owner-inbox-filter" role="group" aria-label="Show">
                <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
                  All
                </button>
                <button type="button" aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>
                  Unread
                </button>
              </div>
            </div>
            {missedLink ? (
              <p className="pc-owner-inbox-note is-phone" role="status">
                {missedText}
              </p>
            ) : null}
            {shown.length === 0 ? <p className="pc-owner-inbox-note">No unread messages.</p> : null}
            <ul className="pc-owner-inbox-list">
              {shown.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    className={`pc-owner-inbox-row${t.id === openId || isAttention(t) ? " is-active" : ""}`}
                    aria-current={t.id === openId ? "true" : undefined}
                    aria-label={`Open thread with ${t.buyerName} about ${t.itemTitle ?? say("your stall")}`}
                    onClick={() => {
                      setPicked(t.id);
                      setOpened(true);
                    }}
                  >
                    {t.image ? (
                      <img src={t.image} alt="" className="pc-owner-thumb is-photo" />
                    ) : (
                      <span className="pc-owner-thumb is-photo is-empty" aria-hidden="true">
                        {t.buyerName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="pc-owner-inbox-text">
                      <span className="pc-owner-inbox-top">
                        <strong>{t.buyerName}</strong>
                        <time dateTime={t.at}>{threadTime(t.at)}</time>
                      </span>
                      <span className="pc-owner-inbox-item">{t.itemTitle ?? say("About your stall")}</span>
                      <span className="pc-owner-inbox-last">
                        <span>{t.lastText || "Sent an offer"}</span>
                        {t.offerPence !== null ? (
                          <span className="pc-owner-inbox-offer">Offer {formatStallMoney(t.offerPence, stall.currency ?? "GBP")}</span>
                        ) : null}
                        {isAttention(t) ? <i className="pc-owner-udot" aria-label="Unread" /> : null}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {openId ? (
            <div className="pc-owner-thread-wrap">
              <button type="button" className="pc-owner-back is-inbox" data-own-back onClick={() => setOpened(false)}>
                <ArrowLeft size={14} strokeWidth={1.6} aria-hidden="true" />
                Back to inbox
              </button>
              <ThreadPane key={openId} stallId={stall.id} threadId={openId} onLoaded={() => void reload()} />
            </div>
          ) : (
            <section className="pc-owner-card pc-owner-thread pc-owner-thread-none" aria-label="Conversation">
              <h2 className="pc-owner-pane-title">Buyer conversations</h2>
              <p role="status">
                {missedLink ? `${missedText} Choose one from the inbox.` : "Choose a conversation from the inbox."}
              </p>
            </section>
          )}
        </div>
      )}
    </>
  );
}

export default function StallMessagesPage() {
  return (
    <Suspense fallback={null}>
      <MessagesInner />
    </Suspense>
  );
}
