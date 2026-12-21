"use client";

/** Parts of the opt-in "lookbook" layout (StallThemePresetOptions.lookbook). */

import React, { useId } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency, type StallCurrency } from "@/lib/stalls/currencies";
import { computeCartPostageMinor, type SellerShippingService } from "@/lib/stalls/shipping";
import {
  BUYER_PROTECTION_LEGAL_NOTE,
  buyerProtectionFormulaLabel,
  calculateBuyerProtectionPence,
  calculateSingleItemTotals,
  formatStallMoney,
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

/** What a seller with no saved services charges; checkout uses the same words. */
const FALLBACK_SERVICE = "Standard domestic postage";

/** "Royal Mail" + "Tracked 48" reads as one name; a courier already in the service name is not repeated. */
export const stallServiceName = (service: SellerShippingService | null, fallback = "") =>
  !service
    ? fallback || FALLBACK_SERVICE
    : service.serviceName.toLowerCase().startsWith(service.carrierName.toLowerCase())
      ? service.serviceName
      : `${service.carrierName} ${service.serviceName}`;

const postagePrice = (pence: number, currency: StallCurrency) =>
  pence > 0 ? formatStallMoney(pence, currency) : "Free";

function PostagePicker({
  label,
  subtotalMinor,
  selected,
  fallbackName,
  fallbackPence,
  currency,
}: {
  label: string;
  subtotalMinor: number;
  selected: SellerShippingService | null;
  fallbackName?: string;
  fallbackPence: number;
  currency: StallCurrency;
}) {
  const { postage } = useStall();
  const group = useId();
  const options = postage?.services.length
    ? postage.services.map((service) => ({
        id: service.id,
        name: stallServiceName(service),
        speed: service.speed,
        tracked: service.tracked,
        pence: computeCartPostageMinor(service, subtotalMinor, postage.freeOverMinor),
      }))
    : [{ id: "", name: stallServiceName(null, fallbackName), speed: null, tracked: null, pence: fallbackPence }];

  return (
    <fieldset className="pc-stall-postage">
      <legend className="pc-stall-option-label">{label}</legend>
      {options.map((option) => (
        <label key={option.id} className="pc-stall-postage-card">
          <input
            type="radio"
            name={group}
            checked={option.id === (selected?.id ?? "")}
            onChange={() => postage?.select(option.id)}
          />
          <span>
            <strong>{option.name}</strong>
            {option.speed ? (
              <span className="pc-stall-postage-tags">
                <span>{option.speed}</span>
                <span className="pc-stall-postage-tag">{option.tracked ? "Tracked" : "Untracked"}</span>
              </span>
            ) : null}
          </span>
          <b>{postagePrice(option.pence, currency)}</b>
        </label>
      ))}
    </fieldset>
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
  const { look, stall, postage } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  // Admin switch per stall. Off: headline = item price, no fee wording.
  const bpOn = stall?.buyerProtection !== false;
  const money = (pence: number) => formatStallMoney(pence, currency);
  const itemMinor = poundsToPence(item.pricePounds);
  const service = item.digital
    ? null
    : postage?.services.find((s) => s.id === postage.selectedId) ?? postage?.services[0] ?? null;
  const totals = calculateSingleItemTotals(
    item.pricePounds,
    service
      ? computeCartPostageMinor(service, itemMinor, postage?.freeOverMinor ?? null) / 100
      : item.postagePounds,
    currency,
    bpOn
  );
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
            {money(totals.itemSubtotalPence + totals.buyerProtectionPence)}
            {onSale ? (
              <>
                {" "}
                <span className="pc-stall-was-price">
                  <span className="sr-only">Was </span>
                  {money(stallHeadlinePrice(item.wasPounds ?? 0, currency, bpOn).allInPence)}
                </span>
              </>
            ) : null}
          </div>
          {bpOn ? <div className="pc-stall-total-label">incl. Buyer Protection</div> : null}
        </div>
        {bpOn ? (
        <p className="pc-stall-price-item">
          Item price{" "}
          {onSale ? (
            <span className="pc-stall-was-price">
              <span className="sr-only">was </span>
              {money(poundsToPence(item.wasPounds ?? 0))}
            </span>
          ) : null}{" "}
          <b>{money(totals.itemSubtotalPence)}</b>
        </p>
        ) : null}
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
        <PostagePicker
          label="Postage"
          subtotalMinor={itemMinor}
          selected={service}
          fallbackName={item.postageService}
          fallbackPence={totals.postagePence}
          currency={currency}
        />
      )}

      <div className="pc-stall-grand-total" aria-live="polite">
        <div>
          <strong>{item.digital ? "Total" : "Total with selected postage"}</strong>
          {bpOn ? <span>Includes Buyer Protection</span> : null}
        </div>
        <b>{money(totals.totalPence)}</b>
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

      {bpOn ? (
        <details className="pc-stall-protection">
          <summary>
            <b>Buyer Protection</b>
            <span>What is this?</span>
          </summary>
          <p>
            {money(totals.buyerProtectionPence)} on this item ({buyerProtectionFormulaLabel(currency)}).{" "}
            {BUYER_PROTECTION_LEGAL_NOTE}
          </p>
        </details>
      ) : null}
    </section>
  );
}

