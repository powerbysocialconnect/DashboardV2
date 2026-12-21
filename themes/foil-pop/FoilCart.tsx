"use client";

import React, { useEffect, useRef, useState } from "react";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import {
  BUYER_PROTECTION_LEGAL_NOTE,
  buyerProtectionFormulaLabel,
  calculateStallOrderTotals,
  formatStallMoney,
  poundsToPence,
} from "@/lib/stalls/pricing";
import { computeCartPostageMinor } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallDiscountBox, useStallDiscount, useStallDiscountMode } from "@/components/themes/stall-kit/StallDiscount";
import { buildStallCheckoutBody } from "@/components/themes/stall-kit/discountMode";
import { FoilPostage } from "./FoilItemPage";
import { FoilAvatar, FoilIcon } from "./FoilParts";

export interface FoilCartText {
  cartHeading: string;
  checkoutLabel: string;
  postageHeading: string;
  emptyHeading: string;
  keepBrowsingLabel: string;
}

/**
 * Foil Pop's own cart drawer. Same rules and checkout call as the shared drawer; it has its own
 * layout and shares the postage choice with the item page.
 */
export function FoilCart({ text }: { text: FoilCartText }) {
  const { cart } = useStall();
  return cart.open ? <OpenCart text={text} /> : null;
}

