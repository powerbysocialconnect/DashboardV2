"use client";

/** Parts of the opt-in "lookbook" layout (StallThemePresetOptions.lookbook). */

import React, { useId } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency, type StallCurrency } from "@/lib/stalls/currencies";
import { isNoHoldStall } from "@/lib/stalls/noHold";
import { DIGITAL_HOLD_DAYS, stallBagPostage, type SellerShippingService } from "@/lib/stalls/shipping";
import {
  buyerProtectionNote,
  buyerProtectionFormulaLabel,
  calculateBuyerProtectionPence,
  calculateSingleItemTotals,
  formatStallMoney,
  poundsToPence,
  stallHeadlinePrice,
  type StallOrderTotals,
} from "@/lib/stalls/pricing";
import { StallVariantSelects } from "./StallVariantPicker";
import type { StallChoiceOption } from "@/lib/stalls/itemChoice";
import { useStall, type StallCart } from "./StallContext";
import { StallArrowRight, StallIcon } from "./StallIcons";
import { StallPhoto } from "./StallParts";
import { siteWords } from "@/lib/stalls/siteWords";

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
  priceOf,
  selected,
  fallbackName,
  fallbackPence,
  currency,
  services,
}: {
  /** Quoted services for a store checkout; otherwise the stall's own. */
  services?: SellerShippingService[];
  label: string;
  priceOf: (service: SellerShippingService) => number;
  selected: SellerShippingService | null;
  fallbackName?: string;
  fallbackPence: number;
  currency: StallCurrency;
}) {
  const { postage } = useStall();
  const group = useId();
  const list = services ?? postage?.services ?? [];
  const options = list.length
    ? list.map((service) => ({
        id: service.id,
        name: stallServiceName(service),
        speed: service.speed,
        tracked: service.tracked,
        pence: priceOf(service),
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

export function LookbookDetails({
  item,
  facts,
  from,
  stockLabel,
  options,
  onPick,
  onAdd,
  notice,
  onMessage,
  onOffer,
}: {
  item: StallItemData;
  facts: Array<{ label: string; value: string }>;
  /** What is left to pick changes the price. */
  from: boolean;
  stockLabel: string;
  options: StallChoiceOption[];
  onPick: (option: string, value: string) => void;
  onAdd: () => void;
  notice: string;
  onMessage: () => void;
  /** Left out when offers are off, or one is already accepted. */
  onOffer?: () => void;
}) {
  const { look, stall, postage, storeId, itemRef } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  // Admin switch per stall. Off: headline = item price, no fee wording.
  const bpOn = stall?.buyerProtection !== false;
  const money = (pence: number) => formatStallMoney(pence, currency);
  const bag = stallBagPostage([{ ...item, quantity: 1 }], postage ?? stall?.shipping, 0, currency);
  const service = bag.service;
  const totals = calculateSingleItemTotals(item.pricePounds, bag.postageMinor / 100, currency, bpOn);
  const onSale = Boolean(item.wasPounds && item.wasPounds > item.pricePounds);
  const sold = item.stock <= 0;

  return (
    <section className="pc-stall-details">
      <div className="pc-stall-item-kicker">
        <span className="pc-stall-category-label">{item.ref || itemRef?.(item) || item.category}</span>
        {sold || item.stock === 1 ? (
          <span className="pc-stall-stock-pill">{stockLabel}</span>
        ) : null}
      </div>
      <h1>{item.title}</h1>
      {item.description ? <p className="pc-stall-description">{item.description}</p> : null}

      <div className="pc-stall-price-box">
        <div>
          <div className="pc-stall-total">
            {from ? <span className="pc-stall-price-from">From </span> : null}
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
          {bag.state.kind === "got" ? <div className="pc-stall-total-label">Free postage</div> : null}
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

      <StallVariantSelects options={options} onPick={onPick} />

      {item.digital ? (
        <p className="pc-stall-digital-note">Digital download. The link is sent after purchase.{isNoHoldStall(storeId) ? "" : ` We hold the seller's payment usually for ${DIGITAL_HOLD_DAYS} days.`}</p>
      ) : (
        <PostagePicker
          label="Postage"
          priceOf={bag.priceOf}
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
          {sold ? stockLabel : "Add to cart"}
          {sold ? null : <StallArrowRight />}
        </button>
        <button type="button" className="pc-stall-btn" onClick={onMessage}>
          <StallIcon set={look.iconSet} name="message" />
          Message
        </button>
        {onOffer && !sold ? (
          <button type="button" className="pc-stall-btn" onClick={onOffer}>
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
            {buyerProtectionNote(storeId)}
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
  priceOf,
  postageNote,
  hasPhysical,
  waiver,
  busy,
  checkoutMessage,
  onCheckout,
  discountBox,
  services,
}: {
  services?: SellerShippingService[];
  cart: StallCart;
  stallName: string;
  business: boolean;
  totals: StallOrderTotals;
  currency: StallCurrency;
  service: SellerShippingService | null;
  priceOf: (service: SellerShippingService) => number;
  /** How much more to spend for free postage, when the stall has an offer. */
  postageNote: string;
  hasPhysical: boolean;
  waiver: { accepted: boolean; set: (accepted: boolean) => void } | null;
  busy: boolean;
  checkoutMessage: string;
  onCheckout: () => void;
  /** The discount code field, when this stall has codes. */
  discountBox?: React.ReactNode;
}) {
  const { stall, storeId } = useStall();
  const bpOn = stall?.buyerProtection !== false;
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
          label={siteWords(Boolean(stall?.storeCheckout))("Postage for this stall")}
          services={services}
          priceOf={priceOf}
          selected={service}
          fallbackPence={totals.postagePence}
          currency={currency}
        />
      ) : null}
      {postageNote ? (
        <p className="pc-stall-postage-note" role="status">
          {postageNote}
        </p>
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
              {buyerProtectionNote(storeId)}
              <br />
              The {buyerProtectionFormulaLabel(currency).split(" + ")[1].replace(" per order", "")} fee is included in the first item&apos;s displayed price.
            </div>
          </>
        ) : null}
        {hasPhysical ? (
          <div className="pc-stall-drawer-line">
            <dt>{stallServiceName(service)}</dt>
            <dd>{postagePrice(totals.postagePence, currency)}</dd>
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
