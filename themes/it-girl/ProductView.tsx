"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import {
  buildProductGallery,
  hasVariants,
  isSoldOut,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { cartLineId } from "@/lib/commerce/cartLine";
import { formatPrice } from "@/lib/currency";
import { productPath } from "@/lib/products/handle";
import { htmlToPlainText, looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { swatchColour } from "@/components/themes/repvale-kit/swatches";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { rememberProductVariants } from "./variantCache";

const IMG = "/themes/it-girl";

type Picked = Record<string, string>;

function startingPick(product: any): Picked {
  const first = hasVariants(product) ? pickDefaultVariant(product) : null;
  return Object.fromEntries(
    optionGroups(product).map((group) => {
      const own = group.values.find(
        (v) =>
          first &&
          variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === first.id)
      );
      return [group.id, (own ?? group.values[0]).id];
    })
  );
}

function variantFor(product: any, picked: Picked): any | null {
  const groups = optionGroups(product);
  if (!hasVariants(product) || groups.length === 0) return null;
  if (!groups.every((g) => picked[g.id])) return null;
  return variantsWith(product, picked)[0] ?? null;
}

const DEFAULT_SIZE_GUIDE_ROWS = [
  { size: "UK 6", bust: "79–82 cm", waist: "61–64 cm", hips: "86–89 cm" },
  { size: "UK 8", bust: "83–86 cm", waist: "65–68 cm", hips: "90–93 cm" },
  { size: "UK 10", bust: "87–91 cm", waist: "69–73 cm", hips: "94–98 cm" },
  { size: "UK 12", bust: "92–96 cm", waist: "74–78 cm", hips: "99–103 cm" },
  { size: "UK 14", bust: "97–102 cm", waist: "79–84 cm", hips: "104–109 cm" },
  { size: "UK 16", bust: "103–108 cm", waist: "85–90 cm", hips: "110–115 cm" },
];

