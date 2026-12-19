"use client";

/** Parts of the opt-in "lookbook" layout (StallThemePresetOptions.lookbook). */

import React from "react";
import type { StallItemData } from "@/lib/stalls/item";
import {
  BUYER_PROTECTION_FORMULA_LABEL,
  BUYER_PROTECTION_LEGAL_NOTE,
  calculateBuyerProtectionPence,
  calculateSingleItemTotals,
  formatGBP,
  poundsToPence,
  stallHeadlinePrice,
  type StallOrderTotals,
} from "@/lib/stalls/pricing";
import { useStall, type StallCart } from "./StallContext";
import { StallArrowRight, StallIcon } from "./StallIcons";
import { StallPhoto } from "./StallParts";

const two = (n: number) => String(n).padStart(2, "0");

export function LookbookPhotoNav({ active, count, onShow }: { active: number; count: number; onShow: (i: number) => void }) {
  return (
    <div className="pc-stall-photo-nav">
      <span aria-live="polite">
        {two(active + 1)} / {two(count)} photos
      </span>
      <button type="button" aria-label="Previous photo" disabled={active === 0} onClick={() => onShow(active - 1)}>
        <span className="pc-stall-flip">
          <StallArrowRight />
        </span>
      </button>
      <button type="button" aria-label="Next photo" disabled={active >= count - 1} onClick={() => onShow(active + 1)}>
        <StallArrowRight />
      </button>
    </div>
  );
}

/** A seller sets one postage service per item, so it shows as the one selected choice. */
function PostageCard({ label, service, pence }: { label: string; service: string; pence: number }) {
  return (
    <div className="pc-stall-postage">
      <p className="pc-stall-option-label">{label}</p>
      <div className="pc-stall-postage-card">
        <span className="pc-stall-postage-dot" aria-hidden="true" />
        <span>{service || (pence > 0 ? "Postage" : "Free postage")}</span>
        <b>{formatGBP(pence)}</b>
      </div>
    </div>
  );
}

