"use client";

/** The product page: thumbnails and photo stage, colour and size radios, accordions, similar, reviews, related. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { csv, editable, list, str, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { defaultStoreTabs, resolveProductTabs } from "@/lib/products/resolveTabs";
import { sanitizeProductHtml, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { buildProductGallery, getCardPrice, hasVariants, isSoldOut, pickDefaultVariant, resolveCompareAtPrice, resolveInventory, resolvePrice } from "@/lib/commerce/productUtils";
import { categoryHref } from "@/lib/themes/catalogPicker";
import { formatPrice } from "@/lib/currency";
import { isColourGroup, optionGroups, variantsWith, type OptionGroup } from "@/components/themes/repvale-kit/options";
import { dotColour } from "./dots";
import { bagLine, useAddAndShow } from "./addToBag";
import { salePercent } from "./pick";
import { useShellClass } from "./shell";
import { Icon } from "./icons";
import ProductCard from "./ProductCard";
import { usePageHref } from "./links";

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

const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function Stars({ label }: { label?: string }) {
  return (
    <span className="stars" aria-hidden={label ? undefined : true} aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name="star" />
      ))}
    </span>
  );
}

export default function ProductView({ product, store, storeCustomContent, storeTabs }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const pageHref = usePageHref();
  const extras = useProductPageExtras();
  const w = useKitSection("product_page");
  const cards = useKitSection("product_cards");
  const sizeWords = useKitSection("size_guide");
  const isPreview = ctx.isPreview;
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const wishlist = useWishlist(store?.id ?? null);
  const add = useAddAndShow();
  useShellClass("has-bar");

  const config = useMemo(() => resolveProductPageConfig(ctx.themeDef, ctx.settings, product), [ctx.themeDef, ctx.settings, product]);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const groups = optionGroups(product);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = variantFor(product, picked);
  const isUnavailable = hasVariants(product) && !variant;
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const percent = salePercent(price, compareAt);
  const soldOut = !isUnavailable && isSoldOut(product, variant);
  const needsActions = (product.product_modifiers?.length ?? 0) > 0 || (hasVariants(product) && groups.length === 0);

  const gallery: string[] = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const slides = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const go = (i: number) => {
    const el = slides.current;
    if (!el) return;
    const next = Math.max(0, Math.min(gallery.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  };

  const colourGroup = groups.find((g) => isColourGroup(g.name));
  const otherGroups = groups.filter((g) => g !== colourGroup);
  const sizeGroup = otherGroups.find((g) => /size/i.test(g.name));
  const colourName = colourGroup?.values.find((v) => v.id === picked[colourGroup.id])?.value ?? "";
  const summary = groups.map((g) => g.values.find((v) => v.id === picked[g.id])?.value).filter(Boolean).join(" · ");

  const [reviews, setReviews] = useState<{ summary: any; reviews: any[] }>({ summary: null, reviews: [] });
  useEffect(() => {
    let active = true;
    if (!ctx.reviewsEnabled || !store?.id || !product?.id) return;
    getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((res) => {
      if (active) setReviews(res);
    });
    return () => {
      active = false;
    };
  }, [ctx.reviewsEnabled, store?.id, product?.id]);
  const real = reviews.summary?.count > 0 ? reviews.summary : null;
  const sampleReviews = !real && isPreview ? list(w.sampleReviews) : [];
  const sampleRating = !real && isPreview && sampleReviews.length ? str(w.sampleRating) : "";
  const reviewCount = (n: number) => str(n === 1 ? w.reviewCountOne : w.reviewCountMany, "{count}").replace("{count}", String(n));

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const legacyDetails = `${content.detailsIntro ? `<p>${escapeHtml(content.detailsIntro)}</p>` : ""}${
    content.detailsBullets.length ? `<ul>${content.detailsBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""
  }`;
  const tabs = resolveProductTabs(
    storeTabs && storeTabs.length ? storeTabs : defaultStoreTabs(),
    Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
    {
      fallbacks: {
        details: legacyDetails || (description ? (looksLikeHtml(description) ? sanitizeProductHtml(description) : `<p>${escapeHtml(description)}</p>`) : ""),
        materials: content.materials,
        size_fit: content.sizeFit,
        shipping_returns: content.shippingReturns,
      },
      themeTitles: {
        details: str(w.detailsHeading) || undefined,
        materials: str(w.fabricHeading) || undefined,
        shipping_returns: str(w.deliveryHeading) || undefined,
      },
    }
  ).filter((t) => t.key !== "size_fit" && t.html);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (key: string, i: number) => (key in open ? open[key] : i === 0);

  const sizeGuide = content.sizeGuide ?? extras?.sizeGuide ?? null;
  const [guide, setGuide] = useState(false);
  const guideButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!guide) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setGuide(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [guide]);

  const addToBag = () => {
    if (isUnavailable || soldOut) return;
    add(bagLine(product, variant));
  };
  const addLabel = soldOut ? str(w.soldOutLabel, "Sold out") : config.addToCartLabel || str(w.addToCartLabel);
  const saved = wishlist.has(product.id);
  const showHeart = ctx.wishlistEnabled !== false;
  const saveText = str(w.saveLabel, "Save to wishlist");
  const removeText = str(w.removeLabel, "Remove from wishlist");

  const category = (ctx.categories ?? []).find((c: any) => c.id === (product.category_id ?? product.categories?.id));
  const similar = useMemo(() => {
    const others = (ctx.products ?? []).filter((p: any) => p && p.id !== product.id && p.active !== false);
    const own = others.filter((p: any) => p.category_id && p.category_id === product.category_id);
    return (own.length ? own : others).slice(0, 4);
  }, [ctx.products, product]);
  const related = useMemo(() => {
    const others = (ctx.products ?? []).filter((p: any) => p && p.id !== product.id && p.active !== false);
    const byId = (ids: unknown) => (Array.isArray(ids) ? ids : []).map((id) => others.find((p: any) => p.id === id)).filter(Boolean) as any[];
    const manual = content.relatedMode === "manual" ? byId(content.relatedIds) : [];
    if (manual.length) return manual.slice(0, 4);
    const rest = others.filter((p: any) => !similar.some((s: any) => s.id === p.id));
    return (rest.length ? rest : others).slice(0, 4);
  }, [ctx.products, product, content.relatedMode, content.relatedIds, similar]);

  const home = str(w.homeLabel) || extras?.homeLabel || "Home";
  const noteTitle = str(w.noteTitle);
  const noteText = str(w.noteText);
  const similarHref = pageHref(str(w.similarLink).trim() || (category ? categoryHref(category) : "/collections/all"));

  const optionRow = (name: string, value: string, extra?: React.ReactNode) => (
    <div className="opt">
      <div>
        <span>{name}</span>
        <em>{value}</em>
      </div>
      {extra}
    </div>
  );
  const choose = (group: OptionGroup, id: string) => setPicked((now) => ({ ...now, [group.id]: id }));
  const stocked = (group: OptionGroup, id: string) => variantsWith(product, { ...picked, [group.id]: id }).some((v: any) => (v.stock ?? 0) > 0);

  return (
    <>
      <nav className="bc" aria-label={str(w.breadcrumbLabel, "Breadcrumb")}>
        <Link href={getStoreLink("/")}>{home}</Link>
        <span>/</span>
        {category ? (
          <>
            <Link href={getStoreLink(categoryHref(category))}>{category.name}</Link>
            <span className="bd">/</span>
          </>
        ) : (
          <>
            <Link href={getStoreLink("/collections/all")}>{str(w.shopLabel) || extras?.shopLabel || "Shop"}</Link>
            <span className="bd">/</span>
          </>
        )}
        <span className="bd" style={{ margin: 0 }}>{product.name}</span>
      </nav>

      <section className="pdp">
        <div className="pdp__thumbs" role="group" aria-label={str(w.photosLabel, "Photos")}>
          {gallery.map((src, i) => (
            <button key={`${src}-${i}`} className="th" type="button" aria-label={`${str(w.photoLabel, "Photo")} ${i + 1}`} aria-current={index === i} onClick={() => go(i)}>
              <img src={src} alt="" />
            </button>
          ))}
        </div>
        <div className={zoom ? "stage zoom" : "stage"} role="region" aria-roledescription="carousel" aria-label={str(w.photosLabel, "Photos")}>
          {percent > 0 ? <span className="tag tag--sale stage__tag">{`\u2212${percent}%`}</span> : null}
          <div
            className="stage__s"
            ref={slides}
            tabIndex={0}
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
              if (i !== index) setIndex(i);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") go(index + 1);
              if (e.key === "ArrowLeft") go(index - 1);
            }}
          >
            {gallery.map((src, i) => (
              <div key={`${src}-${i}`}>
                <img src={src} alt={str(w.imageAlt) ? str(w.imageAlt).replace("{product}", product.name).replace("{number}", String(i + 1)) : `${product.name}, ${i + 1}`} loading={i < 2 ? "eager" : "lazy"} />
              </div>
            ))}
          </div>
          {gallery.length > 1 ? (
            <>
              <button className="stage__a p" type="button" aria-label={str(w.previousLabel, "Previous photo")} onClick={() => go(index - 1)}>
                <Icon name="arrowl" />
              </button>
              <button className="stage__a n" type="button" aria-label={str(w.nextLabel, "Next photo")} onClick={() => go(index + 1)}>
                <Icon name="arrow" />
              </button>
            </>
          ) : null}
          {showHeart ? (
            <button className="heart" type="button" aria-pressed={saved} aria-label={saved ? removeText : saveText} onClick={() => wishlist.toggle(product.id)}>
              <Icon name="heart" />
            </button>
          ) : null}
          <button className="stage__z" type="button" aria-label={str(w.zoomLabel, "Zoom photo")} aria-pressed={zoom} onClick={() => setZoom((z) => !z)}>
            <Icon name="zoom" />
          </button>
          {gallery.length > 1 ? (
            <div className="stage__c" aria-live="polite">
              {index + 1}/{gallery.length}
            </div>
          ) : null}
        </div>

        <div className="pdp__i">
          <h1>{product.name}</h1>
          {real ? (
            <div className="rate">
              <Stars />
              <a href="#reviews">
                {Number(real.average).toFixed(1)} · {reviewCount(real.count)}
              </a>
            </div>
          ) : sampleRating ? (
            <div className="rate">
              <Stars />
              <a href="#reviews">
                {sampleRating} · {str(w.sampleCountLabel)}
              </a>
            </div>
          ) : null}
          <div className="pr">
            {percent > 0 ? (
              <>
                <b>{formatPrice(price, currency)}</b>
                <s>{formatPrice(compareAt as number, currency)}</s>
              </>
            ) : (
              <b style={{ color: "var(--pc-text)" }}>{formatPrice(price, currency)}</b>
            )}
          </div>

          {colourGroup ? (
            <>
              {optionRow(str(w.colourName, colourGroup.name), colourName)}
              <div className="sw" role="radiogroup" aria-label={colourGroup.name}>
                {colourGroup.values.map((value) => (
                  <button key={value.id} type="button" role="radio" aria-checked={picked[colourGroup.id] === value.id} aria-label={value.value} onClick={() => choose(colourGroup, value.id)}>
                    <i style={{ background: dotColour(value.value, cards.swatches, content.swatches) || "var(--sl-line2)" }} />
                  </button>
                ))}
              </div>
            </>
          ) : null}
          {otherGroups.map((group) => {
            const isSize = group === sizeGroup;
            const value = group.values.find((v) => v.id === picked[group.id])?.value ?? "";
            return (
              <React.Fragment key={group.id}>
                {optionRow(
                  isSize ? str(w.sizeName, group.name) : group.name,
                  value,
                  isSize && sizeGuide ? (
                    <button type="button" ref={guideButton} onClick={() => setGuide(true)}>
                      {extras?.sizeGuideLabel || str(w.sizeGuideLabel, "Size guide")}
                    </button>
                  ) : null
                )}
                <div className="sz" role="radiogroup" aria-label={group.name}>
                  {group.values.map((v) => {
                    const available = stocked(group, v.id);
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={picked[group.id] === v.id}
                        className={available ? undefined : "sold"}
                        aria-disabled={available ? undefined : true}
                        aria-label={available ? v.value : `${v.value}, ${str(w.soldOutLabel, "sold out").toLowerCase()}`}
                        onClick={() => available && choose(group, v.id)}
                      >
                        {v.value}
                      </button>
                    );
                  })}
                </div>
              </React.Fragment>
            );
          })}

          <div className="buy">
            {needsActions ? (
              <div style={{ flex: 1 }}>
                <ProductActions
                  product={product}
                  selectedVariant={variant ? { ...variant, optionDisplayValues: bagLine(product, variant).variant_selections } : null}
                  currentPrice={price}
                  currentStock={resolveInventory(product, variant)}
                  isSoldOut={soldOut}
                  isUnavailable={isUnavailable}
                  currency={currency}
                  addToCartLabel={config.addToCartLabel}
                  showPriceInButton={false}
                  showQuantity={false}
                  showBuyNow={false}
                  buyNowPrimary={false}
                  showLowStockNote={false}
                  lowStockThreshold={config.lowStockThreshold}
                  lowStockTemplate={config.lowStockTemplate}
                  cartImage={variant?.image_url || product.bag_image}
                />
              </div>
            ) : (
              <button className="btn" type="button" disabled={soldOut || isUnavailable} onClick={addToBag}>
                <span {...editable(isPreview, "addToCartLabel")}>{addLabel}</span>
              </button>
            )}
            {showHeart ? (
              <button className="wl" type="button" aria-pressed={saved} aria-label={saved ? removeText : saveText} onClick={() => wishlist.toggle(product.id)}>
                <Icon name="heart" />
              </button>
            ) : null}
          </div>

          {noteTitle || noteText ? (
            <div className="dn">
              <Icon name="truck" />
              <div>
                {noteTitle ? <b>{noteTitle}</b> : null}
                {noteText ? <span>{noteText}</span> : null}
              </div>
            </div>
          ) : null}

          {tabs.map((tab, i) => (
            <div key={tab.key} className={isOpen(tab.key, i) ? "acc open" : "acc"}>
              <button type="button" aria-expanded={isOpen(tab.key, i)} onClick={() => setOpen((now) => ({ ...now, [tab.key]: !isOpen(tab.key, i) }))}>
                {tab.title}
                <Icon name="plus" className="pl" />
                <Icon name="minus" className="m" />
              </button>
              <div className="acc__b" dangerouslySetInnerHTML={{ __html: tab.html }} />
            </div>
          ))}
        </div>
      </section>

      {config.showRelatedProducts && similar.length > 0 && str(w.similarHeading) ? (
        <section className="sec">
          <div className="sec__h">
            <h2>{str(w.similarHeading)}</h2>
            {similarHref && str(w.similarButton) ? (
              <Link className="btn btn--out" href={similarHref}>
                {str(w.similarButton)}
              </Link>
            ) : null}
          </div>
          <div className="grid4 c20 rail">
            {similar.map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}

      {ctx.reviewsEnabled && real ? (
        <section className="sec" id="reviews">
          <div className="sec__h">
            <h2>{str(w.reviewsHeading, "Reviews")}</h2>
          </div>
          <ProductReviewsPanel
            enabled={ctx.reviewsEnabled}
            summary={reviews.summary}
            reviews={reviews.reviews}
            storeId={store?.id}
            productId={product?.id}
            storeName={store?.name}
            productName={product?.name}
            isPreview={Boolean(ctx.isPreview)}
            onReviewSubmitted={(rev, status) => {
              if (status === "published") {
                setReviews((prev) => {
                  const next = [rev, ...prev.reviews];
                  const avg = Math.round((next.reduce((acc: number, r: any) => acc + r.rating, 0) / next.length) * 10) / 10;
                  return { summary: { average: avg, count: next.length }, reviews: next };
                });
              }
            }}
          />
        </section>
      ) : sampleReviews.length > 0 ? (
        <section className="sec" id="reviews">
          <div className="sec__h">
            <h2>{str(w.reviewsHeading, "Reviews")}</h2>
          </div>
          <div className="rv">
            <div className="rv__s">
              <b>{str(w.sampleRating)}</b>
              <span className="stars" aria-hidden="true" style={{ display: "flex" }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Icon key={n} name="star" />
                ))}
              </span>
              <span>{str(w.sampleCountLabel)}</span>
            </div>
            {sampleReviews.map((r: KitSection, i: number) => (
              <article className="rv__i" key={i}>
                <Stars label="5 / 5" />
                <h3>{str(r.title)}</h3>
                <p>{str(r.body)}</p>
                <p className="mt">{str(r.name)}</p>
                {str(r.photo) ? <img src={str(r.photo)} alt="" /> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {config.showRelatedProducts && related.length > 0 && str(w.relatedHeading) ? (
        <section className="sec">
          <div className="sec__h">
            <h2>{str(w.relatedHeading)}</h2>
          </div>
          <div className="grid4 c20 rail">
            {related.map((p: any) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}

      <div className="bar">
        <div>
          <small>{summary}</small>
          <b className="accent" style={percent > 0 ? undefined : { color: "var(--pc-text)" }}>{formatPrice(price, currency)}</b>
        </div>
        {needsActions ? (
          <Link className="btn" href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            {addLabel}
          </Link>
        ) : (
          <button className="btn" type="button" disabled={soldOut || isUnavailable} onClick={addToBag}>
            {addLabel}
          </button>
        )}
      </div>

      {sizeGuide ? (
        <div
          className={guide ? "dlg open" : "dlg"}
          role="dialog"
          aria-modal="true"
          aria-label={extras?.sizeGuideTitle || str(w.sizeGuideLabel, "Size guide")}
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuide(false);
          }}
        >
          <div className="dlg__b">
            <h2>
              {extras?.sizeGuideTitle || str(w.sizeGuideLabel, "Size guide")}
              <button type="button" aria-label={extras?.closeLabel || str(w.closeLabel, "Close")} style={{ width: 44, height: 44, margin: "-10px -12px 0 0", display: "flex", alignItems: "center", justifyContent: "center" }} onClick={() => { setGuide(false); guideButton.current?.focus(); }}>
                <Icon name="close" />
              </button>
            </h2>
            <table>
              <thead>
                <tr>
                  {sizeGuide.columns.map((c, i) => (
                    <th key={i}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sizeGuide.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {str(sizeWords.fitNotes) ? <p>{str(sizeWords.fitNotes)}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
