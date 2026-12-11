"use client";

import React, { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { hasVariants, resolveImage, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { productPath } from "@/lib/products/handle";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useCardSettings } from "./ProductCard";
import { Icon, bkMoney, cssVars, list, pickProducts, str, useBkSection } from "./shared";

/** G5 / C1-C5: slide-out bag with promo progress, lines, one pairing and subtotal. */
export default function BeautyKlubCartDrawer() {
  const router = useRouter();
  const s = useBkSection("bk_cart_drawer");
  const { products, currency, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const { isCartOpen, closeCart } = useUI();
  const { items, subtotal, updateQuantity, removeItem, addItem } = useCart();
  const card = useCardSettings();
  const closeRef = useRef<HTMLButtonElement>(null);
  const money = (n: number) => bkMoney(n, currency, card.hideZeroDecimals);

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
      price: resolvePrice(pair),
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

          {pair ? (
            <div className="bk-cart-pair">
              <h3>{str(s.pairingsTitle)}</h3>
              <div>
                {resolveImage(pair) ? <img src={resolveImage(pair)} alt={pair.name} /> : <span />}
                <p>
                  <b>{pair.name}</b>
                  <small>{money(resolvePrice(pair))}</small>
                </p>
                <button type="button" className="bk-quick-add" onClick={addPair}>
                  {str(s.pairingAddLabel)} <Icon name="plus" />
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="bk-drawer-bottom">
          <div className="bk-subtotal">
            <strong>{str(s.subtotalLabel)}</strong>
            <strong>{money(subtotal)}</strong>
          </div>
          {s.note ? <p>{str(s.note)}</p> : null}
          <button
            type="button"
            className="bk-black-button bk-checkout"
            disabled={Boolean(isPreview) || items.length === 0}
            onClick={() => {
              if (!isPreview) window.location.href = getStoreLink("/checkout");
            }}
          >
            {isPreview ? str(s.previewCheckoutLabel) : str(s.checkoutLabel)} <Icon name="right" />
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
