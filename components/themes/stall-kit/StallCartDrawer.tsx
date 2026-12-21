"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import {
  BUYER_PROTECTION_LEGAL_NOTE,
  buyerProtectionFormulaLabel,
  calculateStallOrderTotals,
  formatStallMoney,
  poundsToPence,
} from "@/lib/stalls/pricing";
import { computeCartPostageMinor } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "./StallContext";
import { LookbookCartBody } from "./StallLookbook";
import { StallIcon } from "./StallIcons";
import { StallPhoto } from "./StallParts";
import { buildStallCheckoutBody } from "./discountMode";
import { StallDiscountBox, useStallDiscount, useStallDiscountMode } from "./StallDiscount";

export interface StallCartItem {
  id: string;
  /** The Colour / Size combination. Checkout reads its price and stock again on the server. */
  variantId?: string;
  name: string;
  pricePounds: number;
  postagePounds: number;
  image: string;
  meta?: string;
  quantity: number;
  oneOfOne?: boolean;
  /** How many the seller has. */
  stock?: number;
  digital?: boolean;
  /** Set when the price is an accepted offer; checkout checks it again on the server. */
  offerToken?: string;
  offerExpiresAt?: string;
}

/** The cart of one stall: multi-currency totals, domestic shipping picker, digital waiver & live checkout. */
export function StallCartDrawer() {
  const { cart } = useStall();
  return cart.open ? <OpenCartDrawer /> : null;
}

