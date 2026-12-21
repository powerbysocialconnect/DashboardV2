"use client";

import { useEffect, useState } from "react";
import { productPath } from "@/lib/products/handle";
import { ChatThreadView } from "@/components/stalls/chat/ChatThreadView";
import { useChat } from "@/components/stalls/chat/useChat";
import { ItemPhoto } from "./BuyIcon";

/** One chat inside the buyer account. Same data and rules as the private chat page. */
export function BuyingChat({ threadId, token }: { threadId: string; token: string }) {
  const { chat, error, load, act } = useChat(`/api/stalls/chat/${threadId}?k=${encodeURIComponent(token)}`, { k: token });
  // On the live site the item page is on the stall's own address.
  const [onPlatform, setOnPlatform] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOnPlatform(window.location.hostname.endsWith("pixeocommerce.com")), 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!chat) {
    return (
      <section className="pc-buy-chat is-waiting">
        {error ? (
          <div role="alert">
            <p className="pc-buy-chat-state">Could not load this chat</p>
            <p className="pc-buy-hint">{error}</p>
            <button type="button" className="pc-buy-btn" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : (
          <p className="pc-buy-chat-state" role="status">
            Loading your chat...
          </p>
        )}
      </section>
    );
  }

  const base = onPlatform ? `https://${chat.subdomain}.pixeocommerce.com` : `/store/${chat.subdomain}`;
  const itemHref = chat.item ? `${base}${productPath(chat.item)}` : null;
  const title = chat.item?.title || chat.itemTitle;

  return (
    <section className="pc-buy-chat" aria-label={`Chat with ${chat.stallName}`}>
      <ChatThreadView
        chat={chat}
        role="buyer"
        look="buying"
        act={act}
        buyHref={itemHref && !chat.item?.sold ? `${itemHref}?offer=${encodeURIComponent(token)}` : null}
        head={
          <>
            <ItemPhoto src={chat.item?.image} size={56} />
            <div>
              <a href={base}>{chat.stallName}</a>
              {title ? itemHref ? <a href={itemHref}>{title}</a> : <span>{title}</span> : null}
            </div>
          </>
        }
      />
    </section>
  );
}