function Choice({ label, values, value, onPick }: { label: string; values: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <label>
      <span className="pc-stall-option-label">{label}</span>
      <select value={value} onChange={(e) => onPick(e.target.value)}>
        {values.length > 1 ? <option value="">Choose</option> : null}
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}

export function LookbookDetails({
  item,
  facts,
  size,
  colour,
  onSize,
  onColour,
  onAdd,
  notice,
  onNotice,
}: {
  item: StallItemData;
  facts: Array<{ label: string; value: string }>;
  size: string;
  colour: string;
  onSize: (v: string) => void;
  onColour: (v: string) => void;
  onAdd: () => void;
  notice: string;
  onNotice: (text: string) => void;
}) {
  const { look } = useStall();
  const totals = calculateSingleItemTotals(item.pricePounds, item.postagePounds);
  const onSale = Boolean(item.wasPounds && item.wasPounds > item.pricePounds);
  const sold = item.stock <= 0;

  return (
    <section className="pc-stall-details">
      <div className="pc-stall-item-kicker">
        <span className="pc-stall-category-label">{item.category}</span>
        {sold || item.stock === 1 ? (
          <span className="pc-stall-stock-pill">{sold ? "Sold" : "1 available"}</span>
        ) : null}
      </div>
      <h1>{item.title}</h1>
      {item.description ? <p className="pc-stall-description">{item.description}</p> : null}

      <div className="pc-stall-price-box">
        <div>
          <div className="pc-stall-total">
            {formatGBP(totals.itemSubtotalPence + totals.buyerProtectionPence)}
            {onSale ? (
              <>
                {" "}
                <span className="pc-stall-was-price">
                  <span className="sr-only">Was </span>
                  {formatGBP(stallHeadlinePrice(item.wasPounds ?? 0).allInPence)}
                </span>
              </>
            ) : null}
          </div>
          <div className="pc-stall-total-label">incl. Buyer Protection</div>
        </div>
        <p className="pc-stall-price-item">
          Item price{" "}
          {onSale ? (
            <span className="pc-stall-was-price">
              <span className="sr-only">was </span>
              {formatGBP(poundsToPence(item.wasPounds ?? 0))}
            </span>
          ) : null}{" "}
          <b>{formatGBP(totals.itemSubtotalPence)}</b>
        </p>
      </div>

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

      {item.sizes.length > 0 || item.colours.length > 0 ? (
        <div className="pc-stall-options">
          {item.sizes.length > 0 ? <Choice label="Size" values={item.sizes} value={size} onPick={onSize} /> : null}
          {item.colours.length > 0 ? <Choice label="Colour" values={item.colours} value={colour} onPick={onColour} /> : null}
        </div>
      ) : null}

      {item.digital ? (
        <p className="pc-stall-digital-note">Digital download. The link is sent after purchase, held 2 days.</p>
      ) : (
        <PostageCard label="Postage" service={item.postageService} pence={totals.postagePence} />
      )}

      <div className="pc-stall-grand-total">
        <div>
          <strong>Total with postage</strong>
          <span>Includes Buyer Protection</span>
        </div>
        <b>{formatGBP(totals.totalPence)}</b>
      </div>

      <div className="pc-stall-item-actions">
        <button type="button" className="pc-stall-btn is-primary" disabled={sold} onClick={onAdd}>
          {sold ? "Sold" : "Add to cart"}
          {sold ? null : <StallArrowRight />}
        </button>
        <button
          type="button"
          className="pc-stall-btn"
          onClick={() => onNotice("Messages are not open yet, so nothing was sent.")}
        >
          <StallIcon set={look.iconSet} name="message" />
          Message
        </button>
        {item.acceptOffers && !sold ? (
          <button
            type="button"
            className="pc-stall-btn"
            onClick={() => onNotice("Offers are not open yet, so nothing was sent.")}
          >
            Make an offer
          </button>
        ) : null}
      </div>
      {notice ? (
        <p className="pc-stall-notice" role="status">
          {notice}
        </p>
      ) : null}

      <details className="pc-stall-protection">
        <summary>
          <b>Buyer Protection</b>
          <span>What is this?</span>
        </summary>
        <p>
          {formatGBP(totals.buyerProtectionPence)} on this item ({BUYER_PROTECTION_FORMULA_LABEL}).{" "}
          {BUYER_PROTECTION_LEGAL_NOTE}
        </p>
      </details>
    </section>
  );
}

export function LookbookCartBody({
  cart,
  stallName,
  business,
  totals,
  checkoutNotice,
  onCheckout,
}: {
  cart: StallCart;
  stallName: string;
  business: boolean;
  totals: StallOrderTotals;
  checkoutNotice: boolean;
  onCheckout: () => void;
}) {
  // Each row carries the protection it adds to the order, so the rows add up to the total exactly
  // and the fixed per-order fee sits on the first row only.
  const linePence = cart.items.map((item) => poundsToPence(item.pricePounds) * item.quantity);
  const protectionUpTo = (count: number) =>
    calculateBuyerProtectionPence(linePence.slice(0, count).reduce((sum, pence) => sum + pence, 0));
  const rows = cart.items.map((item, i) => ({
    item,
    itemPence: linePence[i],
    allInPence: linePence[i] + protectionUpTo(i + 1) - protectionUpTo(i),
  }));

  return (
    <>
      <div className="pc-stall-drawer-seller">
        <h2>{stallName}</h2>
        <span>{business ? "Business seller" : "Private seller"}</span>
      </div>
      <section className="pc-stall-drawer-items" aria-label="Items in your cart">
        {rows.map(({ item, itemPence, allInPence }) => (
          <article key={item.id} className="pc-stall-drawer-item">
            <StallPhoto src={item.image} alt={item.name} />
            <div>
              <h3>{item.name}</h3>
              {item.meta ? <p className="pc-stall-drawer-meta">{item.meta}</p> : null}
              {item.oneOfOne ? (
                <p className="pc-stall-drawer-meta">Qty 1 · One of one</p>
              ) : (
                <div className="pc-stall-stepper">
                  <button
                    type="button"
                    aria-label={`Decrease quantity for ${item.name}`}
                    disabled={item.quantity <= 1}
                    onClick={() => cart.setQuantity(item.id, item.quantity - 1)}
                  >
                    −
                  </button>
                  <output>{item.quantity}</output>
                  <button
                    type="button"
                    aria-label={`Increase quantity for ${item.name}`}
                    disabled={item.quantity >= (item.stock ?? 99)}
                    onClick={() => cart.setQuantity(item.id, item.quantity + 1)}
                  >
                    +
                  </button>
                </div>
              )}
            </div>
            <div className="pc-stall-drawer-price">
              <b>{formatGBP(allInPence)}</b>
              <span>incl. Buyer Protection</span>
              <span>Item price {formatGBP(itemPence)}</span>
              <button type="button" aria-label={`Remove ${item.name}`} onClick={() => cart.remove(item.id)}>
                Remove
              </button>
            </div>
          </article>
        ))}
      </section>

      {/* One parcel per stall: the dearest item's postage is what gets charged. */}
      <PostageCard label="Postage for this stall" service="" pence={totals.postagePence} />

      <dl className="pc-stall-drawer-totals" aria-label="Order totals">
        <div className="pc-stall-drawer-line">
          <dt>Item subtotal</dt>
          <dd>{formatGBP(totals.itemSubtotalPence)}</dd>
        </div>
        <div className="pc-stall-drawer-line">
          <dt>
            Buyer Protection <small>({BUYER_PROTECTION_FORMULA_LABEL})</small>
          </dt>
          <dd>{formatGBP(totals.buyerProtectionPence)}</dd>
        </div>
        <div className="pc-stall-drawer-note">
          {BUYER_PROTECTION_LEGAL_NOTE}
          <br />
          The 50p fee is included in the first item&apos;s displayed price.
        </div>
        <div className="pc-stall-drawer-line">
          <dt>Postage</dt>
          <dd>{formatGBP(totals.postagePence)}</dd>
        </div>
        <div className="pc-stall-drawer-line is-total">
          <dt>Total</dt>
          <dd>{formatGBP(totals.totalPence)}</dd>
        </div>
      </dl>

      {checkoutNotice ? (
        <p className="pc-stall-drawer-note" role="status">
          Checkout is not open yet, so nothing was charged. Your cart is kept on this device.
        </p>
      ) : null}

      <div className="pc-stall-drawer-foot">
        <button type="button" className="pc-stall-btn is-primary" onClick={onCheckout}>
          Checkout
          <StallArrowRight />
        </button>
      </div>
    </>
  );
}
