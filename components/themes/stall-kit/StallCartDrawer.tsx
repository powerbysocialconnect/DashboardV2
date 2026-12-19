"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BUYER_PROTECTION_FORMULA_LABEL,
  BUYER_PROTECTION_LEGAL_NOTE,
  calculateStallOrderTotals,
  formatGBP,
  poundsToPence,
} from "@/lib/stalls/pricing";
import { useStall } from "./StallContext";
import { LookbookCartBody } from "./StallLookbook";
import { StallIcon } from "./StallIcons";
import { StallPhoto } from "./StallParts";

export interface StallCartItem {
  id: string;
  name: string;
  pricePounds: number;
  postagePounds: number;
  image: string;
  meta?: string;
  quantity: number;
  oneOfOne?: boolean;
  /** How many the seller has. */
  stock?: number;
}

/** The cart of one stall. Checkout opens with held payments, so the button says so for now. */
export function StallCartDrawer() {
  const { cart } = useStall();
  return cart.open ? <OpenCartDrawer /> : null;
}

function OpenCartDrawer() {
  const { cart, name: stallName, look, cartMascot, lookbook, stall } = useStall();
  const { items } = cart;
  const iconSet = look.iconSet;
  const [checkoutNotice, setCheckoutNotice] = useState(false);
  const panelRef = useRef<HTMLElement | null>(null);
  const { setOpen, setQuantity: onUpdateQty, remove: onRemove } = cart;
  const onClose = useCallback(() => setOpen(false), [setOpen]);

  // Move focus into the cart, keep Tab inside it, close on Escape, then give focus back.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !panelRef.current) return;
      const stops = panelRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]");
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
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
  }, [onClose]);

  const totalItemCount = items.reduce((sum, it) => sum + Math.max(1, it.quantity), 0);
  const totals = calculateStallOrderTotals(
    items.map((it) => ({
      pricePence: poundsToPence(it.pricePounds),
      quantity: it.quantity,
      postagePence: poundsToPence(it.postagePounds),
    }))
  );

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
              Add items from {stallName} and pay one Buyer Protection fee per order.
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
            checkoutNotice={checkoutNotice}
            onCheckout={() => setCheckoutNotice(true)}
          />
        ) : (
          <>
            <section className="pc-stall-drawer-items" aria-label="Items in your cart">
              {items.map((item) => (
                <article key={item.id} className="pc-stall-drawer-item">
                  <StallPhoto src={item.image} alt={item.name} />
                  <div>
                    <div className="pc-stall-drawer-row-main">
                      <h2>{item.name}</h2>
                      <b>{formatGBP(poundsToPence(item.pricePounds) * item.quantity)}</b>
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
              ))}
            </section>

            <dl className="pc-stall-drawer-totals" aria-label="Order totals">
              <div className="pc-stall-drawer-line">
                <dt>Subtotal</dt>
                <dd>{formatGBP(totals.itemSubtotalPence)}</dd>
              </div>
              <div className="pc-stall-drawer-line">
                <dt>Postage</dt>
                <dd>{formatGBP(totals.postagePence)}</dd>
              </div>
              <div className="pc-stall-drawer-line">
                <dt>Buyer Protection</dt>
                <dd>{formatGBP(totals.buyerProtectionPence)}</dd>
              </div>
              <div className="pc-stall-drawer-line is-total">
                <dt>Total</dt>
                <dd>{formatGBP(totals.totalPence)}</dd>
              </div>
              <div className="pc-stall-drawer-note">
                {BUYER_PROTECTION_FORMULA_LABEL}. {BUYER_PROTECTION_LEGAL_NOTE}
              </div>
            </dl>

            <p className="pc-stall-bundle-note">
              <StallIcon set={iconSet} name="info" /> Bundle more from this stall, one fee per
              order.
            </p>

            {checkoutNotice ? (
              <p className="pc-stall-drawer-note" role="status">
                Checkout is not open yet, so nothing was charged. Your cart is kept on this device.
              </p>
            ) : null}

            <div className="pc-stall-drawer-foot">
              <button
                type="button"
                className="pc-stall-btn is-primary"
                onClick={() => setCheckoutNotice(true)}
              >
                Checkout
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
