"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useStorefrontShortUrls } from "@/components/storefront/StorefrontHostProvider";
import { formatPrice } from "@/lib/currency";
import { resolveImage } from "@/lib/commerce/productUtils";
import { resolveModifiers, describeModifiers, type ProductModifier } from "@/lib/commerce/modifiers";
import { cartLineId } from "@/lib/commerce/cartLine";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { startCheckout } from "@/lib/commerce/startCheckout";
import { toCheckoutItem } from "@/lib/commerce/cartLine";
import { deliveryChoiceNeeded } from "@/lib/shipping/deliveryChoice";
import ProductModifiers, { type ModifierValues } from "@/components/themes/shared/ProductModifiers";

interface ProductActionsProps {
  product: any;
  selectedVariant?: any;
  currentPrice: number;
  currentStock: number;
  isSoldOut: boolean;
  isUnavailable?: boolean;
  currency: string;
  addToCartLabel?: string;
  showPriceInButton?: boolean;
  showQuantity?: boolean;
  showBuyNow?: boolean;
  buyNowPrimary?: boolean;
  showLowStockNote?: boolean;
  lowStockThreshold?: number;
  lowStockTemplate?: string;
  /** Drawn after the label on the add button. */
  buttonIcon?: React.ReactNode;
  /** Photo shown in the bag, when a theme wants another than the main one. */
  cartImage?: string;
}

