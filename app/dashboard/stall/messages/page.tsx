"use client";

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

export default function StallMessagesPage() {
  const stall = useActiveStall();
  const { data, error, reload } = useStallData<{ threads: ThreadSummary[] }>(stall.id, "stall-messages");
  return (
    <>
      <StallPageHead title="Messages" badge={`${stall.name} · ${getStallPlanLimits(stall.planName).shortLabel}`} />
      <div className="pc-sd-column">
        {!data ? (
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
        <ProjectChatWidget storeId={stall.id} mode="embedded" />
      </div>
    </>
  );
}
