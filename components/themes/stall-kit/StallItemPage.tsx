"use client";

import React, { useRef, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import {
  BUYER_PROTECTION_LEGAL_NOTE,
  buyerProtectionFormulaLabel,
  calculateSingleItemTotals,
  formatStallMoney,
  poundsToPence,
  stallHeadlinePrice,
  stallPostageLabel,
} from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { StallContactSheet, type ContactMode } from "./StallContactSheet";
import { StallArrowRight, StallIcon } from "./StallIcons";
import { LookbookDetails, LookbookPhotoNav } from "./StallLookbook";
import { StallAvatar, StallFooter, StallMasthead, StallPhoto, StallPrice } from "./StallParts";

export interface StallItemPageProps {
  item: StallItemData;
  moreItems: Array<{ id: string; title: string; image: string; href: string; price: number; postage: number; was: number | null; digital: boolean }>;
  reviews?: Array<{ id: string; author: string; rating: number; body: string }>;
  /** A price the seller accepted for this buyer, opened from their private link. */
  acceptedOffer?: { pricePence: number; expiresAt: string; token: string } | null;
}

function Options({ label, values, value, onPick }: { label: string; values: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="pc-stall-option-label">{label}</p>
      <div className="pc-stall-option-row">
        {values.map((v) => (
          <button key={v} type="button" className="pc-stall-option" aria-pressed={v === value} onClick={() => onPick(v)}>
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

export function StallItemPage({ item, moreItems, reviews = [], acceptedOffer = null }: StallItemPageProps) {
  const { look, stall, name, location, homeHref, isSample, cart, lookbook } = useStall();
  const iconSet = look.iconSet;
  const slidesRef = useRef<HTMLDivElement | null>(null);
  const [activeSlide, setActiveSlide] = useState(0);
  // The lookbook's drop-downs start on the only choice there is.
  const [size, setSize] = useState(lookbook && item.sizes.length === 1 ? item.sizes[0] : "");
  const [colour, setColour] = useState(lookbook && item.colours.length === 1 ? item.colours[0] : "");
  const [notice, setNotice] = useState("");
  const [contactMode, setContactMode] = useState<ContactMode | null>(null);

  const currency = normalizeStallCurrency(stall?.currency);
  // An accepted offer replaces the item price everywhere on this page and in the cart.
  const pricePounds = acceptedOffer ? acceptedOffer.pricePence / 100 : item.pricePounds;
  const wasPounds = acceptedOffer ? item.pricePounds : item.wasPounds;
  const totals = calculateSingleItemTotals(pricePounds, item.postagePounds, currency);
  const photos = item.photos.length > 0 ? item.photos : [""];
  const facts = [
    ...item.facts,
    ...(item.facts.length === 0 && item.size ? [{ label: "Size", value: item.size }] : []),
    ...(item.facts.length === 0 && item.condition ? [{ label: "Condition", value: item.condition }] : []),
  ];
  const sold = item.stock <= 0;
  const stockLabel = sold ? "Sold" : item.oneOfOne || item.stock === 1 ? "1 available" : "In stock";
  const contact = stall?.trader ? stall.contact : null;

  function addToCart() {
    if (item.sizes.length > 0 && !size) return setNotice("Pick a size first.");
    if (item.colours.length > 0 && !colour) return setNotice("Pick a colour first.");
    setNotice("");
    cart.add({
      id: [item.id, size, colour].filter(Boolean).join("|"),
      name: item.title,
      pricePounds,
      postagePounds: item.postagePounds,
      image: photos[0],
      meta: [size || item.size ? `Size ${size || item.size}` : "", colour, item.condition].filter(Boolean).join(" · "),
      quantity: 1,
      oneOfOne: item.oneOfOne,
      // An offer is for one item.
      stock: acceptedOffer ? 1 : item.stock,
      digital: item.digital,
      ...(acceptedOffer ? { offerToken: acceptedOffer.token, offerExpiresAt: acceptedOffer.expiresAt } : {}),
    });
    cart.setOpen(true);
  }

  function showSlide(index: number) {
    setActiveSlide(index);
    const slide = slidesRef.current?.children[index] as HTMLElement | undefined;
    if (slide) slidesRef.current?.scrollTo({ left: slide.offsetLeft, behavior: "smooth" });
  }

  return (
    <div className="pc-stall-main">
      <StallMasthead back />
      {lookbook ? (
        <a href={homeHref} className="pc-stall-back-link">
          Back to the catalogue
        </a>
      ) : null}

      <div className="pc-stall-item-grid">
        <section className="pc-stall-gallery" aria-label="Item photos">
          <div
            ref={slidesRef}
            className="pc-stall-slides"
            tabIndex={0}
            onScroll={(e) => {
              const box = e.currentTarget;
              const index = Math.round(box.scrollLeft / (box.clientWidth || 1));
              if (index >= 0 && index < photos.length) setActiveSlide(index);
            }}
          >
            {photos.map((src, i) => (
              <figure key={`${src}-${i}`}>
                <StallPhoto src={src} alt={photos.length > 1 ? `${item.title}, photo ${i + 1}` : item.title} />
              </figure>
            ))}
          </div>
          {lookbook && photos.length > 1 ? (
            <LookbookPhotoNav active={activeSlide} count={photos.length} onShow={showSlide} />
          ) : null}
          {photos.length > 1 ? (
            <div className="pc-stall-thumbs">
              {photos.map((src, i) => (
                <button
                  key={`${src}-thumb-${i}`}
                  type="button"
                  className="pc-stall-thumb"
                  aria-label={`Show photo ${i + 1}`}
                  aria-pressed={i === activeSlide}
                  onClick={() => showSlide(i)}
                >
                  <img src={src} alt="" />
                </button>
              ))}
              <span className="pc-stall-mobile-note">Swipe for details</span>
              <span className="pc-stall-counter" aria-live="polite">
                {activeSlide + 1} / {photos.length}
              </span>
            </div>
          ) : null}
        </section>

        {lookbook ? (
          <LookbookDetails
            item={acceptedOffer ? { ...item, pricePounds, wasPounds } : item}
            facts={facts}
            size={size}
            colour={colour}
            onSize={setSize}
            onColour={setColour}
            onAdd={addToCart}
            notice={notice}
            onNotice={setNotice}
          />
        ) : (
        <section className="pc-stall-details">
          <div className="pc-stall-item-kicker">
            <span className="pc-stall-category-label">{item.category}</span>
            <span className="pc-stall-stock-pill">{stockLabel}</span>
          </div>
          <h1>{item.title}</h1>

          <div className="pc-stall-price-box">
            {acceptedOffer && !sold ? (
              <p className="pc-stall-notice" role="status">
                Your accepted price, held until{" "}
                <time dateTime={acceptedOffer.expiresAt} suppressHydrationWarning>
                  {new Intl.DateTimeFormat("en-GB", {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(acceptedOffer.expiresAt))}
                </time>
              </p>
            ) : null}
            <div className="pc-stall-total">
              {formatStallMoney(totals.itemSubtotalPence + totals.buyerProtectionPence, currency)}
              {wasPounds && wasPounds > pricePounds ? (
                <>
                  {" "}
                  <span className="pc-stall-was-price">
                    <span className="sr-only">Was </span>
                    {formatStallMoney(stallHeadlinePrice(wasPounds, currency).allInPence, currency)}
                  </span>
                </>
              ) : null}
            </div>
            <div className="pc-stall-total-label">
              incl. Buyer Protection <b>+ {stallPostageLabel(item.postagePounds, item.digital, currency)}</b>
            </div>
            <div className="pc-stall-price-line">
              <span>Item price</span>
              <b>
                {wasPounds && wasPounds > pricePounds ? (
                  <span className="pc-stall-was-price">
                    <span className="sr-only">Item price was </span>
                    {formatStallMoney(poundsToPence(wasPounds), currency)}
                  </span>
                ) : null}{" "}
                {formatStallMoney(totals.itemSubtotalPence, currency)}
              </b>
            </div>
            <div className="pc-stall-price-line">
              <span>Buyer Protection</span>
              <b>{formatStallMoney(totals.buyerProtectionPence, currency)}</b>
            </div>
            <small>{buyerProtectionFormulaLabel(currency)}</small>
            <div className="pc-stall-price-line">
              <span>
                Postage
                {item.postageService ? <small>{item.postageService}</small> : null}
              </span>
              <b>{formatStallMoney(totals.postagePence, currency)}</b>
            </div>
            <div className="pc-stall-price-line is-total">
              <span>Total with postage</span>
              <b>{formatStallMoney(totals.totalPence, currency)}</b>
            </div>
            <div className="pc-stall-price-tip">
              <StallIcon set={iconSet} name="info" />
              <span>{BUYER_PROTECTION_LEGAL_NOTE}</span>
            </div>
          </div>

          {item.sizes.length > 0 || item.colours.length > 0 ? (
            <div className="pc-stall-options">
              {item.sizes.length > 0 ? <Options label="Size" values={item.sizes} value={size} onPick={setSize} /> : null}
              {item.colours.length > 0 ? (
                <Options label="Colour" values={item.colours} value={colour} onPick={setColour} />
              ) : null}
            </div>
          ) : null}

          <div className="pc-stall-item-actions">
            <button type="button" className="pc-stall-btn is-primary" disabled={sold} onClick={addToCart}>
              <StallIcon set={iconSet} name={sold ? "sold" : "cart"} />
              {sold ? "Sold" : "Add to cart"}
            </button>
            {item.acceptOffers && !sold && !acceptedOffer ? (
              <button
                type="button"
                className="pc-stall-btn"
                onClick={() => setContactMode("offer")}
              >
                <StallIcon set={iconSet} name="offer" />
                Make an offer
              </button>
            ) : null}
            <button
              type="button"
              className="pc-stall-btn"
              onClick={() => setContactMode("message")}
            >
              <StallIcon set={iconSet} name="message" />
              Message seller
            </button>
          </div>
          {notice ? (
            <p className="pc-stall-notice" role="status">
              {notice}
            </p>
          ) : null}

          {facts.length > 0 ? (
            <dl className="pc-stall-facts">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}

          {item.description ? <p className="pc-stall-description">{item.description}</p> : null}

          {item.digital ? (
            <div className="pc-stall-digital-note">
              <span className="pc-stall-digital-badge">Includes digital download</span>
              <span>Download link sent after purchase, held 2 days.</span>
            </div>
          ) : null}
        </section>
        )}
      </div>

      <div className="pc-stall-seller-band">
        <section className="pc-stall-seller-card">
          <StallAvatar className="pc-stall-seller-avatar" />
          <div>
            <strong>{name}</strong>{" "}
            {lookbook && stall?.open !== false ? <span className="pc-stall-seller-open">Open</span> : null}
            {stall || isSample ? (
              <span className="pc-stall-trader-badge">
                {stall?.trader ? "Business seller" : "Private seller"}
              </span>
            ) : null}
            {location ? (
              <p>
                <StallIcon set={iconSet} name="location" /> {location}
              </p>
            ) : null}
            {contact ? (
              <p>{[contact.businessName, contact.address, contact.email, contact.phone].filter(Boolean).join(" · ")}</p>
            ) : null}
          </div>
          <a href={homeHref} className="pc-stall-report-link">
            Visit stall
            {lookbook ? <StallArrowRight /> : null}
          </a>
        </section>

        {lookbook && reviews.length === 0 ? null : (
        <section className="pc-stall-reviews-box">
          <h2>Buyer reviews</h2>
          {reviews.length === 0 ? (
            <p>No reviews yet</p>
          ) : (
            reviews.map((r) => (
              <p key={r.id}>
                <b>{r.rating} / 5</b> {r.body} {r.author}
              </p>
            ))
          )}
        </section>
        )}
      </div>

      {moreItems.length > 0 ? (
        <section className="pc-stall-more">
          <h2>More from this stall</h2>
          <div className="pc-stall-more-grid">
            {moreItems
              .filter((m) => !lookbook || m.title !== item.title)
              .slice(0, 3)
              .map((m) => (
              <a key={m.id} href={m.href} className="pc-stall-card">
                <figure>
                  <StallPhoto src={m.image} alt={m.title} />
                  <figcaption>{m.title}</figcaption>
                </figure>
                <StallPrice price={m.price} postage={m.postage} was={m.was} digital={m.digital} />
              </a>
            ))}
          </div>
        </section>
      ) : null}

      <StallContactSheet mode={contactMode} onClose={() => setContactMode(null)} item={item} />
      <StallFooter reportLabel="Report item" />
    </div>
  );
}
