"use client";

/** The full cart page: lines, then the total with delivery, discount and check out. */
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import ShipToCountrySelect from "@/components/themes/shared/ShipToCountrySelect";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { vatNote } from "@/lib/stores/brandSettings";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { Bin, Chevron, Minus, Plus } from "./icons";

export default function CartPage() {
  const ctx = useStorefront();
  const w = useKitSection("cart_words");
  const cart = useCart();
  const getStoreLink = useStoreLink();
  const config = ctx.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  // pc-allow: platform GBP currency fallback
  const currency = ctx.currency || "GBP";
  const money = (n: number) => formatPrice(n, currency);
  const preview = Boolean(ctx.isPreview);
  const checkout = useDrawerCheckout({ store: ctx.store, subdomain: ctx.subdomain ?? "", isPreview: ctx.isPreview, open: true, orderNoteOn: config.orderNoteEnabled });
  usePriceCheckOnOpen();

  const products: any[] = useMemo(() => ctx.products ?? [], [ctx.products]);
  const [note, setNote] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => setNote(""), [cart.items.length]);

  const applyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim();
    if (preview) return setNote(str(w.previewPromoText));
    if (!value) return;
    setBusy(true);
    const result = await cart.applyDiscount(value, ctx.store?.id ?? "");
    setBusy(false);
    if (result.success) setCode("");
    setMessage(result.success ? "" : result.message);
  };

  const off = cart.discount && cart.discountApplies && cart.subtotal > cart.total ? cart.subtotal - cart.total : 0;
  const delivered = Boolean(checkout.selected) || checkout.quote.nothingToShip;
  const calculating = !preview && !checkout.quote.settled;
  const total = calculating ? str(w.calculatingLabel) : money(delivered ? checkout.grandTotal : cart.total);
  const vat = vatNote(ctx.store?.branding, "cart");
  const shopHref = getStoreLink("/collections/all");
  const section = preview ? "cart_words" : undefined;

  if (!cart.items.length) {
    return (
      <div className="cs-cart cs-cart-empty" data-editor-section={section}>
        <h1 {...editable(preview, "emptyTitle")}>{str(w.emptyTitle)}</h1>
        <Link className="cs-btn" href={shopHref}>
          <span {...editable(preview, "emptyButton")}>{str(w.emptyButton)}</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="cs-cart">
      <PriceCheckNotice currency={currency} />
      <div className="cs-wrap" data-editor-section={section}>
        <header className="cs-cart-title">
          <h1 {...editable(preview, "title")}>{str(w.title)}</h1>
          <Link className="cs-link" href={shopHref}>{str(w.continueLabel)}</Link>
        </header>
        <div className="cs-cart-head" aria-hidden="true">
          <span>{str(w.productHead)}</span>
          <span>{str(w.quantityHead)}</span>
          <span>{str(w.totalHead)}</span>
        </div>
        {cart.items.map((item: any) => {
          const product = products.find((p) => p.id === (item.product_id || item.id));
          const href = product ? getStoreLink(productPath(product)) : "";
          const image = item.image ? <img src={item.image} alt="" /> : null;
          const named = (text: unknown) => str(text).split("{product}").join(item.name);
          return (
            <article className="cs-line" key={item.id}>
              {href ? <Link className="cs-line-media" href={href}>{image}</Link> : <span className="cs-line-media">{image}</span>}
              <div className="cs-line-name">
                <h2>{href ? <Link href={href}>{item.name}</Link> : item.name}</h2>
                {item.variant_name ? <p>{item.variant_name}</p> : null}
                <p>{money(item.price)}</p>
              </div>
              <div className="cs-line-qty">
                <div className="cs-step">
                  <button type="button" aria-label={named(w.decreaseLabel)} disabled={item.quantity <= 1} onClick={() => cart.updateQuantity(item.id, item.quantity - 1)}><Minus /></button>
                  <output>{item.quantity}</output>
                  <button type="button" aria-label={named(w.increaseLabel)} disabled={item.quantity >= 99} onClick={() => cart.updateQuantity(item.id, item.quantity + 1)}><Plus /></button>
                </div>
                <button type="button" className="cs-icon" aria-label={`${str(w.removeLabel)} ${item.name}`} onClick={() => cart.removeItem(item.id)}><Bin /></button>
              </div>
              <p className="cs-line-total">{money(item.price * item.quantity)}</p>
            </article>
          );
        })}
        {!preview && config.orderNoteEnabled ? (
          <OrderNoteField rows={2} label={config.orderNoteLabel || str(w.noteLabel)} value={cart.orderNote} onChange={cart.setOrderNote} />
        ) : null}

        <div className="cs-summary">
          <div className="cs-sum">
            <span>{str(w.subtotalLabel)}</span>
            <span>{money(cart.subtotal)}</span>
          </div>
          {off > 0 ? (
            <div className="cs-sum">
              <span>{str(w.discountLabel)}</span>
              <span>&minus;{money(off)}</span>
            </div>
          ) : null}
          {!preview && !checkout.quote.nothingToShip && (checkout.quote.countries.length > 1 || checkout.needsPostcode) ? (
            <div className="cs-shipto">
              {checkout.quote.countries.length > 1 ? (
                <span className="cs-select">
                  <ShipToCountrySelect countries={checkout.quote.countries} value={checkout.country} onChange={checkout.setCountry} />
                  <Chevron />
                </span>
              ) : null}
              {checkout.needsPostcode ? (
                <input className="cs-input" type="text" autoComplete="postal-code" aria-label={str(w.postcodeLabel)} placeholder={str(w.postcodeLabel)} value={checkout.postcode} onChange={(e) => checkout.setPostcode(e.target.value)} />
              ) : null}
            </div>
          ) : null}
          {checkout.options.length > 1 ? (
            <fieldset className="cs-delivery" data-testid="delivery-options">
              <legend>{str(w.deliveryHeading)}</legend>
              {checkout.options.map((o) => (
                <label key={o.rateId}>
                  <input type="radio" name="ship" value={o.rateId} checked={checkout.selected?.rateId === o.rateId} onChange={() => checkout.setRateId(o.rateId)} />
                  <span>
                    {o.name}
                    {o.estimatedDays ? <em>{o.estimatedDays}</em> : null}
                  </span>
                  <span>{o.amount > 0 ? money(o.amount) : str(w.freeLabel)}</span>
                </label>
              ))}
            </fieldset>
          ) : checkout.selected ? (
            <div className="cs-sum">
              <span>{checkout.selected.name}</span>
              <span data-testid="cart-delivery-amount">{checkout.shippingAmount > 0 ? money(checkout.shippingAmount) : str(w.freeLabel)}</span>
            </div>
          ) : checkout.quote.nothingToShip ? null : (
            <div className="cs-sum">
              <span>{str(w.shippingLabel)}</span>
              <span>{str(w.shippingLater)}</span>
            </div>
          )}
          {checkout.quote.error ? <p className="cs-msg" role="alert">{checkout.quote.error}</p> : null}
          {cart.discount && !preview ? (
            <div className="cs-sum">
              <span>{cart.discount.code}</span>
              <button type="button" className="cs-link" onClick={cart.removeDiscount}>{str(w.removeLabel)}</button>
            </div>
          ) : (
            <form className="cs-code" noValidate onSubmit={applyCode}>
              <input className="cs-input" type="text" value={code} onChange={(e) => { setCode(e.target.value); setMessage(""); }} placeholder={str(w.discountPlaceholder)} aria-label={str(w.discountPlaceholder)} autoComplete="off" />
              <button type="submit" className="cs-btn cs-btn-outline" disabled={busy}>{str(w.applyLabel)}</button>
            </form>
          )}
          {message ? <p className="cs-msg" role="alert">{message}</p> : null}
          <div className="cs-total">
            <span>{preview || delivered ? str(w.totalLabel) : str(w.totalBeforeDeliveryLabel)}</span>
            <b data-testid="cart-total">{total}</b>
          </div>
          <p className="cs-terms">{str(w.termsNote)}</p>
          {!preview && checkout.mustChoose ? <p className="cs-msg">{str(w.chooseDeliveryText)}</p> : null}
          {checkout.error ? <p className="cs-msg" role="alert">{checkout.error}</p> : null}
          <button type="button" className="cs-btn" disabled={!preview && (!checkout.canPay || checkout.mustChoose)} aria-busy={checkout.paying} onClick={() => (preview ? setNote(str(w.previewCheckoutText)) : void checkout.pay())}>
            <span {...editable(preview, "checkoutLabel")}>{checkout.paying ? str(w.payingLabel) : str(w.checkoutLabel)}</span>
          </button>
          {note ? <p className="cs-msg" role="status">{note}</p> : null}
          {vat ? <p className="cs-terms">{vat}</p> : null}
        </div>
      </div>
    </div>
  );
}
