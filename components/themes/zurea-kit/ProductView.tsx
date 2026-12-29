"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { getCardPrice, isSoldOut } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { buildCartItemPayload, isColourGroup, optionGroups, productImage, variantValuesMap } from "./shared";
import ZureaProductCard from "./ProductCard";
import Icon from "./icons";

function productPhotos(product: any): string[] {
  const urls: string[] = [];
  const raw = Array.isArray(product?.image_urls) ? product.image_urls : Array.isArray(product?.images) ? product.images : [];
  for (const entry of raw) {
    const u = typeof entry === "string" ? entry : entry?.url;
    if (u && !urls.includes(u)) urls.push(u);
  }
  const fallback = productImage(product);
  if (fallback && !urls.includes(fallback)) urls.unshift(fallback);
  return urls;
}

export default function ZureaProductView({ product }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const header = useKitSection("header");
  const w = useKitSection("product_page");
  const rel = useKitSection("related_products");
  const cart = useCart();
  const { openCart } = useUI();
  const wishlist = useWishlist(ctx.store?.id ?? null);

  const photos = useMemo(() => productPhotos(product), [product]);
  const [activePhoto, setActivePhoto] = useState(0);

  const groups = useMemo(() => optionGroups(product), [product]);
  const variants = useMemo(
    () => (Array.isArray(product?.product_variants) ? product.product_variants.filter((v: any) => v.active !== false) : []),
    [product]
  );

  const initialSelections = useMemo<Record<string, string>>(() => {
    const def = variants.find((v: any) => v.is_default) ?? variants[0];
    if (def) return variantValuesMap(def);
    const out: Record<string, string> = {};
    for (const g of groups) out[g.id] = g.values[0]?.value ?? "";
    return out;
  }, [variants, groups]);

  const [selections, setSelections] = useState<Record<string, string>>(initialSelections);
  const [qty, setQty] = useState(1);
  const [openAcc, setOpenAcc] = useState<Record<number, boolean>>({});
  const [adding, setAdding] = useState(false);

  const selectedVariant = useMemo(() => {
    if (groups.length === 0 || variants.length === 0) return null;
    return (
      variants.find((v: any) => {
        const map = variantValuesMap(v);
        return groups.every((g) => !selections[g.id] || map[g.id] === selections[g.id]);
      }) ?? null
    );
  }, [groups, variants, selections]);

  const cardPrice = getCardPrice(product);
  const displayPrice = selectedVariant
    ? Number(selectedVariant.sale_price ?? selectedVariant.price ?? cardPrice.price)
    : cardPrice.price;
  const displayWas = selectedVariant
    ? Number(selectedVariant.compare_at_price ?? 0)
    : Number(cardPrice.wasPrice ?? 0);
  const hasCompare = displayWas > displayPrice;

  const soldOut = selectedVariant ? Number(selectedVariant.stock ?? 0) <= 0 : variants.length > 0 ? variants.reduce((sum: number, v: any) => sum + Math.max(0, Number(v.stock ?? 0)), 0) <= 0 : isSoldOut(product);
  const unavailable = groups.length > 0 && variants.length > 0 && !selectedVariant;

  const showWishlist = !ctx.isSiteMode && ctx.wishlistEnabled !== false && header.showWishlist !== false;
  const saved = showWishlist && wishlist.has(String(product.id));

  const mainSrc = selectedVariant?.image_url || photos[activePhoto] || photos[0] || "";

  const handleAdd = () => {
    if (soldOut || unavailable || adding) return;
    setAdding(true);
    const payload = buildCartItemPayload(product, selectedVariant, qty);
    cart.addItem(payload);
    openCart();
    setTimeout(() => setAdding(false), 250);
  };

  const relatedList = useMemo(() => {
    const limit = Math.max(2, Math.min(12, Number(rel.limit) || 4));
    const pool = (ctx.products ?? []).filter((p: any) => p && p.active !== false && String(p.id) !== String(product.id));
    const picked = Array.isArray(rel.products) ? rel.products.map(String) : [];
    if (picked.length > 0) {
      return picked
        .map((id) => pool.find((p: any) => String(p.id) === id || String(p.slug) === id))
        .filter(Boolean)
        .slice(0, limit);
    }
    return pool.slice(0, limit);
  }, [ctx.products, product.id, rel.limit, rel.products]);

  const accordions = [
    {
      id: 1,
      show: w.showAccordion1 !== false,
      title: str(w.accordion1Title, "Description"),
      text: str(product?.description).trim() || str(w.accordion1Fallback, "Select an available colour and size above before adding to your cart."),
    },
    {
      id: 2,
      show: w.showAccordion2 !== false,
      title: str(w.accordion2Title, "Sizing"),
      text: str(w.accordion2Text, "When a product comes in different sizes, choose yours above before adding to your cart."),
    },
    {
      id: 3,
      show: w.showAccordion3 !== false,
      title: str(w.accordion3Title, "Delivery & Returns"),
      text: str(w.accordion3Text, "Delivery options and prices are shown at checkout. Contact the store owner with any delivery or returns questions."),
    },
  ].filter((a) => a.show && a.title.trim());

  const colorGroups = groups.filter((g) => isColourGroup(g.name));
  const otherGroups = groups.filter((g) => !isColourGroup(g.name));

  return (
    <>
      <div className="zu-container zu-page-container">
        <nav className="zu-breadcrumb" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(w.homeLabel, "Home")}</Link>
          <span className="zu-sep" aria-hidden="true">/</span>
          <Link href={getStoreLink("/collections/all")}>{str(w.shopLabel, "Shop")}</Link>
          <span className="zu-sep" aria-hidden="true">/</span>
          <span aria-current="page">{String(product?.name ?? "")}</span>
        </nav>
      </div>

      <EditorSectionMarker sectionId="product_page" isPreview={ctx.isPreview} section={w}><section className="zu-pdp-section">
        <div className="zu-container zu-page-container">
          <div className={`zu-pdp-layout${photos.length > 1 ? "" : " no-thumbs"}`}>
            {photos.length > 1 ? (
              <div className="zu-pdp-thumbs" aria-label="Product views">
                {photos.map((src, idx) => (
                  <button
                    key={`${src}-${idx}`}
                    type="button"
                    className="zu-pdp-thumb"
                    aria-pressed={activePhoto === idx}
                    aria-label={`View image ${idx + 1} of ${photos.length}`}
                    onClick={() => setActivePhoto(idx)}
                  >
                    <img src={src} alt="" width={78} height={78} />
                  </button>
                ))}
              </div>
            ) : null}

            <div className="zu-pdp-main-img">
              {mainSrc ? (
                <img src={mainSrc} alt={String(product?.name ?? "")} width={532} height={532} />
              ) : (
                <span className="zu-product-card-placeholder" aria-hidden="true" />
              )}
            </div>

            <div className="zu-pdp-details">
              <h1 className="zu-pdp-title">{String(product?.name ?? "").toUpperCase()}</h1>
              <p className="zu-pdp-price">
                <span>{formatPrice(displayPrice, ctx.currency)}</span>
                {hasCompare ? (
                  <span className="zu-price-compare">
                    <span className="zu-sr-only">Was </span>
                    {formatPrice(displayWas, ctx.currency)}
                  </span>
                ) : null}
              </p>

              {colorGroups.map((g) => (
                <div key={g.id} className="zu-pdp-option-group">
                  <span className="zu-pdp-label">{str(w.colorLabel, g.name).toUpperCase()}</span>
                  <div className="zu-pdp-swatches">
                    {g.values.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="zu-swatch-btn"
                        aria-pressed={selections[g.id] === v.value}
                        onClick={() => setSelections((cur) => ({ ...cur, [g.id]: v.value }))}
                      >
                        {v.value}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              {otherGroups.map((g) => (
                <div key={g.id} className="zu-pdp-option-group">
                  <span className="zu-pdp-label">{(g.name.toLowerCase() === "size" ? str(w.sizeLabel, "SIZE") : g.name).toUpperCase()}</span>
                  <div className="zu-pdp-swatches">
                    {g.values.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className="zu-size-btn"
                        aria-pressed={selections[g.id] === v.value}
                        onClick={() => setSelections((cur) => ({ ...cur, [g.id]: v.value }))}
                      >
                        {v.value}
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div className="zu-pdp-option-group">
                <span className="zu-pdp-label">{str(w.quantityLabel, "QUANTITY")}</span>
                <div className="zu-qty-stepper">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={qty <= 1 || soldOut}
                    onClick={() => setQty((n) => Math.max(1, n - 1))}
                  >
                    <Icon name="minus" size={14} />
                  </button>
                  <output aria-live="polite">{qty}</output>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={qty >= 99 || soldOut}
                    onClick={() => setQty((n) => Math.min(99, n + 1))}
                  >
                    <Icon name="plus" size={14} />
                  </button>
                </div>
              </div>

              <div className="zu-pdp-actions">
                <button
                  type="button"
                  className="zu-btn-primary zu-pdp-add-btn"
                  disabled={soldOut || unavailable || adding}
                  onClick={handleAdd}
                >
                  {soldOut
                    ? str(w.outOfStockLabel, "OUT OF STOCK")
                    : unavailable
                      ? str(w.unavailableLabel, "UNAVAILABLE")
                      : adding
                        ? str(w.addingLabel, "ADDING...")
                        : str(w.addToCartLabel, "ADD TO CART")}
                </button>

                {showWishlist ? (
                  <button
                    type="button"
                    className={`zu-btn-outline zu-pdp-wish-btn${saved ? " is-saved" : ""}`}
                    aria-pressed={saved}
                    onClick={() => wishlist.toggle(String(product.id))}
                  >
                    <Icon name={saved ? "heart-filled" : "heart"} size={16} />
                    <span>{saved ? str(w.savedWishlistLabel, "Saved to wishlist") : str(w.saveWishlistLabel, "Save to wishlist")}</span>
                  </button>
                ) : null}
              </div>

              {accordions.length > 0 ? (
                <div className="zu-accordions">
                  {accordions.map((acc) => {
                    const isOpen = Boolean(openAcc[acc.id]);
                    return (
                      <div key={acc.id} className="zu-acc-item">
                        <button
                          type="button"
                          className="zu-acc-trigger"
                          aria-expanded={isOpen}
                          aria-controls={`zu-acc-panel-${acc.id}`}
                          onClick={() => setOpenAcc((cur) => ({ ...cur, [acc.id]: !cur[acc.id] }))}
                        >
                          <span>{acc.title}</span>
                          <Icon name={isOpen ? "minus" : "plus"} size={16} />
                        </button>
                        {isOpen ? (
                          <div id={`zu-acc-panel-${acc.id}`} className="zu-acc-panel">
                            <p>{acc.text}</p>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section></EditorSectionMarker>

      {rel.enabled !== false && relatedList.length > 0 ? (
        <EditorSectionMarker sectionId="related_products" isPreview={ctx.isPreview} section={rel}><section className="zu-related-section">
          <div className="zu-container zu-page-container">
            <h2 className="zu-section-heading" {...editable(ctx.isPreview, "heading")}>
              {str(rel.heading, "YOU MAY ALSO LIKE")}
            </h2>
            <div className="zu-product-grid">
              {relatedList.map((p: any) => (
                <ZureaProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section></EditorSectionMarker>
      ) : null}
    </>
  );
}
