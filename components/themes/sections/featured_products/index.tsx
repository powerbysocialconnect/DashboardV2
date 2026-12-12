"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { formatPrice } from "@/lib/currency";
import {
  hasVariants,
  isProductSoldOut,
  resolveCompareAtPrice,
  resolveImage,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { productPath } from "@/lib/products/handle";
import { WishlistButton } from "@/components/themes/shared/Wishlist";

function pickDefaultVariant(product: any) {
  if (!hasVariants(product)) return null;
  const activeVariants = (product.product_variants || []).filter(
    (v: any) => v && v.active !== false
  );
  if (activeVariants.length === 0) return null;
  return (
    activeVariants.find((v: any) => v.is_default && (v.stock ?? 0) > 0) ||
    activeVariants.find((v: any) => (v.stock ?? 0) > 0) ||
    activeVariants.find((v: any) => v.is_default) ||
    activeVariants[0]
  );
}

function formatVariantLabel(variant: any): string | null {
  if (!variant) return null;
  const opts = Array.isArray(variant.product_variant_options)
    ? variant.product_variant_options
    : [];
  const parts = opts
    .map((vo: any) => {
      const ov = Array.isArray(vo?.product_option_values)
        ? vo.product_option_values[0]
        : vo?.product_option_values;
      return ov?.value;
    })
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : variant.sku || null;
}

export function ProductCard({
  product,
  currency,
  compact = false,
  showQuickAdd = false,
  showSaleBadge = true,
  cardLayout = "centered",
  quickAddLabel = "Quick add +",
  landscape = false,
}: {
  product: any;
  currency: string;
  compact?: boolean;
  showQuickAdd?: boolean;
  showSaleBadge?: boolean;
  cardLayout?: "centered" | "left";
  quickAddLabel?: string;
  landscape?: boolean;
}) {
  const left = cardLayout === "left";
  const alignLeft = left || landscape;
  const router = useRouter();
  const ctx = useStorefrontOptional();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { addItem } = useCart();
  const { openCart } = useUI();

  const defaultVariant = pickDefaultVariant(product);
  const mainImage = resolveImage(product, defaultVariant);
  const isSoldOut = isProductSoldOut(product);
  const currentPrice = resolvePrice(product, defaultVariant);
  const compareAtPrice = resolveCompareAtPrice(product, defaultVariant);
  const hasDiscount = Boolean(compareAtPrice && compareAtPrice > currentPrice);
  const discountPercent = hasDiscount
    ? Math.round(((compareAtPrice! - currentPrice) / compareAtPrice!) * 100)
    : 0;

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSoldOut) return;

    addItem({
      id: defaultVariant?.id || product.id,
      product_id: product.id,
      name: product.name,
      variant_name: formatVariantLabel(defaultVariant),
      price: currentPrice,
      image: mainImage,
      quantity: 1,
      variant_id: defaultVariant?.id || null,
    });

    if (ctx?.cartDrawerConfig?.cartType === "page") {
      router.push(getStoreLink("/cart"));
    } else {
      openCart();
    }
  };

  return (
    <div className="group relative flex flex-col">
      <WishlistButton productId={product.id} className="absolute right-3 top-3 z-[1]" />
      <Link href={getStoreLink(productPath(product))} className="block cursor-pointer">
        <div className="relative w-full overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] transition-all duration-500 group-hover:shadow-xl">
          {mainImage ? (
            <img
              src={mainImage}
              alt={product.name}
              className={cn(
                "w-full transition-transform duration-1000 group-hover:scale-105",
                landscape
                  ? "aspect-[318/196] object-cover"
                  : left
                    ? "aspect-[4/3] object-cover"
                    : "h-auto min-h-[300px] object-contain md:object-cover"
              )}
            />
          ) : (
            <div
              className={cn(
                "w-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]",
                landscape ? "aspect-[318/196]" : left ? "aspect-[4/3]" : "min-h-[300px] aspect-[4/5]"
              )}
            />
          )}
          {isSoldOut ? (
            <div className="absolute top-4 left-4">
              <span className="bg-[color-mix(in_srgb,var(--pc-accent)_90%,transparent)] backdrop-blur-md px-3 py-1.5 text-[10px] uppercase font-bold tracking-widest text-[var(--pc-accent-text)] rounded-lg">
                {t.soldOut}
              </span>
            </div>
          ) : showSaleBadge && hasDiscount ? (
            <div className="absolute top-4 left-4">
              <span className="bg-[var(--pc-accent)] text-[var(--pc-accent-text)] px-3 py-1 text-[10px] uppercase font-bold tracking-widest rounded-full">
                {discountPercent}% OFF
              </span>
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            "flex flex-col",
            alignLeft ? "items-start text-left" : "items-center text-center px-2",
            left ? "mt-3" : landscape ? "mt-2" : compact ? "mt-3" : "mt-6"
          )}
        >
          <h3
            className={cn(
              "pc-heading pc-card-title text-[var(--pc-text)] leading-tight mb-2 group-hover:underline underline-offset-4",
              landscape ? "text-[17px] font-medium" : "text-[14px] font-bold uppercase tracking-tight"
            )}
          >
            {product.name}
          </h3>
          <div className={cn("flex items-center gap-2", !alignLeft && "justify-center")}>
            <p className="pc-card-price text-[15px] font-black text-[var(--pc-text)] tabular-nums">
              {formatPrice(currentPrice, currency)}
            </p>
            {hasDiscount && compareAtPrice !== null && (
              <p className="text-[13px] text-[var(--pc-muted)] line-through tabular-nums">
                {formatPrice(compareAtPrice, currency)}
              </p>
            )}
          </div>
        </div>
      </Link>
      {showQuickAdd && !isSoldOut && (
        <div className={cn("mt-3 flex", alignLeft ? "justify-start" : "justify-center")}>
          <button
            type="button"
            onClick={handleQuickAdd}
            className={cn(
              "pc-quick-add min-h-[44px] px-5 text-[var(--pc-text)] rounded-[var(--pc-radius)] text-[11px] font-bold uppercase tracking-[0.16em] transition-colors hover:bg-[var(--pc-accent)] hover:text-[var(--pc-accent-text)] hover:border-[var(--pc-accent)]",
              left
                ? "w-full border border-[var(--pc-text)] bg-transparent"
                : "border border-[var(--pc-border)] bg-[var(--pc-surface)]"
            )}
          >
            {quickAddLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function FeaturedProductsSection({
  settings = {},
  products: propProducts,
  currency: propCurrency,
}: {
  settings?: Record<string, any>;
  products?: any[];
  currency?: string;
  subdomain?: string;
}) {
  const ctx = useStorefrontOptional();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const trackRef = useRef<HTMLDivElement>(null);

  const isPreview = Boolean(ctx?.isPreview);
  const products = propProducts ?? ctx?.products ?? [];
  // pc-allow: platform GBP currency fallback
  const currency = propCurrency ?? ctx?.currency ?? "GBP";

  if (ctx?.isSiteMode || isSiteModeStore(ctx?.store)) {
    return null;
  }

  const variant = settings.variant || "grid";
  const heading = settings.heading ?? "";
  const limit = parseInt(settings.limit, 10) || 12;
  const columns = parseInt(settings.columns, 10) || 4;
  const sourceType = settings.sourceType || (settings.categoryId ? "category" : "latest");
  const categoryId = settings.categoryId;
  const productIds = Array.isArray(settings.productIds) ? settings.productIds : [];
  const sortBy = settings.sortBy || "newest";
  const carousel = settings.carousel === true;
  const scrollTrack = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };
  const ctaLabel = settings.ctaLabel ?? "";
  const ctaLink = settings.ctaLink ? getStoreLink(settings.ctaLink) : getStoreLink("/collections/all");
  const showQuickAdd = settings.showQuickAdd === true;
  const showSaleBadge = settings.showSaleBadge !== false;
  const cardLayout = settings.cardLayout === "left" ? "left" : "centered";
  const quickAddLabel = String(settings.quickAddLabel ?? "").trim() || "Quick add +";

  let filtered = [...products];
  if (sourceType === "manual" && productIds.length > 0) {
    const idSet = new Set(productIds);
    const byId = new Map(filtered.map((p) => [p.id, p]));
    filtered = productIds.map((id: string) => byId.get(id)).filter(Boolean);
  } else if (sourceType === "category" && categoryId) {
    filtered = filtered.filter(
      (p) =>
        p.category_id === categoryId ||
        p.product_categories?.some((pc: any) => pc.category_id === categoryId)
    );
  }

  if (sortBy === "price_asc") filtered.sort((a, b) => (a.price || 0) - (b.price || 0));
  else if (sortBy === "price_desc") filtered.sort((a, b) => (b.price || 0) - (a.price || 0));
  else if (sortBy === "name_asc") filtered.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  else if (sortBy === "oldest") filtered.reverse();

  const displayed = filtered.slice(0, limit);

  const gridColsClass =
    columns === 2
      ? "grid-cols-2 md:grid-cols-2"
      : columns === 3
      ? "grid-cols-2 md:grid-cols-3"
      : "grid-cols-2 md:grid-cols-3 lg:grid-cols-4";

  return (
    <section
      className={cn(
        "max-w-[1600px] mx-auto px-4 md:px-8 lg:px-12",
        variant === "compact" || variant === "landscape" ? "py-10 md:py-16" : "py-12 md:py-24"
      )}
    >
      {(heading || ctaLabel) && (
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 md:mb-14 gap-4">
          {heading ? (
            <h2 data-editor-field={isPreview ? "heading" : undefined} className="pc-heading text-2xl md:text-3xl font-black uppercase tracking-tight text-[var(--pc-text)]">
              {heading}
            </h2>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-4">
            {ctaLabel && (
              <Link
                href={ctaLink}
                className="min-h-[44px] inline-flex items-center text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                <span data-editor-field={isPreview ? "ctaLabel" : undefined}>{ctaLabel}</span>
              </Link>
            )}
            {carousel && settings.showArrows !== false && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous"
                  onClick={() => scrollTrack(-1)}
                  className="pc-carousel-arrow h-11 w-11 inline-flex items-center justify-center rounded-full border border-[var(--pc-text)] text-[var(--pc-text)] hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] transition-colors"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next"
                  onClick={() => scrollTrack(1)}
                  className="pc-carousel-arrow h-11 w-11 inline-flex items-center justify-center rounded-full border border-[var(--pc-text)] text-[var(--pc-text)] hover:bg-[var(--pc-text)] hover:text-[var(--pc-bg)] transition-colors"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div
        ref={trackRef}
        data-pc-carousel={carousel ? "true" : undefined}
        className={cn(
          carousel
            ? "flex gap-4 md:gap-6 overflow-x-auto snap-x snap-mandatory scroll-smooth pc-carousel"
            : "grid gap-x-4 md:gap-x-8",
          !carousel && (variant === "compact" || variant === "landscape" ? "gap-y-10" : "gap-y-16 lg:gap-y-24"),
          !carousel && gridColsClass
        )}
      >
        {displayed.length > 0 ? (
          displayed.map((product) => (
            <div
              key={product.id}
              className={cn(
                carousel &&
                  "snap-start shrink-0 basis-[72%] sm:basis-[44%] " +
                    (columns === 2 ? "md:basis-[calc(50%-12px)]" : columns === 3 ? "md:basis-[calc(33.333%-16px)]" : "md:basis-[calc(25%-18px)]")
              )}
            >
            <ProductCard
              product={product}
              currency={currency}
              compact={variant === "compact"}
              showQuickAdd={showQuickAdd}
              showSaleBadge={showSaleBadge}
              cardLayout={cardLayout}
              quickAddLabel={quickAddLabel}
              landscape={variant === "landscape"}
            />
            </div>
          ))
        ) : (
          <div className="col-span-full py-40 text-center border-t border-[var(--pc-border)]">
            <p className="text-[var(--pc-muted)] font-serif text-2xl italic tracking-wide">
              {t.noProductsCatalog}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function useStorefrontOptional() {
  try {
    return useStorefront();
  } catch {
    return null;
  }
}
