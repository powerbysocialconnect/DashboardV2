"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, MessageCircle } from "lucide-react";
import { ProjectChatWidget } from "@/components/dashboard/ProjectChatWidget";
import { StallLoadState, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallData } from "@/components/stalls/useActiveStall";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import type { ThreadSummary } from "@/lib/stalls/messaging";
import { formatGBP } from "@/lib/stalls/pricing";
import "@/components/stalls/chat/chat.css";

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));

type Tab = "buyers" | "support";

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

export default function StallMessagesPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<{ threads: ThreadSummary[] }>(stall.id, "stall-messages");
  const [tab, setTab] = useState<Tab>("buyers");
  const [supportUnread, setSupportUnread] = useSupportUnread(stall.id);
  // Same rule as the Messages tab badge: unread chats and offers waiting for an answer.
  const buyerUnread = data?.threads.filter((t) => t.unread > 0 || t.offerPence !== null).length ?? 0;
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
        ) : data.threads.length === 0 ? (
          <section className="pc-sd-card pc-chat-empty">
            <MessageCircle aria-hidden="true" />
            <h2>No buyer messages yet</h2>
            <p className="pc-sd-hint">Questions and offers from your stall and item pages show here.</p>
          </section>
        ) : (
          <ul className="pc-sd-card pc-chat-inbox" aria-label="Buyer chats">
            {data.threads.map((t) => (
              <li key={t.id}>
                <Link href={`/dashboard/stall/messages/${t.id}`} className={t.unread || t.offerPence ? "is-new" : ""}>
                  {t.image ? (
                    <img src={t.image} alt="" />
                  ) : (
                    <span className="pc-chat-thumb" aria-hidden="true">
                      {t.buyerName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="pc-chat-inbox-text">
                    <span className="pc-chat-inbox-top">
                      <strong>{t.buyerName}</strong>
                      <time dateTime={t.at}>{day(t.at)}</time>
                    </span>
                    <span>{t.itemTitle ?? "About your stall"}</span>
                    <span className="pc-chat-inbox-last">{t.lastText || "Sent an offer"}</span>
                    {t.offerPence || t.unread ? (
                      <span className="pc-chat-inbox-flags">
                        {t.offerPence ? <span className="pc-sd-badge">Offer {formatGBP(t.offerPence)}</span> : null}
                        {t.unread ? <span className="pc-sd-badge is-neutral">{t.unread} unread</span> : null}
                      </span>
                    ) : null}
                  </span>
                  <ChevronRight aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