export default function ItGirlProductView({
  product,
  store,
  storeCustomContent,
}: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const { addItem } = useCart();
  const { openCart } = useUI();

  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const pageConfig = useMemo(
    () => resolveProductPageConfig(ctx.themeDef, ctx.settings, product),
    [ctx.themeDef, ctx.settings, product]
  );
  const content = useMemo(
    () => resolveProductContentFields(product, storeCustomContent, ""),
    [product, storeCustomContent]
  );

  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = variantFor(product, picked);
  const stock = resolveInventory(product, variant);
  const soldOut =
    isSoldOut(product, variant) ||
    (hasVariants(product) && groups.length > 0 && !variant) ||
    (stock !== null && stock <= 0);
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);

  const gallery = useMemo(() => {
    const imgs = buildProductGallery(product, variant).filter(Boolean);
    return imgs.length > 0 ? imgs : [`${IMG}/products/rosie-satin-mini.jpg`];
  }, [product, variant]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [openAcc, setOpenAcc] = useState<string | null>("details");
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const zoomOpenerRef = React.useRef<HTMLButtonElement | null>(null);
  const zoomCloseRef = React.useRef<HTMLButtonElement | null>(null);
  const sgOpenerRef = React.useRef<HTMLButtonElement | null>(null);
  const sgCloseRef = React.useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    rememberProductVariants(product);
  }, [product]);

  useEffect(() => {
    setPicked(startingPick(product));
    setActiveIdx(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  useEffect(() => {
    if (!zoomOpen) return;
    zoomCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setZoomOpen(false);
        requestAnimationFrame(() => zoomOpenerRef.current?.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [zoomOpen]);

  useEffect(() => {
    if (!sizeGuideOpen) return;
    sgCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSizeGuideOpen(false);
        requestAnimationFrame(() => sgOpenerRef.current?.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sizeGuideOpen]);

  const rawDescription = String(product?.description || content.detailsIntro || "").trim();
  const descIsHtml = looksLikeHtml(rawDescription);
  const descHtml = useMemo(
    () => (descIsHtml ? sanitizeProductHtml(rawDescription) : ""),
    [descIsHtml, rawDescription]
  );
  const descText = descIsHtml ? htmlToPlainText(rawDescription) : rawDescription;

  const colourGroup = groups.find((g) => isColourGroup(g.name));
  const otherGroups = groups.filter((g) => g !== colourGroup);
  const selectedLabel = groups
    .map((g) => g.values.find((v) => v.id === picked[g.id])?.value)
    .filter(Boolean)
    .join(" / ");

  const addLabel = soldOut
    ? "Sold out"
    : pageConfig.addToCartLabel || "Add to bag";

  const handleAdd = () => {
    if (soldOut) return;
    addItem({
      id: cartLineId(product.id, variant?.id ?? null),
      product_id: product.id,
      variant_id: variant?.id ?? null,
      variant_name: selectedLabel || null,
      name: product.name,
      price,
      image: gallery[0] || "",
      quantity: 1,
    });
    openCart();
  };

  const prevSlide = () => setActiveIdx((i) => (i - 1 + gallery.length) % gallery.length);
  const nextSlide = () => setActiveIdx((i) => (i + 1) % gallery.length);

  // Desktop shows up to 2 side-by-side slides starting at activeIdx
  const desktopSlides =
    gallery.length >= 2
      ? [gallery[activeIdx], gallery[(activeIdx + 1) % gallery.length]]
      : [gallery[0]];

  const related = useMemo(() => {
    const count = Math.max(1, pageConfig.relatedCount || 4);
    return (ctx.products ?? [])
      .filter((p: any) => p && p.id !== product.id && p.active !== false)
      .slice(0, count);
  }, [ctx.products, product.id, pageConfig.relatedCount]);

  const rawColorHint =
    colourGroup?.values.find((v) => v.id === picked[colourGroup.id])?.value ||
    product.color ||
    product.colour ||
    "";
  const singleSwatch = rawColorHint ? swatchColour(String(rawColorHint), undefined, content.swatches) : "";

  const sellerSizeGuide = content.sizeGuide;
  const hasSizeGuide = Boolean(sellerSizeGuide?.rows?.length) || Boolean(ctx.isPreview);

  const labels = pageConfig.infoBlockLabels || {};
  const accordions = [
    {
      id: "details",
      title: labels.details || "Details",
      html: descIsHtml ? descHtml : null,
      plain: !descIsHtml && descText ? descText : ctx.isPreview && !descText ? "Designed for an effortless evening silhouette." : null,
    },
    {
      id: "materials",
      title: labels.materials || "Fabric & fit",
      plain: content.materials || (ctx.isPreview ? "Check garment label for exact fabric composition and fit notes." : null),
    },
    {
      id: "care",
      title: labels.sizeFit || "Care",
      plain: content.sizeFit || (ctx.isPreview ? "Follow garment care label instructions." : null),
    },
    {
      id: "delivery",
      title: labels.shippingReturns || "Delivery & returns",
      plain: content.shippingReturns || (ctx.isPreview ? "Delivery options and pricing are confirmed in your bag before Stripe checkout." : null),
    },
  ].filter((acc) => Boolean(acc.html || acc.plain));

  const stockNote = soldOut
    ? "Sold out"
    : stock !== null && stock <= 5
    ? `Low stock (${stock} left)`
    : stock !== null
    ? "In stock"
    : "";

  return (
    <div className="ig-pdp-shell">
      <div className="ig-pdp-inner">
        {pageConfig.showBreadcrumbs !== false && (
          <nav className="ig-pdp-breadcrumbs" aria-label="Breadcrumb">
            <Link href={getStoreLink("/")}>Home</Link>
            <span aria-hidden="true">/</span>
            <Link href={getStoreLink("/collections/all")}>Shop all</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{product.name}</span>
          </nav>
        )}

        <div className="ig-pdp-layout">
          <div className="ig-pdp-gallery">
            <div className={`ig-pdp-gallery-track${desktopSlides.length === 1 ? " is-single" : ""}`}>
              {desktopSlides.map((src, idx) => (
                <div key={`${src}-${idx}`} className="ig-pdp-slide">
                  <img
                    src={src}
                    alt={`${product.name}${idx > 0 ? ` view ${idx + 1}` : ""}`}
                    loading={idx === 0 ? "eager" : "lazy"}
                  />
                </div>
              ))}
            </div>

            {gallery.length > 1 && (
              <span className="ig-pdp-counter" aria-live="polite">
                {activeIdx + 1} / {gallery.length}
              </span>
            )}

            <button
              ref={zoomOpenerRef}
              type="button"
              className="ig-pdp-zoom-btn"
              onClick={() => setZoomOpen(true)}
              aria-label="Zoom product photo"
            >
              <img src={`${IMG}/icons/plus.svg`} alt="" width={18} height={18} />
            </button>

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  className="ig-pdp-nav-btn ig-pdp-nav-prev"
                  onClick={prevSlide}
                  aria-label="Previous photo"
                >
                  <img src={`${IMG}/icons/arrow.svg`} alt="" width={16} height={16} />
                </button>
                <button
                  type="button"
                  className="ig-pdp-nav-btn ig-pdp-nav-next"
                  onClick={nextSlide}
                  aria-label="Next photo"
                >
                  <img src={`${IMG}/icons/arrow.svg`} alt="" width={16} height={16} />
                </button>
              </>
            )}
          </div>

          <div className="ig-pdp-info">
            <h1 className="ig-pdp-title">{product.name}</h1>
            {product.subtitle && <p className="ig-pdp-subtitle">{product.subtitle}</p>}
            <p className="ig-pdp-price">
              {formatPrice(price, currency)}
              {compareAt && compareAt > price ? (
                <s className="ig-pdp-compare">{formatPrice(compareAt, currency)}</s>
              ) : null}
            </p>

            <hr className="ig-pdp-rule" />

            {colourGroup ? (
              <div className="ig-pdp-swatch-wrap">
                <div className="ig-pdp-option-label">
                  <span>
                    {colourGroup.name}:{" "}
                    <strong>
                      {colourGroup.values.find((v) => v.id === picked[colourGroup.id])?.value}
                    </strong>
                  </span>
                </div>
                <div className="ig-pdp-size-grid">
                  {colourGroup.values.map((val) => {
                    const active = picked[colourGroup.id] === val.id;
                    const fill = swatchColour(val.value, undefined, content.swatches);
                    return (
                      <button
                        key={val.id}
                        type="button"
                        className="ig-pdp-swatch-btn"
                        aria-pressed={active}
                        aria-label={val.value}
                        title={val.value}
                        onClick={() => setPicked((p) => ({ ...p, [colourGroup.id]: val.id }))}
                      >
                        <span
                          className="ig-pdp-swatch-fill"
                          style={fill ? { backgroundColor: fill } : undefined}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : singleSwatch ? (
              <div className="ig-pdp-swatch-wrap">
                <div className="ig-pdp-option-label">
                  <span>
                    Colour: <strong>{String(rawColorHint)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="ig-pdp-swatch-btn"
                  aria-pressed="true"
                  aria-label={String(rawColorHint)}
                >
                  <span className="ig-pdp-swatch-fill" style={{ backgroundColor: singleSwatch }} />
                </button>
              </div>
            ) : null}

            {otherGroups.map((group) => {
              const isSize = /size/i.test(group.name);
              return (
                <div key={group.id}>
                  <div className="ig-pdp-option-label">
                    <span>
                      {group.name}:{" "}
                      <strong>
                        {group.values.find((v) => v.id === picked[group.id])?.value}
                      </strong>
                    </span>
                    {isSize && hasSizeGuide && (
                      <button
                        ref={sgOpenerRef}
                        type="button"
                        className="ig-pdp-size-guide-btn"
                        onClick={() => setSizeGuideOpen(true)}
                      >
                        Size guide
                      </button>
                    )}
                  </div>
                  <div className="ig-pdp-size-grid">
                    {group.values.map((val) => {
                      const matches = variantsWith(product, { ...picked, [group.id]: val.id });
                      const inStock = matches.some((m: any) => {
                        const st = resolveInventory(product, m);
                        return st === null || st > 0;
                      });
                      const active = picked[group.id] === val.id;
                      return (
                        <button
                          key={val.id}
                          type="button"
                          className="ig-pdp-size-btn"
                          aria-pressed={active}
                          disabled={!inStock}
                          onClick={() => setPicked((p) => ({ ...p, [group.id]: val.id }))}
                        >
                          {val.value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {stockNote && <p className="ig-pdp-stock-note">{stockNote}</p>}

            <div className="ig-pdp-buy-row">
              <button
                type="button"
                className="ig-pdp-atc-btn"
                disabled={soldOut}
                onClick={handleAdd}
              >
                {addLabel}
              </button>
              {ctx.wishlistEnabled && (
                <span className="ig-pdp-wish-wrap">
                  <WishlistButton productId={String(product.id)} />
                </span>
              )}
            </div>

            <div className="ig-pdp-accordions">
              {accordions.map((acc) => {
                const isOpen = openAcc === acc.id;
                return (
                  <div key={acc.id} className="ig-pdp-acc-item">
                    <button
                      type="button"
                      className="ig-pdp-acc-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenAcc(isOpen ? null : acc.id)}
                    >
                      <span>{acc.title}</span>
                      <img src={`${IMG}/icons/down.svg`} alt="" width={14} height={14} />
                    </button>
                    <div className="ig-pdp-acc-panel" hidden={!isOpen}>
                      {acc.html ? (
                        <div dangerouslySetInnerHTML={{ __html: acc.html }} />
                      ) : (
                        <p>{acc.plain}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {pageConfig.showRelatedProducts !== false && related.length > 0 && (
        <section className="ig-pdp-related">
          <div className="ig-pdp-related-inner">
            <h2 className="ig-pdp-related-heading">
              {pageConfig.relatedHeading || "You may also like"}
            </h2>
            <div className="ig-product-grid">
              {related.map((item: any) => {
                const img =
                  item.image_url ||
                  item.image_urls?.[0] ||
                  `${IMG}/products/rosie-satin-mini.jpg`;
                const pVal = typeof item.price === "number" ? item.price : Number(item.price || 0);
                return (
                  <article key={item.id} className="ig-product-card">
                    <div className="ig-product-media">
                      <Link
                        href={getStoreLink(productPath({ id: String(item.id), handle: item.handle || null }))}
                        className="ig-product-link"
                        aria-label={`View ${item.name}`}
                      >
                        <img src={img} alt={item.name || ""} loading="lazy" />
                      </Link>
                      {ctx.wishlistEnabled && (
                        <span className="ig-card-wish">
                          <WishlistButton productId={String(item.id)} />
                        </span>
                      )}
                    </div>
                    <div className="ig-product-meta">
                      <Link
                        href={getStoreLink(productPath({ id: String(item.id), handle: item.handle || null }))}
                        className="ig-product-title-link"
                      >
                        {item.name}
                      </Link>
                      <span className="ig-product-price">{formatPrice(pVal, currency)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <div className="ig-sticky-atc">
        <div className="ig-sticky-atc-meta">
          <strong>{formatPrice(price, currency)}</strong>
          <span>{selectedLabel || product.name}</span>
        </div>
        <button
          type="button"
          className="ig-pdp-atc-btn"
          disabled={soldOut}
          onClick={handleAdd}
        >
          {addLabel}
        </button>
      </div>

      {zoomOpen && (
        <div
          className="ig-zoom-backdrop"
          onClick={() => {
            setZoomOpen(false);
            requestAnimationFrame(() => zoomOpenerRef.current?.focus());
          }}
        >
          <div
            className="ig-zoom-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Product photo zoom"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={zoomCloseRef}
              type="button"
              className="ig-icon-btn ig-zoom-close"
              onClick={() => {
                setZoomOpen(false);
                requestAnimationFrame(() => zoomOpenerRef.current?.focus());
              }}
              aria-label="Close zoom"
            >
              <img src={`${IMG}/icons/close.svg`} alt="" width={20} height={20} />
            </button>
            <img src={gallery[activeIdx]} alt={product.name} />
          </div>
        </div>
      )}

      {sizeGuideOpen && hasSizeGuide && (
        <div
          className="ig-sg-backdrop"
          onClick={() => {
            setSizeGuideOpen(false);
            requestAnimationFrame(() => sgOpenerRef.current?.focus());
          }}
        >
          <div
            className="ig-sg-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ig-sg-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ig-sg-head">
              <h2 id="ig-sg-title">Size guide</h2>
              <button
                ref={sgCloseRef}
                type="button"
                className="ig-icon-btn"
                onClick={() => {
                  setSizeGuideOpen(false);
                  requestAnimationFrame(() => sgOpenerRef.current?.focus());
                }}
                aria-label="Close size guide"
              >
                <img src={`${IMG}/icons/close.svg`} alt="" width={20} height={20} />
              </button>
            </div>
            <div className="ig-sg-body">
              {sellerSizeGuide?.rows?.length ? (
                <table className="ig-sg-table">
                  {sellerSizeGuide.columns?.length ? (
                    <thead>
                      <tr>
                        {sellerSizeGuide.columns.map((col, idx) => (
                          <th key={`${col}-${idx}`}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                  ) : null}
                  <tbody>
                    {sellerSizeGuide.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <>
                  <p className="ig-sg-note">Body measurements in centimetres. Between sizes? Size up for a relaxed satin drape.</p>
                  <table className="ig-sg-table">
                    <thead>
                      <tr>
                        <th>Size</th>
                        <th>Bust</th>
                        <th>Waist</th>
                        <th>Hips</th>
                      </tr>
                    </thead>
                    <tbody>
                      {DEFAULT_SIZE_GUIDE_ROWS.map((row) => (
                        <tr key={row.size}>
                          <td>{row.size}</td>
                          <td>{row.bust}</td>
                          <td>{row.waist}</td>
                          <td>{row.hips}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
