"use client";

import React, { useEffect, useRef, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { stallBagPostage } from "@/lib/stalls/shipping";
import {
  calculateStallOrderTotals,
  formatStallMoney,
  poundsToPence,
  stallHeadlinePrice,
} from "@/lib/stalls/pricing";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet, type ContactMode } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import { StallVariantSelects, useStallVariant } from "@/components/themes/stall-kit/StallVariantPicker";
import { RoseReverieHeader } from "./RoseReverieHeader";
import { siteWords } from "@/lib/stalls/siteWords";

export interface RoseMoreItem {
  id: string;
  title: string;
  image: string;
  href: string;
  price: number;
  postage: number;
}

export interface RoseReverieItemPageProps {
  item: StallItemData;
  moreItems: RoseMoreItem[];
  announcementEnabled: boolean;
  announcementText: string;
  categories: string[];
  sellerName: string;
}

export function RoseReverieItemPage({
  item,
  moreItems,
  announcementEnabled,
  announcementText,
  categories,
  sellerName,
}: RoseReverieItemPageProps) {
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
  const [zoomOpen, setZoomOpen] = useState(false);
  const zoomButtonRef = useRef<HTMLButtonElement | null>(null);
  const zoomCloseRef = useRef<HTMLButtonElement | null>(null);

  // The zoom dialog is aria-modal: focus starts on its close button, Tab stays inside,
  // and Escape closes it and returns focus to the zoom button.
  useEffect(() => {
    if (!zoomOpen) return;
    zoomCloseRef.current?.focus();
    function handleZoomKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setZoomOpen(false);
        zoomButtonRef.current?.focus();
      } else if (e.key === "Tab") {
        e.preventDefault();
        zoomCloseRef.current?.focus();
      }
    }
    document.addEventListener("keydown", handleZoomKey, true);
    return () => document.removeEventListener("keydown", handleZoomKey, true);
  }, [zoomOpen]);

  const rawSizes = item.sizes.length > 0 ? item.sizes : item.size ? [item.size] : isSample ? ["UK 10"] : [];
  const onlyOneSize = rawSizes.length === 1 && rawSizes[0].trim().toLowerCase() === "one size";
  const sizes = onlyOneSize ? [] : rawSizes;
  const colours = item.colours.length > 0 ? item.colours : isSample ? ["Rose pink"] : [];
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
              serviceName: "Standard",
              speed: "Standard" as const,
              tracked: true,
              priceMinor: 449,
              days: "2–3 working days",
            },
            {
              id: "exp-24",
              carrierName: "DPD",
              serviceName: "Express",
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
  const [demoNote, setDemoNote] = useState("");
  const [moreOffset, setMoreOffset] = useState(0);

  const headline = stallHeadlinePrice(effectivePricePounds, currency, bpEnabled);
  const totals = calculateStallOrderTotals(
    [{ pricePence: poundsToPence(effectivePricePounds), quantity: 1 }],
    bag.postageMinor,
    currency,
    bpEnabled
  );

  const postageLabel = activeService.serviceName.toLowerCase();
  const minPostageMinor = Math.min(...serviceOptions.map(bag.priceOf));
  const categoryLabel =
    item.category.toLowerCase() === "dresses"
      ? "Dresses & sets"
      : item.category || (isSample ? "Occasionwear" : "");

  function handleAddToCart() {
    if (isSold) return;
    if (hasVariants) {
      if (choice.prompt) {
        setDemoNote(choice.prompt);
        return;
      }
      setDemoNote("");
      cart.add(choice.cartLine());
      cart.setOpen(true);
      return;
    }
    if (sizes.length > 1 && !selectedSize) {
      setDemoNote("Pick a size first.");
      return;
    }
    setDemoNote("");
    cart.add({
      id: item.id,
      name: item.title,
      pricePounds: item.pricePounds,
      postagePounds: activeService.priceMinor / 100,
      image: photos[0] ?? "",
      meta: [selectedColour, selectedSize && selectedSize.toLowerCase() !== "one size" ? selectedSize : ""].filter(Boolean).join(" / "),
      quantity: 1,
      oneOfOne: item.oneOfOne,
      stock: item.stock,
      digital: item.digital,
      freePostage: item.freePostage,
    });
    // Add to cart never changes the postage choice; the buyer's choice is already saved on change.
    cart.setOpen(true);
  }

  return (
    <div className="rr-page rr-item-page">
      <RoseReverieHeader
        announcementEnabled={announcementEnabled}
        announcementText={announcementText}
        categories={categories}
        activeCategory={item.category || "All"}
        onSelectCategory={() => {
          window.location.href = `${homeHref}#rr-catalog`;
        }}
      />

      <main className="rr-item-main">
        <nav className="rr-breadcrumb" aria-label="Breadcrumb">
          <a href={homeHref}>{name}</a>
          <span aria-hidden="true">/</span>
          <a href={`${homeHref}#rr-catalog`}>Browse</a>
          <span aria-hidden="true">/</span>
          <span>{item.title}</span>
        </nav>

        <section className="rr-item-layout">
          {/* Gallery */}
          <div className="rr-gallery">
            <div className="rr-thumbs" role="tablist" aria-label="Product photos">
              {photos.map((src, i) => (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === safePhotoIdx}
                  className={`rr-thumb${i === safePhotoIdx ? " is-active" : ""}`}
                  onClick={() => setPhotoIdx(i)}
                >
                  <StallPhoto src={src} alt={`${item.title} view ${i + 1}`} />
                </button>
              ))}
            </div>

            <div className="rr-gallery-stage">
              <StallPhoto src={photos[safePhotoIdx] ?? ""} alt={item.title} />
              <span className="rr-gallery-counter">
                {safePhotoIdx + 1} / {photos.length}
              </span>
              <button
                type="button"
                ref={zoomButtonRef}
                className="rr-gallery-zoom"
                aria-label="Zoom photo"
                onClick={() => setZoomOpen(true)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" />
                  <path d="m20 20-4.2-4.2M11 8.5v5M8.5 11h5" />
                </svg>
              </button>
            </div>
          </div>

          {/* Purchase Column */}
          <div className="rr-buy">
            {categoryLabel ? <span className="rr-eyebrow">{categoryLabel}</span> : null}
            <h1 className="rr-item-title">{item.title}</h1>

            <div className="rr-price-block rr-item-price-block">
              <strong className="rr-item-price-main">
                {hasVariants && choice.view.from ? `From ${headline.formattedAllIn}` : headline.formattedAllIn}
              </strong>
              {bpEnabled ? <span className="rr-price-note">incl. Buyer Protection</span> : null}
              <span className="rr-price-note">
                {minPostageMinor > 0 ? `Postage from ${formatStallMoney(minPostageMinor, currency)}` : "Free postage"}
              </span>
              <span className="rr-price-note">Item price {headline.formattedItem}</span>
            </div>

            <hr className="rr-divider" />

            {hasVariants ? (
              <StallVariantSelects
                options={choice.view.options}
                onPick={(opt, val) => {
                  setDemoNote("");
                  choice.pick(opt, val);
                }}
              />
            ) : (
              <div className="rr-select-row">
                {sizes.length > 0 ? (
                  <label className="rr-field">
                    <span className="rr-field-label">Size</span>
                    <div className="rr-select-wrap">
                      <select
                        value={selectedSize}
                        onChange={(e) => {
                          setDemoNote("");
                          setSelectedSize(e.target.value);
                        }}
                        aria-label="Size"
                      >
                        {sizes.length > 1 ? <option value="">Select size</option> : null}
                        {sizes.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                ) : null}

                {colours.length > 0 ? (
                  <label className="rr-field">
                    <span className="rr-field-label">Colour</span>
                    <div className="rr-select-wrap rr-select-colour">
                      <span className="rr-colour-dot" aria-hidden="true" />
                      <select
                        value={selectedColour}
                        onChange={(e) => setSelectedColour(e.target.value)}
                        aria-label="Colour"
                      >
                        {colours.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                ) : null}
              </div>
            )}

            <fieldset className="rr-postage-group">
              <legend className="rr-field-label">Postage</legend>
              <div className="rr-postage-list">
                {serviceOptions.map((svc) => {
                  const checked = svc.id === activeService.id;
                  return (
                    <label
                      key={svc.id}
                      className={`rr-postage-option${checked ? " is-selected" : ""}`}
                    >
                      <span className="rr-postage-radio-wrap">
                        <input
                          type="radio"
                          name="rr-postage"
                          checked={checked}
                          onChange={() => {
                            if (hasSavedServices && postage) postage.select(svc.id);
                            else setLocalServiceId(svc.id);
                          }}
                        />
                        <span>{svc.serviceName}</span>
                      </span>
                      <span className="rr-postage-price">
                        {bag.priceOf(svc) === 0 ? "Free" : formatStallMoney(bag.priceOf(svc), currency)}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="rr-postage-total">
                <span>Total with {postageLabel} postage</span>
                <strong>{formatStallMoney(totals.totalPence, currency)}</strong>
              </div>
            </fieldset>

            <button
              type="button"
              className="rr-btn rr-btn-primary rr-btn-block"
              disabled={isSold}
              aria-disabled={isSold || undefined}
              onClick={handleAddToCart}
            >
              {isSold ? (hasVariants ? choice.view.stockLabel : "Sold") : "Add to cart"}
            </button>

            <div className="rr-secondary-actions">
              {!isSold ? (
                <button
                  type="button"
                  className="rr-btn rr-btn-outline"
                  onClick={() => (isDemo ? setDemoNote(DEMO_STALL_NOTE) : setContactMode("offer"))}
                >
                  Make an offer
                </button>
              ) : null}
              <button
                type="button"
                className="rr-btn rr-btn-outline"
                onClick={() => (isDemo ? setDemoNote(DEMO_STALL_NOTE) : setContactMode("message"))}
              >
                Message seller
              </button>
            </div>
            {demoNote ? (
              <p className="rr-inline-note" role="status">
                {demoNote}
              </p>
            ) : null}
          </div>
        </section>

        {/* Delivery & item details accordion */}
        <section className="rr-accordion">
          <button
            type="button"
            className="rr-accordion-trigger"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((v) => !v)}
          >
            <span>Delivery &amp; item details</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M5 12h14" />
              {detailsOpen ? null : <path d="M12 5v14" />}
            </svg>
          </button>
          {detailsOpen ? (
            <div className="rr-accordion-body">
              {item.description || isSample ? (
                <p>
                  {item.description ||
                    "Rose pink satin with a draped neckline and gathered waist."}
                </p>
              ) : null}
              <p className="rr-accordion-meta">
                {[selectedSize && selectedSize.toLowerCase() !== "one size" ? selectedSize : "", "Standard or express postage"]
                  .filter(Boolean)
                  .join(" / ")}
              </p>
            </div>
          ) : null}
        </section>

        {/* Sold by Maia row */}
        <section className="rr-sold-by">
          <div className="rr-sold-by-left">
            <div className="rr-seller-avatar rr-seller-avatar-sm">
              {avatar ? (
                <img src={avatar} alt={sellerName} />
              ) : (
                <span>{sellerName.charAt(0).toUpperCase()}</span>
              )}
            </div>
            <div>
              <strong>Sold by {sellerName}</strong>
              <p>
                {stall?.trader ? "Trader seller" : "Individual seller"}
                {location ? ` · ${location}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="rr-report-link"
            onClick={() => setReportOpen(true)}
          >
            Report item
          </button>
        </section>

        {/* More from this stall */}
        {moreItems.length > 0 ? (
          <section className="rr-more">
            <div className="rr-more-head">
              <h2>{say("More from this stall")}</h2>
              {moreItems.length > 2 ? (
                <div className="rr-more-arrows rr-mobile-only">
                  <button
                    type="button"
                    aria-label="Previous items"
                    onClick={() => setMoreOffset((v) => Math.max(0, v - 1))}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m15 18-6-6 6-6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Next items"
                    onClick={() =>
                      setMoreOffset((v) => Math.min(Math.max(0, moreItems.length - 2), v + 1))
                    }
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  </button>
                </div>
              ) : null}
            </div>

            <div className="rr-more-grid">
              {moreItems.slice(moreOffset, moreOffset + 3).map((m) => {
                const mh = stallHeadlinePrice(m.price, currency, bpEnabled);
                return (
                  <a key={m.id} href={m.href} className="rr-card">
                    <div className="rr-card-media rr-card-media-wide">
                      <StallPhoto src={m.image} alt={m.title} />
                    </div>
                    <h3 className="rr-card-title">{m.title}</h3>
                    <div className="rr-price-block">
                      <strong className="rr-price-main">{mh.formattedAllIn}</strong>
                      {bpEnabled ? (
                        <span className="rr-price-note">incl. Buyer Protection</span>
                      ) : null}
                      <span className="rr-price-note">
                        {m.postage > 0 ? `Postage from ${formatStallMoney(poundsToPence(m.postage), currency)}` : "Free postage"}
                      </span>
                      <span className="rr-price-note">Item price {mh.formattedItem}</span>
                    </div>
                  </a>
                );
              })}
            </div>
          </section>
        ) : null}
      </main>

      <footer className="rr-footer">
        <span className="rr-footer-brand">{name}</span>
        <div className="rr-footer-right">
          <span>{say("A stall by")} {sellerName}</span>
          {!hideBranding ? (
            <span>
              Made with{" "}
              <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
                PixeoCommerce
              </a>
            </span>
          ) : null}
        </div>
      </footer>

      {zoomOpen ? (
        <div className="rr-zoom-backdrop" role="dialog" aria-modal="true" aria-label="Zoomed photo" onClick={() => setZoomOpen(false)}>
          <div className="rr-zoom-frame" onClick={(e) => e.stopPropagation()}>
            <button ref={zoomCloseRef} type="button" className="rr-zoom-close" aria-label="Close zoom" onClick={() => setZoomOpen(false)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <img src={photos[safePhotoIdx] ?? ""} alt={item.title} />
          </div>
        </div>
      ) : null}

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
