"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Plus, ShoppingBag } from "lucide-react";
import { formatPrice } from "@/lib/currency";
import { getCardPrice, isProductSoldOut, quickAddLine } from "@/lib/commerce/productUtils";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { ProductRatingSummary } from "@/components/themes/shared/ProductReviewsSlot";

function getProductSizes(product: any): string[] {
  const groups = product.product_option_groups;
  if (!Array.isArray(groups) || groups.length === 0) return [];
  const sizeGroup =
    groups.find((g: any) => /size/i.test(g.name || "")) || groups[0];
  const values = sizeGroup?.product_option_values;
  if (!Array.isArray(values)) return [];
  return values.map((v: any) => String(v.value || "")).filter(Boolean).slice(0, 6);
}

export function EditorialProductCard({
  product,
  currency,
}: {
  product: any;
  currency: string;
}) {
  const getStoreLink = useStoreLink();
  const { reviewsEnabled, reviewSummaries } = useStorefront();
  const t = useUIStrings();
  const { addItem } = useCart();
  const { openCart } = useUI();

  const mainImage = product.image_urls?.[0] || product.images?.[0];
  const isSoldOut = isProductSoldOut(product);
  const sizes = getProductSizes(product);
  const { price: shownPrice, wasPrice } = getCardPrice(product);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSoldOut) return;
    addItem(quickAddLine(product, mainImage || ""));
    openCart();
  };

  return (
    <article className="min-w-0 group">
      <Link
        href={getStoreLink(`/product/${product.id}`)}
        className="relative block overflow-hidden aspect-[4/4.8] rounded-[var(--pc-radius)] bg-[var(--pc-surface)]"
      >
        {mainImage ? (
          <img
            src={mainImage}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center bg-[color-mix(in_srgb,var(--pc-text)_5%,var(--pc-surface))] text-[color-mix(in_srgb,var(--pc-text)_28%,transparent)]"
            aria-hidden="true"
          >
            <ShoppingBag className="w-8 h-8 stroke-[1.25]" />
          </div>
        )}

        {isSoldOut && (
          <span className="absolute top-3 left-3 px-2.5 py-1 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[9px] font-bold uppercase tracking-[0.08em] rounded-[var(--pc-radius)]">
            {t.soldOut}
          </span>
        )}

        {!isSoldOut && (
          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`${t.addToCart} ${product.name}`}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3 py-2 bg-[var(--pc-bg)] text-[var(--pc-text)] text-[10px] font-medium border border-[var(--pc-border)] opacity-100 md:opacity-0 md:translate-y-1 md:group-hover:opacity-100 md:group-hover:translate-y-0 transition-all duration-200 hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)]"
          >
            <span>{t.addToCart}</span>
            <Plus className="w-3 h-3" />
          </button>
        )}
      </Link>

      <div className="pt-3 space-y-1.5">
        <div className="flex items-start justify-between gap-2 text-[11px] leading-snug">
          <Link
            href={getStoreLink(`/product/${product.id}`)}
            className="text-[var(--pc-text)] hover:opacity-70 transition-opacity line-clamp-2"
          >
            {product.name}
          </Link>
          <span className="text-[var(--pc-text)] font-semibold whitespace-nowrap tabular-nums">
            {formatPrice(shownPrice, currency)}
            {wasPrice !== null ? (
              <s className="ml-1.5 font-normal text-[var(--pc-muted)]">{formatPrice(wasPrice, currency)}</s>
            ) : null}
          </span>
        </div>

        <ProductRatingSummary
          enabled={reviewsEnabled}
          summary={reviewSummaries[product.id]}
          compact
        />

        {sizes.length > 0 && (
          <div className="flex flex-wrap gap-2 text-[9px] text-[var(--pc-muted)] uppercase tracking-[0.06em]">
            {sizes.map((size) => (
              <span key={size}>{size}</span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export default function FeaturedProductsEditorial({
  settings = {},
  products: propProducts,
  currency: propCurrency,
}: {
  settings?: Record<string, any>;
  products?: any[];
  currency?: string;
}) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const { reviewsEnabled, reviewSummaries } = useStorefront();
  const t = useUIStrings();

  const products = propProducts ?? ctx.products ?? [];
  const currency = propCurrency ?? ctx.currency;
  const heading = settings.heading ?? "";
  const limit = parseInt(settings.limit, 10) || 4;
  const sourceType = settings.sourceType || (settings.categoryId ? "category" : "latest");
  const categoryId = settings.categoryId;
  const productIds = Array.isArray(settings.productIds) ? settings.productIds : [];
  const sortBy = settings.sortBy || "newest";
  const ctaLabel = settings.ctaLabel ?? "";
  const ctaLink = settings.ctaLink ? getStoreLink(settings.ctaLink) : getStoreLink("/collections/all");

  const filtered = useMemo(() => {
    let list = [...products];
    if (sourceType === "manual" && productIds.length > 0) {
      const byId = new Map(list.map((p) => [p.id, p]));
      list = productIds.map((id: string) => byId.get(id)).filter(Boolean);
    } else if (sourceType === "category" && categoryId) {
      list = list.filter(
        (p) =>
          p.category_id === categoryId ||
          p.product_categories?.some((pc: any) => pc.category_id === categoryId)
      );
    }

    if (settings.hideSoldOut === true) {
      list = list.filter((p) => !isProductSoldOut(p));
    }

    if (sortBy === "price_asc") list.sort((a, b) => (a.price || 0) - (b.price || 0));
    else if (sortBy === "price_desc") list.sort((a, b) => (b.price || 0) - (a.price || 0));
    else if (sortBy === "name_asc") list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    else if (sortBy === "oldest") list.reverse();

    return list;
  }, [products, sourceType, productIds, categoryId, sortBy, settings.hideSoldOut]);

  // The second shelf starts after the first one on both demo and live stores so the same
  // products never repeat back to back. When nothing is left, it is hidden on live stores.
  const isSecondShelf = settings.id === "featured_products_2";
  const pool = useMemo(
    () => (isSecondShelf && sourceType === "latest" && filtered.length > limit ? filtered.slice(limit) : filtered),
    [isSecondShelf, sourceType, filtered, limit]
  );
  const [offset, setOffset] = useState(0);
  const totalPool = pool.length;
  const safeOffset = totalPool > 0 ? offset % totalPool : 0;

  const displayed = useMemo(() => {
    if (totalPool === 0) return [];
    const rotated = [...pool.slice(safeOffset), ...pool.slice(0, safeOffset)];
    return rotated.slice(0, Math.min(limit, totalPool));
  }, [pool, safeOffset, limit, totalPool]);

  const hasMore = totalPool > displayed.length;

  if (!ctx.isPreview && isSecondShelf && sourceType === "latest" && totalPool === 0) return null;

  return (
    <section className="w-full py-12 md:py-16">
      <div className="max-w-[1440px] mx-auto px-4 md:px-10">
      {(heading || hasMore) && (
        <div className="relative flex flex-col items-center text-center mb-8">
          {heading && (
            <h2
              data-editor-field={ctx.isPreview ? "heading" : undefined}
              className="text-base md:text-xl font-semibold uppercase tracking-[0.04em] text-[var(--pc-text)]"
            >
              {heading}
            </h2>
          )}

          {hasMore && (
            <div className="mt-3 md:mt-0 md:absolute md:right-0 md:top-1/2 md:-translate-y-1/2 flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous"
                onClick={() => setOffset((prev) => (prev + totalPool - 1) % totalPool)}
                className="w-8 h-8 rounded-full border border-[var(--pc-border)] flex items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Next"
                onClick={() => setOffset((prev) => (prev + 1) % totalPool)}
                className="w-8 h-8 rounded-full border border-[var(--pc-border)] flex items-center justify-center text-[var(--pc-text)] hover:opacity-60 transition-opacity"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {displayed.length > 0 ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-7 md:gap-x-4">
            {displayed.map((product) => (
              <EditorialProductCard
                key={product.id}
                product={product}
                currency={currency}
              />
            ))}
          </div>

          {hasMore && (
            <div className="w-3/4 md:w-2/3 mx-auto mt-10 h-[1px] bg-[var(--pc-border)] relative overflow-hidden">
              <span
                className="block h-[2px] bg-[var(--pc-text)] transition-transform duration-300"
                style={{
                  width: `${100 / totalPool}%`,
                  transform: `translateX(${safeOffset * 100}%)`,
                }}
              />
            </div>
          )}
        </>
      ) : (
        <div className="py-16 text-center border border-dashed border-[var(--pc-border)] rounded-[var(--pc-radius)]">
          <p className="text-xs uppercase tracking-[0.14em] text-[var(--pc-muted)]">
            {t.noProductsCatalog}
          </p>
        </div>
      )}

      {ctaLabel && (
        <div className="mt-8 text-center">
          <Link
            href={ctaLink}
            className="inline-block text-[11px] uppercase tracking-[0.14em] text-[var(--pc-text)] underline underline-offset-4 hover:opacity-60 transition-opacity"
          >
            <span data-editor-field={ctx.isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
          </Link>
        </div>
      )}
      </div>
    </section>
  );
}
