"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { resolveFreeBar } from "@/lib/shipping/freeBar";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { resolveInventory, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { optionGroups } from "@/components/themes/repvale-kit/options";
import { getCachedProduct } from "./variantCache";

const IMG = "/themes/it-girl";

export default function ItGirlCartDrawer() {
  const ctx = useStorefrontOptional();
  // pc-allow: platform GBP currency fallback
  const currency = ctx?.currency ?? "GBP";
  const subdomain = ctx?.subdomain ?? "";
  const products = ctx?.products ?? [];
  const cartConfig = ctx?.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  const getStoreLink = useStoreLink();
  const { isCartOpen, closeCart } = useUI();
  const { items, subtotal, total, itemCount, addItem, updateQuantity, removeItem } = useCart();
  usePriceCheckOnOpen(isCartOpen);

  const panelRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const checkout = useDrawerCheckout({
    store: ctx?.store,
    subdomain,
    isPreview: ctx?.isPreview,
    open: isCartOpen,
    orderNoteOn: cartConfig.orderNoteEnabled,
  });

  useEffect(() => {
    if (!isCartOpen) return;
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => closeBtnRef.current?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
      const opener = openerRef.current;
      if (opener && document.contains(opener)) {
        requestAnimationFrame(() => opener.focus());
      }
    };
  }, [isCartOpen, closeCart]);

  if (!isCartOpen) return null;

  const freeBar = resolveFreeBar({
    config: cartConfig,
    quoteFree: checkout.quote.freeShipping,
    subtotal: typeof total === "number" ? total : subtotal,
    format: (n) => formatPrice(n, currency),
  });

  const money = (n: number) => formatPrice(n, currency);
  const title = cartConfig.title?.trim() || "Your bag";
  const selectedRate = checkout.selected;
  const shippingOptions = checkout.quote.options;
  const displayTotal = checkout.selected ? checkout.grandTotal : total;

  const handleVariantChange = (item: any, nextVariantId: string) => {
    const product =
      getCachedProduct(item.product_id) ||
      products.find((p: any) => String(p.id) === String(item.product_id));
    if (!product) return;
    const variants: any[] = Array.isArray(product.product_variants) ? product.product_variants : [];
    const nextVar = variants.find((v) => String(v.id) === String(nextVariantId));
    if (!nextVar) return;
    const label = (nextVar.product_variant_options || [])
      .map((pvo: any) => pvo.product_option_values?.value)
      .filter(Boolean)
      .join(" / ");
    removeItem(item.id);
    addItem({
      id: cartLineId(product.id, nextVar.id),
      product_id: product.id,
      variant_id: nextVar.id,
      variant_name: label || item.variant_name || null,
      name: item.name,
      price: resolvePrice(product, nextVar),
      image: item.image,
      quantity: item.quantity,
    });
  };

  return (
    <div className="ig-drawer-backdrop" onClick={closeCart}>
      <aside
        ref={panelRef}
        className="ig-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ig-drawer-head">
          <h2>{title}</h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="ig-drawer-close-btn"
            onClick={closeCart}
            aria-label="Close bag"
          >
            <img src={`${IMG}/icons/close.svg`} alt="" width={18} height={18} />
          </button>
        </div>

        {items.length === 0 ? (
          <div className="ig-drawer-body">
            <div className="ig-drawer-empty">
              <img src={`${IMG}/empty-states/bag-polaroid.svg`} alt="" width={170} height={170} />
              <h3>Your bag is empty</h3>
              <p>Add something satin, strappy or sparkly to get started.</p>
              <Link
                href={getStoreLink("/collections/all")}
                className="ig-btn ig-btn-primary"
                onClick={closeCart}
              >
                Shop all
              </Link>
            </div>
          </div>
        ) : (
          <>
            {freeBar.show && (
              <div className="ig-drawer-freebar">
                <p>{freeBar.message}</p>
                <div className="ig-drawer-freebar-track">
                  <div
                    className="ig-drawer-freebar-fill"
                    style={{ width: `${freeBar.percent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="ig-drawer-body">
              <p className="ig-drawer-count">
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </p>

              {items.map((item: any) => {
                const product =
                  getCachedProduct(item.product_id) ||
                  products.find((p: any) => String(p.id) === String(item.product_id));
                const variants: any[] = Array.isArray(product?.product_variants)
                  ? product.product_variants.filter((v: any) => v && v.active !== false)
                  : [];
                const groups = product ? optionGroups(product) : [];
                const hasVarSelect = variants.length > 0 && groups.length > 0;
                const href = getStoreLink(
                  productPath({
                    id: String(item.product_id || item.id),
                    handle: product?.handle || null,
                  })
                );

                return (
                  <div key={item.id} className="ig-drawer-item">
                    <Link href={href} onClick={closeCart}>
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="ig-drawer-item-img" />
                      ) : (
                        <div className="ig-drawer-item-img" />
                      )}
                    </Link>

                    <div>
                      <div className="ig-drawer-item-top">
                        <Link href={href} onClick={closeCart} className="ig-drawer-item-name">
                          {item.name}
                        </Link>
                        <span className="ig-drawer-item-price">
                          {money(item.price * item.quantity)}
                        </span>
                      </div>

                      {item.variant_name && (
                        <p className="ig-drawer-item-meta">{item.variant_name}</p>
                      )}

                      <button
                        type="button"
                        className="ig-drawer-remove-btn"
                        onClick={() => removeItem(item.id)}
                      >
                        Remove
                      </button>

                      <div className="ig-drawer-controls">
                        {hasVarSelect ? (
                          <select
                            className="ig-drawer-select"
                            aria-label={`Size for ${item.name}`}
                            value={item.variant_id || variants[0].id}
                            onChange={(e) => handleVariantChange(item, e.target.value)}
                          >
                            {variants.map((v: any) => {
                              const label = (v.product_variant_options || [])
                                .map((pvo: any) => pvo.product_option_values?.value)
                                .filter(Boolean)
                                .join(" / ");
                              const st = resolveInventory(product, v);
                              const oos = st !== null && st <= 0;
                              return (
                                <option key={v.id} value={v.id} disabled={oos}>
                                  {label || v.sku || "Option"}
                                  {oos ? " (Sold out)" : ""}
                                </option>
                              );
                            })}
                          </select>
                        ) : (
                          <div />
                        )}

                        <select
                          className="ig-drawer-select"
                          aria-label={`Quantity for ${item.name}`}
                          value={item.quantity}
                          onChange={(e) => updateQuantity(item.id, Number(e.target.value))}
                        >
                          {Array.from(
                            { length: Math.max(10, Number(item.quantity) || 1) },
                            (_, i) => i + 1
                          ).map((q) => (
                            <option key={q} value={q}>
                              Qty {q}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}

              {!ctx?.isPreview && shippingOptions.length > 0 && (
                <div className="ig-drawer-delivery">
                  <h3 className="ig-drawer-delivery-heading">Delivery</h3>
                  {shippingOptions.map((opt) => {
                    const isSelected = selectedRate?.rateId === opt.rateId;
                    return (
                      <label
                        key={opt.rateId}
                        className={`ig-drawer-rate${isSelected ? " is-selected" : ""}`}
                      >
                        <span className="ig-drawer-rate-left">
                          <input
                            type="radio"
                            name="ig-delivery-rate"
                            checked={isSelected}
                            onChange={() => checkout.setRateId(opt.rateId)}
                          />
                          <span>
                            <span className="ig-drawer-rate-title">{opt.name}</span>
                            {opt.estimatedDays && (
                              <span className="ig-drawer-rate-meta">{opt.estimatedDays}</span>
                            )}
                          </span>
                        </span>
                        <span className="ig-drawer-rate-price">
                          {opt.amount === 0 ? "Free" : money(opt.amount)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="ig-drawer-footer">
              <div className="ig-drawer-totals">
                <div className="ig-drawer-total-row">
                  <span>Subtotal</span>
                  <span>{money(subtotal)}</span>
                </div>
                {selectedRate && (
                  <div className="ig-drawer-total-row">
                    <span>Delivery</span>
                    <span>{selectedRate.amount === 0 ? "Free" : money(selectedRate.amount)}</span>
                  </div>
                )}
                <div className="ig-drawer-total-row is-grand">
                  <span>Total</span>
                  <span>{money(displayTotal)}</span>
                </div>
              </div>

              <button
                type="button"
                className="ig-drawer-checkout-btn"
                disabled={!checkout.canPay}
                onClick={checkout.pay}
              >
                {checkout.paying
                  ? "Redirecting..."
                  : checkout.mustChoose && !ctx?.isPreview
                  ? "Choose delivery"
                  : "Checkout"}
              </button>

              {(checkout.error || (!ctx?.isPreview && checkout.quote.error)) && (
                <p className="ig-drawer-status" role="alert">{checkout.error || checkout.quote.error}</p>
              )}

              <p className="ig-drawer-stripe-note">
                <img src={`${IMG}/icons/lock.svg`} alt="" width={13} height={13} />
                <span>{cartConfig.deliveryNoteText || "Secure checkout by Stripe"}</span>
              </p>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
