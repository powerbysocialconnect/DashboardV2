"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { productPath } from "@/lib/products/handle";
import { ChatThreadView } from "./ChatThreadView";
import { useChat } from "./useChat";
import "./chat.css";

/** The buyer's side of a chat, in the stall's own colours. Opened from the private link in an email. */
export function BuyerChatPage({
  threadId,
  token,
  vars,
}: {
  threadId: string;
  token: string;
  vars: Record<string, string>;
}) {
  const { chat, error, load, act } = useChat(`/api/stalls/chat/${threadId}?k=${encodeURIComponent(token)}`, { k: token });
  // On the live site the item page is on the stall's own address.
  const [onPlatform, setOnPlatform] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOnPlatform(window.location.hostname.endsWith("pixeocommerce.com")), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const origin = chat && onPlatform ? `https://${chat.subdomain}.pixeocommerce.com` : "";
  const prefix = chat && !onPlatform ? `/store/${chat.subdomain}` : "";
  const itemHref = chat?.item ? `${origin}${prefix}${productPath(chat.item)}` : null;
  const stallHref = chat ? `${origin}${prefix || "/"}` : "/";

  return (
    <div className="pc-chat-page" style={vars as CSSProperties}>
      <header className="pc-chat-head">
        {chat?.item?.image ? <img src={chat.item.image} alt="" /> : null}
        <div>
          <h1>{chat?.stallName ?? "Your chat"}</h1>
          {chat?.itemTitle ? (
            itemHref ? (
              <a href={itemHref}>{chat.itemTitle}</a>
            ) : (
              <p>{chat.itemTitle}</p>
            )
          ) : chat ? (
            <a href={stallHref}>Visit the stall</a>
          ) : null}
        </div>
      </header>
      <main className="pc-chat-main">
        {chat ? (
          <ChatThreadView
            chat={chat}
            role="buyer"
            act={act}
            buyHref={itemHref && !chat.item?.sold ? `${itemHref}?offer=${encodeURIComponent(token)}` : null}
          />
        ) : error ? (
          <div className="pc-chat-state" role="alert">
            <p>{error}</p>
            <button type="button" className="pc-chat-btn" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="pc-chat-state" role="status">
            Loading your chat...
          </p>
        )}
      </main>
    </div>
  );
}