export function LookbookCartBody({
  cart,
  stallName,
  business,
  totals,
  currency,
  service,
  subtotalMinor,
  hasPhysical,
  waiver,
  busy,
  checkoutMessage,
  onCheckout,
  discountBox,
}: {
  cart: StallCart;
  stallName: string;
  business: boolean;
  totals: StallOrderTotals;
  currency: StallCurrency;
  service: SellerShippingService | null;
  subtotalMinor: number;
  hasPhysical: boolean;
  waiver: { accepted: boolean; set: (accepted: boolean) => void } | null;
  busy: boolean;
  checkoutMessage: string;
  onCheckout: () => void;
  /** The discount code field, when this stall has codes. */
  discountBox?: React.ReactNode;
}) {
  const bpOn = useStall().stall?.buyerProtection !== false;
  // Each row carries the protection it adds to the order, so the rows add up to the total exactly
  // and the fixed per-order fee sits on the first row only.
  const linePence = cart.items.map((item) => poundsToPence(item.pricePounds) * item.quantity);
  const protectionUpTo = (count: number) =>
    calculateBuyerProtectionPence(linePence.slice(0, count).reduce((sum, pence) => sum + pence, 0), bpOn);
  const money = (pence: number) => formatStallMoney(pence, currency);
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
              <b>{money(allInPence)}</b>
              {bpOn ? <span>incl. Buyer Protection</span> : null}
              {bpOn ? <span>Item price {money(itemPence)}</span> : null}
              <button type="button" aria-label={`Remove ${item.name}`} onClick={() => cart.remove(item.id)}>
                Remove
              </button>
            </div>
          </article>
        ))}
      </section>

      {/* One parcel per stall: one service for the whole order. */}
      {hasPhysical ? (
        <PostagePicker
          label="Postage for this stall"
          subtotalMinor={subtotalMinor}
          selected={service}
          fallbackPence={totals.postagePence}
          currency={currency}
        />
      ) : null}

      {waiver ? (
        <label className="pc-stall-waiver">
          <input type="checkbox" checked={waiver.accepted} onChange={(e) => waiver.set(e.target.checked)} />
          <span>
            UK buyers only at launch. I consent to immediate digital delivery and waive my 14-day cancellation right once
            the download starts.
          </span>
        </label>
      ) : null}

      {discountBox}

      <dl className="pc-stall-drawer-totals" aria-label="Order totals">
        <div className="pc-stall-drawer-line">
          <dt>Item subtotal</dt>
          <dd>{money(totals.itemSubtotalPence)}</dd>
        </div>
        {totals.discountPence > 0 ? (
          <div className="pc-stall-drawer-line">
            <dt>Discount</dt>
            <dd>-{money(totals.discountPence)}</dd>
          </div>
        ) : null}
        {bpOn ? (
          <>
            <div className="pc-stall-drawer-line">
              <dt>
                Buyer Protection <small>({buyerProtectionFormulaLabel(currency)})</small>
              </dt>
              <dd>{money(totals.buyerProtectionPence)}</dd>
            </div>
            <div className="pc-stall-drawer-note">
              {BUYER_PROTECTION_LEGAL_NOTE}
              <br />
              The {buyerProtectionFormulaLabel(currency).split(" + ")[1].replace(" per order", "")} fee is included in the first item&apos;s displayed price.
            </div>
          </>
        ) : null}
        {hasPhysical ? (
          <div className="pc-stall-drawer-line">
            <dt>{stallServiceName(service)}</dt>
            <dd>{money(totals.postagePence)}</dd>
          </div>
        ) : null}
        <div className="pc-stall-drawer-line is-total">
          <dt>Total</dt>
          <dd aria-live="polite">{money(totals.totalPence)}</dd>
        </div>
      </dl>

      {checkoutMessage ? (
        <p className="pc-stall-drawer-note" role="status">
          {checkoutMessage}
        </p>
      ) : null}

      <div className="pc-stall-drawer-foot">
        <button type="button" className="pc-stall-btn is-primary" disabled={busy} onClick={onCheckout}>
          {busy ? "Opening checkout…" : "Checkout"}
          <StallArrowRight />
        </button>
      </div>
    </>
  );
}
