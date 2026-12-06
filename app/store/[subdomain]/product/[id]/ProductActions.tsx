"use client";

import React, { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { formatPrice } from "@/lib/currency";
import { resolveImage } from "@/lib/commerce/productUtils";

interface ProductActionsProps {
  product: any;
  selectedVariant?: any;
  currentPrice: number;
  currentStock: number;
  isSoldOut: boolean;
  isUnavailable?: boolean;
  currency: string;
}

export default function ProductActions({
  product,
  selectedVariant,
  currentPrice,
  currentStock,
  isSoldOut,
  isUnavailable = false,
  currency,
}: ProductActionsProps) {
  const { addItem } = useCart();
  const { openCart } = useUI();
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);

  const mainImage = resolveImage(product, selectedVariant);
  const maxQuantity = Math.max(1, currentStock || 1);
  const isDisabled = isSoldOut || isUnavailable || isAdding;

  useEffect(() => {
    setQuantity((prev) => {
      if (currentStock <= 0) return 1;
      return Math.min(prev, currentStock);
    });
  }, [currentStock, selectedVariant?.id]);

  const handleAddToCart = () => {
    if (isDisabled) return;
    setIsAdding(true);

    const displaySelections =
      selectedVariant?.optionDisplayValues || selectedVariant?.optionValues || {};
    const variantName = selectedVariant
      ? Object.values(displaySelections).filter(Boolean).join(" / ") || null
      : null;

    addItem({
      id: selectedVariant?.id || product.id,
      product_id: product.id,
      name: product.name,
      variant_name: variantName,
      price: currentPrice,
      image: mainImage,
      quantity: Math.min(quantity, currentStock || quantity),
      variant_id: selectedVariant?.id || null,
      variant_selections: displaySelections,
    });

    setTimeout(() => {
      setIsAdding(false);
      openCart();
    }, 300);
  };

  const buttonLabel = isAdding
    ? "Adding..."
    : isUnavailable
      ? "Unavailable"
      : isSoldOut
        ? "Sold Out"
        : `Add to Cart — ${formatPrice(currentPrice * quantity, currency)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-bold uppercase tracking-wider text-[var(--pc-text)]">
            Quantity
          </span>
          {!isUnavailable && currentStock > 0 && currentStock <= 5 && (
            <span className="text-[12px] font-semibold text-[var(--pc-muted)]">
              Only {currentStock} left
            </span>
          )}
        </div>

        <div className="flex items-center w-full max-w-[132px] border border-[var(--pc-border)] h-10 rounded-[var(--pc-radius)] bg-[var(--pc-surface)]">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="flex-1 flex items-center justify-center hover:opacity-60 transition-opacity h-full border-r border-[var(--pc-border)] disabled:opacity-30"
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
            className="flex-1 flex items-center justify-center hover:opacity-60 transition-opacity h-full border-l border-[var(--pc-border)] disabled:opacity-30"
            disabled={isSoldOut || isUnavailable || quantity >= currentStock}
          >
            <Plus className="w-3 h-3 text-[var(--pc-text)]" />
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={handleAddToCart}
        disabled={isDisabled}
        className="w-full h-12 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[12px] font-bold uppercase tracking-[0.16em] transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed rounded-[var(--pc-radius)] px-8"
      >
        <span>{buttonLabel}</span>
      </button>
    </div>
  );
}
