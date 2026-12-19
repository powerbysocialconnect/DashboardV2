"use client";

import { useParams } from "next/navigation";
import { StallLoadState, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall } from "@/components/stalls/useActiveStall";
import { ChatThreadView } from "@/components/stalls/chat/ChatThreadView";
import { useChat } from "@/components/stalls/chat/useChat";
import { formatGBP, poundsToPence } from "@/lib/stalls/pricing";

export default function StallThreadPage() {
  const stall = useActiveStall();
  const { threadId } = useParams<{ threadId: string }>();
  const { chat, error, load, act } = useChat(`/api/dashboard/stores/${stall.id}/stall-messages/${threadId}`);
  return (
    <>
      <StallPageHead
        title={chat?.buyerName ?? "Chat"}
        badge={chat?.itemTitle ?? "About your stall"}
        back={{ href: "/dashboard/stall/messages", label: "Messages" }}
      />
      {!chat ? (
        <StallLoadState error={error || null} onRetry={() => void load()} />
      ) : (
        <div className="pc-sd-card pc-chat-panel">
          {chat.item ? (
            <p className="pc-chat-item">
              {chat.item.image ? <img src={chat.item.image} alt="" /> : null}
              <span>
                <strong>{chat.item.title}</strong>
                <span>
                  {formatGBP(poundsToPence(chat.item.pricePounds))}
                  {chat.item.sold ? " · Sold" : ""}
                </span>
              </span>
            </p>
          ) : null}
          <ChatThreadView chat={chat} role="seller" act={act} />
        </div>
      )}
    </>
  );
}
