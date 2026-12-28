"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Minus, Plus, ShoppingBag, Ticket, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { getCardPrice, quickAddLine, resolveImage } from "@/lib/commerce/productUtils";
import { selectUpsellProducts } from "@/lib/commerce/upsell";
import { formatPrice } from "@/lib/currency";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import OrderNoteField from "./OrderNoteField";
import { useCart, usePriceCheckOnOpen, type CartItem } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import { useStorefrontOptional, useStoreLink, useUIStrings } from "./ThemeFrame";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import DeliveryPicker from "./DeliveryPicker";
import { vatNote } from "@/lib/stores/brandSettings";
import { resolveFreeBar } from "@/lib/shipping/freeBar";
import { useDialogKeys } from "./useDialogKeys";

export interface CartDrawerProps {
  currency?: string;
  subdomain?: string;
  storeId?: string;
  /** Optional, for a theme that restyles the bag through its data-pc-bag parts. */
  look?: CartDrawerLook;
}

export interface CartDrawerLook {
  /** The discount box opens from a "+" row instead of always showing. */
  discountCollapsed?: boolean;
  /** Drawn after the checkout and keep-shopping button words. */
  actionIcon?: React.ReactNode;
  /** A line under the checkout button. */
  footNote?: React.ReactNode;
  /** While a delivery choice is still to be made: shown instead of the total, and on the button. */
  chooseDeliveryText?: React.ReactNode;
  chooseDeliveryButton?: string;
  /** Replaces the whole empty-bag block. */
  empty?: (close: () => void) => React.ReactNode;
  /** A "Delivery" money row between the subtotal and the total. */
  deliveryRow?: boolean;
  /** A real dialog: Esc closes, focus moves in and stays in, then returns; unreachable when closed. */
  modal?: boolean;
  /** Delivery choices sit with the bag lines, above the discount code, not in the foot. */
  deliveryBeforeDiscount?: boolean;
  /** The discount code sits at the top of the foot, not under the bag lines. */
  discountInFoot?: boolean;
  /** Delivery choices fold under one row with this heading. It opens by itself when the shopper has to choose. */
  deliveryToggle?: { label: string; icon?: React.ReactNode; openIcon: React.ReactNode; closedIcon: React.ReactNode };
  /** Heading over the delivery choices. */
  deliveryHeading?: string;
  /** Words inside the open order note box, which is then three lines tall. */
  notePlaceholder?: string;
  /** The line under a product's name, when the plain choice ("M") is not enough. */
  variantText?: (item: CartItem) => string;
  /** The minus button stops at one; Remove is the way to take a line out. */
  minOne?: boolean;
  /** Small words after "Total", such as the currency. */
  totalNote?: React.ReactNode;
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
    discountApplies,
  } = useCart();
  usePriceCheckOnOpen(isCartOpen);
  const look = props.look;
  const [discountOpen, setDiscountOpen] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);

  const [couponInput, setCouponInput] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  // A saved note (from an earlier visit) opens the note box so the shopper can see it.
  const hasNote = orderNote.trim().length > 0;
  useEffect(() => {
    if (hasNote) setNoteOpen(true);
  }, [hasNote]);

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

  const panelRef = useRef<HTMLElement>(null);
  const modal = Boolean(look?.modal);
  useDialogKeys(modal && isCartOpen, panelRef, closeCart);

  const upsellProducts = useMemo(
    () =>
      selectUpsellProducts({
        products,
        cartProductIds: new Set(items.map((item) => item.product_id || item.id)),
        upsellEnabled: cartConfig.upsellEnabled,
        upsellSource: cartConfig.upsellSource,
        upsellProductIds: cartConfig.upsellProductIds,
        upsellMaxItems: cartConfig.upsellMaxItems,
      }),
    [cartConfig.upsellEnabled, cartConfig.upsellMaxItems, cartConfig.upsellSource, cartConfig.upsellProductIds, products, items]
  );

  const itemHref = (id: string) => getStoreLink(`/product/${id}`);

  // One quote serves the free-delivery bar, the delivery choice and the total, and the pay button
  // asks Stripe for the same delivery option, so the total shown is the total charged.
  const checkout = useDrawerCheckout({
    store: ctx?.store,
    subdomain,
    isPreview: ctx?.isPreview,
    open: isCartOpen,
    orderNoteOn: cartConfig.orderNoteEnabled,
  });
  const shippingQuote = checkout.quote;
  const deliveryNeedsShopper = checkout.mustChoose || checkout.postcodeMissing || Boolean(shippingQuote.error);
  useEffect(() => {
    if (deliveryNeedsShopper) setDeliveryOpen(true);
  }, [deliveryNeedsShopper]);

  if (ctx?.isSiteMode || isSiteModeStore(ctx?.store) || cartConfig.cartType === "page") {
    return null;
  }

  const vatLine = vatNote(ctx?.store?.branding, "cart");
  const drawerTitle = cartConfig.title?.trim() || t.shoppingCart;
  const freeBar = resolveFreeBar({
    config: cartConfig,
    quoteFree: shippingQuote.freeShipping,
    subtotal: typeof total === "number" ? total : subtotal,
    format: (n) => formatPrice(n, currency),
  });
  const showFreeDelivery = freeBar.show;
  const progressPercent = freeBar.percent;
  const deliveryStatusText = freeBar.message;

  // Digital-only bags, and stores with nothing to pick from, have no delivery row at all.
  const deliveryToFold =
    !shippingQuote.nothingToShip &&
    (!shippingQuote.settled || Boolean(shippingQuote.error) || checkout.options.length > 0 || shippingQuote.countries.length > 1 || checkout.needsPostcode);

  // Why the bag cannot be delivered or bought is never folded away.
  const foldOpen = deliveryOpen || (shippingQuote.settled && Boolean(shippingQuote.error));

  const awaitingDelivery = Boolean(look?.chooseDeliveryButton) && !ctx?.isPreview && checkout.mustChoose;
  const discountShown = !look?.discountCollapsed || discountOpen || Boolean(discount) || Boolean(couponError);

  const discountBox = (
    <div data-pc-bag="discount" className="pt-4 md:pt-5 border-t border-[var(--pc-border)]">
      {look?.discountCollapsed ? (
        <button
          type="button"
          data-pc-bag="discount-toggle"
          onClick={() => setDiscountOpen((prev) => !prev)}
          aria-expanded={discountShown}
          className="w-full min-h-[44px] flex items-center justify-between text-left text-[var(--pc-text)]"
        >
          <span>{t.discountCode}</span>
          {discountShown ? <Minus className="w-4 h-4" aria-hidden /> : <Plus className="w-4 h-4" aria-hidden />}
        </button>
      ) : (
        <p className="text-[10px] uppercase font-bold tracking-widest text-[var(--pc-text)] mb-2.5 text-left">
          {t.discountCode}
        </p>
      )}

      {!discountShown ? null : discount ? (
        <div data-pc-bag="discount-applied" className="flex items-center justify-between bg-[color-mix(in_srgb,var(--pc-text)_2%,transparent)] border border-[var(--pc-border)] p-3.5 rounded-[var(--pc-radius)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[var(--pc-accent)] flex items-center justify-center shrink-0">
              <Ticket className="w-4 h-4 text-[var(--pc-accent-text)]" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider truncate">{discount.code}</p>
              {discountApplies ? (
                <p className="text-[10px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] uppercase font-bold">
                  {Number(discount.value) <= 0
                    ? t.freeDelivery
                    : discount.type === "percentage"
                    ? `${discount.value}% ${t.offSuffix}`
                    : `${formatPrice(discount.value, currency)} ${t.offSuffix}`}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={removeDiscount}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-2 text-[10px] font-bold uppercase tracking-widest text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors shrink-0"
          >
            {t.remove}
          </button>
        </div>
      ) : (
        <>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label={t.discountCode}
              placeholder={t.discountCodePlaceholder}
              className={cn(
                "flex-1 min-w-0 h-11 border px-3.5 text-[11px] uppercase tracking-wider bg-transparent text-[var(--pc-text)] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] focus:outline-none transition-colors rounded-[var(--pc-radius)]",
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
              type="button"
              onClick={handleApplyCoupon}
              disabled={isApplying || !couponInput.trim()}
              className="min-h-[44px] min-w-[44px] px-5 h-11 bg-[var(--pc-surface)] border border-[var(--pc-accent)] text-[var(--pc-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase transition-colors hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] shrink-0 disabled:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] disabled:cursor-not-allowed"
            >
              {isApplying ? t.applying : t.apply}
            </button>
          </div>
          {couponError && (
            <p data-pc-bag="discount-error" className="mt-2 text-[10px] font-bold text-[var(--pc-accent)] uppercase tracking-wider">
              {couponError}
            </p>
          )}
        </>
      )}
    </div>
  );

  return (
    <>
      <div
        data-pc-bag="shade"
        className={cn(
          "fixed inset-0 bg-[color-mix(in_srgb,var(--pc-text)_40%,transparent)] backdrop-blur-[2px] z-[60] transition-opacity duration-500",
          isCartOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
        onClick={closeCart}
      />

      <aside
        ref={panelRef}
        {...(modal
          ? { role: "dialog", "aria-modal": true, "aria-label": drawerTitle, tabIndex: -1, inert: !isCartOpen }
          : {})}
        data-pc-bag="panel"
        className={cn(
          "fixed top-0 right-0 h-full w-full md:w-[480px] bg-[var(--pc-surface)] z-[70] transition-[transform,box-shadow] duration-500 ease-out",
          // Closed, the shadow would show as a grey strip down the right edge of the page.
          isCartOpen ? "translate-x-0 shadow-2xl" : "translate-x-full"
        )}
      >
        <div className="flex flex-col h-full bg-[var(--pc-surface)] pc-body">
          <div data-pc-bag="head" className="flex items-center justify-between px-4 md:px-8 h-16 md:h-20 shrink-0 border-b border-[var(--pc-border)]">
            <div className="flex items-baseline gap-3">
              <h2 data-pc-bag="title" className="text-sm font-bold tracking-[0.2em] uppercase text-[var(--pc-text)]">
                {drawerTitle}
              </h2>
              <span data-pc-bag="count" className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                {itemCount} {itemCount === 1 ? "item" : "items"}
              </span>
            </div>
            <button
              type="button"
              onClick={closeCart}
              aria-label="Close cart"
              className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center -mr-2 hover:opacity-40 transition-opacity"
            >
              <X className="w-5 h-5 text-[var(--pc-text)] stroke-[1.25]" />
            </button>
          </div>

          {showFreeDelivery && (
            <div data-pc-bag="ship" className="px-4 md:px-8 py-3 shrink-0 border-b border-[var(--pc-border)] bg-[var(--pc-bg)] space-y-2">
              <p className="text-[11px] font-medium text-[var(--pc-text)]">{deliveryStatusText}</p>
              <div className="w-full h-1.5 bg-[color-mix(in_srgb,var(--pc-text)_12%,transparent)] rounded-[var(--pc-radius)] overflow-hidden">
                <div
                  className="h-full bg-[var(--pc-accent)] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto px-4 md:px-8">
            {items.length > 0 ? (
              <div className="py-5 md:py-6 space-y-5 md:space-y-6">
                {items.map((item: any) => (
                  <div key={item.id} data-pc-bag="line" className="flex gap-4">
                    <div data-pc-bag="thumb" className="w-20 md:w-24 aspect-[3/4] bg-[color-mix(in_srgb,var(--pc-text)_4%,transparent)] rounded-[var(--pc-radius)] overflow-hidden flex-shrink-0">
                      {item.image ? (
                        <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <Link href={itemHref(item.product_id || item.id)} onClick={closeCart} className="min-h-[44px] inline-flex items-center group min-w-0">
                            <h4 data-pc-bag="name" className="text-[12px] font-bold text-[var(--pc-text)] uppercase tracking-tight pr-2 group-hover:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] transition-colors">
                              {item.name}
                            </h4>
                          </Link>
                          <span data-pc-bag="price" className="text-[12px] font-bold text-[var(--pc-text)] tabular-nums shrink-0">
                            {formatPrice(item.price * item.quantity, currency)}
                          </span>
                        </div>
                        <p data-pc-bag="variant" className="empty:hidden text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] mt-1">
                          {look?.variantText ? look.variantText(item) : item.variant_name || t.defaultVariant}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <div data-pc-bag="qty" className="inline-flex items-center border border-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] rounded-[var(--pc-radius)]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            disabled={Boolean(look?.minOne) && item.quantity <= 1}
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center hover:opacity-50"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-[11px] font-bold min-w-[24px] text-center tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center hover:opacity-50"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          data-pc-bag="remove"
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center px-2 text-[11px] font-medium text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors"
                        >
                          {t.remove}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {cartConfig.orderNoteEnabled && (
                  <div data-pc-bag="order-note" className="pt-4 md:pt-5 border-t border-[var(--pc-border)]">
                    <button
                      type="button"
                      onClick={() => setNoteOpen((prev) => !prev)}
                      aria-expanded={noteOpen}
                      className="w-full min-h-[44px] py-2 flex items-center justify-between text-[11px] uppercase font-bold tracking-widest text-[var(--pc-text)]"
                    >
                      <span>{cartConfig.orderNoteLabel || "Order note"}</span>
                      <span aria-hidden="true">{noteOpen ? "−" : "+"}</span>
                    </button>
                    {noteOpen && (
                      <OrderNoteField
                        className="mt-2"
                        rows={look?.notePlaceholder ? 3 : 2}
                        placeholder={look?.notePlaceholder || undefined}
                        hideLabel
                        label={cartConfig.orderNoteLabel || "Order note"}
                        value={orderNote}
                        onChange={setOrderNote}
                      />
                    )}
                  </div>
                )}

                {upsellProducts.length > 0 && (
                  <div data-pc-bag="upsell" className="pt-4 md:pt-5 border-t border-[var(--pc-border)] space-y-3">
                    <p className="text-[10px] uppercase font-bold tracking-widest text-[var(--pc-text)]">
                      {cartConfig.upsellHeading || "Complete the edit"}
                    </p>
                    <div className="space-y-3">
                      {upsellProducts.map((upsell: any) => {
                        const img = resolveImage(upsell);
                        const upsellPrice = getCardPrice(upsell);
                        return (
                          <div
                            key={upsell.id}
                            data-pc-bag="upsell-row"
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
                                className="min-h-[44px] inline-flex items-center max-w-full truncate text-[12px] font-bold text-[var(--pc-text)]"
                              >
                                {upsell.name}
                              </Link>
                              <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] tabular-nums">
                                {formatPrice(upsellPrice.price, currency)}
                                {upsellPrice.wasPrice !== null ? (
                                  <s className="ml-1.5">{formatPrice(upsellPrice.wasPrice, currency)}</s>
                                ) : null}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => addItem(quickAddLine(upsell, img || ""))}
                              className="min-w-[44px] min-h-[44px] px-4 inline-flex items-center justify-center border border-[var(--pc-text)] text-[var(--pc-text)] rounded-[var(--pc-radius)] text-[10px] font-bold uppercase tracking-wider hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] hover:border-[var(--pc-accent)] transition-colors shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {look?.deliveryBeforeDiscount && !ctx?.isPreview && (
                  <div data-pc-bag="delivery" className="pt-4 md:pt-5 border-t border-[var(--pc-border)] empty:hidden">
                    <DeliveryPicker checkout={checkout} money={(n) => formatPrice(n, currency)} hideChooseNote={Boolean(look.chooseDeliveryButton)} heading={look.deliveryHeading} />
                  </div>
                )}

                {look?.discountInFoot ? null : discountBox}
              </div>
            ) : look?.empty ? (
              look.empty(closeCart)
            ) : (
              <div data-pc-bag="empty" className="h-full flex flex-col items-center justify-center py-20 text-center">
                <div className="w-16 h-16 bg-[color-mix(in_srgb,var(--pc-text)_4%,transparent)] rounded-full flex items-center justify-center mb-6">
                  <ShoppingBag className="w-6 h-6 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] stroke-[1.25]" />
                </div>
                <h3 className="text-[14px] font-bold uppercase tracking-[0.2em] text-[var(--pc-text)] mb-2">
                  {t.cartEmptyTitle}
                </h3>
                <p className="text-[12px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] max-w-[240px] leading-relaxed mb-8">
                  {t.cartEmptyDescription}
                </p>
                <button
                  type="button"
                  onClick={closeCart}
                  className="px-8 min-h-[44px] h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-widest hover:opacity-90 transition-opacity"
                >
                  {t.continueShopping}
                  {look?.actionIcon}
                </button>
              </div>
            )}
          </div>

          {items.length > 0 && (
            <div data-pc-bag="foot" className="shrink-0 max-h-[62vh] overflow-y-auto p-4 md:px-8 md:py-6 bg-[var(--pc-surface)] border-t border-[var(--pc-border)] space-y-3 md:space-y-4">
              {look?.discountInFoot ? discountBox : null}
              {isCartOpen && <PriceCheckNotice currency={currency} />}
              {ctx?.isPreview || look?.deliveryBeforeDiscount ? null : look?.deliveryToggle ? (
                deliveryToFold ? (
                  <div data-pc-bag="delivery-fold" data-open={foldOpen || undefined}>
                    <button type="button" data-pc-bag="delivery-toggle" aria-expanded={foldOpen} onClick={() => setDeliveryOpen((prev) => !prev)}>
                      {look.deliveryToggle.icon}
                      <span>{look.deliveryToggle.label}</span>
                      {!foldOpen && checkout.selected ? (
                        <b className="tabular-nums">{checkout.selected.amount > 0 ? formatPrice(checkout.selected.amount, currency) : "Free"}</b>
                      ) : null}
                      {foldOpen ? look.deliveryToggle.openIcon : look.deliveryToggle.closedIcon}
                    </button>
                    {foldOpen ? (
                      <DeliveryPicker checkout={checkout} money={(n) => formatPrice(n, currency)} hideChooseNote={Boolean(look.chooseDeliveryButton)} />
                    ) : null}
                  </div>
                ) : null
              ) : (
                <DeliveryPicker checkout={checkout} money={(n) => formatPrice(n, currency)} />
              )}
              <div className="space-y-2">
                <div data-pc-bag="subtotal" className="flex justify-between items-center text-xs">
                  <span className="uppercase font-bold tracking-[0.15em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                    {t.subtotal}
                  </span>
                  {subtotal !== total && (
                    <span className="font-bold text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] tabular-nums line-through decoration-[color-mix(in_srgb,var(--pc-text)_10%,transparent)] decoration-2">
                      {formatPrice(subtotal, currency)}
                    </span>
                  )}
                  {subtotal === total && (
                    <span className="font-bold text-[var(--pc-text)] tabular-nums">
                      {formatPrice(subtotal, currency)}
                    </span>
                  )}
                </div>
                {discount && discountApplies && Number(discount.value) > 0 && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="uppercase font-bold tracking-[0.15em] text-[var(--pc-text)]">
                      {t.discount} ({discount.code})
                    </span>
                    <span className="font-bold text-[var(--pc-text)] tabular-nums">
                      -{formatPrice(subtotal - total, currency)}
                    </span>
                  </div>
                )}
                {look?.deliveryRow && !ctx?.isPreview && checkout.selected && !shippingQuote.nothingToShip && (
                  <div data-pc-bag="delivery-cost" className="flex justify-between items-center text-xs">
                    <span>Delivery</span>
                    <span className="tabular-nums">
                      {checkout.selected.amount > 0 ? formatPrice(checkout.selected.amount, currency) : "Free"}
                    </span>
                  </div>
                )}
                {awaitingDelivery ? (
                  <p data-pc-bag="await" className="text-[12px] text-[var(--pc-text)]">{look?.chooseDeliveryText}</p>
                ) : (
                <div data-pc-bag="total" className="flex justify-between items-center text-sm pt-2 border-t border-[color-mix(in_srgb,var(--pc-text)_3%,transparent)]">
                  <span className="uppercase font-bold tracking-[0.15em] text-[var(--pc-text)]">
                    {/* "Total before delivery" by default */}
                    {checkout.totalBeforeDelivery ? t.totalBeforeDelivery : t.total}
                    {look?.totalNote}
                  </span>
                  <span className="font-bold text-[var(--pc-text)] tabular-nums text-lg" data-testid="drawer-total">
                    {!shippingQuote.settled && !ctx?.isPreview
                      ? "Calculating..."
                      : formatPrice(checkout.selected || shippingQuote.nothingToShip ? checkout.grandTotal : total, currency)}
                  </span>
                </div>
                )}
                {vatLine && (
                  <p
                    data-testid="drawer-vat-note"
                    className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] pt-1"
                  >
                    {vatLine}
                  </p>
                )}
                {cartConfig.deliveryNoteText && checkout.options.length === 0 && !shippingQuote.nothingToShip && !checkout.error && !shippingQuote.error && (
                  <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] pt-1">
                    {cartConfig.deliveryNoteText}
                  </p>
                )}
              </div>
              {checkout.error && (
                <p role="alert" data-testid="drawer-checkout-error" className="text-[12px] font-medium text-[var(--pc-text)]">
                  {checkout.error}
                </p>
              )}
              <button
                type="button"
                data-pc-bag="pay"
                data-waiting={awaitingDelivery || undefined}
                disabled={Boolean(ctx?.isPreview) || !checkout.canPay}
                aria-busy={checkout.paying}
                className={cn(
                  "w-full h-14 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] rounded-[var(--pc-radius)] text-[12px] font-bold uppercase tracking-[0.2em] transition-transform active:scale-[0.98] hover:opacity-90",
                  (ctx?.isPreview || !checkout.canPay) && "opacity-60 cursor-not-allowed active:scale-100 hover:opacity-60"
                )}
                onClick={() => void checkout.pay()}
              >
                {checkout.paying && <Loader2 className="inline w-4 h-4 mr-2 animate-spin" aria-hidden />}
                {ctx?.isPreview && !ctx.store?.isShowcase ? "Preview only" : checkout.paying ? t.goingToPayment : awaitingDelivery ? look?.chooseDeliveryButton : t.goToCheckout}
                {awaitingDelivery ? null : look?.actionIcon}
              </button>
              {look?.footNote ? <p data-pc-bag="note">{look.footNote}</p> : null}
              <button
                type="button"
                data-pc-bag="continue"
                onClick={closeCart}
                className="w-full min-h-[44px] inline-flex items-center justify-center text-[11px] font-bold uppercase tracking-[0.15em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors text-center"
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
