"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { formatPrice } from "@/lib/currency";
import ProductActions from "./ProductActions";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import {
  buildProductGallery,
  findMatchingVariant,
  hasVariants,
  isOptionValueAvailable,
  isOptionValueInStock,
  resolvePrice,
  resolveCompareAtPrice,
  resolveInventory,
  resolveSKU,
  isSoldOut,
} from "@/lib/commerce/productUtils";

interface ProductDetailViewProps {
  product: any;
  store: any;
  subdomain?: string;
}

export default function ProductDetailView({ product, store }: ProductDetailViewProps) {
  const getStoreLink = useStoreLink();
  const currency = store?.currency || "GBP";

  const optionGroups = useMemo(() => {
    return (product.product_option_groups || [])
      .slice()
      .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
      .map((og: any) => ({
        id: og.id,
        name: og.name,
        values: (og.product_option_values || []).map((ov: any) => ({
          id: ov.id,
          value: ov.value,
        })),
      }));
  }, [product.product_option_groups]);

  const variants = useMemo(() => {
    return (product.product_variants || [])
      .filter((v: any) => v && v.active !== false)
      .map((v: any) => {
        const optionValues: Record<string, string> = {};
        const optionDisplayValues: Record<string, string> = {};

        (v.product_variant_options || []).forEach((vo: any) => {
          const optionValue = Array.isArray(vo.product_option_values)
            ? vo.product_option_values[0]
            : vo.product_option_values;
          if (!optionValue) return;

          const group = optionGroups.find((og: any) => og.id === optionValue.option_group_id);
          if (group) {
            optionValues[group.name.toLowerCase().trim()] = optionValue.value.toLowerCase().trim();
            optionDisplayValues[group.name] = optionValue.value;
          }
        });

        return {
          ...v,
          optionValues,
          optionDisplayValues,
        };
      });
  }, [product.product_variants, optionGroups]);

  const initialSelection = useMemo(() => {
    if (!hasVariants(product)) return {};

    const defaultVar =
      variants.find((v: any) => v.is_default && (v.stock ?? 0) > 0) ||
      variants.find((v: any) => v.is_default) ||
      variants.find((v: any) => (v.stock ?? 0) > 0) ||
      variants[0];

    if (defaultVar) return defaultVar.optionValues;

    const initial: Record<string, string> = {};
    optionGroups.forEach((og: any) => {
      const key = og.name.toLowerCase().trim();
      if (og.values.length > 0) initial[key] = og.values[0].value.toLowerCase().trim();
    });
    return initial;
  }, [variants, optionGroups, product]);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(initialSelection);

  useEffect(() => {
    setSelectedOptions(initialSelection);
  }, [initialSelection]);

  const productHasVariants = hasVariants(product);

  const selectedVariant = useMemo(() => {
    if (!productHasVariants) return null;
    return findMatchingVariant(variants, selectedOptions);
  }, [variants, selectedOptions, productHasVariants]);

  const isUnavailable = productHasVariants && !selectedVariant;
  const currentPrice = resolvePrice(product, selectedVariant);
  const currentCompareAtPrice = resolveCompareAtPrice(product, selectedVariant);
  const currentStock = resolveInventory(product, selectedVariant);
  const isProductSoldOut = !isUnavailable && isSoldOut(product, selectedVariant);
  const currentSKU = resolveSKU(product, selectedVariant);

  const galleryImages = useMemo(
    () => buildProductGallery(product, selectedVariant),
    [product, selectedVariant]
  );

  const [activeImage, setActiveImage] = useState<string>(galleryImages[0] || "");

  useEffect(() => {
    setActiveImage(galleryImages[0] || "");
  }, [galleryImages]);

  const hasDiscount = currentCompareAtPrice && currentCompareAtPrice > currentPrice;
  const discountPercent = hasDiscount
    ? Math.round(((currentCompareAtPrice! - currentPrice) / currentCompareAtPrice!) * 100)
    : 0;

  const descriptionText = typeof product.description === "string" ? product.description.trim() : "";

  const categoriesLabel = (() => {
    const pcs = product.product_categories || [];
    if (pcs.length > 0) {
      return pcs
        .map((pc: any) => pc.categories?.name)
        .filter(Boolean)
        .join(", ");
    }
    return product.categories?.name || "";
  })();

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-[var(--pc-text)]">
      {/* Top Navigation */}
      <div className="mb-8">
        <Link
          href={getStoreLink("/collections/all")}
          className="text-[13px] font-medium text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors inline-flex items-center gap-2 group"
        >
          <span className="group-hover:-translate-x-1 transition-transform inline-block">‹</span> Back
          to All Products
        </Link>
      </div>

      <div className="flex flex-col lg:flex-row gap-12 lg:gap-20">
        {/* LEFT: Image Gallery */}
        <div className="w-full lg:w-1/2 space-y-4">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] border border-[var(--pc-border)]">
            {activeImage ? (
              <img
                src={activeImage}
                alt={product.name}
                className="w-full h-full object-cover transition-all duration-300"
              />
            ) : (
              <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
            )}

            {(isProductSoldOut || isUnavailable) && (
              <div className="absolute top-6 left-6">
                <span className="bg-[var(--pc-accent)] text-[var(--pc-accent-text)] px-3 py-1.5 text-[10px] uppercase font-bold tracking-widest rounded-[var(--pc-radius)]">
                  {isUnavailable ? "Unavailable" : "Sold Out"}
                </span>
              </div>
            )}
          </div>

          {galleryImages.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {galleryImages.map((imgUrl, idx) => {
                const isActive = imgUrl === activeImage;
                return (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(imgUrl)}
                    aria-label={`View image ${idx + 1}`}
                    className={`aspect-square overflow-hidden rounded-[var(--pc-radius)] border transition-all ${
                      isActive
                        ? "border-[var(--pc-text)] ring-1 ring-[var(--pc-text)]"
                        : "border-[var(--pc-border)] opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT: Content Cluster */}
        <div className="w-full lg:w-1/2 flex flex-col pt-2">
          <div className="mb-8">
            <h1 className="pc-heading text-3xl md:text-4xl font-bold tracking-tight text-[var(--pc-text)] mb-3">
              {product.name}
            </h1>
            <div className="flex items-center gap-3">
              <p className="text-2xl font-bold text-[var(--pc-text)] tabular-nums">
                {formatPrice(currentPrice, currency)}
              </p>
              {hasDiscount && (
                <>
                  <p className="text-lg text-[var(--pc-muted)] line-through tabular-nums">
                    {formatPrice(currentCompareAtPrice, currency)}
                  </p>
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-[var(--pc-radius)] bg-[color-mix(in_srgb,var(--pc-accent)_12%,transparent)] text-[var(--pc-text)]">
                    -{discountPercent}%
                  </span>
                </>
              )}
            </div>
            {currentSKU && (
              <p className="text-[10px] text-[var(--pc-muted)] mt-2 tracking-widest uppercase">
                SKU: {currentSKU}
              </p>
            )}
          </div>

          <div className="space-y-8">
            {/* Options Selection */}
            {productHasVariants && optionGroups.length > 0 && (
              <div className="space-y-5">
                {optionGroups.map((group: any) => (
                  <div key={group.id} className="space-y-2.5">
                    <h3 className="text-[12px] font-bold text-[var(--pc-text)] uppercase tracking-wider">
                      {group.name}
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {group.values.map((val: any) => {
                        const key = group.name.toLowerCase().trim();
                        const valLower = val.value.toLowerCase().trim();
                        const isSelected = selectedOptions[key] === valLower;
                        const isAvailable = isOptionValueAvailable(
                          variants,
                          selectedOptions,
                          key,
                          valLower
                        );
                        const inStock = isOptionValueInStock(
                          variants,
                          selectedOptions,
                          key,
                          valLower
                        );

                        return (
                          <button
                            key={val.id}
                            type="button"
                            disabled={!isAvailable}
                            title={!isAvailable ? "Unavailable" : !inStock ? "Sold out" : undefined}
                            onClick={() =>
                              setSelectedOptions((prev) => ({ ...prev, [key]: valLower }))
                            }
                            className={`px-4 py-2 text-[12px] font-medium border transition-all rounded-[var(--pc-radius)] ${
                              !isAvailable
                                ? "opacity-35 cursor-not-allowed border-[var(--pc-border)] text-[var(--pc-muted)] line-through"
                                : isSelected
                                  ? "bg-[var(--pc-accent)] text-[var(--pc-accent-text)] border-[var(--pc-accent)]"
                                  : "bg-[var(--pc-surface)] text-[var(--pc-text)] border-[var(--pc-border)] hover:border-[var(--pc-text)]"
                            } ${isAvailable && !inStock ? "opacity-65" : ""}`}
                          >
                            <span className={isAvailable && !inStock ? "line-through" : ""}>
                              {val.value}
                            </span>
                            {isAvailable && !inStock && (
                              <span className="ml-1.5 text-[10px] uppercase tracking-wider opacity-80">
                                (Sold out)
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Description (hidden when empty) */}
            {descriptionText && (
              <div className="space-y-2">
                <h3 className="text-[13px] font-bold uppercase tracking-wider text-[var(--pc-text)]">
                  Description
                </h3>
                <p className="text-[14px] leading-relaxed text-[var(--pc-muted)]">
                  {descriptionText}
                </p>
              </div>
            )}

            {/* Actions Section */}
            <div className="pt-6 border-t border-[var(--pc-border)]">
              <ProductActions
                product={product}
                selectedVariant={selectedVariant}
                currentPrice={currentPrice}
                currentStock={currentStock}
                isSoldOut={isProductSoldOut}
                isUnavailable={isUnavailable}
                currency={currency}
              />

              {categoriesLabel && (
                <div className="mt-6 pt-6 border-t border-[var(--pc-border)]">
                  <p className="text-[12px] text-[var(--pc-muted)]">
                    Categories:{" "}
                    <span className="text-[var(--pc-text)] font-medium">{categoriesLabel}</span>
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