export default function ProductActions({
  product,
  selectedVariant,
  currentPrice,
  currentStock,
  isSoldOut,
  isUnavailable = false,
  currency,
  addToCartLabel = "Add to Cart",
  showPriceInButton = true,
  showQuantity = true,
  showBuyNow = false,
  buyNowPrimary = false,
  showLowStockNote = true,
  lowStockThreshold = 5,
  lowStockTemplate = "Only {count} left",
  buttonIcon,
  cartImage,
}: ProductActionsProps) {
  const router = useRouter();
  const ctx = useStorefrontOptional();
  const hostShortUrls = useStorefrontShortUrls();
  const getStoreLink = useStoreLink();
  const words = useProductPageExtras()?.words;
  const { items, addItem, subtotal, total, discount, discountApplies, orderNote } = useCart();
  const [buyNowLine, setBuyNowLine] = useState<string | null>(null);
  const { openCart } = useUI();
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const modifierDefs: ProductModifier[] = Array.isArray(product?.product_modifiers) ? product.product_modifiers : [];
  const [modifierValues, setModifierValues] = useState<ModifierValues>({});
  const [modifierError, setModifierError] = useState<string | null>(null);
  const modifierInputs = Object.entries(modifierValues)
    .filter(([, v]) => v !== "" && v !== false)
    .map(([id, value]) => ({ id, value }));
  const resolvedModifiers = resolveModifiers(modifierDefs, modifierInputs);
  const unitPrice = currentPrice + (resolvedModifiers.ok ? resolvedModifiers.total : 0);

  const cartType = ctx?.cartDrawerConfig?.cartType ?? "drawer";
  const mainImage = cartImage || resolveImage(product, selectedVariant);
  const effectiveQty = showQuantity ? quantity : 1;
  const maxQuantity = Math.max(1, currentStock || 1);
  const isDisabled = isSoldOut || isUnavailable || isAdding;

  useEffect(() => {
    setQuantity((prev) => {
      if (currentStock <= 0) return 1;
      return Math.min(prev, currentStock);
    });
  }, [currentStock, selectedVariant?.id]);

  const addSelectionToCart = (): boolean => {
    if (!resolvedModifiers.ok) {
      setModifierError(resolvedModifiers.message);
      return false;
    }
    setModifierError(null);
    const displaySelections =
      selectedVariant?.optionDisplayValues || selectedVariant?.optionValues || {};
    const variantName = selectedVariant
      ? Object.values(displaySelections).filter(Boolean).join(" / ") || null
      : null;

    const summary = describeModifiers(resolvedModifiers.selections);
    addItem({
      id: cartLineId(product.id, selectedVariant?.id || null, resolvedModifiers.key),
      product_id: product.id,
      name: product.name,
      variant_name: [variantName, summary].filter(Boolean).join(" · ") || null,
      price: unitPrice,
      image: mainImage,
      quantity: Math.min(effectiveQty, currentStock || effectiveQty),
      variant_id: selectedVariant?.id || null,
      variant_selections: displaySelections,
      modifiers: resolvedModifiers.selections.map((m) => ({ id: m.id, value: modifierValues[m.id] })),
      modifier_key: resolvedModifiers.key,
      modifier_summary: summary || null,
    });
    return true;
  };

  // The public demo shows a new store's own buttons. It never pays: Buy now only opens the bag, where checkout is off.
  const isShowcase = Boolean(ctx?.isPreview && ctx.store?.isShowcase);

  const handleAddToCart = () => {
    if (isDisabled) return;
    if (!addSelectionToCart()) return;
    setIsAdding(true);

    setTimeout(() => {
      setIsAdding(false);
      if (cartType === "page") {
        router.push(getStoreLink("/cart"));
      } else {
        openCart();
      }
    }, 300);
  };

  // "Buy now" adds the item, then goes straight to Stripe when there is no delivery choice to make
  // (one option, one country, no postcode needed, or nothing to ship). Otherwise the bag opens so
  // the shopper chooses first. Any problem along the way also opens the bag, which explains it.
  const showBag = () => {
    if (cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };

  const handleBuyNow = () => {
    if (isShowcase) return handleAddToCart();
    if (isDisabled || ctx?.isPreview) return;
    if (!addSelectionToCart()) return;
    if (!resolvedModifiers.ok) return;
    setIsAdding(true);
    setBuyNowLine(cartLineId(product.id, selectedVariant?.id || null, resolvedModifiers.key));
  };

  // Back from Stripe can restore this page from the browser cache while the button still says "Adding...".
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setIsAdding(false);
        setBuyNowLine(null);
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    if (!buyNowLine || !items.some((i) => i.id === buyNowLine)) return;
    setBuyNowLine(null);
    // Pro and Custom stores that use the checkout page: Buy now opens it, as the bag does.
    if (ctx?.checkoutPageActive) {
      setIsAdding(false);
      router.push(getStoreLink("/checkout"));
      return;
    }
    const storeId = ctx?.store?.id;
    if (!storeId) {
      setIsAdding(false);
      showBag();
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/headless/stores/${storeId}/shipping-quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((i) => toCheckoutItem(i as any)),
            discount_code: discountApplies ? discount?.code || null : null,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!deliveryChoiceNeeded(data)) {
          const result = await startCheckout({
            storeId,
            subdomain: ctx?.subdomain || "",
            origin: window.location.origin,
            shortUrls: hostShortUrls && !ctx?.isPreview,
            items: items as any,
            orderNote: ctx?.cartDrawerConfig?.orderNoteEnabled ? orderNote || null : null,
            discountCode: discountApplies ? discount?.code || null : null,
            expectedSubtotal: subtotal,
            expectedDiscount: discount && discountApplies ? Math.round((subtotal - total) * 100) / 100 : 0,
            country: data?.ok ? data.dest?.country : null,
            postcode: null,
            shippingRateId: data?.ok ? data.options?.[0]?.rateId : null,
          });
          if (result.kind === "redirect") {
            window.location.href = result.url;
            return;
          }
        }
      } catch {
        // fall through to the bag
      }
      setIsAdding(false);
      showBag();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyNowLine, items]);

  const selectedLabel = (() => {
    const displaySelections =
      selectedVariant?.optionDisplayValues || selectedVariant?.optionValues || {};
    const firstVal = Object.values(displaySelections).find(
      (v): v is string => typeof v === "string" && v.trim().length > 0
    );
    return firstVal || "";
  })();

  const showLowStock =
    showLowStockNote &&
    !isUnavailable &&
    !isSoldOut &&
    currentStock > 0 &&
    currentStock <= Math.max(1, lowStockThreshold);

  const lowStockText = (() => {
    if (!showLowStock) return "";
    const own = selectedLabel ? words?.lowStockOption : words?.lowStock;
    if (own) return own.replace("{count}", String(currentStock)).replace("{variant}", selectedLabel);
    if (lowStockTemplate.includes("{variant}")) {
      return lowStockTemplate
        .replace("{count}", String(currentStock))
        .replace("{variant}", selectedLabel)
        .trim();
    }
    const base = lowStockTemplate.replace("{count}", String(currentStock));
    return selectedLabel && lowStockTemplate === "Only {count} left"
      ? `${base} in ${selectedLabel}`
      : base;
  })();

  const baseLabel = addToCartLabel.trim() || "Add to Cart";
  const buttonLabel = isAdding
    ? words?.adding || "Adding..."
    : isUnavailable
      ? words?.unavailable || "Unavailable"
      : isSoldOut
        ? words?.soldOut || "Sold Out"
        : showPriceInButton
          ? `${baseLabel} · ${formatPrice(unitPrice * effectiveQty, currency)}`
          : baseLabel;

  return (
    <div className="space-y-4">
      <ProductModifiers
        modifiers={modifierDefs}
        values={modifierValues}
        onChange={(next) => {
          setModifierValues(next);
          setModifierError(null);
        }}
        currency={currency}
        error={modifierError}
      />
      {(showQuantity || showLowStock) && (
        <div className="flex flex-col space-y-3">
          <div className="flex items-center justify-between">
            {showQuantity ? (
              <span className="text-[13px] font-bold uppercase tracking-wider text-[var(--pc-text)]">
                {words?.quantity || "Quantity"}
              </span>
            ) : (
              <span />
            )}
            {showLowStock && (
              <span className="text-[12px] font-semibold text-[var(--pc-muted)]">
                {lowStockText}
              </span>
            )}
          </div>

          {showQuantity && (
            <div className="flex items-center w-full max-w-[140px] border border-[var(--pc-border)] min-h-[44px] h-11 rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex-1 min-w-[44px] min-h-[44px] flex items-center justify-center hover:opacity-60 transition-opacity h-full border-r border-[var(--pc-border)] disabled:opacity-30"
                disabled={quantity <= 1 || isSoldOut || isUnavailable}
              >
                <Minus className="w-3 h-3 text-[var(--pc-text)]" />
              </button>
              <span className="flex-1 text-center text-[13px] font-bold tabular-nums text-[var(--pc-text)]">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                className="flex-1 min-w-[44px] min-h-[44px] flex items-center justify-center hover:opacity-60 transition-opacity h-full border-l border-[var(--pc-border)] disabled:opacity-30"
                disabled={isSoldOut || isUnavailable || quantity >= currentStock}
              >
                <Plus className="w-3 h-3 text-[var(--pc-text)]" />
              </button>
            </div>
          )}
        </div>
      )}

      {buyNowPrimary && showBuyNow ? (
        <div className="grid grid-cols-2 gap-3" data-pc-buy-pair="true">
          <button
            type="button"
            onClick={handleBuyNow}
            disabled={isDisabled || (Boolean(ctx?.isPreview) && !isShowcase)}
            className="pc-action-btn h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[12px] font-bold uppercase tracking-[0.16em] transition-all hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed rounded-[var(--pc-radius)] px-4"
          >
            {isSoldOut ? words?.soldOut || "Sold Out" : words?.buyNow || "Buy it now"}
          </button>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={isDisabled}
            className="pc-action-btn h-12 border border-[var(--pc-text)] bg-transparent text-[var(--pc-text)] text-[12px] font-bold uppercase tracking-[0.16em] transition-all hover:bg-[var(--pc-surface)] disabled:opacity-45 disabled:cursor-not-allowed rounded-[var(--pc-radius)] px-4"
          >
            {isAdding ? words?.adding || "Adding..." : baseLabel}
          </button>
        </div>
      ) : (
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isDisabled}
          className="w-full h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[12px] font-bold uppercase tracking-[0.16em] transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed rounded-[var(--pc-radius)] px-8"
        >
          <span>{buttonLabel}</span>
          {buttonIcon}
        </button>

        {showBuyNow && !isSoldOut && !isUnavailable && (
          <button
            type="button"
            onClick={handleBuyNow}
            disabled={Boolean(ctx?.isPreview) && !isShowcase}
            className="w-full h-12 border border-[var(--pc-text)] bg-transparent text-[var(--pc-text)] text-[12px] font-bold uppercase tracking-[0.16em] transition-all hover:bg-[var(--pc-surface)] disabled:opacity-45 disabled:cursor-not-allowed rounded-[var(--pc-radius)] px-8"
          >
            {ctx?.isPreview && !isShowcase ? "Preview only" : words?.buyNow || "Buy it now"}
          </button>
        )}
      </div>
      )}
    </div>
  );
}