function OpenCart({ text }: { text: FoilCartText }) {
  const { cart, name, avatar, postage, stall, isPreview, isSample, isDemo } = useStall();
  const { items, setOpen, setQuantity, remove } = cart;
  const currency = normalizeStallCurrency(stall?.currency);
  const bpOn = stall?.buyerProtection !== false;
  const [waiver, setWaiver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const panel = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab" || !panel.current) return;
      const stops = panel.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], input:not([disabled])");
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [setOpen]);

  const hasDigital = items.some((i) => i.digital === true);
  const hasPhysical = items.some((i) => i.digital !== true);
  const count = items.reduce((sum, i) => sum + Math.max(1, i.quantity), 0);
  const subtotal = items.reduce((sum, i) => sum + poundsToPence(i.pricePounds) * Math.max(1, i.quantity), 0);
  const services = hasPhysical ? postage?.services ?? [] : [];
  const service = services.find((s) => s.id === postage?.selectedId) ?? services[0] ?? null;

  const orderLines = items.map((i) => ({
    pricePence: poundsToPence(i.pricePounds),
    quantity: i.quantity,
    postagePence: i.digital ? 0 : poundsToPence(i.postagePounds),
  }));
  const postageFor = (chosen: typeof service) =>
    !hasPhysical ? 0 : chosen ? computeCartPostageMinor(chosen, subtotal, postage?.freeOverMinor ?? null) : undefined;
  // The server works the discount out; the cart only shows it. Checkout checks the code again.
  const discountMode = useStallDiscountMode();
  const discount = useStallDiscount({
    subdomain: stall?.subdomain,
    items: items.map((i) => ({ id: i.id, quantity: i.quantity, offerToken: i.offerToken })),
    postageMinor: calculateStallOrderTotals(orderLines, postageFor(service), currency, bpOn).postagePence,
    enabled: discountMode.show,
    live: discountMode.live,
  });
  const totalsWith = (chosen: typeof service) =>
    calculateStallOrderTotals(orderLines, postageFor(chosen), currency, bpOn, discount.applied?.discountMinor ?? 0);
  const totals = totalsWith(service);
  const other = services.find((s) => s.id !== service?.id) ?? null;

  async function checkout() {
    setMessage("");
    if (isPreview || isSample || !stall?.subdomain) {
      setMessage(isDemo ? DEMO_STALL_NOTE : "This is a sample preview. Checkout opens on live stalls.");
      return;
    }
    if (!stall.checkoutReady) {
      setMessage(
        stall.trader && !stall.traderVerified
          ? "This business seller is completing verification before checkout opens."
          : "This seller has not finished setting up payouts yet."
      );
      return;
    }
    if (hasDigital && !waiver) {
      setMessage("Please tick the box to confirm you waive the 14-day cancellation right once your digital download starts.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/stalls/${encodeURIComponent(stall.subdomain)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildStallCheckoutBody({
            items,
            shippingServiceId: service?.id,
            buyerCountry: stall.countryCode,
            digitalWaiverAccepted: hasDigital ? waiver : false,
            discountCode: discount.applied?.code,
          })
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not start checkout.");
      if (json.url) window.location.href = json.url;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not start checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fp-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <aside ref={panel} className="fp-drawer" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="fp-cart-title">
        <div className="fp-drawer-head">
          <h1 id="fp-cart-title">{text.cartHeading || <span className="fp-sr">Your cart</span>}</h1>
          <button type="button" className="fp-round" aria-label="Close cart" onClick={() => setOpen(false)}>
            <FoilIcon name="close" />
          </button>
        </div>
        <div className="fp-drawer-seller">
          <FoilAvatar src={avatar} name={name} />
          <span>
            {name} · {count} {count === 1 ? "item" : "items"}
          </span>
        </div>

        {items.length === 0 ? (
          <div className="fp-drawer-empty">
            <img src="/themes/foil-pop/empty-states/empty-cart.svg" alt="" />
            {text.emptyHeading ? <p>{text.emptyHeading}</p> : null}
            <button type="button" className="fp-btn fp-btn-main" onClick={() => setOpen(false)}>
              <span>{text.keepBrowsingLabel || "Keep browsing"}</span>
            </button>
          </div>
        ) : (
          <>
            <ul className="fp-lines" aria-label="Items in your cart">
              {items.map((item) => (
                <li key={item.id}>
                  <StallPhoto src={item.image} alt="" />
                  <div>
                    <h2>{item.name}</h2>
                    {item.meta ? <p>{item.meta}</p> : null}
                    <b>{formatStallMoney(poundsToPence(item.pricePounds) * item.quantity, currency)}</b>
                    <div className="fp-qty" role="group" aria-label={`Quantity for ${item.name}`}>
                      <button
                        type="button"
                        className="fp-round is-tint"
                        aria-label={`Decrease quantity for ${item.name}`}
                        onClick={() => (item.quantity <= 1 ? remove(item.id) : setQuantity(item.id, item.quantity - 1))}
                      >
                        <FoilIcon name="minus" />
                      </button>
                      <output>{item.quantity}</output>
                      <button
                        type="button"
                        className="fp-round is-tint"
                        aria-label={`Increase quantity for ${item.name}`}
                        disabled={item.quantity >= (item.oneOfOne ? 1 : item.stock ?? 99)}
                        onClick={() => setQuantity(item.id, item.quantity + 1)}
                      >
                        <FoilIcon name="plus" />
                      </button>
                      <button type="button" className="fp-round fp-remove" aria-label={`Remove ${item.name}`} onClick={() => remove(item.id)}>
                        <FoilIcon name="trash" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {services.length ? (
              <FoilPostage name="fp-cart-postage" heading={text.postageHeading} selectedId={service?.id ?? ""} onSelect={(id) => postage?.select(id)} subtotalMinor={subtotal} />
            ) : null}

            {hasDigital ? (
              <label className="fp-waiver">
                <input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} />
                <span>
                  UK buyers only at launch. I consent to immediate digital delivery and waive my 14-day cancellation right once the
                  download starts.
                </span>
              </label>
            ) : null}

            <StallDiscountBox state={discount} currency={currency} />

            <dl className="fp-totals" aria-label="Order totals">
              <div>
                <dt>Item subtotal</dt>
                <dd>{formatStallMoney(totals.itemSubtotalPence, currency)}</dd>
              </div>
              {totals.discountPence > 0 ? (
                <div>
                  <dt>Discount</dt>
                  <dd>-{formatStallMoney(totals.discountPence, currency)}</dd>
                </div>
              ) : null}
              {bpOn ? (
                <div>
                  <dt>
                    Buyer Protection ({buyerProtectionFormulaLabel(currency).replace(/^Buyer Protection:?\s*/i, "")})
                    <small>{BUYER_PROTECTION_LEGAL_NOTE}</small>
                  </dt>
                  <dd>{formatStallMoney(totals.buyerProtectionPence, currency)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Postage</dt>
                <dd>{formatStallMoney(totals.postagePence, currency)}</dd>
              </div>
              <div className="is-total">
                <dt>Total</dt>
                <dd>{formatStallMoney(totals.totalPence, currency)}</dd>
              </div>
            </dl>

            {message ? (
              <p className="fp-notice" role="status">
                {message}
              </p>
            ) : null}

            <button type="button" className="fp-btn fp-btn-main fp-btn-wide" disabled={busy} onClick={() => void checkout()}>
              <FoilIcon name="arrow" />
              <span>{busy ? "Opening checkout…" : text.checkoutLabel || "Checkout"}</span>
            </button>
            {other ? (
              <p className="fp-alt-total">
                <span>
                  {other.tracked ? "Tracked " : ""}
                  {other.tracked ? other.speed.toLowerCase() : other.speed} total
                </span>
                <span>{formatStallMoney(totalsWith(other).totalPence, currency)}</span>
              </p>
            ) : null}
          </>
        )}
      </aside>
    </div>
  );
}
