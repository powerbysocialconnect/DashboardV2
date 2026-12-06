"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Ticket, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { resolveImage } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefrontOptional, useStoreLink, useUIStrings } from "./ThemeFrame";

export interface CartDrawerProps {
  currency?: string;
  subdomain?: string;
  storeId?: string;
}

export function CartDrawer(props: CartDrawerProps = {}) {
  const ctx = useStorefrontOptional();
  // pc-allow: platform GBP currency fallback
  const currency = props.currency ?? ctx?.currency ?? "GBP";
  const subdomain = props.subdomain ?? ctx?.subdomain ?? "";
  const storeId = props.storeId ?? ctx?.store?.id ?? "";
  const cartConfig = ctx?.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  const products = ctx?.products ?? [];
  const t = useUIStrings();
  const getStoreLink = useStoreLink();

  const { isCartOpen, closeCart } = useUI();
  const {
    items,
    subtotal,
    discount,
    total,
    itemCount,
    orderNote,
    setOrderNote,
    addItem,
    updateQuantity,
    removeItem,
    applyDiscount,
    removeDiscount,
  } = useCart();

  const [couponInput, setCouponInput] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setIsApplying(true);
    setCouponError(null);

    const result = await applyDiscount(couponInput, storeId);
    if (!result.success) {
      setCouponError(result.message);
    } else {
      setCouponInput("");
    }
    setIsApplying(false);
  };

  useEffect(() => {
    if (isCartOpen) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "unset";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isCartOpen]);

  const upsellProducts = useMemo(() => {
    if (!cartConfig.upsellEnabled || !Array.isArray(products) || products.length === 0) {
      return [];
    }
    const cartProductIds = new Set(items.map((item) => item.product_id || item.id));
    const maxItems = Math.max(1, cartConfig.upsellMaxItems || 2);

    if (cartConfig.upsellSource === "manual" && cartConfig.upsellProductIds.length > 0) {
      return cartConfig.upsellProductIds
        .map((id) => products.find((p: any) => p.id === id))
        .filter((p: any) => p && !cartProductIds.has(p.id) && p.active !== false)
        .slice(0, maxItems);
    }

    return products
      .filter((p: any) => p && !cartProductIds.has(p.id) && p.active !== false)
      .slice(0, maxItems);
  }, [cartConfig.upsellEnabled, cartConfig.upsellMaxItems, cartConfig.upsellSource, cartConfig.upsellProductIds, products, items]);

  const itemHref = (id: string) => getStoreLink(`/product/${id}`);
  const checkoutHref = getStoreLink("/checkout");

  if (ctx?.isSiteMode || isSiteModeStore(ctx?.store) || cartConfig.cartType === "page") {
    return null;
  }

  const drawerTitle = cartConfig.title?.trim() || t.shoppingCart;
  const threshold = Math.max(0, Number(cartConfig.freeDeliveryThreshold) || 0);
  const showFreeDelivery = cartConfig.freeDeliveryEnabled && threshold > 0;
  const remaining = Math.max(0, threshold - subtotal);
  const deliveryUnlocked = subtotal >= threshold;
  const progressPercent = threshold > 0 ? Math.min(100, Math.round((subtotal / threshold) * 100)) : 100;
  const deliveryStatusText = deliveryUnlocked
    ? cartConfig.freeDeliveryUnlockedMessage
    : cartConfig.freeDeliveryRemainingMessage
        .replace("{amount}", formatPrice(remaining, currency))
        .replace("{threshold}", formatPrice(threshold, currency));

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 bg-[color-mix(in_srgb,var(--pc-text)_40%,transparent)] backdrop-blur-[2px] z-[60] transition-opacity duration-500",
          isCartOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={closeCart}
      />

      <aside
        className={cn(
          "fixed top-0 right-0 h-full w-full md:w-[480px] bg-[var(--pc-surface)] z-[70] shadow-2xl transition-transform duration-500 ease-out",
          isCartOpen ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex flex-col h-full bg-[var(--pc-surface)] pc-body">
          <div className="flex items-center justify-between px-6 md:px-8 h-20 border-b border-[var(--pc-border)]">
            <div className="flex items-baseline gap-3">
              <h2 className="text-sm font-bold tracking-[0.2em] uppercase text-[var(--pc-text)]">
                {drawerTitle}
              </h2>
              <span className="text-[11px] text-[var(--pc-muted)]">
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>
            </div>
            <button onClick={closeCart} aria-label="Close cart" className="p-2 -mr-2 hover:opacity-40 transition-opacity">
              <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            </button>
          </div>

          {showFreeDelivery && (
            <div className="px-6 md:px-8 py-3.5 border-b border-[var(--pc-border)] bg-[var(--pc-bg)] space-y-2">
              <p className="text-[11px] font-medium text-[var(--pc-text)]">{deliveryStatusText}</p>
              <div className="w-full h-1.5 bg-[color-mix(in_srgb,var(--pc-text)_12%,transparent)] rounded-[var(--pc-radius)] overflow-hidden">
                <div
                  className="h-full bg-[var(--pc-accent)] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-6 md:px-8">
            {items.length > 0 ? (
              <div className="py-8 space-y-8">
                {items.map((item: any) => (
                  <div key={item.id} className="flex gap-4">
                    <div className="w-24 aspect-[3/4] bg-[color-mix(in_srgb,var(--pc-text)_4%,transparent)] rounded-[var(--pc-radius)] overflow-hidden flex-shrink-0">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                    <div className="flex-1 flex flex-col justify-between py-1">
                      <div>
                        <div className="flex justify-between items-start">
                          <Link href={itemHref(item.product_id || item.id)} onClick={closeCart} className="block group">
                            <h4 className="text-[12px] font-bold text-[var(--pc-text)] uppercase tracking-tight pr-4 group-hover:text-[var(--pc-muted)] transition-colors">
                              {item.name}
                            </h4>
                          </Link>
                          <span className="text-[12px] font-bold text-[var(--pc-text)] tabular-nums">
                            {formatPrice(item.price * item.quantity, currency)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--pc-muted)] mt-1">
                          {item.variant_name || t.defaultVariant}
                        </p>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center border border-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] rounded-[var(--pc-radius)] px-2 py-1">
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="p-1 hover:opacity-50"
                          >
                            <Minus className="w-3" />
                          </button>
                          <span className="mx-3 text-[11px] font-bold w-4 text-center">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="p-1 hover:opacity-50"
                          >
                            <Plus className="w-3" />
                          </button>
                        </div>
                        <button
                          onClick={() => removeItem(item.id)}
                          className="text-[11px] font-medium text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                        >
                          {t.remove}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {cartConfig.orderNoteEnabled && (
                  <div className="pt-6 border-t border-[var(--pc-border)]">
                    <button
                      type="button"
                      onClick={() => setNoteOpen((prev) => !prev)}
                      className="w-full flex items-center justify-between text-[11px] uppercase font-bold tracking-widest text-[var(--pc-text)]"
                    >
                      <span>{cartConfig.orderNoteLabel || "Order note"}</span>
                      <span>{noteOpen ? "−" : "+"}</span>
                    </button>
                    {noteOpen && (
                      <textarea
                        rows={2}
                        value={orderNote}
                        onChange={(e) => setOrderNote(e.target.value)}
                        placeholder="Add delivery instructions or a gift note..."
                        className="mt-3 w-full border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-transparent p-3 text-[12px] text-[var(--pc-text)] placeholder:text-[var(--pc-muted)] focus:outline-none focus:border-[var(--pc-text)]"
                      />
                    )}
                  </div>
                )}

                {upsellProducts.length > 0 && (
                  <div className="pt-6 border-t border-[var(--pc-border)] space-y-3">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-[var(--pc-text)]">
                      {cartConfig.upsellHeading || "Complete the edit"}
                    </p>
                    <div className="space-y-3">
                      {upsellProducts.map((upsell: any) => {
                        const img = resolveImage(upsell);
                        return (
                          <div
                            key={upsell.id}
                            className="flex items-center gap-3 p-2.5 border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-[var(--pc-bg)]"
                          >
                            <div className="w-12 h-14 bg-[color-mix(in_srgb,var(--pc-text)_4%,transparent)] rounded-[var(--pc-radius)] overflow-hidden shrink-0">
                              {img ? (
                                <img src={img} alt={upsell.name} className="w-full h-full object-cover" />
                              ) : null}
                            </div>
                            <div className="flex-1 min-w-0">
                              <Link
                                href={itemHref(upsell.id)}
                                onClick={closeCart}
                                className="block truncate text-[12px] font-bold text-[var(--pc-text)]"
                              >
                                {upsell.name}
                              </Link>
                              <p className="text-[11px] text-[var(--pc-muted)] tabular-nums">
                                {formatPrice(upsell.price, currency)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                addItem({
                                  id: upsell.id,
                                  product_id: upsell.id,
                                  name: upsell.name,
                                  price: upsell.price,
                                  image: img || "",
                                  quantity: 1,
                                })
                              }
                              className="px-3.5 py-1.5 border border-[var(--pc-text)] text-[var(--pc-text)] rounded-[var(--pc-radius)] text-[10px] font-bold uppercase tracking-wider hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] hover:border-[var(--pc-accent)] transition-colors shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-8 border-t border-[var(--pc-border)]">
                  <p className="text-[10px] uppercase font-bold tracking-widest text-[var(--pc-text)] mb-3 text-left">
                    {t.discountCode}
                  </p>

                  {discount ? (
                    <div className="flex items-center justify-between bg-[color-mix(in_srgb,var(--pc-text)_2%,transparent)] border border-[var(--pc-border)] p-4 rounded-[var(--pc-radius)]">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[var(--pc-accent)] flex items-center justify-center">
                          <Ticket className="w-4 h-4 text-[var(--pc-accent-text)]" />
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider">{discount.code}</p>
                          <p className="text-[10px] text-[var(--pc-muted)] uppercase font-bold">
                            {discount.type === "percentage"
                              ? `${discount.value}% ${t.offSuffix}`
                              : `${formatPrice(discount.value, currency)} ${t.offSuffix}`}
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={removeDiscount}
                        className="text-[10px] font-bold uppercase tracking-widest text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
                      >
                        {t.remove}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          placeholder={t.discountCodePlaceholder}
                          className={cn(
                            "flex-1 h-11 border px-4 text-[11px] uppercase tracking-wider bg-transparent text-[var(--pc-text)] placeholder:text-[var(--pc-muted)] focus:outline-none transition-colors rounded-[var(--pc-radius)]",
                            couponError
                              ? "border-[var(--pc-accent)]"
                              : "border-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] focus:border-[var(--pc-text)]"
                          )}
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value);
                            setCouponError(null);
                          }}
                          onKeyDown={(e) => e.key === "Enter" && handleApplyCoupon()}
                        />
                        <button
                          onClick={handleApplyCoupon}
                          disabled={isApplying || !couponInput.trim()}
                          className="px-6 h-11 bg-[var(--pc-surface)] border border-[var(--pc-accent)] text-[var(--pc-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase transition-colors hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {isApplying ? t.applying : t.apply}
                        </button>
                      </div>
                      {couponError && (
                        <p className="mt-2 text-[10px] font-bold text-[var(--pc-accent)] uppercase tracking-wider">
                          {couponError}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 bg-[color-mix(in_srgb,var(--pc-text)_4%,transparent)] rounded-full flex items-center justify-center mb-6">
                  <ShoppingBag className="w-6 h-6 text-[var(--pc-muted)] stroke-[1.25]" />
                </div>
                <h3 className="text-[14px] font-bold uppercase tracking-[0.2em] text-[var(--pc-text)] mb-2">
                  {t.cartEmptyTitle}
                </h3>
                <p className="text-[12px] text-[var(--pc-muted)] max-w-[240px] leading-relaxed mb-8">
                  {t.cartEmptyDescription}
                </p>
                <button
                  onClick={closeCart}
                  className="px-8 h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-widest hover:opacity-90 transition-opacity"
                >
                  {t.continueShopping}
                </button>
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div className="p-6 md:p-8 bg-[var(--pc-surface)] border-t border-[var(--pc-border)] space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="uppercase font-bold tracking-[0.15em] text-[var(--pc-muted)]">
                    {t.subtotal}
                  </span>
                  {subtotal !== total && (
                    <span className="font-bold text-[var(--pc-muted)] tabular-nums line-through decoration-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] decoration-2">
                      {formatPrice(subtotal, currency)}
                    </span>
                  )}
                  {subtotal === total && (
                    <span className="font-bold text-[var(--pc-text)] tabular-nums">
                      {formatPrice(subtotal, currency)}
                    </span>
                  )}
                </div>
                {discount && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="uppercase font-bold tracking-[0.15em] text-[var(--pc-text)]">
                      {t.discount} ({discount.code})
                    </span>
                    <span className="font-bold text-[var(--pc-text)] tabular-nums">
                      -{formatPrice(subtotal - total, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center text-sm pt-2 border-t border-[color-mix(in_srgb,var(--pc-text)_3%,transparent)]">
                  <span className="uppercase font-bold tracking-[0.15em] text-[var(--pc-text)]">
                    {t.total}
                  </span>
                  <span className="font-bold text-[var(--pc-text)] tabular-nums text-lg">
                    {formatPrice(total, currency)}
                  </span>
                </div>
                {cartConfig.deliveryNoteText && (
                  <p className="text-[11px] text-[var(--pc-muted)] pt-1">
                    {cartConfig.deliveryNoteText}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={Boolean(ctx?.isPreview)}
                className={cn(
                  "w-full h-14 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] transition-transform active:scale-[0.98] hover:opacity-90",
                  ctx?.isPreview && "opacity-60 cursor-not-allowed active:scale-100 hover:opacity-60"
                )}
                onClick={() => {
                  if (!ctx?.isPreview) {
                    window.location.href = checkoutHref;
                  }
                }}
              >
                {ctx?.isPreview ? "Preview only" : t.goToCheckout}
              </button>
              <button
                type="button"
                onClick={closeCart}
                className="w-full py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors text-center"
              >
                {t.continueShopping}
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
