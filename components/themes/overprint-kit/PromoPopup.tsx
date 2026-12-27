"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useDialogKeys } from "@/components/themes/shared/useDialogKeys";
import { editable, kitHref, str } from "@/components/themes/shop-kit/shared";
import Icon from "./icons";
import { OPEN_OFFER, openOffer, useOffer } from "./offer";

const SESSION_KEY = "overprint_promo_seen_v1";
const ART = "/themes/overprint/promo/promo-art";

/** Corner button on product pages that opens the offer. */
export function PromoTab() {
  const { section, enabled, isPreview } = useOffer();
  const label = str(section.tabLabel).trim();
  if (!enabled || section.showTab === false || !label) return null;
  return (
    <button type="button" className="op-promo-corner-tab" onClick={openOffer} aria-haspopup="dialog" data-editor-section={isPreview ? "overprint_promo_popup" : undefined}>
      <span>{label}</span>
      <Icon name="plus" stroke={2} />
    </button>
  );
}

export default function PromoPopup() {
  const { section: s, code, enabled, isPreview } = useOffer();
  const getStoreLink = useStoreLink();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const delay = Number.isFinite(Number(s.delaySeconds)) ? Number(s.delaySeconds) : 4;

  const close = useCallback(() => {
    setOpen(false);
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* private windows may block storage */
    }
  }, []);
  useDialogKeys(open, dialogRef, close);

  useEffect(() => {
    if (!enabled) return;
    const show = () => setOpen(true);
    window.addEventListener(OPEN_OFFER, show);
    return () => window.removeEventListener(OPEN_OFFER, show);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || isPreview || delay <= 0) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY) === "1") return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      // Never interrupt a shopper who is already in the cart, search or another window.
      if (!document.querySelector('[aria-modal="true"], dialog[open]')) setOpen(true);
    }, delay * 1000);
    return () => window.clearTimeout(timer);
  }, [enabled, isPreview, delay]);

  if (!enabled || !open) return null;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* the code stays on screen to type by hand */
    }
  };
  const href = kitHref(s.buttonLink || "/collections/all", getStoreLink);
  const headline = str(s.headline).trim();

  return (
    <div className="op-promo-overlay" role="dialog" aria-modal="true" aria-label={headline || str(s.tabLabel, "Offer")} data-editor-section={isPreview ? "overprint_promo_popup" : undefined}>
      <div className="op-promo-backdrop" onClick={close} aria-hidden="true" />
      <div className="op-promo-dialog" ref={dialogRef} tabIndex={-1}>
        <picture className="op-promo-dialog__art" aria-hidden="true">
          <source media="(max-width: 767px)" srcSet={str(s.mobileImage) || `${ART}-350.svg`} />
          <img src={str(s.image) || `${ART}-610.svg`} alt="" />
        </picture>
        <button type="button" className="op-promo-close" onClick={close} aria-label="Close offer">
          <Icon name="close" />
        </button>
        <div className="op-promo-dialog__body">
          {str(s.eyebrow) ? (
            <div className="op-promo-eyebrow" {...editable(isPreview, "eyebrow")}>
              {str(s.eyebrow)}
            </div>
          ) : null}
          {headline ? (
            <h2 className="op-promo-title" data-text={headline} {...editable(isPreview, "headline")}>
              {headline}
            </h2>
          ) : null}
          {str(s.copy) ? (
            <p className="op-promo-copy" {...editable(isPreview, "copy")}>
              {str(s.copy)}
            </p>
          ) : null}
          {code ? (
            <button type="button" className="op-promo-code" onClick={copyCode} aria-label={`Copy discount code ${code}`} aria-live="polite">
              {copied ? str(s.copiedLabel, "COPIED") : code}
            </button>
          ) : null}
          {href && str(s.buttonLabel) ? (
            <Link href={href} className="op-btn-stamp op-btn-stamp--promo" onClick={close}>
              <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
              <Icon name="right" className="op-btn-arrow" />
            </Link>
          ) : null}
          {str(s.dismissLabel) ? (
            <button type="button" className="op-promo-dismiss" onClick={close} {...editable(isPreview, "dismissLabel")}>
              {str(s.dismissLabel)}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
