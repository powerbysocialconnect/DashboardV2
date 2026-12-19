"use client";

import React from "react";
import { formatCompactGBP, formatGBP, poundsToPence, stallHeadlinePrice, stallPostageLabel } from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { StallBrandMark, StallIcon } from "./StallIcons";

/** Top bar: the stall's name, the cart once it has something in it, and the sample label. */
export function StallMasthead({ back = false, showSampleBadge = true }: { back?: boolean; showSampleBadge?: boolean }) {
  const { name, homeHref, isSample, cart, look, isPreview, sectionStyle, lookbook } = useStall();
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
          {lookbook ? null : <StallIcon set={look.iconSet} name="back" />}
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
        {isSample && showSampleBadge ? <span className="pc-stall-demo-pill">{lookbook ? "Demo stall" : "Sample stall"}</span> : null}
      </div>
    </header>
  );
}

/** Report link on the left, our name on the right (Pro can remove it). */
export function StallFooter({ reportLabel }: { reportLabel: string }) {
  const { look, hideBranding, isPreview, sectionStyle, lookbook, name } = useStall();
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
      {lookbook ? <span className="pc-stall-footer-name">{name}</span> : null}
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
  return src ? <img src={src} alt={alt} /> : <span className="pc-stall-photo-empty">No photo yet</span>;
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
  const { allInPence, itemPence } = stallHeadlinePrice(price);
  const wasAllInPence = was && was > price ? stallHeadlinePrice(was).allInPence : null;
  const { lookbook } = useStall();
  if (lookbook) {
    return (
      <div className="pc-stall-price-stack">
        <p className="pc-stall-price-headline">
          <span className="pc-stall-price">{formatGBP(allInPence)}</span>
          {wasAllInPence ? (
            <>
              {" "}
              <span className="pc-stall-was-price">
                <span className="sr-only">was </span>
                {formatGBP(wasAllInPence)}
              </span>
            </>
          ) : null}{" "}
          <span className="pc-stall-price-incl">incl. Buyer Protection</span>
        </p>
        <p className="pc-stall-price-postage">
          {poundsToPence(postage) > 0 ? "+ " : ""}
          {stallPostageLabel(postage, digital)}
        </p>
        <p className="pc-stall-price-item">
          Item price {formatGBP(itemPence)}
          {was && was > price ? (
            <>
              {" "}
              <span className="pc-stall-was-price">
                <span className="sr-only">item price was </span>
                {formatGBP(poundsToPence(was))}
              </span>
            </>
          ) : null}
        </p>
      </div>
    );
  }
  return (
    <div className="pc-stall-price-stack">
      <p>
        <span className="pc-stall-price">{formatCompactGBP(allInPence)}</span>
        {wasAllInPence ? (
          <>
            {" "}
            <span className="pc-stall-was-price">
              <span className="sr-only">was </span>
              {formatCompactGBP(wasAllInPence)}
            </span>
          </>
        ) : null}{" "}
        <span className="pc-stall-price-incl">incl. Buyer Protection</span>
      </p>
      <p className="pc-stall-price-split">
        <span>
          {formatCompactGBP(itemPence)} item
          {was && was > price ? (
            <>
              {" "}
              <span className="pc-stall-was-price">
                <span className="sr-only">item price was </span>
                {formatCompactGBP(poundsToPence(was))}
              </span>
            </>
          ) : null}
        </span>{" "}
        <span>+ {stallPostageLabel(postage, digital)}</span>
      </p>
    </div>
  );
}