function OpenCartDrawer() {
  const { cart, name: stallName, look, cartMascot, lookbook, allInCart, postage, stall, isPreview, isSample, isDemo } = useStall();
  const { items } = cart;
  const iconSet = look.iconSet;
  const currency = normalizeStallCurrency(stall?.currency);
  // Admin switch per stall. Off: no fee, no fee row, no Buyer Protection wording.
  const bpOn = stall?.buyerProtection !== false;
  const services = postage?.services ?? stall?.shipping?.services ?? [];
  const freeOverMinor = postage ? postage.freeOverMinor : stall?.shipping?.freeOverMinor ?? null;

  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id ?? "");
  const [digitalWaiver, setDigitalWaiver] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const panelRef = useRef<HTMLElement | null>(null);
  const { setOpen, setQuantity: onUpdateQty, remove: onRemove } = cart;
  const onClose = useCallback(() => setOpen(false), [setOpen]);

  useEffect(() => {
    if (!selectedServiceId && services[0]?.id) {
      setSelectedServiceId(services[0].id);
    }
  }, [selectedServiceId, services]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // The lookbook focuses the sheet itself, so no ring shows until the buyer uses the keyboard.
    const panel = panelRef.current;
    (lookbook ? panel : panel?.querySelector<HTMLElement>("button"))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !panelRef.current) return;
      const stops = panelRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])"
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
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
  }, [onClose, lookbook]);

  const hasDigital = items.some((i) => i.digital === true);
  const hasPhysical = items.some((i) => i.digital !== true);
  const totalItemCount = items.reduce((sum, it) => sum + Math.max(1, it.quantity), 0);
  const subtotalMinor = items.reduce(
    (sum, it) => sum + poundsToPence(it.pricePounds) * Math.max(1, it.quantity),
    0
  );

  const selectedService = hasPhysical
    ? services.find((s) => s.id === (postage ? postage.selectedId : selectedServiceId)) ?? services[0] ?? null
    : null;

  const overridePostage = hasPhysical
    ? selectedService
      ? computeCartPostageMinor(selectedService, subtotalMinor, freeOverMinor)
      : undefined
    : 0;

  const orderLines = items.map((it) => ({
    pricePence: poundsToPence(it.pricePounds),
    quantity: it.quantity,
    postagePence: it.digital ? 0 : poundsToPence(it.postagePounds),
  }));
  const baseTotals = calculateStallOrderTotals(orderLines, overridePostage, currency, bpOn);
  // The server works the discount out; the cart only shows it. Checkout checks the code again.
  const discountMode = useStallDiscountMode();
  const discount = useStallDiscount({
    subdomain: stall?.subdomain,
    items: items.map((it) => ({ id: it.id, variantId: it.variantId, quantity: it.quantity, offerToken: it.offerToken })),
    postageMinor: baseTotals.postagePence,
    enabled: discountMode.show,
    live: discountMode.live,
  });
  const totals = calculateStallOrderTotals(
    orderLines,
    overridePostage,
    currency,
    bpOn,
    discount.applied?.discountMinor ?? 0
  );
  const discountBox = <StallDiscountBox state={discount} currency={currency} />;

  async function startCheckout() {
    setCheckoutMessage("");
    if (isPreview || isSample || !stall?.subdomain) {
      setCheckoutMessage(isDemo ? DEMO_STALL_NOTE : "This is a sample preview. Checkout opens on live stalls.");
      return;
    }
    if (!stall.checkoutReady) {
      setCheckoutMessage(
        stall.trader && !stall.traderVerified
          ? "This business seller is completing verification before checkout opens."
          : "This seller has not finished setting up payouts yet."
      );
      return;
    }
    if (hasDigital && !digitalWaiver) {
      setCheckoutMessage(
        "Please tick the box to confirm you waive the 14-day cancellation right once your digital download starts."
      );
      return;
    }

    setCheckoutBusy(true);
    try {
      const res = await fetch(`/api/stalls/${encodeURIComponent(stall.subdomain)}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          buildStallCheckoutBody({
            items,
            shippingServiceId: selectedService?.id,
            buyerCountry: stall.countryCode,
            digitalWaiverAccepted: hasDigital ? digitalWaiver : false,
            discountCode: discount.applied?.code,
          })
        ),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not start checkout.");
      if (json.url) {
        window.location.href = json.url;
      }
    } catch (e) {
      setCheckoutMessage(e instanceof Error ? e.message : "Could not start checkout.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  return (
    <div
      className="pc-stall-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        ref={panelRef}
        className="pc-stall-drawer"
        tabIndex={lookbook ? -1 : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-stall-cart-title"
      >
        <header className="pc-stall-drawer-header">
          <div>
            <p className="pc-stall-drawer-eyebrow">
              {lookbook ? null : <>{stallName} · </>}
              {totalItemCount} {totalItemCount === 1 ? "item" : "items"}
            </p>
            <h1 id="pc-stall-cart-title">Your cart</h1>
          </div>
          {cartMascot ? (
            <img className="pc-stall-drawer-mascot" src={cartMascot} alt="" aria-hidden="true" />
          ) : null}
          <button
            type="button"
            className="pc-stall-icon-btn"
            aria-label="Close cart"
            title="Close cart"
            onClick={onClose}
          >
            {lookbook ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} aria-hidden="true">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              ) : (
                <StallIcon set={iconSet} name="close" />
              )}
          </button>
        </header>

        {items.length === 0 ? (
          <div className="pc-stall-drawer-empty">
            <div className="pc-stall-drawer-empty-icon">
              <StallIcon set={iconSet} name="cart" />
            </div>
            <h2>Your cart is empty</h2>
            <p className="pc-stall-drawer-meta">
              {bpOn
                ? `Add items from ${stallName} and pay one Buyer Protection fee per order.`
                : `Add items from ${stallName} and check out in one go.`}
            </p>
            <button type="button" className="pc-stall-btn is-primary" onClick={onClose}>
              Keep browsing
            </button>
          </div>
        ) : lookbook ? (
          <LookbookCartBody
            cart={cart}
            stallName={stallName}
            business={Boolean(stall?.trader)}
            totals={totals}
            currency={currency}
            service={selectedService}
            subtotalMinor={subtotalMinor}
            hasPhysical={hasPhysical}
            waiver={hasDigital ? { accepted: digitalWaiver, set: setDigitalWaiver } : null}
            busy={checkoutBusy}
            checkoutMessage={checkoutMessage}
            onCheckout={() => void startCheckout()}
            discountBox={discountBox}
          />
        ) : (
          <>
            <section className="pc-stall-drawer-items" aria-label="Items in your cart">
              {items.map((item) => {
                const rawLine = poundsToPence(item.pricePounds) * item.quantity;
                return (
                <article key={item.id} className="pc-stall-drawer-item">
                  <StallPhoto src={item.image} alt={item.name} />
                  <div>
                    <div className="pc-stall-drawer-row-main">
                      <h2>{item.name}</h2>
                      <b>{formatStallMoney(rawLine, currency)}</b>
                    </div>
                    {item.meta ? <p className="pc-stall-drawer-meta">{item.meta}</p> : null}
                    <div className="pc-stall-drawer-row-actions">
                      {item.oneOfOne ? (
                        <span
                          className="pc-stall-one-of-one"
                          aria-label="Quantity 1, one-of-one item"
                        >
                          <StallIcon set={iconSet} name="lock" /> Qty 1 · One of one
                        </span>
                      ) : (
                        <div className="pc-stall-stepper" aria-label={`Quantity for ${item.name}`}>
                          <button
                            type="button"
                            className="pc-stall-icon-btn"
                            aria-label={`Decrease quantity for ${item.name}`}
                            onClick={() =>
                              item.quantity <= 1
                                ? onRemove(item.id)
                                : onUpdateQty(item.id, item.quantity - 1)
                            }
                          >
                            <StallIcon set={iconSet} name="minus" />
                          </button>
                          <output>{item.quantity}</output>
                          <button
                            type="button"
                            className="pc-stall-icon-btn"
                            aria-label={`Increase quantity for ${item.name}`}
                            disabled={item.quantity >= (item.stock ?? 99)}
                            onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                          >
                            <StallIcon set={iconSet} name="plus" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="pc-stall-icon-btn pc-stall-trash"
                        aria-label={`Remove ${item.name}`}
                        title="Remove item"
                        onClick={() => onRemove(item.id)}
                      >
                        <StallIcon set={iconSet} name="remove" />
                      </button>
                    </div>
                  </div>
                </article>
                );
              })}
            </section>
            {allInCart && bpOn ? (
              <p className="pc-stall-drawer-meta pc-stall-drawer-allin-note">
                Prices above are item prices. Buyer Protection is {buyerProtectionFormulaLabel(currency)}, added below.
              </p>
            ) : null}

            {hasPhysical && services.length > 0 ? (
              <section aria-label="Postage options" style={{ display: "grid", gap: 8, marginBottom: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  Choose postage ({stall?.countryCode || "GB"} domestic only)
                </div>
                {services.map((svc) => {
                  const eff = computeCartPostageMinor(svc, subtotalMinor, freeOverMinor);
                  return (
                    <label
                      key={svc.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 8,
                        padding: "10px 12px",
                        minHeight: 44,
                        borderRadius: 10,
                        border: "1px solid var(--stall-line)",
                        cursor: "pointer",
                      }}
                    >
                      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input
                          type="radio"
                          name="stall-shipping-service"
                          checked={selectedService?.id === svc.id}
                          onChange={() => (postage ? postage.select(svc.id) : setSelectedServiceId(svc.id))}
                        />
                        <span>
                          <strong>{svc.carrierName}</strong> · {svc.serviceName}{" "}
                          <small>
                            ({svc.speed}
                            {svc.tracked ? ", Tracked" : ""})
                          </small>
                        </span>
                      </span>
                      <b>{eff === 0 ? "Free" : formatStallMoney(eff, currency)}</b>
                    </label>
                  );
                })}
              </section>
            ) : null}

            {hasDigital ? (
              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid var(--stall-line)",
                  fontSize: 13,
                  marginBottom: 12,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={digitalWaiver}
                  onChange={(e) => setDigitalWaiver(e.target.checked)}
                  style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0 }}
                />
                <span>
                  UK buyers only at launch. I consent to immediate digital delivery and waive my 14-day
                  cancellation right once the download starts.
                </span>
              </label>
            ) : null}

            {discountBox}

            <dl className="pc-stall-drawer-totals" aria-label="Order totals">
              <div className="pc-stall-drawer-line">
                <dt>Subtotal</dt>
                <dd>{formatStallMoney(totals.itemSubtotalPence, currency)}</dd>
              </div>
              {totals.discountPence > 0 ? (
                <div className="pc-stall-drawer-line">
                  <dt>Discount</dt>
                  <dd>-{formatStallMoney(totals.discountPence, currency)}</dd>
                </div>
              ) : null}
              <div className="pc-stall-drawer-line">
                <dt>Postage</dt>
                <dd>{formatStallMoney(totals.postagePence, currency)}</dd>
              </div>
              {bpOn ? (
                <div className="pc-stall-drawer-line">
                  <dt>Buyer Protection</dt>
                  <dd>{formatStallMoney(totals.buyerProtectionPence, currency)}</dd>
                </div>
              ) : null}
              <div className="pc-stall-drawer-line is-total">
                <dt>Total</dt>
                <dd>{formatStallMoney(totals.totalPence, currency)}</dd>
              </div>
              {bpOn ? (
                <div className="pc-stall-drawer-note">
                  {buyerProtectionFormulaLabel(currency)}. {BUYER_PROTECTION_LEGAL_NOTE}
                </div>
              ) : null}
            </dl>

            <p className="pc-stall-bundle-note">
              <StallIcon set={iconSet} name="info" /> {bpOn ? "Bundle more from this stall, one fee per order." : "Bundle more from this stall."}
            </p>

            {checkoutMessage ? (
              <p className="pc-stall-drawer-note" role="status">
                {checkoutMessage}
              </p>
            ) : null}

            <div className="pc-stall-drawer-foot">
              <button
                type="button"
                className="pc-stall-btn is-primary"
                disabled={checkoutBusy}
                onClick={() => void startCheckout()}
              >
                {checkoutBusy ? "Opening checkout…" : "Checkout"}
              </button>
              <button type="button" className="pc-stall-btn" onClick={onClose}>
                Keep browsing
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
