"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Minus, Plus } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { formatPrice } from "@/lib/currency";
import { resolveImage } from "@/lib/commerce/productUtils";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import ProductCard from "./ProductCard";

interface VariantRow {
  id: string;
  price?: number | null;
  stock?: number | null;
  image_url?: string | null;
  options?: Record<string, string> | null;
  attributes?: Record<string, string> | null;
}

function variantAttrs(v: VariantRow): Record<string, string> {
  return (v.options ?? v.attributes ?? {}) as Record<string, string>;
}

export default function LacelleProductView({ product }: PageViewData["product"]) {
  const s = useKitSection("product_page");
  const h = useKitSection("header");
  const { store, products = [], currency, isPreview, reviewsEnabled, reviewSummaries } = useStorefront();
  const getStoreLink = useStoreLink();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const trackRef = useRef<HTMLDivElement>(null);

  const gallery = useMemo<string[]>(() => {
    const raw = Array.isArray(product?.image_urls)
      ? product.image_urls
      : Array.isArray(product?.images)
        ? product.images
        : [];
    const imgs = raw.filter((u: unknown): u is string => typeof u === "string" && u.trim().length > 0);
    if (imgs.length > 0) return imgs;
    const one = resolveImage(product);
    return one ? [one] : [];
  }, [product]);

  const variants: VariantRow[] = Array.isArray(product?.variants) ? product.variants : [];
  const optionKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const v of variants) {
      for (const k of Object.keys(variantAttrs(v))) keys.add(k);
    }
    return [...keys];
  }, [variants]);

  const [selected, setSelected] = useState<Record<string, string>>(() => {
    const first = variants.find((v) => Number(v.stock ?? 1) > 0) ?? variants[0];
    return first ? { ...variantAttrs(first) } : {};
  });
  const [qty, setQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [openRows, setOpenRows] = useState<Record<number, boolean>>(() => {
    const rows = list(s.rows);
    return Object.fromEntries(rows.map((r, i) => [i, Boolean(r.rowOpen)]));
  });
  const [adding, setAdding] = useState(false);

  const activeVariant = useMemo(() => {
    if (variants.length === 0) return null;
    return (
      variants.find((v) => {
        const attrs = variantAttrs(v);
        return optionKeys.every((k) => !selected[k] || attrs[k] === selected[k]);
      }) ?? null
    );
  }, [variants, optionKeys, selected]);

  const unitPrice = Number(activeVariant?.price ?? product?.price ?? 0);
  const variantStock = activeVariant ? Number(activeVariant.stock ?? 0) : Number(product?.stock ?? 1);
  const isSoldOut = variants.length > 0 ? !activeVariant || variantStock <= 0 : Number(product?.stock ?? 1) <= 0;

  const related = useMemo(
    () => products.filter((p: any) => p.id !== product?.id).slice(0, 4),
    [products, product?.id]
  );

  const rows = list(s.rows);

  function pickOption(key: string, value: string) {
    setSelected((prev) => ({ ...prev, [key]: value }));
  }

  function isValueSoldOut(key: string, value: string): boolean {
    if (variants.length === 0) return false;
    const matches = variants.filter((v) => variantAttrs(v)[key] === value);
    return matches.length > 0 && matches.every((v) => Number(v.stock ?? 0) <= 0);
  }

  function handleAdd() {
    if (isSoldOut || !product) return;
    setAdding(true);
    const label = optionKeys
      .map((k) => selected[k])
      .filter(Boolean)
      .join(" / ");
    addItem({
      productId: product.id,
      variantId: activeVariant?.id,
      name: product.name,
      price: unitPrice,
      quantity: qty,
      image: activeVariant?.image_url || gallery[0] || "",
      variantLabel: label || undefined,
    });
    openCart();
    setTimeout(() => setAdding(false), 200);
  }

  function scrollToSlide(idx: number) {
    setActiveSlide(idx);
    const track = trackRef.current;
    if (track) track.scrollTo({ left: track.clientWidth * idx, behavior: "smooth" });
  }

  return (
    <div className="lc-pdp-wrap">
      {s.showBreadcrumb !== false ? (
        <nav className="lc-crumbs" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(s.homeLabel) || "Home"}</Link>
          <span aria-hidden="true">/</span>
          <Link href={getStoreLink("/collections/all")}>{str(s.shopLabel) || "Shop"}</Link>
          <span aria-hidden="true">/</span>
          <span>{product?.name}</span>
        </nav>
      ) : null}

      <div className="lc-pdp">
        <div>
          <div className="lc-gal-main">
            <div
              ref={trackRef}
              className="lc-gal-track"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.clientWidth > 0) setActiveSlide(Math.round(el.scrollLeft / el.clientWidth));
              }}
            >
              {gallery.map((src, idx) => (
                <div key={`${src}-${idx}`} className="lc-gal-slide">
                  <img src={src} alt={`${product?.name} photo ${idx + 1}`} />
                </div>
              ))}
            </div>
            {s.showPhotoCount !== false && gallery.length > 1 ? (
              <span className="lc-gal-count">
                {activeSlide + 1} / {gallery.length}
                {str(s.swipeLabel).trim() ? ` · ${str(s.swipeLabel).trim()}` : ""}
              </span>
            ) : null}
          </div>

          {s.showThumbs !== false && gallery.length > 1 ? (
            <div className="lc-thumbs">
              {gallery.map((src, idx) => (
                <button
                  key={`${src}-thumb-${idx}`}
                  type="button"
                  className="lc-thumb"
                  aria-current={activeSlide === idx ? "true" : undefined}
                  aria-label={`View photo ${idx + 1}`}
                  onClick={() => scrollToSlide(idx)}
                >
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <h1 className="lc-pdp-title">{product?.name}</h1>
          <p className="lc-pdp-price">{formatPrice(unitPrice, currency)}</p>
          {product?.description ? <p className="lc-pdp-blurb">{product.description}</p> : null}

          {optionKeys.map((key) => {
            const values = [...new Set(variants.map((v) => variantAttrs(v)[key]).filter(Boolean))];
            if (values.length === 0) return null;
            const showGuide = s.showLengthGuide !== false && /length/i.test(key);
            return (
              <div key={key} className="lc-opt">
                <div className="lc-opt-head">
                  <strong>{key}</strong>
                  <span>
                    {selected[key] || str(s.chooseOptionLabel).replace("{option}", key.toLowerCase())}
                    {showGuide ? (
                      <>
                        {" · "}
                        <a href="#lc-pdp-rows" className="lc-view-all" style={{ minHeight: 0 }}>
                          {str(s.lengthGuideLabel) || "Length guide"}
                        </a>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="lc-opt-grid">
                  {values.map((val) => {
                    const out = isValueSoldOut(key, val);
                    return (
                      <button
                        key={val}
                        type="button"
                        className="lc-chip"
                        aria-pressed={selected[key] === val}
                        data-sold-out={out ? "true" : undefined}
                        onClick={() => pickOption(key, val)}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="lc-opt">
            <div className="lc-opt-head">
              <strong>{str(s.quantityLabel) || "Quantity"}</strong>
            </div>
            <div className="lc-qty">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
              >
                <Minus size={15} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <span>{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((q) => q + 1)}
              >
                <Plus size={15} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lc-pdp-actions">
            <button
              type="button"
              className="lc-btn lc-btn-dark lc-btn-lg"
              disabled={isSoldOut || adding}
              onClick={handleAdd}
            >
              {isSoldOut
                ? str(s.soldOutLabel) || "Sold out"
                : adding
                  ? str(s.addingLabel) || "Adding..."
                  : str(s.addToCartLabel) || "Add to bag"}
            </button>
            {s.showBuyNow !== false && !isSoldOut ? (
              <button type="button" className="lc-btn lc-btn-outline lc-btn-lg" onClick={handleAdd}>
                {str(s.buyNowLabel) || "Buy now"}
              </button>
            ) : null}
            {h.showWishlist !== false ? (
              <WishlistButton productId={product.id} variant="inline" className="lc-btn lc-btn-outline lc-btn-lg" />
            ) : null}
          </div>

          {isSoldOut ? <p className="lc-pdp-msg">{str(s.soldOutNote) || "This style is sold out."}</p> : null}

          {rows.length > 0 ? (
            <div id="lc-pdp-rows" className="lc-acc lc-pdp-acc">
              {rows.map((row, idx) => {
                const open = Boolean(openRows[idx]);
                return (
                  <div key={`${str(row.rowTitle)}-${idx}`} className="lc-acc-item" data-open={open ? "true" : "false"}>
                    <button
                      type="button"
                      className="lc-acc-btn"
                      aria-expanded={open}
                      onClick={() => setOpenRows((prev) => ({ ...prev, [idx]: !open }))}
                    >
                      <span>{str(row.rowTitle)}</span>
                      <ChevronDown size={18} strokeWidth={1.55} aria-hidden="true" />
                    </button>
                    {open ? <div className="lc-acc-body">{str(row.rowText)}</div> : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      <div style={{ marginTop: 48 }}>
        {reviewsEnabled && str(s.reviewsHeading).trim() ? (
          <h2 className="lc-pairs-title">{str(s.reviewsHeading)}</h2>
        ) : null}
        <ProductReviewsPanel
          enabled={Boolean(reviewsEnabled)}
          summary={reviewSummaries?.[product?.id] ?? null}
          reviews={[]}
          storeId={store?.id}
          storeName={store?.name}
          productId={product?.id}
          productName={product?.name}
          isPreview={Boolean(isPreview)}
        />
      </div>

      {related.length > 0 ? (
        <section className="lc-pairs">
          <h2 className="lc-pairs-title">{str(s.relatedHeading) || "Pairs with"}</h2>
          <div className="lc-grid">
            {related.map((item: any) => (
              <ProductCard key={item.id} product={item} soldOutLabel={str(s.soldOutLabel) || "Sold out"} />
            ))}
          </div>
        </section>
      ) : null}

      {s.stickyBarOnPhone !== false ? (
        <div className="lc-sticky-bar">
          <strong>{formatPrice(unitPrice, currency)}</strong>
          <button
            type="button"
            className="lc-btn lc-btn-dark"
            disabled={isSoldOut || adding}
            onClick={handleAdd}
          >
            {isSoldOut ? str(s.soldOutLabel) || "Sold out" : str(s.addToCartLabel) || "Add to bag"}
          </button>
        </div>
      ) : null}
    </div>
  );
}
