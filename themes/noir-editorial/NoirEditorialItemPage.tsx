"use client";

import React, { useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import {
  calculateStallOrderTotals,
  formatStallMoney,
  poundsToPence,
  stallHeadlinePrice,
} from "@/lib/stalls/pricing";
import { stallBagPostage } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet, type ContactMode } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import { StallVariantPicker, useStallVariant } from "@/components/themes/stall-kit/StallVariantPicker";
import { NoirEditorialHeader } from "./NoirEditorialHeader";
import { siteWords } from "@/lib/stalls/siteWords";

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export interface NoirMoreItem {
  id: string;
  title: string;
  image: string;
  href: string;
  price: number;
  postage: number;
  colour?: string;
}

export interface NoirEditorialItemPageProps {
  item: StallItemData;
  moreItems: NoirMoreItem[];
  categories: string[];
  homeLabel?: string;
  itemsLabel?: string;
  allLabel?: string;
}

export function NoirEditorialItemPage({
  item,
  moreItems,
  categories,
  homeLabel,
  itemsLabel,
  allLabel,
}: NoirEditorialItemPageProps) {
  const { name, location, avatar, homeHref, stall, cart, hideBranding, postage, isSample, isDemo } = useStall();
  const say = siteWords(Boolean(stall?.storeCheckout));
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;

  const hasVariants = Boolean(item.variants?.length && item.options?.length);
  const [photoIdx, setPhotoIdx] = useState(0);
  const choice = useStallVariant(item, { onPhoto: (idx) => setPhotoIdx(idx) });
  const photos =
    hasVariants && choice.view.photos.length > 0
      ? choice.view.photos
      : item.photos.length > 0
        ? item.photos
        : [""];
  const safePhotoIdx = photoIdx >= 0 && photoIdx < photos.length ? photoIdx : 0;

  const sizes = item.sizes.length > 0 ? item.sizes : item.size ? [item.size] : isSample ? ["XS", "S", "M", "L"] : [];
  const showSizePicker =
    sizes.length > 1 || (sizes.length === 1 && sizes[0].trim().toLowerCase() !== "one size");
  const colours = item.colours.length > 0 ? item.colours : isSample ? ["Black"] : [];
  const [selectedSize, setSelectedSize] = useState(sizes.length === 1 ? sizes[0] : "");
  const [selectedColour, setSelectedColour] = useState(colours[0] ?? "");
  const isSold = hasVariants ? choice.view.sold : !isSample && item.stock <= 0;
  const effectivePricePounds = hasVariants ? choice.view.pricePounds : item.pricePounds;

  const serviceOptions =
    postage?.services && postage.services.length > 0
      ? postage.services
      : isSample
        ? [
            {
              id: "std-48",
              carrierName: "Royal Mail",
              serviceName: "Standard tracked",
              speed: "Standard" as const,
              tracked: true,
              priceMinor: 349,
              days: "2–3 working days",
            },
            {
              id: "exp-24",
              carrierName: "DPD",
              serviceName: "Express tracked",
              speed: "Express" as const,
              tracked: true,
              priceMinor: 795,
              days: "Next working day",
            },
          ]
        : [
            {
              id: "default-postage",
              carrierName: "",
              serviceName: item.postageService || "Standard",
              speed: "Standard" as const,
              tracked: true,
              priceMinor: poundsToPence(item.postagePounds),
              days: "",
            },
          ];

  // With real stall services, the buyer's saved choice (postage.selectedId) is the only source,
  // so a choice saved elsewhere shows here. It loads after the first render, so it is never
  // copied into local state. Sample pages with no services keep a local choice.
  const hasSavedServices = Boolean(postage?.services && postage.services.length > 0);
  const [localServiceId, setLocalServiceId] = useState(serviceOptions[0].id);
  const selectedServiceId = hasSavedServices ? (postage?.selectedId ?? "") : localServiceId;
  // The same sum as the cart. With no saved services the item's own postage stands in as Standard.
  const bag = stallBagPostage(
    [{ ...item, pricePounds: effectivePricePounds, quantity: 1 }],
    { services: serviceOptions, freeOverMinor: postage?.freeOverMinor, selectedId: selectedServiceId },
    0,
    currency
  );
  const activeService = bag.service ?? serviceOptions[0];

  const [detailsOpen, setDetailsOpen] = useState(true);
  const [contactMode, setContactMode] = useState<ContactMode | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareNote, setShareNote] = useState("");

  const headline = stallHeadlinePrice(effectivePricePounds, currency, bpEnabled);
  const itemSubtotalMinor = poundsToPence(effectivePricePounds);
  // While an offer is on, the price line says so whichever service is picked below.
  const linePostageMinor = bag.state.kind === "got" ? 0 : bag.postageMinor;
  const totals = calculateStallOrderTotals(
    [{ pricePence: itemSubtotalMinor, quantity: 1 }],
    bag.postageMinor,
    currency,
    bpEnabled
  );

  function handleAddToCart() {
    if (isSold) return;
    if (hasVariants) {
      if (choice.prompt) {
        setShareNote(choice.prompt);
        return;
      }
      setShareNote("");
      cart.add(choice.cartLine());
      cart.setOpen(true);
      return;
    }
    if (showSizePicker && sizes.length > 1 && !selectedSize) {
      setShareNote("Pick a size first.");
      return;
    }
    setShareNote("");
    cart.add({
      id: item.id,
      name: item.title,
      pricePounds: item.pricePounds,
      postagePounds: activeService.priceMinor / 100,
      image: photos[0] ?? "",
      meta: [selectedColour, selectedSize && selectedSize.toLowerCase() !== "one size" ? selectedSize : ""].filter(Boolean).join(" · "),
      quantity: 1,
      oneOfOne: item.oneOfOne,
      stock: item.stock,
      digital: item.digital,
      freePostage: item.freePostage,
    });
    // Add to cart never changes the postage choice; the buyer's choice is already saved on change.
    cart.setOpen(true);
  }

  async function handleShare() {
    if (isDemo) {
      setShareNote(DEMO_STALL_NOTE);
      return;
    }
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch {
        // cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied.");
    } catch {
      setShareNote("Copy the address bar link.");
    }
  }

  const thumbLabel = (idx: number) => {
    if (isSample) {
      if (idx === 0) return "Front view";
      if (idx === 1) return "Back view";
      if (idx === 2) return "Zip detail";
    }
    return `Photo ${idx + 1}`;
  };

  return (
    <div className={`ne-page ne-item-page${isSample ? " is-sample" : ""}`}>
      <NoirEditorialHeader
        categories={categories}
        activeCategory={item.category || "All"}
        backHref={homeHref}
        homeLabel={homeLabel}
        itemsLabel={itemsLabel}
        allLabel={allLabel}
        onSelectCategory={() => {
          window.location.href = `${homeHref}#ne-catalog`;
        }}
        onShare={handleShare}
      />

      <main className="ne-item-main">
        <nav className="ne-breadcrumb" aria-label="Breadcrumb">
          <a href={homeHref}>{name}</a>
          <span aria-hidden="true">/</span>
          <span>{item.category || "Items"}</span>
        </nav>

        <section className="ne-item-grid">
          <div className="ne-gallery">
            {photos.length > 1 ? (
              <div className="ne-thumbs" role="tablist" aria-label="Item photos">
                {photos.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    role="tab"
                    aria-selected={i === safePhotoIdx}
                    className={`ne-thumb${i === safePhotoIdx ? " is-active" : ""}`}
                    onClick={() => setPhotoIdx(i)}
                  >
                    <StallPhoto src={src} alt={`${item.title} ${thumbLabel(i)}`} />
                    <span>{thumbLabel(i)}</span>
                  </button>
                ))}
              </div>
            ) : null}

            <div className="ne-gallery-stage">
              <StallPhoto src={photos[safePhotoIdx] ?? ""} alt={item.title} />
              <span className="ne-gallery-counter">
                {safePhotoIdx + 1} / {photos.length}
              </span>
              {photos.length > 1 ? (
                <button
                  type="button"
                  className="ne-gallery-next"
                  aria-label="Next photo"
                  onClick={() => setPhotoIdx((safePhotoIdx + 1) % photos.length)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>

          <div className="ne-buy">
            <span className="ne-eyebrow">{isSample ? "Two-piece set" : item.category || "Item"}</span>
            <h1 className="ne-item-title">{item.title}</h1>
            {item.description ? <p className="ne-item-lead">{truncateAtWord(item.description, 140)}</p> : null}

            <div className="ne-price-block">
              <strong className="ne-item-price-main">
                {hasVariants && choice.view.from ? `From ${headline.formattedAllIn}` : headline.formattedAllIn}
              </strong>
              {bpEnabled ? <span className="ne-price-note">incl. Buyer Protection</span> : null}
              <span className="ne-price-note">
                {linePostageMinor === 0
                  ? "Free postage"
                  : `+ ${formatStallMoney(linePostageMinor, currency)} postage`}
              </span>
              <span className="ne-price-note">{headline.formattedItem} item price</span>
            </div>

            <hr className="ne-divider" />

            {hasVariants ? (
              <StallVariantPicker
                options={choice.view.options}
                onPick={(opt, val) => {
                  setShareNote("");
                  choice.pick(opt, val);
                }}
              />
            ) : (
              <>
                {colours.length > 1 ? (
                  <div className="ne-size-group">
                    <span className="ne-field-label">Colour</span>
                    <div className="ne-size-grid">
                      {colours.map((col) => (
                        <button
                          key={col}
                          type="button"
                          className={`ne-size-btn${col === selectedColour ? " is-active" : ""}`}
                          aria-pressed={col === selectedColour}
                          onClick={() => setSelectedColour(col)}
                        >
                          {col}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : selectedColour ? (
                  <div className="ne-colour-row">
                    <span className="ne-colour-dot" aria-hidden="true" />
                    <span>{selectedColour}</span>
                  </div>
                ) : null}

                {showSizePicker ? (
                  <div className="ne-size-group">
                    <span className="ne-field-label">Select size</span>
                    <div className="ne-size-grid">
                      {sizes.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`ne-size-btn${s === selectedSize ? " is-active" : ""}`}
                          aria-pressed={s === selectedSize}
                          onClick={() => {
                            setShareNote("");
                            setSelectedSize(s);
                          }}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            )}

            <fieldset className="ne-postage-group">
              <legend className="ne-field-label">Postage</legend>
              <div className="ne-postage-list">
                {serviceOptions.map((svc) => {
                  const checked = svc.id === activeService.id;
                  return (
                    <label
                      key={svc.id}
                      className={`ne-postage-option${checked ? " is-selected" : ""}`}
                    >
                      <span className="ne-postage-radio">
                        <input
                          type="radio"
                          name="ne-postage"
                          checked={checked}
                          onChange={() => {
                            if (hasSavedServices && postage) postage.select(svc.id);
                            else setLocalServiceId(svc.id);
                          }}
                        />
                        <span>{svc.serviceName}</span>
                      </span>
                      <span className="ne-postage-price">
                        {bag.priceOf(svc) === 0 ? "Free" : formatStallMoney(bag.priceOf(svc), currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="ne-postage-total">
                <span>Total with {activeService.serviceName.toLowerCase()} postage</span>
                <strong>{formatStallMoney(totals.totalPence, currency)}</strong>
              </div>
            </fieldset>

            <button
              type="button"
              className="ne-btn ne-btn-primary ne-btn-block"
              disabled={isSold}
              aria-disabled={isSold || undefined}
              onClick={handleAddToCart}
            >
              {isSold ? (
                <span>{hasVariants ? choice.view.stockLabel : "Sold"}</span>
              ) : (
                <>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M6 8h12l1 12H5L6 8Z" />
                    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                  </svg>
                  <span>Add to cart</span>
                </>
              )}
            </button>

            <div className="ne-secondary-actions">
              <button type="button" className="ne-btn ne-btn-outline" onClick={() => (isDemo ? setShareNote(DEMO_STALL_NOTE) : setContactMode("message"))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>Message seller</span>
              </button>
              <button type="button" className="ne-btn ne-btn-outline ne-btn-icon" aria-label="Share item" onClick={handleShare}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="18" cy="5" r="2.5" />
                  <circle cx="6" cy="12" r="2.5" />
                  <circle cx="18" cy="19" r="2.5" />
                  <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
                </svg>
              </button>
            </div>
            {shareNote ? <p className="ne-inline-note" role="status">{shareNote}</p> : null}

            <section className="ne-accordion">
              <button
                type="button"
                className="ne-accordion-trigger"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((v) => !v)}
              >
                <span>Delivery &amp; item details</span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={detailsOpen ? "m4 6 4 4 4-4" : "m4 10 4-4 4 4"} />
                </svg>
              </button>
              {detailsOpen ? (
                <div className="ne-accordion-body">
                  <p>
                    {serviceOptions
                      .map((s) => `${s.serviceName} ${formatStallMoney(s.priceMinor, currency)}`)
                      .join(" · ")}
                  </p>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
              ) : null}
            </section>

            <section className="ne-sold-by">
              <div className="ne-sold-by-left">
                <div className="ne-seller-mark">
                  {avatar ? <img src={avatar} alt={name} /> : <span>{name.charAt(0).toUpperCase()}</span>}
                </div>
                <div>
                  <strong>{name}</strong>
                  <p>
                    {location ? `${location} · ` : ""}
                    {stall?.trader ? "Trader seller" : "Individual seller"}
                  </p>
                </div>
              </div>
              <button type="button" className="ne-report-link" onClick={() => setReportOpen(true)}>
                Report item
              </button>
            </section>
          </div>
        </section>

        {moreItems.length > 0 ? (
          <section className="ne-more">
            <h2 className="ne-section-title">{say("More from this stall")}</h2>
            <div className="ne-more-grid">
              {moreItems.map((m) => {
                const mh = stallHeadlinePrice(m.price, currency, bpEnabled);
                return (
                  <a key={m.id} href={m.href} className="ne-more-card">
                    <div className="ne-more-media">
                      <StallPhoto src={m.image} alt={m.title} />
                    </div>
                    <div className="ne-more-copy">
                      <h3>{m.title}</h3>
                      {m.colour ? <p className="ne-more-meta">{m.colour}</p> : null}
                      <div className="ne-price-block">
                        <strong className="ne-price-main">{mh.formattedAllIn}</strong>
                        {bpEnabled ? <span className="ne-price-note">incl. Buyer Protection</span> : null}
                        <span className="ne-price-note">
                          {m.postage > 0 ? `+ ${formatStallMoney(poundsToPence(m.postage), currency)} postage` : "Free postage"}
                        </span>
                        <span className="ne-price-note">{mh.formattedItem} item price</span>
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}
      </main>

      <footer className="ne-footer">
        <span>{name}</span>
        {!hideBranding ? (
          <span>
            Made with{" "}
            <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              PixeoCommerce
            </a>
          </span>
        ) : null}
      </footer>

      <StallContactSheet
        mode={contactMode}
        onClose={() => setContactMode(null)}
        item={
          hasVariants ? choice.contactItem : item
        }
        onResume={hasVariants ? choice.selectVariant : undefined}
      />
      <StallReportSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        productId={item.id}
        title="Report item"
      />
    </div>
  );
}
