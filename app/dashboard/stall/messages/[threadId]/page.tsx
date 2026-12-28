"use client";

import { useParams } from "next/navigation";
import { StallLoadState, StallPageHead } from "@/components/stalls/StallDashboardShell";
import { useActiveStall, useStallSay } from "@/components/stalls/useActiveStall";
import { ChatThreadView } from "@/components/stalls/chat/ChatThreadView";
import { useChat } from "@/components/stalls/chat/useChat";
import { formatStallMoney } from "@/lib/stalls/currencies";
import { poundsToPence } from "@/lib/stalls/pricing";

export default function StallThreadPage() {
  const stall = useActiveStall();
  const say = useStallSay();
  const { threadId } = useParams<{ threadId: string }>();
  const { chat, error, load, act } = useChat(`/api/dashboard/stores/${stall.id}/stall-messages/${threadId}`);
  return (
    <>
      <StallPageHead
        title={chat?.buyerName ?? "Chat"}
        badge={chat?.itemTitle ?? say("About your stall")}
        back={{ href: "/dashboard/stall/messages", label: "Messages" }}
      />
      {!chat ? (
        <StallLoadState error={error || null} onRetry={() => void load()} />
      ) : (
        <div className="pc-sd-card pc-chat-panel">
          {chat.item ? (
            <div className="pc-chat-pinned">
              {chat.item.image ? (
                <img src={chat.item.image} alt="" className="pc-chat-item-photo" />
              ) : (
                <span className="pc-chat-item-photo" aria-hidden="true" />
              )}
              <div className="pc-chat-pinned-info">
                <div className="pc-chat-eyebrow">Pinned item</div>
                <strong>{chat.item.title}</strong>
                <p>
                  {formatStallMoney(poundsToPence(chat.item.pricePounds), chat.currency)}
                  {chat.item.sold ? " · Sold" : ""}
                </p>
              </div>
            </div>
          ) : null}
          <ChatThreadView chat={chat} role="seller" act={act} />
        </div>
      )}
    </>
  );
}
