"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { formatPrice } from "@/lib/currency";
import { isProductSoldOut } from "@/lib/commerce/productUtils";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

function ProductCard({
  product,
  currency,
  compact = false,
}: {
  product: any;
  currency: string;
  compact?: boolean;
}) {
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const mainImage = product.image_urls?.[0] || product.images?.[0];
  const isSoldOut = isProductSoldOut(product);

  return (
    <Link href={getStoreLink(`/product/${product.id}`)} className="group block cursor-pointer">
      <div className="relative w-full overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] transition-all duration-500 group-hover:shadow-xl">
        {mainImage ? (
          <img
            src={mainImage}
            alt={product.name}
            className="w-full h-auto min-h-[300px] object-contain md:object-cover transition-transform duration-1000 group-hover:scale-105"
          />
        ) : (
          <div className="w-full min-h-[300px] aspect-[4/5] bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
        )}
        {isSoldOut && (
          <div className="absolute top-4 left-4">
            <span className="bg-[color-mix(in_srgb,var(--pc-accent)_90%,transparent)] backdrop-blur-md px-3 py-1.5 text-[10px] uppercase font-bold tracking-widest text-[var(--pc-accent-text)] rounded-lg">
              {t.soldOut}
            </span>
          </div>
        )}
      </div>
      <div className={cn("flex flex-col items-center text-center px-2", compact ? "mt-3" : "mt-6")}>
        <h3 className="pc-heading text-[14px] font-bold uppercase tracking-tight text-[var(--pc-text)] leading-tight mb-2 group-hover:underline underline-offset-4">
          {product.name}
        </h3>
        <p className="text-[15px] font-black text-[var(--pc-text)] tabular-nums">
          {formatPrice(product.price, currency)}
        </p>
      </div>
    </Link>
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
  const ctaLabel = settings.ctaLabel ?? "";
  const ctaLink = settings.ctaLink ? getStoreLink(settings.ctaLink) : getStoreLink("/collections/all");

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
        variant === "compact" ? "py-10 md:py-16" : "py-12 md:py-24"
      )}
    >
      {(heading || ctaLabel) && (
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 md:mb-14 gap-4">
          {heading ? (
            <h2 className="pc-heading text-2xl md:text-3xl font-black uppercase tracking-tight text-[var(--pc-text)]">
              {heading}
            </h2>
          ) : (
            <span />
          )}
          {ctaLabel && (
            <Link
              href={ctaLink}
              className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
            >
              {ctaLabel}
            </Link>
          )}
        </div>
      )}

      <div
        className={cn(
          "grid gap-x-4 md:gap-x-8",
          variant === "compact" ? "gap-y-10" : "gap-y-16 lg:gap-y-24",
          gridColsClass
        )}
      >
        {displayed.length > 0 ? (
          displayed.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              currency={currency}
              compact={variant === "compact"}
            />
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
