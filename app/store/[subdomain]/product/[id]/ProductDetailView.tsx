"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ShieldCheck, X, ZoomIn } from "lucide-react";
import { formatPrice } from "@/lib/currency";
import {
  buildProductGallery,
  findMatchingVariant,
  hasVariants,
  isOptionValueAvailable,
  isOptionValueInStock,
  getCardPrice,
  pickDefaultVariant,
  isSoldOut,
  resolveCompareAtPrice,
  resolveImage,
  resolveInventory,
  resolvePrice,
  resolveSKU,
  valuesInOrder,
} from "@/lib/commerce/productUtils";
import { productBadge } from "@/lib/custom-storefront/resolve";
import { looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { defaultStoreTabs, resolveProductTabs, themeTabTitles, type StoreTab } from "@/lib/products/resolveTabs";
import type { ContentDoc } from "@/lib/custom-storefront/types";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import type { ProductReviewsResult } from "@/lib/reviews/types";
import {
  resolveProductContentFields,
  resolveProductPageConfig,
} from "@/lib/themes/storefrontConfig";
import { useStorefrontOptional, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import {
  ProductRatingSummary,
  ProductReviewsPanel,
} from "@/components/themes/shared/ProductReviewsSlot";
import ProductActions from "./ProductActions";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { productPath } from "@/lib/products/handle";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { usePageView } from "@/components/themes/shared/pageViews";

interface ProductDetailViewProps {
  product: any;
  store: any;
  subdomain?: string;
  storeCustomContent?: ContentDoc | null;
  /** Enabled store tabs; null when the store has none or they could not be read. */
  storeTabs?: StoreTab[] | null;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** A theme may draw this page itself; the others get the shared one. */
export default function ProductDetailView(props: ProductDetailViewProps) {
  const View = usePageView("product");
  return View ? <View key={props.product?.id} {...props} /> : <DefaultProductDetailView {...props} />;
}

function DefaultProductDetailView({
  product,
  store,
  storeCustomContent,
  storeTabs,
}: ProductDetailViewProps) {
  const ctx = useStorefrontOptional();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const words = extras?.words;
  const altFor = (name: string, number: number, fallback: string) =>
    words?.imageAlt ? words.imageAlt.replace("{product}", name).replace("{number}", String(number)) : fallback;
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx?.currency || "GBP";

  const pageConfig = useMemo(
    () =>
      resolveProductPageConfig(
        ctx?.themeDef,
        ctx?.settings,
        product
      ),
    [ctx?.themeDef, ctx?.settings, product]
  );

  const reviewsEnabled = ctx?.reviewsEnabled ?? false;
  const [reviewsData, setReviewsData] = useState<ProductReviewsResult>({
    summary: null,
    reviews: [],
  });

  useEffect(() => {
    let active = true;
    if (!reviewsEnabled || !store?.id || !product?.id) {
      setReviewsData({ summary: null, reviews: [] });
      return;
    }
    getProductReviews({
      storeId: store.id,
      productId: product.id,
      enabled: reviewsEnabled,
    }).then((res) => {
      if (active) setReviewsData(res);
    });
    return () => {
      active = false;
    };
  }, [reviewsEnabled, store?.id, product?.id]);

  // La Famous Boutique's live pages stay exactly as they were: its options keep the order they arrive in.
  const keepsStoredOrder = ctx?.themeDef?.code === "la-famous-boutique";
  const optionGroups = useMemo(() => {
    return (product.product_option_groups || [])
      .slice()
      .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
      .map((og: any) => ({
        id: og.id,
        name: og.name,
        values: (keepsStoredOrder ? og.product_option_values || [] : valuesInOrder<any>(og.product_option_values)).map((ov: any) => ({
          id: ov.id,
          value: ov.value,
        })),
      }));
  }, [product.product_option_groups, keepsStoredOrder]);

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

    const picked = pickDefaultVariant(product);
    const defaultVar = variants.find((v: any) => v.id === picked?.id) || variants[0];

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
  const [isZoomed, setIsZoomed] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    setActiveImage(galleryImages[0] || "");
    setIsZoomed(false);
  }, [galleryImages]);

  const hasDiscount = Boolean(currentCompareAtPrice && currentCompareAtPrice > currentPrice);
  const discountPercent = hasDiscount
    ? Math.round(((currentCompareAtPrice! - currentPrice) / currentCompareAtPrice!) * 100)
    : 0;

  const badgeType = productBadge(
    product.custom_content?.badge,
    currentPrice,
    currentCompareAtPrice,
    product.new_arrival
  );

  const descriptionText = typeof product.description === "string" ? product.description.trim() : "";
  const descriptionHtml = useMemo(
    () => (looksLikeHtml(descriptionText) ? sanitizeProductHtml(descriptionText) : ""),
    [descriptionText]
  );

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

  const contentFields = useMemo(
    () => resolveProductContentFields(product, storeCustomContent, categoriesLabel),
    [product, storeCustomContent, categoriesLabel]
  );

  const sizeGuide = contentFields.sizeGuide ?? extras?.sizeGuide ?? null;

  const infoBlocks = useMemo(() => {
    const blocks: {
      id: string;
      label: string;
      intro?: string;
      bullets?: string[];
      html?: string;
    }[] = [];

    // Older stores keep their custom_content tab text as the fallback body.
    const legacyDetailsHtml = [
      contentFields.detailsIntro ? `<p>${escapeHtml(contentFields.detailsIntro)}</p>` : "",
      contentFields.detailsBullets.length
        ? `<ul>${contentFields.detailsBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>`
        : "",
    ].join("");
    const resolved = resolveProductTabs(
      storeTabs && storeTabs.length ? storeTabs : defaultStoreTabs(),
      Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
      {
        fallbacks: {
          details: legacyDetailsHtml,
          materials: contentFields.materials,
          size_fit: contentFields.sizeFit,
          shipping_returns: contentFields.shippingReturns,
        },
        themeTitles: themeTabTitles(pageConfig.infoBlockLabels),
      }
    );
    const legacyDetailsClean = legacyDetailsHtml ? sanitizeProductHtml(legacyDetailsHtml) : "";

    for (const tab of resolved) {
      if (tab.key === "details" && legacyDetailsClean && tab.html === legacyDetailsClean) {
        // Keep the theme's own intro + bullet layout for legacy details content.
        blocks.push({
          id: tab.key,
          label: tab.title,
          intro: contentFields.detailsIntro,
          bullets: contentFields.detailsBullets,
        });
      } else {
        blocks.push({ id: tab.key, label: tab.title, html: tab.html });
      }
    }
    return blocks;
  }, [contentFields, pageConfig.infoBlockLabels, storeTabs, product.product_tab_overrides]);

  const [openAccordionId, setOpenAccordionId] = useState<string | null>(null);
  const [activeTabId, setActiveTabId] = useState<string>("");

  useEffect(() => {
    if (infoBlocks.length > 0) {
      setOpenAccordionId((prev) =>
        prev && infoBlocks.some((b) => b.id === prev) ? prev : infoBlocks[0].id
      );
      setActiveTabId((prev) =>
        prev && infoBlocks.some((b) => b.id === prev) ? prev : infoBlocks[0].id
      );
    } else {
      setOpenAccordionId(null);
      setActiveTabId("");
    }
  }, [infoBlocks]);

  const relatedProducts = useMemo(() => {
    const allProducts = ctx?.products ?? [];
    if (!pageConfig.showRelatedProducts || allProducts.length === 0) return [];
    const maxCount = Math.max(1, pageConfig.relatedCount || 3);
    const others = allProducts.filter(
      (p: any) => p && p.id !== product.id && p.active !== false
    );

    if (contentFields.relatedMode === "manual" && contentFields.relatedIds.length > 0) {
      const manual = contentFields.relatedIds
        .map((id) => others.find((p: any) => p.id === id))
        .filter(Boolean);
      if (manual.length > 0) return manual.slice(0, maxCount);
    }

    const sameCategory = categoriesLabel
      ? others.filter((p: any) => {
          const cat = p.categories?.name || "";
          return cat && categoriesLabel.toLowerCase().includes(cat.toLowerCase());
        })
      : [];
    const rest = others.filter((p: any) => !sameCategory.includes(p));
    return [...sameCategory, ...rest].slice(0, maxCount);
  }, [
    ctx?.products,
    pageConfig.showRelatedProducts,
    pageConfig.relatedCount,
    product.id,
    contentFields.relatedMode,
    contentFields.relatedIds,
    categoriesLabel,
  ]);

  const renderThumbnailList = (vertical: boolean) => {
    if (galleryImages.length <= 1) return null;
    return (
      <div
        className={
          vertical
            ? "flex flex-row lg:flex-col gap-3 lg:w-20 shrink-0 order-2 lg:order-none"
            : "grid grid-cols-5 gap-3"
        }
      >
        {galleryImages.map((imgUrl, idx) => {
          const isActive = imgUrl === activeImage;
          return (
            <button
              key={`${imgUrl}-${idx}`}
              type="button"
              onClick={() => setActiveImage(imgUrl)}
              aria-label={`View image ${idx + 1}`}
              className={`aspect-square overflow-hidden rounded-[var(--pc-radius)] border transition-all ${
                vertical ? "w-16 lg:w-full shrink-0" : ""
              } ${
                isActive
                  ? "border-[var(--pc-text)] ring-1 ring-[var(--pc-text)]"
                  : "border-[var(--pc-border)] opacity-70 hover:opacity-100"
              }`}
            >
              <img
                src={imgUrl}
                alt={altFor(product.name, idx + 1, `${product.name} ${idx + 1}`)}
                className="w-full h-full object-cover"
              />
            </button>
          );
        })}
      </div>
    );
  };

  const renderMainImage = () => (
    <div className="relative flex-1 aspect-[4/5] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] border border-[var(--pc-border)]">
      {activeImage ? (
        <img
          src={activeImage}
          alt={altFor(product.name, Math.max(0, galleryImages.indexOf(activeImage)) + 1, product.name)}
          onClick={() => {
            if (pageConfig.enableZoom) setIsZoomed((z) => !z);
          }}
          className={`w-full h-full object-cover transition-transform duration-300 ${
            pageConfig.enableZoom ? "cursor-zoom-in" : ""
          } ${isZoomed ? "scale-150 cursor-zoom-out" : ""}`}
        />
      ) : (
        <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
      )}

      {(isProductSoldOut || isUnavailable) ? (
        <div className="absolute top-4 left-4">
          <span
            className={`bg-[var(--pc-accent)] text-[var(--pc-accent-text)] px-3 py-1.5 text-[10px] uppercase font-bold tracking-widest ${
              pageConfig.badgeStyle === "pill" ? "rounded-full" : "rounded-[var(--pc-radius)]"
            }`}
          >
            {isUnavailable ? words?.unavailable || "Unavailable" : words?.soldOut || "Sold Out"}
          </span>
        </div>
      ) : badgeType === "sale" && hasDiscount ? (
        <div className="absolute top-4 left-4">
          <span
            className={`bg-[var(--pc-accent)] text-[var(--pc-accent-text)] px-3 py-1 text-[10px] uppercase font-bold tracking-widest ${
              pageConfig.badgeStyle === "pill" ? "rounded-full" : "rounded-[var(--pc-radius)]"
            }`}
          >
            {discountPercent}% OFF
          </span>
        </div>
      ) : badgeType === "new" ? (
        <div className="absolute top-4 left-4">
          <span
            className={`bg-[var(--pc-accent)] text-[var(--pc-accent-text)] px-3 py-1 text-[10px] uppercase font-bold tracking-widest ${
              pageConfig.badgeStyle === "pill" ? "rounded-full" : "rounded-[var(--pc-radius)]"
            }`}
          >
            {words?.newBadge || "New"}
          </span>
        </div>
      ) : null}

      {pageConfig.enableZoom && activeImage && (
        <button
          type="button"
          onClick={() => setIsZoomed((z) => !z)}
          aria-label={isZoomed ? "Zoom out" : "Zoom in"}
          className="absolute bottom-4 right-4 p-2 rounded-full bg-[var(--pc-bg)] text-[var(--pc-text)] border border-[var(--pc-border)] opacity-85 hover:opacity-100"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  const renderGallery = () => {
    if (pageConfig.galleryLayout === "grid") {
      const images = galleryImages.length > 0 ? galleryImages : [""];
      return (
        <div className={`grid gap-3 ${images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
          {images.map((imgUrl, idx) => (
            <div
              key={`${imgUrl}-${idx}`}
              className="relative aspect-[4/5] overflow-hidden rounded-[var(--pc-radius)] bg-[var(--pc-surface)] border border-[var(--pc-border)]"
            >
              {imgUrl ? (
                <img
                  src={imgUrl}
                  alt={altFor(product.name, idx + 1, `${product.name} ${idx + 1}`)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
              )}
            </div>
          ))}
        </div>
      );
    }

    if (pageConfig.galleryLayout === "thumbs-left") {
      return (
        <div className="flex flex-col lg:flex-row gap-4">
          {renderThumbnailList(true)}
          {renderMainImage()}
        </div>
      );
    }

    if (pageConfig.galleryLayout === "thumbs-right") {
      return (
        <div className="flex flex-col lg:flex-row gap-4">
          {renderMainImage()}
          {renderThumbnailList(true)}
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {renderMainImage()}
        {renderThumbnailList(false)}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 text-[var(--pc-text)]">
      {pageConfig.showBreadcrumbs && (
        <nav aria-label="Breadcrumb" className="mb-8 flex flex-wrap items-center gap-2 text-[12px] text-[var(--pc-muted)]">
          <Link href={getStoreLink("/")} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center hover:text-[var(--pc-text)] transition-colors">
            {extras?.homeLabel || "Home"}
          </Link>
          <span>/</span>
          <Link href={getStoreLink("/collections/all")} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center hover:text-[var(--pc-text)] transition-colors">
            {extras?.shopLabel || "Shop"}
          </Link>
          <span>/</span>
          <span className="text-[var(--pc-text)] font-medium truncate">{product.name}</span>
        </nav>
      )}

      <div className="flex flex-col lg:flex-row gap-12 lg:gap-16">
        <div className="w-full lg:w-1/2">{renderGallery()}</div>

        <div className="w-full lg:w-1/2 flex flex-col pt-1">
          <div className="mb-6 space-y-2.5">
            {contentFields.collectionLabel && (
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--pc-muted)]">
                {contentFields.collectionLabel}
              </p>
            )}
            <h1 className="pc-heading text-3xl md:text-4xl font-bold tracking-tight text-[var(--pc-text)]">
              {product.name}
            </h1>
            <ProductRatingSummary enabled={reviewsEnabled} summary={reviewsData.summary} />
            <div className="flex items-center gap-3 pt-1">
              <p className="text-2xl font-bold text-[var(--pc-text)] tabular-nums">
                {formatPrice(currentPrice, currency)}
              </p>
              {hasDiscount && currentCompareAtPrice !== null && (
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
              <p className="text-[10px] text-[var(--pc-muted)] tracking-widest uppercase">
                {words?.sku || "SKU:"} {currentSKU}
              </p>
            )}
          </div>

          <div className="space-y-6">
            {descriptionHtml ? (
              <div
                className="pc-prose max-w-none text-[14px] leading-relaxed text-[var(--pc-muted)] [overflow-wrap:anywhere] [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
                data-pc-description="html"
                dangerouslySetInnerHTML={{ __html: descriptionHtml }}
              />
            ) : (
              descriptionText && (
                <p className="text-[14px] leading-relaxed text-[var(--pc-muted)] whitespace-pre-line">
                  {descriptionText}
                </p>
              )
            )}

            {productHasVariants && optionGroups.length > 0 && (
              <div className="space-y-5 pt-2 border-t border-[var(--pc-border)]">
                {optionGroups.map((group: any) => {
                  const key = group.name.toLowerCase().trim();
                  const isColorGroup = key === "color" || key === "colour";
                  const hasSwatchesForGroup =
                    isColorGroup &&
                    group.values.some(
                      (v: any) =>
                        Boolean(contentFields.swatches[v.value]) ||
                        Boolean(contentFields.swatches[v.value.toLowerCase()])
                    );
                  const selectedDisplay =
                    group.values.find(
                      (v: any) => v.value.toLowerCase().trim() === selectedOptions[key]
                    )?.value || "";

                  return (
                    <div key={group.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[12px] font-bold text-[var(--pc-text)] uppercase tracking-wider">
                          {group.name}
                          {selectedDisplay ? (
                            <span className="ml-2 font-normal normal-case text-[var(--pc-muted)]">
                              {selectedDisplay}
                            </span>
                          ) : null}
                        </h3>
                        {sizeGuide &&
                          (key === "size" || key === "length") && (
                            <button
                              type="button"
                              onClick={() => setSizeGuideOpen(true)}
                              className="text-[11px] underline underline-offset-2 text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                            >
                              {extras?.sizeGuideLabel || "Size guide"}
                            </button>
                          )}
                      </div>

                      {!hasSwatchesForGroup && pageConfig.optionStyle === "select" ? (
                        <select
                          aria-label={group.name}
                          value={selectedOptions[key] || ""}
                          onChange={(e) =>
                            setSelectedOptions((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          className="w-full h-11 px-3.5 border border-[var(--pc-border)] rounded-[var(--pc-radius)] bg-[var(--pc-surface)] text-[13px] text-[var(--pc-text)] focus:outline-none focus:border-[var(--pc-text)]"
                        >
                          {group.values.map((val: any) => {
                            const valLower = val.value.toLowerCase().trim();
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
                              <option
                                key={val.id}
                                value={valLower}
                                disabled={!isAvailable}
                              >
                                {val.value}
                                {isAvailable && !inStock ? ` (${words?.soldOut || "Sold out"})` : ""}
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {group.values.map((val: any) => {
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
                            const swatchColor =
                              contentFields.swatches[val.value] ||
                              contentFields.swatches[val.value.toLowerCase()];

                            if (hasSwatchesForGroup && swatchColor) {
                              return (
                                <button
                                  key={val.id}
                                  type="button"
                                  disabled={!isAvailable}
                                  title={val.value}
                                  aria-label={val.value}
                                  onClick={() =>
                                    setSelectedOptions((prev) => ({ ...prev, [key]: valLower }))
                                  }
                                  className={`w-8 h-8 rounded-full border-2 transition-all ${
                                    isSelected
                                      ? "border-[var(--pc-text)] scale-110"
                                      : "border-[var(--pc-border)]"
                                  } ${!isAvailable ? "opacity-35 cursor-not-allowed" : ""}`}
                                  style={{ backgroundColor: swatchColor }}
                                />
                              );
                            }

                            return (
                              <button
                                key={val.id}
                                type="button"
                                disabled={!isAvailable}
                                title={!isAvailable ? words?.unavailable || "Unavailable" : !inStock ? words?.soldOut || "Sold out" : undefined}
                                onClick={() =>
                                  setSelectedOptions((prev) => ({ ...prev, [key]: valLower }))
                                }
                                className={`px-4 py-2 text-[12px] font-medium border transition-all rounded-[var(--pc-radius)] flex flex-col items-center justify-center ${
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
                                {isAvailable &&
                                  !inStock &&
                                  pageConfig.soldOutStyle === "strike-label" && (
                                    <span className="text-[9px] uppercase tracking-wider opacity-80 leading-tight mt-0.5">
                                      {words?.soldOut || "Sold out"}
                                    </span>
                                  )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-6 border-t border-[var(--pc-border)] space-y-5">
              <ProductActions
                product={product}
                selectedVariant={selectedVariant}
                currentPrice={currentPrice}
                currentStock={currentStock}
                isSoldOut={isProductSoldOut}
                isUnavailable={isUnavailable}
                currency={currency}
                addToCartLabel={pageConfig.addToCartLabel}
                showPriceInButton={pageConfig.showPriceInButton}
                showQuantity={pageConfig.showQuantity}
                showBuyNow={pageConfig.showBuyNow}
                buyNowPrimary={pageConfig.buyNowPrimary}
                showLowStockNote={pageConfig.showLowStockNote}
                lowStockThreshold={pageConfig.lowStockThreshold}
                lowStockTemplate={pageConfig.lowStockTemplate}
              />

              <WishlistButton productId={product.id} variant="inline" />

              {pageConfig.trustRowEnabled && pageConfig.trustRowItems.length > 0 && (
                pageConfig.trustRowStyle === "icons" ? (
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    {pageConfig.trustRowItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 text-[12px] text-[var(--pc-muted)]"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--pc-text)]" />
                        <span>{item.label}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12px] text-[var(--pc-muted)] text-center">
                    {pageConfig.trustRowItems.map((item) => item.label).join(" • ")}
                  </p>
                )
              )}
            </div>

            {infoBlocks.length > 0 && (
              <div
                className={
                  pageConfig.infoBlockSurface === "panel"
                    ? "p-5 rounded-[var(--pc-radius)] border border-[var(--pc-border)]"
                    : "pt-4 border-t border-[var(--pc-border)]"
                }
                style={
                  pageConfig.infoBlockSurface === "panel"
                    ? {
                        backgroundColor:
                          pageConfig.infoBlockPanelColor || "var(--pc-surface)",
                      }
                    : undefined
                }
              >
                {pageConfig.infoBlockStyle === "tabs" ? (
                  <div>
                    <div className="flex flex-wrap gap-5 border-b border-[var(--pc-border)] mb-4">
                      {infoBlocks.map((block) => {
                        const isActive = block.id === activeTabId;
                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={() => setActiveTabId(block.id)}
                            className={`pb-2.5 text-[12px] font-bold uppercase tracking-wider border-b-2 transition-colors ${
                              isActive
                                ? "border-[var(--pc-text)] text-[var(--pc-text)]"
                                : "border-transparent text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
                            }`}
                          >
                            {block.label}
                          </button>
                        );
                      })}
                    </div>
                    {infoBlocks
                      .filter((b) => b.id === activeTabId)
                      .map((block) => (
                        <div key={block.id} className="space-y-3 text-[13px] leading-relaxed text-[var(--pc-muted)]">
                          {block.intro && <p>{block.intro}</p>}
                          {block.bullets && block.bullets.length > 0 && (
                            pageConfig.infoBlockBulletLayout === "inline" ? (
                              <p className="flex flex-wrap gap-x-3 gap-y-1">
                                {block.bullets.map((bullet, idx) => (
                                  <span key={idx}>• {bullet}</span>
                                ))}
                              </p>
                            ) : (
                              <ul className="space-y-1.5">
                                {block.bullets.map((bullet, idx) => (
                                  <li key={idx} className="flex items-start gap-2">
                                    <Check className="w-3.5 h-3.5 mt-1 shrink-0 text-[var(--pc-text)]" />
                                    <span>{bullet}</span>
                                  </li>
                                ))}
                              </ul>
                            )
                          )}
                          {block.html && (
                            <div
                              className="pc-prose max-w-none text-[var(--pc-muted)] [overflow-wrap:anywhere] [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
                              dangerouslySetInnerHTML={{ __html: block.html }}
                            />
                          )}
                        </div>
                      ))}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--pc-border)]">
                    {infoBlocks.map((block) => {
                      const isOpen = openAccordionId === block.id;
                      return (
                        <div key={block.id} className="py-3.5">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenAccordionId(isOpen ? null : block.id)
                            }
                            className="w-full flex items-center justify-between text-left text-[12px] font-bold uppercase tracking-wider text-[var(--pc-text)]"
                          >
                            <span>{block.label}</span>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform ${
                                isOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="pt-3 space-y-2.5 text-[13px] leading-relaxed text-[var(--pc-muted)]">
                              {block.intro && <p>{block.intro}</p>}
                              {block.bullets && block.bullets.length > 0 && (
                                pageConfig.infoBlockBulletLayout === "inline" ? (
                                  <p className="flex flex-wrap gap-x-3 gap-y-1">
                                    {block.bullets.map((bullet, idx) => (
                                      <span key={idx}>• {bullet}</span>
                                    ))}
                                  </p>
                                ) : (
                                  <ul className="space-y-1.5">
                                    {block.bullets.map((bullet, idx) => (
                                      <li key={idx} className="flex items-start gap-2">
                                        <Check className="w-3.5 h-3.5 mt-1 shrink-0 text-[var(--pc-text)]" />
                                        <span>{bullet}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )
                              )}
                              {block.html && (
                            <div
                              className="pc-prose max-w-none text-[var(--pc-muted)] [overflow-wrap:anywhere] [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:w-full [&_img]:h-auto [&_img]:max-w-full [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto"
                              dangerouslySetInnerHTML={{ __html: block.html }}
                            />
                          )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {extras?.belowBuy?.(product)}

            {categoriesLabel && (
              <div className="pt-4 border-t border-[var(--pc-border)]">
                <p className="text-[12px] text-[var(--pc-muted)]">
                  {words?.categories || "Categories:"}{" "}
                  <span className="text-[var(--pc-text)] font-medium">{categoriesLabel}</span>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <ProductReviewsPanel
        enabled={reviewsEnabled}
        summary={reviewsData.summary}
        reviews={reviewsData.reviews}
        panelStyle={pageConfig.reviewsPanelStyle}
        storeId={store?.id}
        productId={product?.id}
        storeName={store?.name}
        productName={product?.name}
        isPreview={Boolean(ctx?.isPreview)}
        onReviewSubmitted={(rev, status) => {
          if (status === "published") {
            setReviewsData((prev) => {
              const next = [rev, ...prev.reviews];
              const avg =
                Math.round((next.reduce((acc, r) => acc + r.rating, 0) / next.length) * 10) / 10;
              return { summary: { average: avg, count: next.length }, reviews: next };
            });
          }
        }}
      />

      {relatedProducts.length > 0 && (
        <section className="mt-20 pt-12 border-t border-[var(--pc-border)]">
          <div className="flex items-baseline justify-between gap-4 mb-8">
            <h2 className="pc-heading text-2xl font-bold tracking-tight text-[var(--pc-text)]">
              {pageConfig.relatedHeading}
            </h2>
            {pageConfig.relatedCtaLabel && (
              <Link
                href={getStoreLink("/collections/all")}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-xs font-bold uppercase tracking-wider text-[var(--pc-text)] hover:opacity-60 transition-opacity"
              >
                {pageConfig.relatedCtaLabel}
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {relatedProducts.map((rel: any) => {
              const relImg = resolveImage(rel);
              const relPrice = getCardPrice(rel);
              return (
                <div key={rel.id} className="relative">
                <WishlistButton productId={rel.id} className="absolute right-3 top-3 z-[1]" />
                <Link
                  href={getStoreLink(productPath(rel))}
                  className="group block"
                >
                  <div className="aspect-[4/5] bg-[var(--pc-surface)] rounded-[var(--pc-radius)] overflow-hidden border border-[var(--pc-border)]">
                    {relImg ? (
                      <img
                        src={relImg}
                        alt={altFor(rel.name, 1, rel.name)}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-[color-mix(in_srgb,var(--pc-text)_5%,transparent)]" />
                    )}
                  </div>
                  <p className="mt-3 text-sm font-bold text-[var(--pc-text)]">{rel.name}</p>
                  <p className="text-sm text-[var(--pc-muted)] tabular-nums">
                    {formatPrice(relPrice.price, currency)}
                    {relPrice.wasPrice !== null ? (
                      <s className="ml-2 opacity-60">{formatPrice(relPrice.wasPrice, currency)}</s>
                    ) : null}
                  </p>
                </Link>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {sizeGuideOpen && sizeGuide && (
        <div
          className="fixed inset-0 z-[80] bg-[color-mix(in_srgb,var(--pc-text)_40%,transparent)] flex items-center justify-center p-4"
          onClick={() => setSizeGuideOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[var(--pc-bg)] border border-[var(--pc-border)] rounded-[var(--pc-radius)] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="pc-heading text-lg font-bold text-[var(--pc-text)]">{extras?.sizeGuideTitle || "Size guide"}</h3>
              <button
                type="button"
                aria-label={extras?.closeLabel || "Close size guide"}
                onClick={() => setSizeGuideOpen(false)}
                className="p-1 hover:opacity-60"
              >
                <X className="w-4 h-4 text-[var(--pc-text)]" />
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--pc-border)]">
                    {sizeGuide.columns.map((col, idx) => (
                      <th key={idx} className="py-2 pr-4 font-bold uppercase tracking-wider text-[var(--pc-text)]">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--pc-border)]">
                  {sizeGuide.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2 pr-4 text-[var(--pc-muted)]">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
