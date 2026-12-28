"use client";

/** The full bag page: lines on the left, order summary on the right, a "you may also like" row below. */
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { withDemoImages } from "@/lib/products/demoImages";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { resolveFreeBar } from "@/lib/shipping/freeBar";
import { getCardPrice, getProductCardImageSrc, isSoldOut } from "@/lib/commerce/productUtils";
import { vatNote } from "@/lib/stores/brandSettings";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { createClient } from "@/lib/supabase/client";
import { bagLine } from "./addToBag";
import ProductCard from "./ProductCard";
import { pickProducts } from "./pick";
import { Icon } from "./icons";
import { useShellClass } from "./shell";

const num = (v: unknown, fallback: number) => {
  const n = Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** A line as the page draws it, whether it is in the real bag or the preview sample. */
interface Line {
  id: string;
  productId: string;
  name: string;
  image: string;
  price: number;
  was: number;
  quantity: number;
  size: string;
  colour: string;
  product: any;
  variantId: string | null;
}

export default function CartPage() {
  const ctx = useStorefront();
  const t = useUIStrings();
  const w = useKitSection("cart_words");
  const cart = useCart();
  const getStoreLink = useStoreLink();
  const wishlist = useWishlist(ctx.store?.id ?? null);
  const config = ctx.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  // pc-allow: platform GBP currency fallback
  const currency = ctx.currency ?? "GBP";
  const money = (n: number) => formatPrice(n, currency);
  const checkout = useDrawerCheckout({ store: ctx.store, subdomain: ctx.subdomain ?? "", isPreview: ctx.isPreview, open: true, orderNoteOn: config.orderNoteEnabled });
  usePriceCheckOnOpen();

  const preview = Boolean(ctx.isPreview);
  // The bag page is served without the product list, so the products in the bag (with their sizes and colours) are read here.
  const [fetched, setFetched] = useState<any[]>([]);
  const products: any[] = useMemo(() => {
    const own: any[] = ctx.products ?? [];
    return [...own, ...fetched.filter((f) => !own.some((p) => p.id === f.id))];
  }, [ctx.products, fetched]);
  const bagKey = cart.items.map((i: any) => i.product_id || i.id).join(",");
  useEffect(() => {
    if (preview || !bagKey) return;
    const have = new Set(products.map((p) => String(p.id)));
    const missing = Array.from(new Set(bagKey.split(","))).filter((id) => id && !have.has(id));
    if (!missing.length) return;
    let live = true;
    createClient()
      .from("products")
      .select(
        "*, product_option_groups(id, name, position, product_option_values(id, value, position)), product_variants(id, stock, active, is_default, price, compare_at_price, sale_price, image_url, product_variant_options(option_value_id, product_option_values(id, value, option_group_id)))"
      )
      .eq("store_id", ctx.store?.id ?? "")
      .in("id", missing)
      .then(({ data }) => {
        if (live && data?.length) setFetched((now) => [...now, ...data.filter((d: any) => !now.some((n) => n.id === d.id)).map(withDemoImages)]);
      });
    return () => {
      live = false;
    };
  }, [bagKey, preview, products]);
  const sampling = preview && cart.items.length === 0;
  const [sample, setSample] = useState<Record<string, { quantity: number; size?: string; colour?: string }> | null>(null);
  const [sampleShip, setSampleShip] = useState("standard");
  const [sampleCode, setSampleCode] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>({ text: "", error: false });
  const [removed, setRemoved] = useState<string[]>([]);

  const sampleIds = useMemo(() => {
    const picked = Array.isArray(w.sampleProductIds) ? (w.sampleProductIds as unknown[]).filter((v): v is string => typeof v === "string") : [];
    const fromList = picked.map((id) => products.find((p) => p.id === id)).filter(Boolean) as any[];
    return (fromList.length ? fromList : products.slice(0, 2)).map((p) => p.id as string);
  }, [w.sampleProductIds, products]);

  const toLine = (item: any): Line => {
    const product = products.find((p) => p.id === (item.product_id || item.id)) ?? null;
    const parts = String(item.variant_name ?? "").split(" / ");
    const groups = product ? optionGroups(product) : [];
    const colourGroup = groups.find((g) => isColourGroup(g.name));
    const sels: Record<string, string> = item.variant_selections ?? {};
    const picked = (test: (name: string) => boolean) => Object.entries(sels).find(([name]) => test(name))?.[1] ?? "";
    const colour = (colourGroup && sels[colourGroup.name]) || (colourGroup ? parts[groups.indexOf(colourGroup)] : "") || picked(isColourGroup);
    const other = groups.find((g) => !isColourGroup(g.name));
    const size = (other && sels[other.name]) || (other ? parts[groups.indexOf(other)] : "") || picked((n) => !isColourGroup(n));
    const card = product ? getCardPrice(product) : { price: item.price, wasPrice: 0 };
    return {
      id: item.id,
      productId: item.product_id || item.id,
      name: item.name,
      image: item.image || "",
      price: item.price,
      was: card.wasPrice && card.wasPrice > card.price ? card.wasPrice : 0,
      quantity: item.quantity,
      size,
      colour,
      product,
      variantId: item.variant_id ?? null,
    };
  };

  const sampleLines: Line[] = sampling
    ? (sampleIds
        .filter((id) => !removed.includes(id))
        .map((id) => {
          const product = products.find((p) => p.id === id);
          if (!product) return null;
          const groups = optionGroups(product);
          const colourGroup = groups.find((g) => isColourGroup(g.name));
          const other = groups.find((g) => !isColourGroup(g.name));
          const own = sample?.[id];
          const card = getCardPrice(product);
          const start = (product.product_variants ?? []).find((v: any) => v.is_default) ?? (product.product_variants ?? [])[0];
          const startValues: string[] = (start?.product_variant_options ?? []).map((o: any) => String(o.product_option_values?.value ?? ""));
          const startOf = (g?: { values: Array<{ value: string }> }) => g?.values.find((v) => startValues.includes(v.value))?.value ?? g?.values[0]?.value ?? "";
          return {
            id,
            productId: id,
            name: product.name,
            image: product.bag_image || product.card_image || getProductCardImageSrc(product.image_urls ?? product.images),
            price: card.price,
            was: card.wasPrice && card.wasPrice > card.price ? card.wasPrice : 0,
            quantity: own?.quantity ?? 1,
            size: own?.size ?? startOf(other),
            colour: own?.colour ?? startOf(colourGroup),
            product,
            variantId: null,
          } as Line;
        })
        .filter(Boolean) as Line[])
    : [];
  const lines: Line[] = sampling ? sampleLines : cart.items.map(toLine);
  const count = lines.reduce((n, l) => n + l.quantity, 0);

  const patchSample = (id: string, patch: Partial<{ quantity: number; size: string; colour: string }>) =>
    setSample((prev) => ({ ...(prev ?? {}), [id]: { quantity: 1, ...(prev?.[id] ?? {}), ...patch } }));

  const setQuantity = (line: Line, quantity: number) => {
    const next = Math.max(1, Math.min(10, quantity));
    if (sampling) patchSample(line.id, { quantity: next });
    else cart.updateQuantity(line.id, next);
  };
  const remove = (line: Line) => {
    if (sampling) setRemoved((r) => [...r, line.id]);
    else cart.removeItem(line.id);
  };
  const moveToWishlist = (line: Line) => {
    if (!wishlist.has(line.productId)) wishlist.toggle(line.productId);
    remove(line);
  };
  /** A different size or colour is a different variant: swap the line for it, keeping the quantity. */
  const change = (line: Line, kind: "size" | "colour", value: string) => {
    if (sampling) return patchSample(line.id, { [kind]: value });
    const product = line.product;
    if (!product) return;
    const groups = optionGroups(product);
    const picks: Record<string, string> = {};
    groups.forEach((g) => {
      const wanted = isColourGroup(g.name) ? (kind === "colour" ? value : line.colour) : kind === "size" ? value : line.size;
      const own = g.values.find((v) => v.value === wanted) ?? g.values[0];
      picks[g.id] = own.id;
    });
    const variant = variantsWith(product, picks).find((v: any) => !isSoldOut(product, v));
    if (!variant) return;
    cart.removeItem(line.id);
    cart.addItem({ ...bagLine(product, variant), quantity: line.quantity });
  };

  // Totals
  const sub = sampling ? sampleLines.reduce((s, l) => s + l.price * l.quantity, 0) : cart.subtotal;
  const sampleOff = sampling && sampleCode ? Math.min(num(w.samplePromoOff, 5), sub) : 0;
  const liveOff = !sampling && cart.discount && cart.discountApplies && cart.subtotal > cart.total ? cart.subtotal - cart.total : 0;
  const off = sampling ? sampleOff : liveOff;
  const merch = sub - off;
  const sampleFrom = num(w.sampleFreeFrom, 75);
  const bar = sampling
    ? { show: true, threshold: sampleFrom, remaining: Math.max(0, sampleFrom - merch), unlocked: merch >= sampleFrom, percent: Math.min(100, Math.round((merch / sampleFrom) * 100)), message: "" }
    : resolveFreeBar({ config, quoteFree: checkout.quote.freeShipping, subtotal: merch, format: money });
  const barText = bar.unlocked ? str(w.freeUnlockedText, "You've unlocked free standard delivery") : str(w.freeRemainingText, "You're {amount} away from free shipping").replace("{amount}", money(bar.remaining));
  const liveBarText = preview ? barText : bar.message;

  const sampleOptions = [
    { id: "standard", label: str(w.standardLabel, "Standard"), note: str(w.standardNote), fee: bar.unlocked ? 0 : num(w.standardFee, 3.95) },
    { id: "express", label: str(w.expressLabel, "Express"), note: str(w.expressNote), fee: num(w.expressFee, 6.95) },
  ];
  // The cheapest real delivery rate is picked at first, so checkout works straight away.
  const cheapestRate = useMemo(() => [...checkout.options].sort((a, b) => a.amount - b.amount)[0]?.rateId ?? "", [checkout.options]);
  useEffect(() => {
    if (!preview && checkout.mustChoose && cheapestRate) checkout.setRateId(cheapestRate);
  }, [preview, checkout.mustChoose, cheapestRate, checkout.setRateId]);
  const liveDelivered = Boolean(checkout.selected) || checkout.quote.nothingToShip;
  const total = sampling
    ? merch + (sampleOptions.find((o) => o.id === sampleShip)?.fee ?? 0)
    : liveDelivered
      ? checkout.grandTotal
      : cart.total;
  const calculating = !preview && !checkout.quote.settled;
  const totalText = calculating ? str(w.calculatingLabel, "Calculating") : money(total);

  const applyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim();
    if (!value) return setMessage({ text: str(w.promoEmptyText, "Enter a promo code first."), error: true });
    if (sampling) {
      if (value.toUpperCase() === str(w.samplePromoCode).toUpperCase()) {
        setSampleCode(true);
        setMessage({ text: "", error: false });
      } else setMessage({ text: str(w.promoInvalidText, "That code isn't valid.").replace("{code}", str(w.samplePromoCode)), error: true });
      return;
    }
    setBusy(true);
    const result = await cart.applyDiscount(value, ctx.store?.id ?? "");
    setBusy(false);
    if (result.success) setCode("");
    setMessage({ text: result.success ? "" : result.message, error: !result.success });
  };

  useShellClass("cart-page");
  useShellClass("has-bar", lines.length > 0);

  const home = getStoreLink("/");
  const shopHref = getStoreLink("/collections/all");
  const title = str(w.title, "MY BAG");
  const countText = str(count === 1 ? w.itemsOne : w.itemsMany, "{count} items").replace("{count}", String(count));
  const also = pickProducts(
    products.filter((p) => !lines.some((l) => l.productId === p.id)),
    { source: "latest", limit: 4 }
  );
  const vat = vatNote(ctx.store?.branding, "cart");
  const terms = str(w.termsLink);
  const privacy = str(w.privacyLink);
  const pay = () => void checkout.pay();
  const payDisabled = preview || !checkout.canPay || (!preview && checkout.mustChoose);
  const payLabel = checkout.paying ? t.goingToPayment : str(w.checkoutLabel, "PROCEED TO CHECKOUT");
  const PayEl = ({ className }: { className?: string }) => (
    <button type="button" className={className ? `btn ${className}` : "btn"} disabled={payDisabled && !preview} onClick={pay} aria-busy={checkout.paying}>
      {payLabel}
    </button>
  );

  if (!lines.length) {
    return (
      <>
        <section className="empty">
          <h1>{title}</h1>
          <div className="empty__a">
            <img src={str(w.emptyImage, "/themes/she-like/empty-states/she-like-bag-art.svg")} alt="" />
          </div>
          <p>{str(w.emptyTitle, t.cartEmptyTitle)}</p>
          <Link className="btn" href={shopHref}>
            {str(w.emptyButton, "SHOP NEW IN")}
          </Link>
        </section>
      </>
    );
  }

  return (
    <>
      <PriceCheckNotice currency={currency} />
      <div className="cart">
        <section aria-labelledby="ct">
          <h1 id="ct">
            {title}
            <small>({countText})</small>
          </h1>
          {bar.show ? (
            <div className="fsb">
              <div className="fsb__t">
                <Icon name="truck" />
                <span>{liveBarText}</span>
              </div>
              <div className="fsb__bar" role="progressbar" aria-valuemin={0} aria-valuemax={Math.round(bar.threshold)} aria-valuenow={Math.round(Math.min(merch, bar.threshold))} aria-label={str(w.progressLabel, "Progress to free shipping")}>
                <i style={{ width: `${bar.percent}%` }} />
              </div>
            </div>
          ) : null}
          {lines.map((line) => {
            const groups = line.product ? optionGroups(line.product) : [];
            const sizeGroup = groups.find((g) => !isColourGroup(g.name));
            const colourGroup = groups.find((g) => isColourGroup(g.name));
            const href = getStoreLink(line.product ? productPath(line.product) : "/");
            const disabledValue = (g: { id: string; values: { id: string; value: string }[] }, valueId: string, isCurrent: boolean) => {
              if (isCurrent || sampling || !line.product) return false;
              const picks: Record<string, string> = {};
              groups.forEach((x) => {
                const wanted = x.id === g.id ? valueId : (x.values.find((v) => v.value === (isColourGroup(x.name) ? line.colour : line.size)) ?? x.values[0]).id;
                picks[x.id] = wanted;
              });
              return !variantsWith(line.product, picks).some((v: any) => !isSoldOut(line.product, v));
            };
            return (
              <article className="li" key={line.id}>
                <Link className="li__im" href={href}>
                  {line.image ? <img src={line.image} alt={line.name} /> : null}
                </Link>
                <div className="li__b">
                  <div className="li__top">
                    <div>
                      <Link className="li__n" href={href}>
                        {line.name}
                      </Link>
                      <div className="li__v">{[line.colour, line.size].filter(Boolean).join(" · ")}</div>
                    </div>
                    <div className="li__p" style={line.was ? undefined : { color: "var(--pc-text)" }}>
                      {money(line.price * line.quantity)}
                      {line.was ? <s>{money(line.was * line.quantity)}</s> : null}
                    </div>
                  </div>
                  {sizeGroup || colourGroup ? (
                    <div className="li__c">
                      {sizeGroup ? (
                        <label className="fld">
                          <small>{str(w.sizeLabel, "Size")}</small>
                          <select value={line.size} onChange={(e) => change(line, "size", e.target.value)}>
                            {sizeGroup.values.map((v) => (
                              <option key={v.id} value={v.value} disabled={disabledValue(sizeGroup, v.id, v.value === line.size)}>
                                {v.value}
                              </option>
                            ))}
                          </select>
                          <Icon name="down" />
                        </label>
                      ) : null}
                      {colourGroup ? (
                        <label className="fld w">
                          <small>{str(w.colourLabel, "Colour")}</small>
                          <select value={line.colour} onChange={(e) => change(line, "colour", e.target.value)}>
                            {colourGroup.values.map((v) => (
                              <option key={v.id} value={v.value}>
                                {v.value}
                              </option>
                            ))}
                          </select>
                          <Icon name="down" />
                        </label>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="li__a">
                    <div className="qty" role="group" aria-label={str(w.quantityLabel, "Quantity")}>
                      <button type="button" aria-label={`${str(w.decreaseLabel, "Decrease quantity")}: ${line.name}`} onClick={() => setQuantity(line, line.quantity - 1)}>
                        <Icon name="minus" />
                      </button>
                      <span aria-live="polite">{line.quantity}</span>
                      <button type="button" aria-label={`${str(w.increaseLabel, "Increase quantity")}: ${line.name}`} onClick={() => setQuantity(line, line.quantity + 1)}>
                        <Icon name="plus" />
                      </button>
                    </div>
                    <button type="button" onClick={() => remove(line)}>
                      {str(w.removeLabel, t.remove)}
                    </button>
                    {ctx.wishlistEnabled ? (
                      <button type="button" onClick={() => moveToWishlist(line)}>
                        {str(w.moveLabel, "Move to wishlist")}
                      </button>
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
          {!preview && config.orderNoteEnabled ? (
            <OrderNoteField rows={2} label={config.orderNoteLabel || str(w.noteLabel, "Order note")} value={cart.orderNote} onChange={cart.setOrderNote} />
          ) : null}
          <Link className="addmore" href={shopHref}>
            {str(w.addMoreLabel, "+ Add items")}
          </Link>
        </section>

        <aside className="sum" aria-labelledby="osum">
          <h2 id="osum">{str(w.summaryHeading, "ORDER SUMMARY")}</h2>
          {sampling || !cart.discount ? (
            <>
              <label className="sum__lab" htmlFor="pc">
                {str(w.promoLabel, "Promo code")}
              </label>
              <form className="promo-f" onSubmit={applyCode}>
                <input id="pc" value={sampling && sampleCode && !code ? str(w.samplePromoCode) : code} onChange={(e) => { setCode(e.target.value); setMessage({ text: "", error: false }); if (sampling) setSampleCode(false); }} placeholder={str(w.promoPlaceholder, "Enter code")} autoComplete="off" />
                <button className="btn" type="submit" disabled={busy}>
                  {str(w.applyLabel, "APPLY")}
                </button>
              </form>
              <div className={message.error ? "promo-m err" : "promo-m"} role="status">
                {message.text || (sampling && sampleCode ? str(w.samplePromoNote) : "")}
              </div>
            </>
          ) : (
            <>
              <span className="sum__lab">{str(w.promoLabel, "Promo code")}</span>
              <div className="promo-m" role="status">
                {cart.discount.code}{" "}
                <button type="button" className="link-u" onClick={cart.removeDiscount}>
                  {str(w.removeLabel, t.remove)}
                </button>
              </div>
            </>
          )}
          <div className="row">
            <span>{str(w.subtotalLabel, t.subtotal)}</span>
            <b>{money(sub)}</b>
          </div>
          {off > 0 ? (
            <div className="row disc">
              <span>{str(w.discountLabel, "Promo discount")}</span>
              <b>&minus;{money(off)}</b>
            </div>
          ) : null}
          {sampling ? (
            <fieldset className="dl">
              <legend>{str(w.deliveryHeading, "Delivery")}</legend>
              {sampleOptions.map((o) => (
                <label key={o.id}>
                  <input type="radio" name="ship" value={o.id} checked={sampleShip === o.id} onChange={() => setSampleShip(o.id)} />
                  <span>
                    {o.label}
                    {o.note ? <em>{o.note}</em> : null}
                  </span>
                  <b>{o.fee === 0 ? str(w.freeLabel, "Free") : money(o.fee)}</b>
                </label>
              ))}
            </fieldset>
          ) : checkout.options.length > 1 ? (
            <fieldset className="dl" data-testid="delivery-options">
              <legend>{str(w.deliveryHeading, "Delivery")}</legend>
              {checkout.options.map((o) => (
                <label key={o.rateId}>
                  <input type="radio" name="ship" value={o.rateId} checked={checkout.selected?.rateId === o.rateId} onChange={() => checkout.setRateId(o.rateId)} />
                  <span>
                    {o.name}
                    {o.estimatedDays ? <em>{o.estimatedDays}</em> : null}
                  </span>
                  <b>{o.amount > 0 ? money(o.amount) : str(w.freeLabel, "Free")}</b>
                </label>
              ))}
            </fieldset>
          ) : checkout.selected ? (
            <div className="row">
              <span>{checkout.selected.name}</span>
              <b data-testid="cart-delivery-amount">{checkout.shippingAmount > 0 ? money(checkout.shippingAmount) : str(w.freeLabel, "Free")}</b>
            </div>
          ) : checkout.quote.error ? (
            <p className="promo-m err" role="alert">
              {checkout.quote.error}
            </p>
          ) : null}
          <div className="tot">
            <span>{preview || liveDelivered ? str(w.totalLabel, "Total") : t.totalBeforeDelivery}</span>
            <b data-testid="cart-total">{totalText}</b>
          </div>
          {!preview && checkout.mustChoose ? <p className="sum__n">{str(w.chooseDeliveryText, "Choose a delivery option to continue.")}</p> : null}
          {checkout.error ? (
            <p className="promo-m err" role="alert">
              {checkout.error}
            </p>
          ) : null}
          <PayEl />
          {vat ? <p className="sum__n">{vat}</p> : null}
          {terms || privacy ? (
            <p className="sum__n">
              {str(w.termsIntro, "By checking out, you agree to our")}
              <br />
              {terms ? <Link href={getStoreLink(terms)}>{str(w.termsLabel, "Terms")}</Link> : null}
              {terms && privacy ? ` ${str(w.andLabel, "and")} ` : null}
              {privacy ? <Link href={getStoreLink(privacy)}>{str(w.privacyLabel, "Privacy Policy")}</Link> : null}.
            </p>
          ) : null}
        </aside>
      </div>
      {also.length ? (
        <section className="sec">
          <div className="sec__h">
            <h2>{str(w.alsoHeading, "YOU MAY ALSO LIKE")}</h2>
          </div>
          <div className="grid4 c20 rail">
            {also.map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}
      <div className="bar">
        <div>
          <small>{str(w.totalLabel, "Total")}</small>
          <b>{totalText}</b>
        </div>
        <PayEl />
      </div>
    </>
  );
}
