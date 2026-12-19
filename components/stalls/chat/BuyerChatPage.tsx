"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowUpRight, MessageSquareText } from "lucide-react";
import { productPath } from "@/lib/products/handle";
import { ChatThreadView } from "./ChatThreadView";
import { useChat } from "./useChat";
import "./chat.css";

function StallsBrandMark() {
  return (
    <span className="pc-chat-brand-mark" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M3 5h3v14H3zm7 0h3v14h-3zm7 0h4v14h-4z" />
      </svg>
    </span>
  );
}

/** The buyer's side of a chat, matching Iris's Conversation View. Opened from the private link in an email. */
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

  const itemMeta = chat?.item
    ? [chat.stallName, chat.item.size ? `Size ${chat.item.size}` : ""].filter(Boolean).join(" · ")
    : chat?.stallName ?? "";

  return (
    <div className="pc-chat-page" style={vars as CSSProperties}>
      <header className="pc-chat-top">
        <a href={stallHref} className="pc-chat-brand">
          <StallsBrandMark />
          <span>Stalls</span>
          <span className="pc-chat-brand-secondary">PixeoCommerce</span>
        </a>
        <span className="pc-chat-top-label">Private chat</span>
      </header>

      <main className="pc-chat-buyer-wrap">
        <aside className="pc-chat-context" aria-label="Conversation summary">
          <div className="pc-chat-eyebrow">Stalls messages</div>
          <h2>One conversation</h2>
          <p>Ask about the item, agree a price and come back here to see the reply.</p>
          {chat ? (
            <div className="pc-chat-context-partner">
              <MessageSquareText className="pc-chat-ico" aria-hidden="true" />
              <div>
                <strong>{chat.stallName}</strong>
                {chat.itemTitle ? <p>{chat.itemTitle}</p> : null}
              </div>
            </div>
          ) : null}
        </aside>

        <section className="pc-chat-thread">
          <header className="pc-chat-thread-head">
            <div className="pc-chat-thread-head-left">
              <a href={stallHref} className="pc-chat-btn is-quiet pc-chat-icon" aria-label="Back to stall">
                <ArrowLeft className="pc-chat-ico" aria-hidden="true" />
              </a>
              <div>
                <h1>{chat?.stallName ?? "Your chat"}</h1>
                <p>Conversation</p>
              </div>
            </div>
            <span className="pc-chat-role-label">Buyer view</span>
          </header>

          {chat?.item ? (
            <div className="pc-chat-pinned">
              {chat.item.image ? (
                <img src={chat.item.image} alt={chat.item.title} className="pc-chat-item-photo" />
              ) : (
                <span className="pc-chat-item-photo" aria-hidden="true" />
              )}
              <div className="pc-chat-pinned-info">
                <div className="pc-chat-eyebrow">Pinned item</div>
                <strong>{chat.item.title}</strong>
                <p>{itemMeta}</p>
              </div>
              {itemHref ? (
                <a href={itemHref} className="pc-chat-btn">
                  <ArrowUpRight className="pc-chat-ico" aria-hidden="true" />
                  View item
                </a>
              ) : null}
            </div>
          ) : null}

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
              <button type="button" className="pc-chat-btn is-primary" onClick={() => void load()}>
                Try again
              </button>
            </div>
          ) : (
            <p className="pc-chat-state" role="status">
              Loading your chat...
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
