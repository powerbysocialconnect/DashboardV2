"use client";

import type { StallSaleMark } from "@/lib/stalls/saleDisplay";
import React from "react";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import {
  formatCompactStallMoney,
  formatStallMoney,
  poundsToPence,
  stallHeadlinePrice,
  stallPostageLabel,
} from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";
import { StallBrandMark, StallIcon } from "./StallIcons";
import { StallReportSheet } from "./StallReportSheet";
import { siteWords } from "@/lib/stalls/siteWords";

/** Top bar: the stall's name, optional nav, the cart once it has something in it, and the sample label. */
export function StallMasthead({
  back = false,
  showSampleBadge = true,
  nav,
}: {
  back?: boolean;
  showSampleBadge?: boolean;
  nav?: React.ReactNode;
}) {
  const { name, homeHref, isSample, cart, look, isPreview, sectionStyle, lookbook, stall } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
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
      {nav ? <nav className="pc-stall-mast-nav" aria-label={say("Stall navigation")}>{nav}</nav> : null}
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
        {isSample && showSampleBadge ? <span className="pc-stall-demo-pill">{say(lookbook ? "Demo stall" : "Sample stall")}</span> : null}
      </div>
    </header>
  );
}

/** Report link on the left, our name on the right (Pro can remove it). */
export function StallFooter({ reportLabel, productId }: { reportLabel: string; productId?: string }) {
  const { look, hideBranding, isPreview, sectionStyle, lookbook, name } = useStall();
  const own = sectionStyle("footer");
  const [reportOpen, setReportOpen] = React.useState(false);
  const ownFill = look.colours.footerBg !== look.colours.background;
  return (
    <>
      <footer
        className="pc-stall-footer"
        data-pc-section="footer"
        data-editor-section={isPreview ? "footer" : undefined}
        data-fill={ownFill || own ? "own" : undefined}
        style={own}
      >
        {lookbook ? <span className="pc-stall-footer-name">{name}</span> : null}
        <div>
          <button type="button" className="pc-stall-report-link" onClick={() => setReportOpen(true)}>
            <StallIcon set={look.iconSet} name="report" />
            <span>{reportLabel}</span>
          </button>
        </div>
        {!hideBranding ? (
          <a
            href="https://www.pixeocommerce.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: "2px" }}
          >
            Made with <strong>PixeoCommerce</strong>
          </a>
        ) : null}
      </footer>
      <StallReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        productId={productId}
        title={reportLabel}
      />
    </>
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
export function StallPhoto({
  src,
  alt,
  className,
  sizes,
  loading,
  decoding = "async",
  fetchPriority,
  width,
  height,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  fetchPriority?: "high" | "low" | "auto";
  width?: number;
  height?: number;
}) {
  if (src) {
    const srcSet = stallPhotoSrcSet(src);
    return (
      <img
        className={className}
        src={src}
        srcSet={srcSet}
        sizes={srcSet ? sizes : undefined}
        alt={alt}
        loading={loading}
        decoding={decoding}
        fetchPriority={fetchPriority}
        width={width}
        height={height}
      />
    );
  }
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

/** "20% off", and when the seller set an end date, "Ends 5 Jan". Only shown while a stall sale is on. */
export function StallSaleBadge({ sale }: { sale?: StallSaleMark | null }) {
  if (!sale) return null;
  const ends = sale.endsAt
    ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(sale.endsAt))
    : null;
  return (
    <span className="pc-stall-sale-badge">
      Sale {sale.percent}% off{ends ? <small>Ends {ends}</small> : null}
    </span>
  );
}

/** The price on cards and pinned items: all-in first, then the item price and postage. */
export function StallPrice(props: {
  price: number;
  postage: number;
  was?: number | null;
  digital?: boolean;
  sale?: StallSaleMark | null;
  /** The item has variants with different prices, and this is the lowest. */
  from?: boolean;
}) {
  return (
    <>
      <StallSaleBadge sale={props.sale} />
      <StallPriceBody price={props.price} postage={props.postage} was={props.was} digital={props.digital} from={props.from} />
    </>
  );
}

function StallPriceBody({
  price,
  postage,
  was,
  digital = false,
  from = false,
}: {
  price: number;
  postage: number;
  was?: number | null;
  digital?: boolean;
  from?: boolean;
}) {
  const { stall, lookbook, exactPrices } = useStall();
  const fmt = exactPrices ? formatStallMoney : formatCompactStallMoney;
  const currency = normalizeStallCurrency(stall?.currency);
  // Admin switch per stall. Off: the headline is the item price and no fee wording shows.
  const bpOn = stall?.buyerProtection !== false;
  const { allInPence, itemPence } = stallHeadlinePrice(price, currency, bpOn);
  const wasAllInPence = was && was > price ? stallHeadlinePrice(was, currency, bpOn).allInPence : null;
    if (lookbook) {
    return (
      <div className="pc-stall-price-stack">
        <p className="pc-stall-price-headline">
          {from ? <span className="pc-stall-price-from">From </span> : null}
          <span className="pc-stall-price">{formatStallMoney(allInPence, currency)}</span>
          {wasAllInPence ? (
            <>
              {" "}
              <span className="pc-stall-was-price">
                <span className="sr-only">was </span>
                {formatStallMoney(wasAllInPence, currency)}
              </span>
            </>
          ) : null}
          {bpOn ? (
            <>
              {" "}
              <span className="pc-stall-price-incl">incl. Buyer Protection</span>
            </>
          ) : null}
        </p>
        <p className="pc-stall-price-postage">
          {poundsToPence(postage) > 0 ? "+ " : ""}
          {stallPostageLabel(postage, digital, currency)}
        </p>
        {bpOn ? (
          <p className="pc-stall-price-item">
            Item price {formatStallMoney(itemPence, currency)}
            {was && was > price ? (
              <>
                {" "}
                <span className="pc-stall-was-price">
                  <span className="sr-only">item price was </span>
                  {formatStallMoney(poundsToPence(was), currency)}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="pc-stall-price-stack">
      <p>
        {from ? <span className="pc-stall-price-from">From </span> : null}
        <span className="pc-stall-price">{fmt(allInPence, currency)}</span>
        {wasAllInPence ? (
          <>
            {" "}
            <span className="pc-stall-was-price">
              <span className="sr-only">was </span>
              {fmt(wasAllInPence, currency)}
            </span>
          </>
        ) : null}
        {bpOn ? (
          <>
            {" "}
            <span className="pc-stall-price-incl">incl. Buyer Protection</span>
          </>
        ) : null}
      </p>
      <p className="pc-stall-price-split">
        {bpOn ? (
          <>
            <span>
              {fmt(itemPence, currency)} item
              {was && was > price ? (
                <>
                  {" "}
                  <span className="pc-stall-was-price">
                    <span className="sr-only">item price was </span>
                    {fmt(poundsToPence(was), currency)}
                  </span>
                </>
              ) : null}
            </span>{" "}
          </>
        ) : null}
        <span>{postage > 0 ? "+ " : ""}{stallPostageLabel(postage, digital, currency)}</span>
      </p>
    </div>
  );
}
