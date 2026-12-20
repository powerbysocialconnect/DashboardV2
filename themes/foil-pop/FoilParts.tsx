"use client";

import React, { useState } from "react";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence, stallHeadlinePrice } from "@/lib/stalls/pricing";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";

const PATHS = {
  arrow: "M4 12h15M13 6l6 6-6 6",
  back: "M20 12H5M11 6l-6 6 6 6",
  bag: "M6 8h12l1 12H5L6 8ZM9 10V7a3 3 0 0 1 6 0v3",
  chat: "M4 5h16v11H9l-5 4V5ZM8 9h8M8 12h5",
  chevronDown: "m6 9 6 6 6-6",
  chevronUp: "m6 15 6-6 6 6",
  close: "M6 6l12 12M18 6 6 18",
  menu: "M4 7h16M4 12h16M4 17h16",
  minus: "M6 12h12",
  plus: "M6 12h12M12 6v12",
  share: "M9 11l6-4M9 13l6 4M6.5 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.5 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM17.5 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5",
} as const;

/**
 * The owner's wording. A cleared field stays empty; a missing one starts as the demo word,
 * or the neutral word on a real stall.
 */
export const worded = (value: unknown, demo: string, live: string, real: boolean) =>
  typeof value === "string" ? value.trim() : real ? live : demo;

/** The stall photo, or the first letter of its name when there is none. */
export function FoilAvatar({ src, name }: { src: string; name: string }) {
  if (src) return <img src={src} alt="" />;
  return (
    <span className="fp-avatar" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function FoilIcon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="fp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** All-in price first; the plain item price shows underneath only while a Buyer Protection fee is in it. */
export function FoilPrice({ price, postage, was, digital, large }: { price: number; postage: number; was?: number | null; digital?: boolean; large?: boolean }) {
  const { stall } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpOn = stall?.buyerProtection !== false;
  const head = stallHeadlinePrice(price, currency, bpOn);
  const old = was ? stallHeadlinePrice(was, currency, bpOn).formattedAllIn : "";
  return (
    <div className={`fp-price${large ? " is-large" : ""}`}>
      <div className="fp-price-head">
        <strong>{head.formattedAllIn}</strong>
        {old ? <s>{old}</s> : null}
        {bpOn ? <span className="fp-price-bp">incl. Buyer Protection</span> : null}
      </div>
      {digital ? (
        <span>Digital download</span>
      ) : postage > 0 ? (
        <span>+ {formatStallMoney(poundsToPence(postage), currency)} postage</span>
      ) : (
        <span>Free postage</span>
      )}
      {bpOn ? <span className="fp-price-item">{head.formattedItem} item price</span> : null}
    </div>
  );
}

/** Copies or shares a link and says what happened. */
export function useShareLink() {
  const { isDemo } = useStall();
  const [notice, setNotice] = useState("");
  const copy = async (url: string) => {
    if (isDemo) {
      setNotice(DEMO_STALL_NOTE);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      setNotice(`Copy this link: ${url}`);
    }
  };
  const share = async (title: string, url: string) => {
    if (isDemo) {
      setNotice(DEMO_STALL_NOTE);
      return;
    }
    if (typeof navigator.share !== "function") return copy(url);
    try {
      await navigator.share({ title, url });
    } catch {
      // The buyer closed the share sheet.
    }
  };
  return { notice, setNotice, copy, share };
}
