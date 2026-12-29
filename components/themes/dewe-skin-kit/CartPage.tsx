"use client";

/** The full bag page: lines on the left, order summary on the right, "pairs well with" below. */
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import ShipToCountrySelect from "@/components/themes/shared/ShipToCountrySelect";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { withDemoImages } from "@/lib/products/demoImages";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { vatNote } from "@/lib/stores/brandSettings";
import { dewePrice } from "./price";
import { productPath } from "@/lib/products/handle";
import { createClient } from "@/lib/supabase/client";
import { say, usePageHref } from "./shared";
import { ProductRow } from "./ProductView";

const SELECT =
  "*, product_option_groups(id, name, position, product_option_values(id, value, position)), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price, image_url, product_variant_options(option_value_id, product_option_values(id, value, option_group_id)))";

export default function CartPage() {
  const ctx = useStorefront();
  const t = useUIStrings();
  const w = useKitSection("cart_words");
  const cards = useKitSection("product_cards");
  const cart = useCart();
  const getStoreLink = useStoreLink();
  const pageHref = usePageHref();
  const config = ctx.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  // pc-allow: platform GBP currency fallback
  const currency = ctx.currency || "GBP";
  const money = (n: number) => dewePrice(n, currency);
  const preview = Boolean(ctx.isPreview);
  const checkout = useDrawerCheckout({ store: ctx.store, subdomain: ctx.subdomain ?? "", isPreview: ctx.isPreview, open: true, orderNoteOn: config.orderNoteEnabled });
  usePriceCheckOnOpen();

  // The bag page can be served without the product list, so the bag's products and a few others are read here.
  const [fetched, setFetched] = useState<any[]>([]);
  const products: any[] = useMemo(() => {
    const own: any[] = ctx.products ?? [];
    return [...own, ...fetched.filter((f) => !own.some((p) => p.id === f.id))];
  }, [ctx.products, fetched]);
  const bagKey = cart.items.map((i: any) => i.product_id || i.id).join(",");
  const storeId = ctx.store?.id;
  const needOthers = !(ctx.products ?? []).length;
  useEffect(() => {
    if (preview || !storeId || !bagKey) return;
    let live = true;
    const take = ({ data }: { data: any[] | null }) => {
      if (live && data?.length) setFetched((now) => [...now, ...data.filter((d: any) => !now.some((n) => n.id === d.id)).map(withDemoImages)]);
    };
    const own = new Set((ctx.products ?? []).map((p: any) => String(p.id)));
    const missing = Array.from(new Set(bagKey.split(","))).filter((id) => id && !own.has(id));
    const table = () => createClient().from("products").select(SELECT).eq("store_id", storeId);
    if (missing.length) table().in("id", missing).then(take);
    if (needOthers) table().eq("active", true).limit(8).then(take);
    return () => {
      live = false;
    };
  }, [bagKey, preview, storeId, needOthers, ctx.products]);

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const applyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim();
    if (preview) return say(str(w.previewPromoText));
    if (!value) return setMessage(str(w.promoEmptyText));
    setBusy(true);
    const result = await cart.applyDiscount(value, ctx.store?.id ?? "");
    setBusy(false);
    if (result.success) setCode("");
    setMessage(result.success ? "" : result.message);
  };

  const count = cart.items.reduce((n: number, item: any) => n + item.quantity, 0);
  const countText = str(count === 1 ? w.itemsOne : w.itemsMany).replace("{count}", String(count));
  const subtotal = cart.subtotal;
  const off = cart.discount && cart.discountApplies && cart.subtotal > cart.total ? cart.subtotal - cart.total : 0;
  const delivered = Boolean(checkout.selected) || checkout.quote.nothingToShip;
  const calculating = !preview && !checkout.quote.settled;
  const total = calculating ? str(w.calculatingLabel) : money(delivered ? checkout.grandTotal : cart.total);
  const payDisabled = !preview && (!checkout.canPay || checkout.mustChoose);
  const vat = vatNote(ctx.store?.branding, "cart");
  const returnsHref = pageHref(w.returnsLink);
  const shopHref = getStoreLink("/collections/all");

  const pairs = useMemo(() => {
    const inBag = new Set(bagKey.split(","));
    return products
      .filter((p: any) => p.active !== false && !inBag.has(String(p.id)))
      .slice(0, 3);
  }, [products, bagKey]);

  if (!cart.items.length) {
    return (
      <div className="cart-page" data-editor-section={preview ? "cart_words" : undefined}>
        <section className="empty wrap cart-empty">
          <h1 {...editable(preview, "title")}>{str(w.title)}</h1>
          <p {...editable(preview, "emptyTitle")}>{str(w.emptyTitle)}</p>
          <Link className="btn fill" href={shopHref}>
            <span {...editable(preview, "emptyButton")}>{str(w.emptyButton)}</span>
          </Link>
        </section>
      </div>
    );
  }

  return (
    <div className="cart-page">
      <PriceCheckNotice currency={currency} />
      <div className="wrap bag" data-editor-section={preview ? "cart_words" : undefined}>
        <section className="bag-items">
          <h1 {...editable(preview, "title")}>{str(w.title)}</h1>
          <div className="bag-head">
            <span>{countText}</span>
            <Link className="ul" href={shopHref}>{str(w.continueLabel)}</Link>
          </div>
          {cart.items.map((item: any) => {
            const product = products.find((p) => p.id === (item.product_id || item.id));
            const href = product ? getStoreLink(productPath(product)) : "";
            const image = item.image ? <img src={item.image} alt={item.name} /> : null;
            const named = (text: unknown) => str(text).split("{product}").join(item.name);
            return (
              <article className="line" key={item.id}>
                {href ? <Link className="line-img" href={href}>{image}</Link> : <span className="line-img">{image}</span>}
                <h2>{href ? <Link href={href}>{item.name}</Link> : item.name}</h2>
                <p className="line-size">{item.variant_name || ""}</p>
                <b className="line-price">{money(item.price * item.quantity)}</b>
                <div className="step">
                  <button type="button" aria-label={named(w.decreaseLabel)} disabled={item.quantity <= 1} onClick={() => cart.updateQuantity(item.id, item.quantity - 1)}>
                    <img src="/themes/dewe-skin/icons/minus.svg" alt="" />
                  </button>
                  <output>{item.quantity}</output>
                  <button type="button" aria-label={named(w.increaseLabel)} disabled={item.quantity >= 99} onClick={() => cart.updateQuantity(item.id, item.quantity + 1)}>
                    <img src="/themes/dewe-skin/icons/plus.svg" alt="" />
                  </button>
                </div>
                <button
                  type="button"
                  className="ul line-remove"
                  aria-label={`${str(w.removeLabel) || t.remove} ${item.name}`}
                  onClick={() => {
                    cart.removeItem(item.id);
                    say(named(w.removedText));
                  }}
                >
                  {str(w.removeLabel) || t.remove}
                </button>
              </article>
            );
          })}
          {!preview && config.orderNoteEnabled ? (
            <OrderNoteField rows={2} label={config.orderNoteLabel || str(w.noteLabel)} value={cart.orderNote} onChange={cart.setOrderNote} />
          ) : null}
        </section>

        <aside className="summary">
          <h2 {...editable(preview, "summaryHeading")}>{str(w.summaryHeading)}</h2>
          <div className="sum">
            <span>{str(w.subtotalLabel)}</span>
            <b>{money(subtotal)}</b>
          </div>
          {off > 0 ? (
            <div className="sum">
              <span>{str(w.discountLabel)}</span>
              <b>&minus;{money(off)}</b>
            </div>
          ) : null}
          {!preview && !checkout.quote.nothingToShip && (checkout.quote.countries.length > 1 || checkout.needsPostcode) ? (
            <div className="shipto">
              {checkout.quote.countries.length > 1 ? (
                <span className="pick">
                  <ShipToCountrySelect countries={checkout.quote.countries} value={checkout.country} onChange={checkout.setCountry} />
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </span>
              ) : null}
              {checkout.needsPostcode ? (
                <input type="text" autoComplete="postal-code" aria-label="Postcode" placeholder="Postcode" value={checkout.postcode} onChange={(e) => checkout.setPostcode(e.target.value)} />
              ) : null}
            </div>
          ) : null}
          {checkout.options.length > 1 ? (
            <fieldset className="delivery" data-testid="delivery-options">
              <legend>{str(w.deliveryHeading)}</legend>
              {checkout.options.map((o) => (
                <label key={o.rateId}>
                  <input type="radio" name="ship" value={o.rateId} checked={checkout.selected?.rateId === o.rateId} onChange={() => checkout.setRateId(o.rateId)} />
                  <span>
                    {o.name}
                    {o.estimatedDays ? <em>{o.estimatedDays}</em> : null}
                  </span>
                  <b>{o.amount > 0 ? money(o.amount) : str(w.freeLabel)}</b>
                </label>
              ))}
            </fieldset>
          ) : checkout.selected ? (
            <div className="sum">
              <span>{checkout.selected.name}</span>
              <b data-testid="cart-delivery-amount">{checkout.shippingAmount > 0 ? money(checkout.shippingAmount) : str(w.freeLabel)}</b>
            </div>
          ) : checkout.quote.nothingToShip ? null : (
            <div className="sum">
              <span>{str(w.shippingLabel)}</span>
              <b>{str(w.shippingLater)}</b>
            </div>
          )}
          {checkout.quote.error ? <p className="msg" role="alert">{checkout.quote.error}</p> : null}
          {cart.discount && !preview ? (
            <div className="promo">
              <span>{cart.discount.code}</span>
              <button type="button" className="ul" onClick={cart.removeDiscount}>{str(w.removeLabel) || t.remove}</button>
            </div>
          ) : (
            <form className="promo" noValidate onSubmit={applyCode}>
              <input type="text" value={code} onChange={(e) => { setCode(e.target.value); setMessage(""); }} placeholder={str(w.discountPlaceholder)} aria-label={str(w.discountPlaceholder)} autoComplete="off" />
              <button type="submit" className="btn" disabled={busy}>{str(w.applyLabel)}</button>
            </form>
          )}
          {message ? <p className="msg" role="alert">{message}</p> : null}
          <div className="total">
            <span>{preview || delivered ? str(w.totalLabel) : t.totalBeforeDelivery}</span>
            <b data-testid="cart-total">{total}</b>
          </div>
          {!preview && checkout.mustChoose ? <p className="msg">{str(w.chooseDeliveryText)}</p> : null}
          {checkout.error ? <p className="msg" role="alert">{checkout.error}</p> : null}
          <button type="button" className="btn fill" disabled={payDisabled} aria-busy={checkout.paying} onClick={() => (preview ? say(str(w.previewCheckoutText)) : void checkout.pay())}>
            <span {...editable(preview, "checkoutLabel")}>{checkout.paying ? t.goingToPayment : str(w.checkoutLabel)}</span>
          </button>
          {vat ? <p className="msg">{vat}</p> : null}
          <div className="notes">
            {str(w.secureLabel).trim() ? (
              <span>
                <img src="/themes/dewe-skin/icons/lock.svg" alt="" />
                {str(w.secureLabel)}
              </span>
            ) : null}
            {returnsHref ? (
              <Link href={returnsHref}>
                <img src="/themes/dewe-skin/icons/parcel.svg" alt="" />
                {str(w.returnsLabel)}
              </Link>
            ) : null}
          </div>
        </aside>
      </div>
      {pairs.length ? (
        <section className="recs">
          <div className="wrap">
            <h2 {...editable(preview, "alsoHeading")}>{str(w.alsoHeading)}</h2>
            <ProductRow products={pairs} label={str(cards.listLabel)} image={(p) => p.pairs_image} />
          </div>
        </section>
      ) : null}
    </div>
  );
}
