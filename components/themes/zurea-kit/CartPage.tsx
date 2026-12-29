"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, kitHref, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import ZureaProductCard from "./ProductCard";
import Icon from "./icons";

export default function ZureaCartPage({ store, subdomain }: PageViewData["cart"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const w = useKitSection("cart_words");
  const ctl = useKitSection("complete_the_look");
  const cart = useCart();
  const config = ctx.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  const currency = ctx.currency;
  const money = (n: number) => formatPrice(n, currency);
  usePriceCheckOnOpen();

  const checkout = useDrawerCheckout({
    store: store ?? ctx.store,
    subdomain: subdomain || ctx.subdomain || "",
    isPreview: ctx.isPreview,
    open: true,
    orderNoteOn: config.orderNoteEnabled,
  });

  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeMsg, setCodeMsg] = useState<{ text: string; error: boolean } | null>(null);

  const items = cart.items;
  const isEmpty = items.length === 0;

  const suggestions = useMemo(() => {
    const limit = Math.max(2, Math.min(12, Number(ctl.limit) || 4));
    const inCart = new Set(items.map((i: any) => String(i.product_id || i.id)));
    const pool = (ctx.products ?? []).filter((p: any) => p && p.active !== false && !inCart.has(String(p.id)));
    const picked = Array.isArray(ctl.products) ? ctl.products.map(String) : [];
    if (picked.length > 0) {
      return picked
        .map((id) => pool.find((p: any) => String(p.id) === id || String(p.slug) === id))
        .filter(Boolean)
        .slice(0, limit);
    }
    return pool.slice(0, limit);
  }, [ctx.products, items, ctl.limit, ctl.products]);

  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    if (ctx.isPreview) {
      setCodeMsg({ text: "Discount codes are checked on a live store.", error: false });
      return;
    }
    setCodeBusy(true);
    setCodeMsg(null);
    try {
      const res = await cart.applyDiscount?.(trimmed, store?.id ?? ctx.store?.id ?? "");
      if (res && !res.success) { setCodeMsg({ text: res.message || "That code could not be applied.", error: true }); } else if (res?.success) { setCodeMsg({ text: res.message || `Applied ${trimmed.toUpperCase()}`, error: false }); setCode(""); }
    } catch (err: any) {
      setCodeMsg({ text: err?.message || "Could not apply code.", error: true });
    } finally {
      setCodeBusy(false);
    }
  };

  const hasDiscount = Boolean(cart.discount && cart.discountApplies && cart.subtotal > cart.total);
  const discountAmount = hasDiscount ? Math.round((cart.subtotal - cart.total) * 100) / 100 : 0;

  return (
    <div className="zu-page-cart">
      <div className="zu-container zu-page-container">
        <nav className="zu-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>Home</Link>
          <span className="zu-sep" aria-hidden="true">/</span>
          <span aria-current="page">Shopping Cart</span>
        </nav>
      </div>

      <EditorSectionMarker sectionId="cart_words" isPreview={ctx.isPreview} section={w}><section className="zu-cart-section">
        <div className="zu-container zu-page-container">
          <h1 className="zu-cart-heading" {...editable(ctx.isPreview, "heading")}>
            {str(w.heading, "SHOPPING CART")}
          </h1>

          {isEmpty ? (
            <div className="zu-cart-empty">
              <p className="zu-cart-empty-title" {...editable(ctx.isPreview, "emptyTitle")}>
                {str(w.emptyTitle, "Your cart is empty.")}
              </p>
              <p className="zu-cart-empty-total">
                {str(w.emptyTotalLabel, "Total")} {money(0)}
              </p>
              <Link className="zu-btn-primary" href={kitHref(w.emptyLink || "/collections/all", getStoreLink)}>
                {str(w.emptyButton, "CONTINUE SHOPPING")}
              </Link>
            </div>
          ) : (
            <div className="zu-cart-layout">
              <div className="zu-cart-lines">
                <PriceCheckNotice currency={currency} />
                {items.map((item: any) => {
                  const href = getStoreLink(productPath({ id: item.product_id || item.id, handle: item.slug || item.handle }));
                  const lineTotal = Number(item.price) * Number(item.quantity);
                  return (
                    <article key={item.id} className="zu-cart-line">
                      <Link className="zu-cart-line-img" href={href} aria-label={item.name}>
                        {item.image ? <img src={item.image} alt={item.name} width={139} height={139} /> : null}
                      </Link>

                      <div className="zu-cart-line-body">
                        <h2 className="zu-cart-line-title">
                          <Link href={href}>{item.name}</Link>
                        </h2>
                        {item.variant_name ? <p className="zu-cart-line-meta">{item.variant_name}</p> : null}
                        <p className="zu-cart-line-unit">{money(Number(item.price))}</p>
                        <div className="zu-qty-stepper">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() => {
                              if (item.quantity <= 1) cart.removeItem(item.id);
                              else cart.updateQuantity(item.id, item.quantity - 1);
                            }}
                          >
                            <Icon name="minus" size={14} />
                          </button>
                          <output aria-live="polite">{item.quantity}</output>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.name}`}
                            disabled={typeof item.stock === "number" && item.stock > 0 && item.quantity >= item.stock}
                            onClick={() => cart.updateQuantity(item.id, item.quantity + 1)}
                          >
                            <Icon name="plus" size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="zu-cart-line-right">
                        <span className="zu-cart-line-total">{money(lineTotal)}</span>
                        <button
                          type="button"
                          className="zu-cart-remove"
                          aria-label={`${str(w.removeLabel, "Remove item")}: ${item.name}`}
                          onClick={() => cart.removeItem(item.id)}
                        >
                          <Icon name="trash" size={18} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <section className="zu-order-summary" aria-label="Order summary">
                <h2 className="zu-summary-title" {...editable(ctx.isPreview, "summaryTitle")}>
                  {str(w.summaryTitle, "ORDER SUMMARY")}
                </h2>

                <div className="zu-summary-row">
                  <span>{str(w.subtotalLabel, "Subtotal")}</span>
                  <span>{money(cart.subtotal)}</span>
                </div>

                {hasDiscount ? (
                  <div className="zu-summary-row">
                    <span>
                      {str(w.discountLabel, "Discount")} ({cart.discount?.code})
                      <button
                        type="button"
                        className="zu-discount-clear"
                        onClick={() => cart.removeDiscount?.()}
                        aria-label="Remove discount code"
                      >
                        Remove
                      </button>
                    </span>
                    <span>-{money(discountAmount)}</span>
                  </div>
                ) : null}

                {!checkout.checkoutPageMode && checkout.quote.countries.length > 1 ? (
                  <div className="zu-summary-field">
                    <label htmlFor="zu-ship-country" className="zu-summary-label">Country</label>
                    <select
                      id="zu-ship-country"
                      className="zu-summary-select"
                      value={checkout.country}
                      onChange={(e) => checkout.setCountry(e.target.value)}
                    >
                      {checkout.quote.countries.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {!checkout.checkoutPageMode && checkout.needsPostcode ? (
                  <div className="zu-summary-field">
                    <label htmlFor="zu-ship-postcode" className="zu-summary-label">Postcode</label>
                    <input
                      id="zu-ship-postcode"
                      type="text"
                      className="zu-promo-input"
                      value={checkout.postcode}
                      onChange={(e) => checkout.setPostcode(e.target.value)}
                      placeholder="Enter postcode"
                    />
                  </div>
                ) : null}

                {!checkout.checkoutPageMode && checkout.options.length > 0 ? (
                  <div className="zu-delivery-box">
                    <span className="zu-summary-label">{str(w.deliveryLabel, "Delivery options")}</span>
                    {checkout.options.map((opt) => {
                      const active = checkout.selected?.rateId === opt.rateId;
                      return (
                        <label key={opt.rateId} className={`zu-delivery-opt${active ? " is-selected" : ""}`}>
                          <input
                            type="radio"
                            name="zu-shipping"
                            value={opt.rateId}
                            checked={active}
                            onChange={() => checkout.setRateId(opt.rateId)}
                          />
                          <span className="zu-delivery-opt-label">{opt.name}</span>
                          <span className="zu-delivery-opt-price">{opt.amount === 0 ? "Free" : money(opt.amount)}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="zu-summary-row">
                    <span>{str(w.shippingLabel, "Shipping")}</span>
                    <span className="zu-summary-row-note">
                      {checkout.quote.nothingToShip ? "Digital item" : str(w.shippingNote, "Calculated at checkout")}
                    </span>
                  </div>
                )}

                {checkout.quote.error ? <p className="zu-summary-error" role="alert">{checkout.quote.error}</p> : null}

                {w.showPromo !== false ? (
                  <form className="zu-promo-form" onSubmit={applyPromo} noValidate>
                    <input
                      className="zu-promo-input"
                      type="text"
                      name="promo"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder={str(w.promoPlaceholder, "Promo code")}
                      aria-label={str(w.promoPlaceholder, "Promo code")}
                    />
                    <button type="submit" className="zu-btn-primary zu-promo-apply" disabled={codeBusy}>
                      {codeBusy ? "..." : str(w.applyLabel, "APPLY")}
                    </button>
                  </form>
                ) : null}
                {codeMsg ? (
                  <p className={`zu-promo-msg${codeMsg.error ? " is-error" : ""}`} role="status">
                    {codeMsg.text}
                  </p>
                ) : null}

                {config.orderNoteEnabled ? <OrderNoteField value={cart.orderNote ?? ""} onChange={(v) => cart.setOrderNote?.(v)} /> : null}

                <hr className="zu-summary-divider" />

                <div className="zu-summary-total">
                  <span>{checkout.totalBeforeDelivery ? str(w.totalBeforeDeliveryLabel, "Total before delivery") : str(w.totalLabel, "Total")}</span>
                  <span className="zu-summary-total-val">{money(checkout.totalBeforeDelivery ? cart.total : checkout.grandTotal)}</span>
                </div>

                {checkout.mustChoose ? (
                  <p className="zu-summary-helper">{str(w.chooseDeliveryText, "Pick a delivery option to see your total.")}</p>
                ) : null}

                {checkout.error ? (
                  <p className="zu-summary-error" role="alert">
                    {checkout.error}
                  </p>
                ) : null}

                <button
                  type="button"
                  className="zu-btn-primary zu-checkout-btn"
                  disabled={!checkout.canPay}
                  onClick={checkout.pay}
                >
                  {checkout.paying
                    ? str(w.payingLabel, "Opening checkout...")
                    : checkout.mustChoose
                      ? str(w.chooseDeliveryButton, "Choose delivery")
                      : str(w.checkoutLabel, "PROCEED TO CHECKOUT")}
                </button>
                <p className="zu-stripe-note">{str(w.secureLabel, "Secure checkout by Stripe")}</p>
              </section>
            </div>
          )}
        </div>
      </section></EditorSectionMarker>

      {!isEmpty && ctl.enabled !== false && suggestions.length > 0 ? (
        <EditorSectionMarker sectionId="complete_the_look" isPreview={ctx.isPreview} section={ctl}><section className="zu-related-section">
          <div className="zu-container zu-page-container">
            <h2 className="zu-section-heading" {...editable(ctx.isPreview, "heading")}>
              {str(ctl.heading, "COMPLETE THE LOOK")}
            </h2>
            <div className="zu-product-grid">
              {suggestions.map((p: any) => (
                <ZureaProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section></EditorSectionMarker>
      ) : null}
    </div>
  );
}
