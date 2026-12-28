"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  buildProductGallery,
  findMatchingVariant,
  hasVariants,
  isSoldOut,
  pickDefaultVariant,
  resolveImage,
  resolveInventory,
  resolvePrice,
  valuesInOrder,
} from "@/lib/commerce/productUtils";
import { resolveModifiers, describeModifiers, type ProductModifier } from "@/lib/commerce/modifiers";
import { cartLineId } from "@/lib/commerce/cartLine";
import { htmlToPlainText, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import ProductModifiers, { type ModifierValues } from "@/components/themes/shared/ProductModifiers";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import {
  ProductRatingSummary,
  ProductReviewsPanel,
} from "@/components/themes/shared/ProductReviewsSlot";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import type { ProductReviewsResult } from "@/lib/reviews/types";
import { SaveButton, useCardSettings } from "./ProductCard";
import { ProductShelf } from "./sections";
import { Icon, bkMoney, categoryName, cssVars, isOn, list, str, useBkLink, useBkSection } from "./shared";

function plain(value: unknown): string {
  const v = str(value);
  return looksLikeHtml(v) ? htmlToPlainText(v) : v;
}

/** P1 */
function Breadcrumb({ product }: { product: any }) {
  const s = useBkSection("bk_breadcrumb");
  const { categories } = useStorefront();
  const getStoreLink = useStoreLink();
  const link = useBkLink();
  if (!isOn(s)) return null;
  const crumbs: Array<{ label: string; url?: string }> = [
    { label: str(s.homeLabel), url: getStoreLink("/") },
    // A middle link that leads nowhere on a live store is left out of the trail.
    ...list(s.items)
      .map((l) => ({ label: str(l.label), url: link(l) ?? "" }))
      .filter((c) => c.url),
  ];
  const cat = s.showCategory !== false ? categoryName(product, categories) : "";
  if (cat) crumbs.push({ label: cat });
  crumbs.push({ label: str(product.name) });
  return (
    <nav className="bk-container bk-crumbs" aria-label={str(s.ariaLabel) || undefined}>
      {crumbs
        .filter((c) => c.label)
        .map((c, i) => (
          <React.Fragment key={i}>
            {i > 0 ? <span aria-hidden="true">/</span> : null}
            {c.url ? <a href={c.url}>{c.label}</a> : <span>{c.label}</span>}
          </React.Fragment>
        ))}
    </nav>
  );
}

/** P2 gallery */
function Gallery({ images, name, s }: { images: string[]; name: string; s: Record<string, any> }) {
  const [index, setIndex] = useState(0);
  const x0 = useRef(0);
  useEffect(() => setIndex(0), [images]);
  const count = images.length;
  const show = (i: number) => setIndex(count ? (i + count) % count : 0);
  const thumbs = s.galleryLayout !== "single" && count > 1;
  return (
    <div className={`bk-gallery${thumbs ? "" : " bk-gallery-single"}`}>
      {thumbs ? (
        <div className="bk-thumbs">
          <button type="button" className="bk-icon-button" aria-label={str(s.prevImageLabel)} onClick={() => show(index - 1)}>
            <Icon name="up" />
          </button>
          {images.map((src, i) => (
            <button
              key={`${src}-${i}`}
              type="button"
              className={`bk-thumb${i === index ? " bk-selected" : ""}`}
              aria-label={`${str(s.viewImageLabel)} ${i + 1}`}
              aria-current={i === index}
              onClick={() => show(i)}
            >
              <img src={src} alt="" />
            </button>
          ))}
          <button type="button" className="bk-icon-button" aria-label={str(s.nextImageLabel)} onClick={() => show(index + 1)}>
            <Icon name="down" />
          </button>
        </div>
      ) : null}
      <div
        className="bk-gallery-main"
        onTouchStart={(e) => {
          x0.current = e.changedTouches[0].clientX;
        }}
        onTouchEnd={(e) => {
          const d = e.changedTouches[0].clientX - x0.current;
          if (Math.abs(d) > 38) show(index + (d < 0 ? 1 : -1));
        }}
      >
        {images[index] ? <img src={images[index]} alt={name} /> : null}
        {count > 1 ? (
          <button type="button" className="bk-gallery-counter" aria-label={str(s.nextImageLabel)} onClick={() => show(index + 1)}>
            <span>{index + 1}</span> / {count}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** P1-P5: Beauty Klub product page. */
export default function BeautyKlubProductPage({ product }: { product: any }) {
  const router = useRouter();
  const { store, currency, cartDrawerConfig, reviewsEnabled, isPreview, productPageConfig } = useStorefront();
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
      enabled: true,
    }).then((res) => {
      if (active) setReviewsData(res);
    });
    return () => {
      active = false;
    };
  }, [reviewsEnabled, store?.id, product?.id]);
  const getStoreLink = useStoreLink();
  const link = useBkLink();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const card = useCardSettings();
  const m = useBkSection("bk_product_main");
  const acc = useBkSection("bk_product_accordions");
  const sticky = useBkSection("bk_sticky_buy_bar");
  const pairings = useBkSection("bk_pairings");

  /* variants (same rules as the platform product page) */
  const optionGroups = useMemo(
    () =>
      (product.product_option_groups || [])
        .slice()
        .sort((a: any, b: any) => (a.position || 0) - (b.position || 0))
        .map((og: any) => ({
          id: og.id,
          name: og.name,
          values: valuesInOrder<any>(og.product_option_values).map((ov) => ({ id: ov.id, value: ov.value })),
        })),
    [product.product_option_groups]
  );
  const variants = useMemo(
    () =>
      (product.product_variants || [])
        .filter((v: any) => v && v.active !== false)
        .map((v: any) => {
          const optionValues: Record<string, string> = {};
          const optionDisplayValues: Record<string, string> = {};
          (v.product_variant_options || []).forEach((vo: any) => {
            const ov = Array.isArray(vo.product_option_values) ? vo.product_option_values[0] : vo.product_option_values;
            if (!ov) return;
            const group = optionGroups.find((og: any) => og.id === ov.option_group_id);
            if (group) {
              optionValues[group.name.toLowerCase().trim()] = ov.value.toLowerCase().trim();
              optionDisplayValues[group.name] = ov.value;
            }
          });
          return { ...v, optionValues, optionDisplayValues };
        }),
    [product.product_variants, optionGroups]
  );
  const productHasVariants = hasVariants(product);
  const initialSelection = useMemo(() => {
    if (!productHasVariants) return {};
    const picked = pickDefaultVariant(product);
    const def = variants.find((v: any) => v.id === picked?.id) || variants[0];
    if (def) return def.optionValues;
    const initial: Record<string, string> = {};
    optionGroups.forEach((og: any) => {
      if (og.values.length > 0) initial[og.name.toLowerCase().trim()] = og.values[0].value.toLowerCase().trim();
    });
    return initial;
  }, [variants, optionGroups, productHasVariants]);
  const [selected, setSelected] = useState<Record<string, string>>(initialSelection);
  useEffect(() => setSelected(initialSelection), [initialSelection]);
  const variant = useMemo(
    () => (productHasVariants ? findMatchingVariant(variants, selected) : null),
    [variants, selected, productHasVariants]
  );
  const unavailable = productHasVariants && !variant;
  const price = resolvePrice(product, variant);
  const stock = resolveInventory(product, variant);
  const soldOut = !unavailable && isSoldOut(product, variant);
  const images = useMemo(() => buildProductGallery(product, variant), [product, variant]);

  /* modifiers */
  const modifierDefs: ProductModifier[] = Array.isArray(product?.product_modifiers) ? product.product_modifiers : [];
  const [modifierValues, setModifierValues] = useState<ModifierValues>({});
  const [modifierError, setModifierError] = useState<string | null>(null);
  const resolved = resolveModifiers(
    modifierDefs,
    Object.entries(modifierValues)
      .filter(([, v]) => v !== "" && v !== false)
      .map(([id, value]) => ({ id, value }))
  );
  const unitPrice = price + (resolved.ok ? resolved.total : 0);

  const [adding, setAdding] = useState(false);
  const [dot, setDot] = useState(0);
  const disabled = soldOut || unavailable || adding;

  const addToBag = () => {
    if (disabled) return;
    if (!resolved.ok) {
      setModifierError(resolved.message);
      return;
    }
    setModifierError(null);
    const displaySelections = variant?.optionDisplayValues || variant?.optionValues || {};
    const variantName = variant ? Object.values(displaySelections).filter(Boolean).join(" / ") || null : null;
    const summary = describeModifiers(resolved.selections);
    addItem({
      id: cartLineId(product.id, variant?.id || null, resolved.key),
      product_id: product.id,
      name: product.name,
      variant_name: [variantName, summary].filter(Boolean).join(" · ") || null,
      price: unitPrice,
      image: resolveImage(product, variant),
      quantity: 1,
      variant_id: variant?.id || null,
      variant_selections: displaySelections,
      modifiers: resolved.selections.map((x) => ({ id: x.id, value: modifierValues[x.id] })),
      modifier_key: resolved.key,
      modifier_summary: summary || null,
    });
    setAdding(true);
    window.setTimeout(() => {
      setAdding(false);
      if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
      else openCart();
    }, 300);
  };

  // Only the product's own description; the theme never invents product copy.
  const description = plain(product.description);
  const brandLine = str(m.brandLine) || str(store?.name);
  const money = (n: number) => bkMoney(n, currency, card.hideZeroDecimals);
  const firstValue = variant ? (Object.values(variant.optionDisplayValues || {})[0] as string | undefined) : undefined;
  const stockLabel = soldOut || unavailable ? str(m.soldOutLabel) : str(m.inStockLabel);
  const buttonLabel = adding
    ? str(m.addingLabel)
    : unavailable
      ? str(m.unavailableLabel)
      : soldOut
        ? str(m.soldOutLabel)
        : str(m.addToCartLabel);
  const lowStockAt = Number(m.lowStockThreshold) || 5;
  const lowStockNote =
    m.showLowStock !== false && !soldOut && !unavailable && typeof stock === "number" && stock > 0 && stock <= lowStockAt
      ? str(m.lowStockTemplate).replace("{count}", String(stock))
      : "";
  const stickyOn = isOn(sticky) && sticky.showOnMobile !== false;
  const accordions = list(acc.items)
    .filter((a) => a && a.enabled !== false)
    .map((a): Record<string, any> => ({ ...a, text: a.source === "description" ? description || str(a.body) : str(a.body) }))
    .filter((a) => str(a.title) && a.text);
  const sizeChip = firstValue || str(m.sizeChip);
  const availabilityHref = m.availabilityLabel ? link({ label: m.availabilityLabel, url: m.availabilityUrl }) : null;

  return (
    <div className={`bk-product-view${stickyOn ? " bk-has-sticky" : ""}`}>
      <Breadcrumb product={product} />
      <section className="bk-container bk-product-layout">
        <Gallery images={images} name={str(product.name)} s={m} />
        <div className="bk-buy-box">
          <h1>
            {m.showBrandLine !== false && brandLine ? (
              <>
                {brandLine}
                <br />
              </>
            ) : null}
            {str(product.name)}
          </h1>
          <div className="bk-mobile-size">
            {sizeChip ? <span>{sizeChip}</span> : null}
            <strong>{money(unitPrice)}</strong>
          </div>

          {optionGroups.length > 0 ? (
            optionGroups.map((og: any, gi: number) => {
              const key = og.name.toLowerCase().trim();
              return (
                <label key={og.id} className="bk-formula">
                  <span>
                    {gi === 0 && card.swatches[dot] ? <i style={{ background: card.swatches[dot] }} /> : null}
                    {og.name}
                  </span>
                  <span className="bk-select-wrap">
                    <select
                      aria-label={og.name}
                      value={selected[key] ?? ""}
                      onChange={(e) => setSelected((prev) => ({ ...prev, [key]: e.target.value }))}
                    >
                      {og.values.map((v: any) => {
                        const val = v.value.toLowerCase().trim();
                        const match = findMatchingVariant(variants, { ...selected, [key]: val });
                        const out = Boolean(match) && isSoldOut(product, match);
                        return (
                          <option key={v.id} value={val}>
                            {out && str(m.soldOutLabel) ? `${v.value} (${str(m.soldOutLabel)})` : v.value}
                          </option>
                        );
                      })}
                    </select>
                    <Icon name="down" />
                  </span>
                </label>
              );
            })
          ) : str(m.formulaLabel) || str(m.formulaLabelMobile) ? (
            <label className="bk-formula">
              <span>
                {card.swatches[dot] ? <i style={{ background: card.swatches[dot] }} /> : null}{" "}
                <span className="bk-desktop-only">{str(m.formulaLabel)}</span>
                <span className="bk-mobile-only">{str(m.formulaLabelMobile)}</span>
              </span>
              <span className="bk-select-wrap">
                <select aria-label={str(m.formulaAriaLabel) || undefined} value={stockLabel} onChange={() => undefined}>
                  <option value={stockLabel}>{stockLabel}</option>
                </select>
                <Icon name="down" />
              </span>
            </label>
          ) : null}

          {m.showSwatches !== false && card.swatches.length > 0 ? (
            <div className="bk-desktop-only bk-formula-dots" role="radiogroup" aria-label={str(m.swatchesAriaLabel) || undefined}>
              {card.swatches.map((c, i) => (
                <button
                  key={`${c}-${i}`}
                  type="button"
                  role="radio"
                  aria-checked={i === dot}
                  aria-label={`${str(m.swatchLabel)} ${i + 1}`}
                  style={{ background: c }}
                  onClick={() => setDot(i)}
                />
              ))}
            </div>
          ) : null}

          <strong className="bk-desktop-only bk-price">{money(unitPrice)}</strong>
          {reviewsEnabled && reviewsData.summary && reviewsData.summary.count > 0 ? (
            <div style={{ margin: "6px 0 18px" }}>
              <ProductRatingSummary
                enabled={reviewsEnabled}
                summary={reviewsData.summary}
              />
            </div>
          ) : null}

          {modifierDefs.length > 0 ? (
            <div className="bk-modifiers">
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
            </div>
          ) : null}

          <div
            className={`bk-buy-actions${stickyOn ? " bk-sticky-mobile" : ""}`}
            style={cssVars({ "--bk-sticky-bg": sticky.buttonColor, "--bk-sticky-text": sticky.buttonTextColor })}
          >
            <button type="button" className="bk-black-button" onClick={addToBag} disabled={disabled} data-stock={stock}>
              {buttonLabel}
            </button>
          </div>
          {m.showWishlist !== false ? (
            <div className="bk-buy-wish-wrap">
              <SaveButton productId={product.id} label={[str(m.saveLabel), str(product.name)].filter(Boolean).join(" ")} inline />
            </div>
          ) : null}

          {lowStockNote ? (
            <p className="bk-low-stock" role="status">
              {lowStockNote}
            </p>
          ) : null}

          <div className="bk-desktop-only bk-buy-copy">
            {availabilityHref ? (
              <a href={availabilityHref}>
                {str(m.availabilityLabel)} <Icon name="right" />
              </a>
            ) : null}
            {m.showDescription !== false && description ? <p>{description}</p> : null}
            {str(m.sizeLineValue) ? (
              <p>
                <b>{str(m.sizeLineLabel)}</b> {str(m.sizeLineValue)}
              </p>
            ) : null}
          </div>

          {isOn(acc) && accordions.length > 0 ? (
            <div className="bk-accordions">
              {accordions.map((a, i) => (
                <details key={`${a.title}-${i}`} open={Boolean(a.open)}>
                  <summary>{str(a.title)}</summary>
                  <p>{a.text}</p>
                </details>
              ))}
            </div>
          ) : null}
        </div>
      </section>
      {reviewsEnabled ? (
        <div className="bk-container pb-14">
          <ProductReviewsPanel
            enabled={reviewsEnabled}
            summary={reviewsData.summary}
            reviews={reviewsData.reviews}
            panelStyle={productPageConfig?.reviewsPanelStyle}
            storeId={store?.id}
            storeName={store?.name}
            productId={product?.id}
            productName={str(product?.name)}
            isPreview={isPreview}
          />
        </div>
      ) : null}
      {isOn(pairings) ? <ProductShelf s={pairings} exclude={product.id} /> : null}
    </div>
  );
}
