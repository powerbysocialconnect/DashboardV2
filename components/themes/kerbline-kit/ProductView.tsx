"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductRatingSummary, ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import type { Review, ReviewSummary } from "@/lib/reviews/types";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { resolveProductContentFields } from "@/lib/themes/storefrontConfig";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import {
  buildProductGallery,
  hasVariants,
  isSoldOut,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import { htmlToPlainText, looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { cartLineId } from "@/lib/commerce/cartLine";
import { isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { swatchColour } from "@/components/themes/repvale-kit/swatches";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import ProductCard from "./ProductCard";

type Picked = Record<string, string>;

function startingPick(product: any): Picked {
  const first = hasVariants(product) ? pickDefaultVariant(product) : null;
  return Object.fromEntries(
    optionGroups(product).map((group) => {
      const own = group.values.find((v) => first && variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === first.id));
      return [group.id, (own ?? group.values[0]).id];
    })
  );
}

const variantFor = (product: any, picked: Picked): any | null =>
  hasVariants(product) && optionGroups(product).every((g) => picked[g.id]) ? variantsWith(product, picked)[0] ?? null : null;

export default function ProductView({ product, store, storeCustomContent }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const w = useKitSection("product_page");
  const guide = useKitSection("size_guide");
  const colWords = useKitSection("collection_page");
  const { addItem } = useCart();
  const { openCart } = useUI();

  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const groups = optionGroups(product);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = variantFor(product, picked);
  const stock = resolveInventory(product, variant);
  const soldOut = isSoldOut(product, variant) || (hasVariants(product) && !variant) || (stock !== null && stock <= 0);
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);

  const gallery = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const [activeImg, setActiveImg] = useState(0);
  const [descOpen, setDescOpen] = useState(false);
  const [openAcc, setOpenAcc] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [reviewsData, setReviewsData] = useState<ReviewSummary | null>(() => ctx.reviewSummaries[product.id] ?? null);
  const [reviewsList, setReviewsList] = useState<Review[]>([]);

  useEffect(() => {
    setActiveImg(0);
  }, [product.id]);

  useEffect(() => {
    if (!ctx.reviewsEnabled || !store?.id || !product?.id) return;
    let active = true;
    getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((res) => {
      if (!active) return;
      setReviewsData(res.summary);
      setReviewsList(res.reviews);
    });
    return () => {
      active = false;
    };
  }, [ctx.reviewsEnabled, store?.id, product?.id]);

  const handleAdd = () => {
    if (soldOut) return;
    addItem({
      id: cartLineId(product.id, variant?.id ?? null),
      product_id: product.id,
      variant_id: variant?.id ?? null,
      variant_name: variant
        ? groups
            .map((g) => g.values.find((v) => v.id === picked[g.id])?.value)
            .filter(Boolean)
            .join(" / ")
        : null,
      name: product.name,
      price,
      image: gallery[0] || "",
      quantity: 1,
    });
    openCart();
  };

  const relatedIds = Array.isArray(w.lookProducts) ? w.lookProducts.map(String) : [];
  const related = useMemo(() => {
    const all = (ctx.products ?? []).filter((p: any) => p.id !== product.id);
    if (relatedIds.length > 0) {
      const pickedList = relatedIds.map((id) => all.find((p: any) => String(p.id) === id)).filter(Boolean);
      if (pickedList.length > 0) return pickedList.slice(0, 4);
    }
    return all.slice(0, 2);
  }, [ctx.products, product.id, relatedIds]);

  const deliveryLines = list(w.deliveryLines).map((r) => ({ label: str(r.text) })).filter((r) => r.label);
  const guideRows = list(guide.rows);
  const hasSizeGuide = Boolean(content.sizeGuide ?? extras?.sizeGuide ?? guideRows.length > 0);

  // Descriptions saved from the product editor are HTML: show the formatting, never the raw tags.
  const rawDescription = String(product.description || content.detailsIntro || "").trim();
  const descriptionIsHtml = looksLikeHtml(rawDescription);
  const descriptionHtml = useMemo(
    () => (descriptionIsHtml ? sanitizeProductHtml(rawDescription) : ""),
    [descriptionIsHtml, rawDescription],
  );
  const descriptionText = descriptionIsHtml ? htmlToPlainText(rawDescription) : rawDescription;
  const detailsBody = content.detailsIntro || descriptionText;
  const descLong = descriptionText.length > 180;
  const shortDesc = descLong && !descOpen ? `${descriptionText.slice(0, 180)}…` : descriptionText;

  return (
    <section className="kl-product kl-wrap">
      <nav className="kl-crumbs" aria-label="Breadcrumb">
        <Link href={getStoreLink("/")}>{str(colWords.homeLabel, "Home")}</Link>
        <span>/</span>
        <Link href={getStoreLink("/collections/all")}>{str(colWords.shopLabel, "Catalog")}</Link>
        <span>/</span>
        <span>{product.name}</span>
      </nav>

      <div className="kl-pdp">
        <div className="kl-pdp-gallery">
          <div className="kl-pdp-main">
            {gallery[activeImg] ? <img src={gallery[activeImg]} alt={product.name} /> : null}
          </div>
          {gallery.length > 1 ? (
            <div className="kl-pdp-stack">
              {gallery.slice(1).map((src, idx) => {
                const realIdx = idx + 1;
                return (
                  <button
                    key={`${src}-${realIdx}`}
                    type="button"
                    className={`kl-pdp-thumb ${idx === 0 ? "kl-pdp-thumb--back" : "kl-pdp-thumb--detail"}`}
                    aria-current={activeImg === realIdx ? "true" : undefined}
                    aria-label={`View photo ${realIdx + 1}`}
                    onClick={() => setActiveImg(realIdx)}
                  >
                    <img src={src} alt="" />
                  </button>
                );
              })}
            </div>
          ) : null}
          {gallery.length > 1 ? (
            <p className="kl-pdp-counter" aria-live="polite">
              {activeImg + 1} / {gallery.length}
            </p>
          ) : null}
        </div>

        <div className="kl-prod-info" data-editor-section={ctx.isPreview ? "product_page" : undefined}>
          <h1 className="kl-display kl-pdp-title">{product.name}</h1>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <p className="kl-pdp-price">
              {compareAt && compareAt > price ? <s>{formatPrice(compareAt, currency)}</s> : null}
              {formatPrice(price, currency)}
            </p>
            <ProductRatingSummary enabled={ctx.reviewsEnabled} summary={reviewsData} />
          </div>

          {descriptionText ? (
            <div className="kl-pdp-desc">
              {descriptionHtml && (descOpen || !descLong) ? (
                <div dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
              ) : (
                <p>{shortDesc}</p>
              )}
              {descLong ? (
                <button
                  type="button"
                  style={{ marginTop: 6, fontWeight: 700, textDecoration: "underline", color: "var(--kl-ink)" }}
                  onClick={() => setDescOpen((v) => !v)}
                >
                  {descOpen ? str(w.readLessLabel, "Read less") : str(w.readMoreLabel, "Read more")}
                </button>
              ) : null}
            </div>
          ) : null}

          {groups.map((group) => {
            const isCol = isColourGroup(group.name);
            const selectedVal = group.values.find((v) => v.id === picked[group.id])?.value ?? "";
            return (
              <div key={group.id}>
                <div className={`kl-opt-label${isCol ? " kl-opt-label--inline" : ""}`}>
                  <span>{isCol ? str(w.colourName, "Colour") : str(w.sizeName, "Size")}</span>
                  {isCol ? (
                    <span>{selectedVal}</span>
                  ) : hasSizeGuide ? (
                    <button type="button" style={{ textDecoration: "underline", fontWeight: 600 }} onClick={() => setGuideOpen(true)}>
                      {str(guide.title, "Size guide")}
                    </button>
                  ) : null}
                </div>
                <div className={isCol ? "kl-swatches" : "kl-sizes"} role="group" aria-label={group.name}>
                  {group.values.map((val) => {
                    const nextPicked = { ...picked, [group.id]: val.id };
                    const match = variantsWith(product, nextPicked)[0];
                    const oos = !match || (match.stock !== null && match.stock !== undefined && match.stock <= 0) || match.active === false;
                    const active = picked[group.id] === val.id;
                    if (isCol) {
                      const low = val.value.trim().toLowerCase();
                      const mapped = swatchColour(val.value, undefined, product?.swatches);
                      const bg =
                        mapped ||
                        (low.includes("lime")
                          ? "var(--kl-lime)"
                          : low.includes("washed black")
                            ? "var(--kl-ink)"
                            : "var(--kl-muted)");
                      return (
                        <button
                          key={val.id}
                          type="button"
                          className={`kl-swatch${active ? " is-active" : ""}`}
                          aria-pressed={active}
                          aria-label={val.value}
                          title={val.value}
                          data-oos={oos ? "true" : undefined}
                          onClick={() => setPicked(nextPicked)}
                        >
                          <span className="kl-swatch-inner" style={{ background: bg }} />
                        </button>
                      );
                    }
                    return (
                      <button
                        key={val.id}
                        type="button"
                        className={`kl-size-btn${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        disabled={oos}
                        data-oos={oos ? "true" : undefined}
                        onClick={() => setPicked(nextPicked)}
                      >
                        {val.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="kl-add-row">
            <button
              type="button"
              className="kl-btn kl-btn--lime"
              disabled={soldOut}
              onClick={handleAdd}
              {...editable(Boolean(ctx.isPreview), soldOut ? "outOfStockLabel" : "addToCartLabel")}
            >
              {soldOut ? str(w.outOfStockLabel, "Out of stock") : str(w.addToCartLabel, "Add to cart")}
            </button>
            <WishlistButton productId={product.id} variant="inline" />
          </div>

          {detailsBody ? (
            <div className="kl-acc-item">
              <button type="button" className="kl-acc-btn" aria-expanded={openAcc === "details"} onClick={() => setOpenAcc((v) => (v === "details" ? null : "details"))}>
                <span {...editable(Boolean(ctx.isPreview), "detailsHeading")}>{str(w.detailsHeading, "Details & materials")}</span>
                <span className="kl-acc-plus" aria-hidden="true" />
              </button>
              {openAcc === "details" ? <div className="kl-acc-body">{detailsBody}</div> : null}
            </div>
          ) : null}

          {deliveryLines.length > 0 ? (
            <div className="kl-acc-item">
              <button type="button" className="kl-acc-btn" aria-expanded={openAcc === "delivery"} onClick={() => setOpenAcc((v) => (v === "delivery" ? null : "delivery"))}>
                <span {...editable(Boolean(ctx.isPreview), "deliveryHeading")}>{str(w.deliveryHeading, "Delivery & returns")}</span>
                <span className="kl-acc-plus" aria-hidden="true" />
              </button>
              {openAcc === "delivery" ? (
                <div className="kl-acc-body">
                  {deliveryLines.map((line: { label: string }, i: number) => (
                    <p key={i}>{line.label}</p>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {ctx.reviewsEnabled ? (
        <div id="reviews" style={{ marginTop: 48 }}>
          <ProductReviewsPanel
            enabled={ctx.reviewsEnabled}
            storeId={store?.id ?? ""}
            productId={product.id}
            summary={reviewsData}
            reviews={reviewsList}
            isPreview={Boolean(ctx.isPreview)}
          />
        </div>
      ) : null}

      {related.length > 0 ? (
        <div className="kl-related" data-editor-section={ctx.isPreview ? "product_page" : undefined}>
          <h2 className="kl-display kl-related-title" {...editable(Boolean(ctx.isPreview), "relatedHeading")}>{str(w.relatedHeading, "YOU MAY ALSO LIKE")}</h2>
          <div className="kl-related-grid">
            {related.map((item: any) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </div>
      ) : null}

      {guideOpen ? (
        <div
          className="kl-filter-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={str(guide.title, "Size guide")}
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuideOpen(false);
          }}
        >
          <div className="kl-filter-panel">
            <div className="kl-filter-head">
              <h2 className="kl-display" style={{ fontSize: 22 }}>
                {str(guide.title, "Size guide")}
              </h2>
              <button type="button" className="kl-icon-btn" onClick={() => setGuideOpen(false)} aria-label="Close">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {str(guide.intro) ? <p style={{ fontSize: 14, color: "var(--kl-muted)" }}>{str(guide.intro)}</p> : null}
            {guideRows.length > 0 ? (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead>
                  <tr>
                    {str(guide.columns, "Size, Chest (cm), Length (cm), Sleeve (cm)")
                      .split(",")
                      .map((col) => (
                        <th key={col} style={{ textAlign: "left", padding: "8px 4px", borderBottom: "1px solid var(--kl-rule)" }}>
                          {col.trim()}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody>
                  {guideRows.map((row, idx) => (
                    <tr key={idx}>
                      <td style={{ padding: "8px 4px", borderBottom: "1px solid var(--kl-rule)", fontWeight: 700 }}>{str(row.size)}</td>
                      {str(row.values)
                        .split(",")
                        .map((val, j) => (
                          <td key={j} style={{ padding: "8px 4px", borderBottom: "1px solid var(--kl-rule)" }}>
                            {val.trim()}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
            {str(guide.fitNotes) ? <p style={{ fontSize: 14, color: "var(--kl-muted)" }}>{str(guide.fitNotes)}</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
