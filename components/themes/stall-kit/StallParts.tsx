"use client";

import React from "react";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatCompactStallMoney, poundsToPence, stallHeadlinePrice, stallPostageLabel } from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { StallBrandMark, StallIcon } from "./StallIcons";

/** Top bar: the stall's name, the cart once it has something in it, and the sample label. */
export function StallMasthead({ back = false, showSampleBadge = true }: { back?: boolean; showSampleBadge?: boolean }) {
  const { name, homeHref, isSample, cart, look, isPreview, sectionStyle } = useStall();
  const own = sectionStyle("header");
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  return (
    <header
      className="pc-stall-mast"
      data-pc-section="header"
      data-editor-section={isPreview ? "header" : undefined}
      data-own-bg={own ? "true" : undefined}
      style={own}
    >
      {back ? (
        <a href={homeHref} className="pc-stall-mast-brand">
          <StallIcon set={look.iconSet} name="back" />
          <span>{name}</span>
        </a>
      ) : (
        <span className="pc-stall-mast-brand">
          <StallBrandMark />
          <span>{name}</span>
        </span>
      )}
      <div className="pc-stall-mast-right">
        {count > 0 ? (
          <button
            type="button"
            className="pc-stall-cart-trigger"
            onClick={() => cart.setOpen(true)}
            aria-label={`Open cart, ${count} ${count === 1 ? "item" : "items"}`}
          >
            <StallIcon set={look.iconSet} name="cart" />
            <span>{count}</span>
          </button>
        ) : null}
        {isSample && showSampleBadge ? <span className="pc-stall-demo-pill">Sample stall</span> : null}
      </div>
    </header>
  );
}

/** Report link on the left, our name on the right (Pro can remove it). */
export function StallFooter({ reportLabel }: { reportLabel: string }) {
  const { look, hideBranding, isPreview, sectionStyle } = useStall();
  const own = sectionStyle("footer");
  const [told, setTold] = React.useState(false);
  const ownFill = look.colours.footerBg !== look.colours.background;
  return (
    <footer
      className="pc-stall-footer"
      data-pc-section="footer"
      data-editor-section={isPreview ? "footer" : undefined}
      data-fill={ownFill || own ? "own" : undefined}
      style={own}
    >
      <div>
        <button type="button" className="pc-stall-report-link" onClick={() => setTold(true)}>
          <StallIcon set={look.iconSet} name="report" />
          <span>{reportLabel}</span>
        </button>
        {told ? (
          <p role="status">Reporting is not open yet, so nothing was sent.</p>
        ) : null}
      </div>
      {!hideBranding ? (
        <span>
          Made with <strong>PixeoCommerce</strong>
        </span>
      ) : null}
    </footer>
  );
}

export function StallAvatar({ className }: { className: string }) {
  const { avatar, name } = useStall();
  return avatar ? (
    <img className={className} src={avatar} alt={name} />
  ) : (
    <span className={`pc-stall-avatar-letter ${className}`} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** An item photo, or a plain tile when there is none. */
export function StallPhoto({ src, alt }: { src: string; alt: string }) {
  if (src) return <img src={src} alt={alt} />;
  return (
    <span className="pc-stall-photo-empty">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="9" cy="9" r="2" />
        <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
      </svg>
      No photo yet
    </span>
  );
}

/** The price on cards and pinned items: all-in first, then the item price and postage. */
export function StallPrice({
  price,
  postage,
  was,
  digital = false,
}: {
  price: number;
  postage: number;
  was?: number | null;
  digital?: boolean;
}) {
  const { stall } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const { allInPence, itemPence } = stallHeadlinePrice(price, currency);
  const wasAllInPence = was && was > price ? stallHeadlinePrice(was, currency).allInPence : null;
  return (
    <div className="pc-stall-price-stack">
      <p>
        <span className="pc-stall-price">{formatCompactStallMoney(allInPence, currency)}</span>
        {wasAllInPence ? (
          <>
            {" "}
            <span className="pc-stall-was-price">
              <span className="sr-only">was </span>
              {formatCompactStallMoney(wasAllInPence, currency)}
            </span>
          </>
        ) : null}{" "}
        <span className="pc-stall-price-incl">incl. Buyer Protection</span>
      </p>
      <p className="pc-stall-price-split">
        <span>
          {formatCompactStallMoney(itemPence, currency)} item
          {was && was > price ? (
            <>
              {" "}
              <span className="pc-stall-was-price">
                <span className="sr-only">item price was </span>
                {formatCompactStallMoney(poundsToPence(was), currency)}
              </span>
            </>
          ) : null}
        </span>{" "}
        <span>+ {stallPostageLabel(postage, digital, currency)}</span>
      </p>
    </div>
  );
}
