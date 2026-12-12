"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getCardPrice, hasVariants, resolveImage, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import DeliveryPicker from "@/components/themes/shared/DeliveryPicker";
import { vatNote } from "@/lib/stores/brandSettings";
import { resolveFreeBar } from "@/lib/shipping/freeBar";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCardSettings } from "./ProductCard";
import { Icon, bkMoney, cssVars, list, pickProducts, str, useBkSection } from "./shared";

/**
 * G5 / C1-C5: slide-out bag with progress bars, lines, order note, discount code,
 * one pairing and totals. Honours the merchant's bag settings (order note, free
 * delivery bar from real shipping rates) like the shared drawer does.
 */
export default function BeautyKlubCartDrawer() {
  const router = useRouter();
  const s = useBkSection("bk_cart_drawer");
  const { products, currency, isPreview, store, cartDrawerConfig, subdomain } = useStorefront();
  const getStoreLink = useStoreLink();
  const { isCartOpen, closeCart } = useUI();
  const {
    items,
    subtotal,
    total,
    discount,
    orderNote,
    setOrderNote,
    applyDiscount,
    removeDiscount,
    discountApplies,
    updateQuantity,
    removeItem,
    addItem,
  } = useCart();
  usePriceCheckOnOpen(isCartOpen);
  const card = useCardSettings();
  const closeRef = useRef<HTMLButtonElement>(null);
  const money = (n: number) => bkMoney(n, currency, card.hideZeroDecimals);
  const [code, setCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const hasNote = str(orderNote).trim().length > 0;
  useEffect(() => {
    if (hasNote) setNoteOpen(true);
  }, [hasNote]);

  const cfg = cartDrawerConfig;
  // The section field is the merchant's label; the bag config only fills in when it is missing.
  const noteLabel = s.orderNoteLabel != null ? str(s.orderNoteLabel) : cfg?.orderNoteLabel || "";
  // One quote serves the free-delivery bar, the delivery choice and the total; the pay button asks
  // Stripe for the same option, so the total shown is the total charged.
  const checkout = useDrawerCheckout({
    store,
    subdomain,
    isPreview,
    open: isCartOpen,
    orderNoteOn: Boolean(cfg?.orderNoteEnabled),
  });
  const shippingQuote = checkout.quote;
  const vatLine = vatNote(store?.branding, "cart");

  useEffect(() => {
    if (!isCartOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [isCartOpen, closeCart]);

  if (!isCartOpen) return null;

  const count = items.reduce((a, l) => a + (l.quantity || 1), 0);
  const threshold = Math.max(0, Number(s.promoThreshold) || 0);
  const reward = str(s.promoReward);
  const left = Math.max(0, threshold - subtotal);
  const pct = threshold > 0 ? Math.min(100, (subtotal / threshold) * 100) : 100;
  const [before, after] = str(s.promoTemplate).replace("{reward}", reward).split("{amount}");
  const freeBar = cfg
    ? resolveFreeBar({
        config: cfg,
        quoteFree: shippingQuote.freeShipping,
        subtotal: typeof total === "number" ? total : subtotal,
        format: (n) => formatPrice(n, currency),
      })
    : null;
  const grandTotal = typeof total === "number" ? total : subtotal;

  const applyCode = async () => {
    if (!code.trim() || !store?.id) return;
    setApplying(true);
    setCodeError(null);
    const result = await applyDiscount(code, store.id);
    if (!result.success) setCodeError(result.message);
    else setCode("");
    setApplying(false);
  };

  const inBag = new Set(items.map((l) => l.product_id));
  const pairPool = products.filter((p: any) => !inBag.has(p.id));
  const pair = s.pairingsEnabled !== false
    ? pickProducts(pairPool.length ? pairPool : products, {
        source: list(s.pairingProductIds).length ? "manual" : "latest",
        productIds: s.pairingProductIds,
        offset: Math.min(Number(s.pairingOffset) || 0, Math.max(0, pairPool.length - 1)),
        limit: 1,
      })[0]
    : null;

  const addPair = () => {
    if (!pair) return;
    if (hasVariants(pair)) {
      closeCart();
      router.push(getStoreLink(productPath(pair)));
      return;
    }
    addItem({
      id: cartLineId(pair.id, null, null),
      product_id: pair.id,
      name: pair.name,
      variant_name: null,
      price: getCardPrice(pair).price,
      image: resolveImage(pair),
      quantity: 1,
      variant_id: null,
      variant_selections: {},
      modifiers: [],
      modifier_key: null,
      modifier_summary: null,
    });
  };

  return (
    <div className="bk-cart" data-pc-cart="beauty-klub">
      <div className="bk-shade" onClick={closeCart} aria-hidden="true" />
      <aside className="bk-drawer" role="dialog" aria-modal="true" aria-labelledby="bk-cart-title">
        <div className="bk-drawer-head">
          <h2 id="bk-cart-title">
            {str(s.title)} <span>({count})</span>
          </h2>
          <button ref={closeRef} type="button" className="bk-icon-button" aria-label={str(s.closeLabel)} onClick={closeCart}>
            <Icon name="close" />
          </button>
        </div>

        <div className="bk-drawer-scroll">
          {s.promoEnabled !== false && threshold > 0 ? (
            <div className="bk-progress" style={cssVars({ "--bk-track": s.trackColor })}>
              <p>
                {left > 0 ? (
                  <>
                    {before}
                    <strong>{money(left)}</strong>
                    {after}
                  </>
                ) : (
                  str(s.promoDoneText)
                )}
              </p>
              <div
                className="bk-bar"
                role="progressbar"
                aria-label={str(s.promoAriaLabel).replace("{reward}", reward) || undefined}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pct)}
              >
                <i style={{ width: `${pct}%` }} />
              </div>
              {s.deliveryNote ? <small>{str(s.deliveryNote)}</small> : null}
            </div>
          ) : null}

          {freeBar?.show && items.length > 0 ? (
            <div className="bk-progress" style={cssVars({ "--bk-track": s.trackColor })}>
              <p>{freeBar.message}</p>
              <div
                className="bk-bar"
                role="progressbar"
                aria-label={freeBar.message || undefined}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={freeBar.percent}
              >
                <i style={{ width: `${freeBar.percent}%` }} />
              </div>
            </div>
          ) : null}

          <div className="bk-lines">
            {items.length === 0 ? (
              <p className="bk-empty">{str(s.emptyText)}</p>
            ) : (
              items.map((l) => (
                <article key={l.id} className="bk-line">
                  {l.image ? <img src={l.image} alt={l.name} /> : <span className="bk-line-img" />}
                  <div>
                    <h3>{l.name}</h3>
                    {l.variant_name ? <small>{l.variant_name}</small> : null}
                    <div className="bk-line-controls">
                      <div className="bk-stepper">
                        <button
                          type="button"
                          aria-label={`${str(s.decreaseLabel)}: ${l.name}`}
                          onClick={() => (l.quantity <= 1 ? removeItem(l.id) : updateQuantity(l.id, l.quantity - 1))}
                        >
                          <Icon name="minus" />
                        </button>
                        <span>{l.quantity}</span>
                        <button
                          type="button"
                          aria-label={`${str(s.increaseLabel)}: ${l.name}`}
                          onClick={() => updateQuantity(l.id, l.quantity + 1)}
                        >
                          <Icon name="plus" />
                        </button>
                      </div>
                      <button type="button" className="bk-remove" onClick={() => removeItem(l.id)}>
                        {str(s.removeLabel)}
                      </button>
                    </div>
                  </div>
                  <b>{money(l.price * l.quantity)}</b>
                </article>
              ))
            )}
          </div>

          {items.length > 0 && cfg?.orderNoteEnabled ? (
            <div className="bk-cart-extra">
              <button
                type="button"
                className="bk-cart-extra-toggle"
                aria-expanded={noteOpen}
                onClick={() => setNoteOpen((v) => !v)}
              >
                <span>{noteLabel}</span>
                <Icon name={noteOpen ? "minus" : "plus"} />
              </button>
              {noteOpen ? (
                <OrderNoteField
                  rows={2}
                  hideLabel
                  label={noteLabel}
                  placeholder={str(s.orderNotePlaceholder)}
                  hint={str(s.orderNoteHint)}
                  leftTemplate={str(s.orderNoteLeftTemplate)}
                  value={orderNote}
                  onChange={setOrderNote}
                />
              ) : null}
            </div>
          ) : null}

          {items.length > 0 && s.showDiscountCode !== false ? (
            <div className="bk-cart-extra">
              {discount ? null : (
                <button
                  type="button"
                  className="bk-cart-extra-toggle"
                  aria-expanded={codeOpen}
                  onClick={() => setCodeOpen((v) => !v)}
                >
                  <span>{str(s.discountLabel)}</span>
                  <Icon name={codeOpen ? "minus" : "plus"} />
                </button>
              )}
              {discount ? (
                <div className="bk-discount-applied">
                  <span>
                    <b>{discount.code}</b>{" "}
                    {discount.type === "percentage"
                      ? `${discount.value}% ${str(s.discountOffSuffix)}`
                      : `${formatPrice(discount.value, currency)} ${str(s.discountOffSuffix)}`}
                  </span>
                  <button type="button" className="bk-remove" onClick={removeDiscount}>
                    {str(s.discountRemoveLabel)}
                  </button>
                </div>
              ) : codeOpen ? (
                <>
                  <div className="bk-discount-form">
                    <input
                      type="text"
                      aria-label={str(s.discountLabel) || undefined}
                      placeholder={str(s.discountPlaceholder) || undefined}
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value);
                        setCodeError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") applyCode();
                      }}
                    />
                    <button type="button" onClick={applyCode} disabled={applying || !code.trim()}>
                      {applying ? str(s.discountApplyingLabel) : str(s.discountApplyLabel)}
                    </button>
                  </div>
                  {codeError ? (
                    <p className="bk-discount-error" role="alert">
                      {codeError}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          {pair ? (
            <div className="bk-cart-pair">
              <h3>{str(s.pairingsTitle)}</h3>
              <div>
                {resolveImage(pair) ? <img src={resolveImage(pair)} alt={pair.name} /> : <span />}
                <p>
                  <b>{pair.name}</b>
                  <small>
                    {money(getCardPrice(pair).price)}
                    {getCardPrice(pair).wasPrice !== null ? <s className="bk-was">{money(getCardPrice(pair).wasPrice as number)}</s> : null}
                  </small>
                </p>
                <button type="button" className="bk-quick-add" onClick={addPair}>
                  {str(s.pairingAddLabel)} <Icon name="plus" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="bk-drawer-bottom" style={{ maxHeight: "62vh", overflowY: "auto" }}>
          <PriceCheckNotice currency={currency} />
          {!isPreview ? <DeliveryPicker checkout={checkout} money={money} className="bk-delivery mb-3" /> : null}
          <div className="bk-subtotal">
            <strong>{str(s.subtotalLabel)}</strong>
            <strong>{money(subtotal)}</strong>
          </div>
          {discount && grandTotal !== subtotal ? (
            <div className="bk-subtotal bk-discount-line">
              <span>
                {str(s.discountLineLabel)} ({discount.code})
              </span>
              <span>-{money(subtotal - grandTotal)}</span>
            </div>
          ) : null}
          {!shippingQuote.nothingToShip && checkout.selected && shippingQuote.settled ? (
            <div className="bk-subtotal bk-discount-line" data-testid="drawer-delivery-line">
              <span>Delivery</span>
              <span>{checkout.shippingAmount > 0 ? money(checkout.shippingAmount) : "Free"}</span>
            </div>
          ) : null}
          {(discount && grandTotal !== subtotal) || checkout.selected || !isPreview ? (
            <div className="bk-subtotal">
              <strong>{checkout.totalBeforeDelivery ? "Total before delivery" : str(s.totalLabel)}</strong>
              <strong data-testid="drawer-total">
                {!shippingQuote.settled && !isPreview
                  ? "Calculating..."
                  : money(checkout.selected || shippingQuote.nothingToShip ? checkout.grandTotal : grandTotal)}
              </strong>
            </div>
          ) : null}
          {vatLine ? (
            <div
              data-testid="drawer-vat-note"
              style={{ fontSize: 12, margin: "4px 0 8px", color: "color-mix(in srgb, var(--pc-text) 78%, transparent)" }}
            >
              {vatLine}
            </div>
          ) : null}
          {checkout.error ? (
            <div role="alert" data-testid="drawer-checkout-error" style={{ fontSize: 12, fontWeight: 600, margin: "6px 0" }}>
              {checkout.error}
            </div>
          ) : null}
          {s.note && !(checkout.selected && !shippingQuote.nothingToShip) ? <p>{str(s.note)}</p> : null}
          <button
            type="button"
            className="bk-black-button bk-checkout"
            disabled={Boolean(isPreview) || items.length === 0 || !checkout.canPay}
            aria-busy={checkout.paying}
            onClick={() => void checkout.pay()}
          >
            {isPreview ? str(s.previewCheckoutLabel) : checkout.paying ? "Going to payment..." : str(s.checkoutLabel)} <Icon name="right" />
          </button>
          <button
            type="button"
            className="bk-view-bag"
            onClick={() => {
              closeCart();
              router.push(getStoreLink("/cart"));
            }}
          >
            {str(s.viewBagLabel)}
          </button>
        </div>
      </aside>
    </div>
  );
}
