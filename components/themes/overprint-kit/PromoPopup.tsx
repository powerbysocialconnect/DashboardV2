"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, str, useKitSection } from "@/components/themes/shop-kit/shared";

const SESSION_KEY = "overprint_promo_seen_v1";

export default function PromoPopup() {
  const s = useKitSection("overprint_promo_popup");
  const { isPreview, settings } = useStorefront();
  const getStoreLink = useStoreLink();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const code = str(s.code).trim();
  // On a live store, popup & tab stay hidden until the owner configures a real discount code
  const hasRealOffer = Boolean(isPreview || (code && settings?.hasActiveDiscount !== false));
  const enabled = s.enabled !== false && hasRealOffer;
  const delaySec = Number.isFinite(Number(s.delaySeconds)) ? Number(s.delaySeconds) : 4;
  const showTab = enabled && s.showTab !== false;

  useEffect(() => {
    if (!enabled || isPreview || delaySec <= 0) return;
    let seen = false;
    try {
      seen = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) return;
    const t = window.setTimeout(() => setOpen(true), delaySec * 1000);
    return () => window.clearTimeout(t);
  }, [enabled, isPreview, delaySec]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  const copyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };

  if (!enabled) return null;

  const btnHref = kitHref(s.buttonLink || "/collections/all", getStoreLink);
  const bgDesktop = str(s.image) || "/themes/overprint/promo/promo-art-610.svg";
  const bgMobile = str(s.mobileImage) || "/themes/overprint/promo/promo-art-350.svg";

  return (
    <>
      {showTab && !open ? (
        <button
          type="button"
          className="op-promo-tab"
          onClick={() => setOpen(true)}
          aria-label={`Open ${str(s.tabLabel) || "offer"} popup`}
          data-editor-section={isPreview ? "overprint_promo_popup" : undefined}
        >
          <span>{str(s.tabLabel) || "20% OFF"}</span>
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      {open ? (
        <div
          className="op-promo-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="op-promo-title"
          data-editor-section={isPreview ? "overprint_promo_popup" : undefined}
        >
          <div className="op-promo-backdrop" onClick={close} aria-hidden="true" />
          <div className="op-promo-dialog" ref={dialogRef} tabIndex={-1}>
            <picture className="op-promo-art" aria-hidden="true">
              <source media="(max-width: 767px)" srcSet={bgMobile} />
              <img src={bgDesktop} alt="" />
            </picture>
            <button type="button" className="op-promo-close" onClick={close} aria-label="Close offer">
              <X size={20} strokeWidth={1.7} aria-hidden="true" />
            </button>
            <div className="op-promo-body">
              {str(s.eyebrow) ? (
                <div className="op-promo-eyebrow" {...editable(isPreview, "eyebrow")}>
                  {str(s.eyebrow)}
                </div>
              ) : null}
              <h2 className="op-promo-title" id="op-promo-title" {...editable(isPreview, "headline")}>
                {str(s.headline) || "20% OFF"}
              </h2>
              {str(s.copy) ? (
                <p className="op-promo-copy" {...editable(isPreview, "copy")}>
                  {str(s.copy)}
                </p>
              ) : null}
              {code ? (
                <button type="button" className="op-promo-code" onClick={copyCode} aria-label={`Copy discount code ${code}`}>
                  {copied ? "COPIED" : code}
                </button>
              ) : null}
              {btnHref && str(s.buttonLabel) ? (
                <Link href={btnHref} className="op-btn op-btn--promo" onClick={close}>
                  <span {...editable(isPreview, "buttonLabel")}>{str(s.buttonLabel)}</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              ) : null}
              <button type="button" className="op-promo-dismiss" onClick={close}>
                {str(s.dismissLabel) || "No thanks"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
