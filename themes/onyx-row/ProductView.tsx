"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductPageExtrasProvider } from "@/components/themes/shared/productPageExtras";
import { ProductRatingSummary, ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import {
  buildProductGallery,
  hasVariants,
  isSoldOut,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { formatPrice } from "@/lib/currency";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import type { ProductReviewsResult } from "@/lib/reviews/types";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { htmlToPlainText, looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { optionSelections, stickyBagLine } from "./bagLine";
import OxCard, { pickProducts } from "./ProductCard";
import { field, Icon, Mark, rows, str, useSection } from "./parts";

type Picked = Record<string, string>;
type Row = { rowTitle?: string; rowSource?: string; rowText?: string; rowOpen?: boolean };

function startingPick(product: any): Picked {
  const first = hasVariants(product) ? pickDefaultVariant(product) : null;
  return Object.fromEntries(
    optionGroups(product).map((group) => {
      const own = group.values.find(
        (v) => first && variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === first.id)
      );
      return [group.id, (own ?? group.values[0]).id];
    })
  );
}

export default function OnyxProductView({ product, store, storeCustomContent }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const { items, addItem } = useCart();
  const router = useRouter();
  const { openCart } = useUI();
  const page = useSection("onyx_product");
  const details = useSection("onyx_details");
  const sticky = useSection("onyx_sticky");
  const finish = useSection("onyx_finish");
  const pairings = useSection("onyx_pairings");

  // pc-allow: platform currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const config = useMemo(
    () => resolveProductPageConfig(ctx.themeDef, ctx.settings, product),
    [ctx.themeDef, ctx.settings, product]
  );
  const content = useMemo(
    () => resolveProductContentFields(product, storeCustomContent, ""),
    [product, storeCustomContent]
  );

  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const track = useRef<HTMLDivElement | null>(null);
  const buyArea = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPicked(startingPick(product));
    setActive(0);
    setOpen({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const variant =
    hasVariants(product) && groups.length > 0 && groups.every((g) => picked[g.id])
      ? variantsWith(product, picked)[0] ?? null
      : null;
  const stock = resolveInventory(product, variant);
  const soldOut =
    isSoldOut(product, variant) || (hasVariants(product) && groups.length > 0 && !variant) || stock <= 0;
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const gallery = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const current = Math.min(active, Math.max(0, gallery.length - 1));
  const selections = optionSelections(groups, picked);

  // A chosen option with its own photo shows that photo.
  useEffect(() => {
    setActive(0);
    track.current?.scrollTo({ left: 0 });
  }, [variant?.image_url]);

  const show = (index: number) => {
    setActive(index);
    const el = track.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollTo({ left: index * el.clientWidth, behavior: "smooth" });
  };

  const [reviews, setReviews] = useState<ProductReviewsResult>({ summary: null, reviews: [] });
  useEffect(() => {
    let on = true;
    setReviews({ summary: null, reviews: [] });
    if (ctx.reviewsEnabled && store?.id && product?.id) {
      getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((r) => on && setReviews(r));
    }
    return () => {
      on = false;
    };
  }, [ctx.reviewsEnabled, store?.id, product?.id]);

  const description = str(product?.description || content.detailsIntro).trim();
  const isHtml = looksLikeHtml(description);
  const plain = isHtml ? htmlToPlainText(description) : description;

  const rowContent = (row: Row) => {
    const own = str(row.rowText);
    switch (row.rowSource) {
      case "details":
        return description
          ? isHtml
            ? { html: sanitizeProductHtml(description) }
            : { text: description }
          : { text: own };
      case "size":
        return content.sizeGuide?.rows?.length ? { table: content.sizeGuide } : { text: content.sizeFit || own };
      case "materials":
        return { text: content.materials || own };
      case "shipping":
        return { text: content.shippingReturns || own };
      default:
        return { text: own };
    }
  };
  const drawers = rows<Row>(details.rows)
    .map((row) => ({ row, body: rowContent(row) as { html?: string; text?: string; table?: any } }))
    .filter(({ row, body }) => str(row.rowTitle) && (body.html || body.text || body.table));
  const sizeIndex = drawers.findIndex(({ row }) => row.rowSource === "size");

  const openGuide = () => {
    setOpen((o) => ({ ...o, [sizeIndex]: true }));
    requestAnimationFrame(() => document.getElementById(`ox-row-${sizeIndex}`)?.scrollIntoView({ block: "center" }));
  };

  const stickyAdd = () => {
    if (soldOut) return;
    // Extra choices are made in the buy area.
    if (product?.product_modifiers?.length) {
      buyArea.current?.scrollIntoView({ block: "center" });
      return;
    }
    const line = stickyBagLine({
      product,
      variantId: variant?.id ?? null,
      selections,
      price,
      image: gallery[0] || "",
      stock,
      bag: items,
    });
    // With all the stock already in the bag, just show the bag.
    if (line) addItem(line);
    if (ctx.cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };

  const shopAll = getStoreLink("/collections/all");
  const soldOutWords = str(page.soldOutLabel).trim() || "Sold out";
  const pairs = pickProducts(
    (ctx.products ?? []).filter((p: any) => p && p.id !== product.id),
    pairings
  );
  const showSticky = sticky.enabled !== false && sticky.showOnPhone !== false;
  const lowStock = config.showLowStockNote && stock > 0 && stock <= Number(config.lowStockThreshold ?? 0);
  // Few short choices (1, 2, 3) share one line with the quantity box.
  const last = groups[groups.length - 1];
  const beside =
    Boolean(last) &&
    last.values.length <= 3 &&
    last.values.every((v) => v.value.length <= 4) &&
    config.showQuantity !== false &&
    !lowStock &&
    !product?.product_modifiers?.length;

  // The phone buy bar comes in once the main button has scrolled away.
  const [barOn, setBarOn] = useState(false);
  useEffect(() => {
    if (!showSticky) return;
    const sync = () => {
      const add = buyArea.current?.querySelector('button[class*="w-full"]');
      setBarOn(Boolean(add && add.getBoundingClientRect().bottom < 0));
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, [showSticky, product?.id]);

  const finishLine = [finish.showProductName !== false ? String(product.name).replace(/ \d+[- ]inch$/i, "") : "", str(finish.subtext)].filter(Boolean);
  const marked = (index: number) => (gallery.length > 0 ? gallery[(current + index) % gallery.length] : "");

  return (
    <div className={showSticky ? "ox-has-sticky" : undefined}>
      <Mark id="onyx_product" label="Product details">
        <div className="ox-wrap">
          {page.showBreadcrumbs !== false ? (
            <nav className="ox-crumbs" aria-label="Breadcrumb">
              <Link href={getStoreLink("/")}>Home</Link>
              <i aria-hidden="true">/</i>
              <Link href={shopAll}>Shop</Link>
              <i aria-hidden="true">/</i>
              <span aria-current="page">{product.name}</span>
            </nav>
          ) : null}

          <section className="ox-pdp">
            <div className="ox-gallery">
              <div
                ref={track}
                className="ox-gallery__track"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollWidth > el.clientWidth) setActive(Math.round(el.scrollLeft / el.clientWidth));
                }}
              >
                {(gallery.length > 0 ? gallery : [""]).map((src, i) => (
                  <div key={src || i} className={i === current ? "is-current" : undefined}>
                    {src ? <img src={src} alt={i ? `${product.name}, photo ${i + 1}` : product.name} loading={i ? "lazy" : "eager"} /> : null}
                  </div>
                ))}
              </div>
              {page.showPair !== false && gallery.length > 2 ? (
                <div className="ox-gallery__pair">
                  {[1, 2].map((n) => (
                    <button key={n} type="button" aria-label={`Show photo ${((current + n) % gallery.length) + 1}`} onClick={() => show((current + n) % gallery.length)}>
                      <img src={marked(n)} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              ) : null}
              {gallery.length > 1 ? (
                <>
                  <div className="ox-gallery__meta">
                    <div className="ox-gallery__thumbs">
                      {page.showThumbs !== false
                        ? gallery.map((src, i) => (
                            <button key={src} type="button" className="ox-thumb" aria-current={i === current} aria-label={`Show photo ${i + 1}`} onClick={() => show(i)}>
                              <img src={src} alt="" loading="lazy" />
                            </button>
                          ))
                        : null}
                    </div>
                    {page.showPhotoCount !== false ? (
                      <div className="ox-gallery__count">
                        <p aria-live="polite">{current + 1} / {gallery.length}</p>
                        {str(page.swipeLabel) ? (
                          <p className="ox-gallery__swipe">
                            <Icon name="arrow" />
                            <span {...field(ctx.isPreview, "swipeLabel")}>{str(page.swipeLabel)}</span>
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>

            <div className="ox-info">
              <h1 className="ox-display ox-info__title">{product.name}</h1>
              <p className="ox-info__price">
                {formatPrice(price, currency)}
                {compareAt && compareAt > price ? <s>{formatPrice(compareAt, currency)}</s> : null}
              </p>
              {ctx.reviewsEnabled ? <ProductRatingSummary enabled summary={reviews.summary} compact /> : null}
              {plain ? <p className="ox-info__desc">{plain.length > 180 ? `${plain.slice(0, 177).trimEnd()}...` : plain}</p> : null}

              {groups.map((group) => {
                const sizing = /length|size/i.test(group.name);
                const few = group.values.length <= 3;
                const wide = !few && (isColourGroup(group.name) || group.values.some((v) => v.value.length > 5));
                const short = few && group.values.every((v) => v.value.length <= 4);
                return (
                  <div key={group.id} className={beside && group === last ? "ox-opt is-beside" : "ox-opt"}>
                    <div className="ox-opt__label">
                      <span id={`ox-opt-${group.id}`}>{group.name}</span>
                      {sizing && sizeIndex >= 0 && page.showLengthGuide !== false ? (
                        <button type="button" onClick={openGuide} {...field(ctx.isPreview, "lengthGuideLabel")}>
                          {str(page.lengthGuideLabel, "Length guide")}
                        </button>
                      ) : null}
                    </div>
                    <div className={`ox-choices${wide || (few && !short) ? " is-wide" : short ? " is-few" : ""}`} role="group" aria-labelledby={`ox-opt-${group.id}`}>
                      {group.values.map((value) => {
                        const out = !variantsWith(product, { ...picked, [group.id]: value.id }).some(
                          (v: any) => resolveInventory(product, v) > 0
                        );
                        return (
                          <button
                            key={value.id}
                            type="button"
                            className={out ? "ox-choice is-out" : "ox-choice"}
                            aria-pressed={picked[group.id] === value.id}
                            aria-label={out ? `${value.value}, ${soldOutWords}` : undefined}
                            onClick={() => setPicked((p) => ({ ...p, [group.id]: value.id }))}
                          >
                            {value.value}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className={beside ? "ox-buy is-beside" : "ox-buy"} ref={buyArea}>
                <ProductPageExtrasProvider
                  value={{
                    words: {
                      quantity: str(page.quantityLabel, "Quantity"),
                      buyNow: str(page.buyNowLabel, "Buy now"),
                      soldOut: soldOutWords,
                    },
                  }}
                >
                  <ProductActions
                    key={product.id}
                    product={product}
                    selectedVariant={
                      variant
                        ? {
                            ...variant,
                            // The shared buy buttons name the bag line from these.
                            optionDisplayValues: selections,
                          }
                        : variant
                    }
                    currentPrice={price}
                    currentStock={stock}
                    isSoldOut={soldOut}
                    currency={currency}
                    addToCartLabel={str(page.addLabel) || config.addToCartLabel || "Add to bag"}
                    showPriceInButton={false}
                    showQuantity={config.showQuantity !== false}
                    showBuyNow={page.showBuyNow !== false}
                    showLowStockNote={config.showLowStockNote}
                    lowStockThreshold={config.lowStockThreshold}
                    lowStockTemplate={config.lowStockTemplate}
                    cartImage={gallery[0]}
                  />
                </ProductPageExtrasProvider>
                <WishlistButton productId={String(product.id)} variant="inline" />
              </div>

              {details.enabled !== false && drawers.length > 0 ? (
                <Mark id="onyx_details" label="Product drop-downs">
                  <div className="ox-acc">
                    {drawers.map(({ row, body }, i) => {
                      const isOpen = open[i] ?? row.rowOpen === true;
                      return (
                        <div key={i} id={`ox-row-${i}`} className="ox-acc__item">
                          <button type="button" className="ox-acc__btn" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [i]: !isOpen }))}>
                            {str(row.rowTitle)}
                            <Icon name="chevron" />
                          </button>
                          {isOpen ? (
                            body.html ? (
                              <div className="ox-acc__panel is-html" dangerouslySetInnerHTML={{ __html: body.html }} />
                            ) : body.table ? (
                              <div className="ox-acc__panel is-html">
                                <table className="ox-table">
                                  {body.table.columns?.length ? (
                                    <thead>
                                      <tr>{body.table.columns.map((c: string, n: number) => <th key={n}>{c}</th>)}</tr>
                                    </thead>
                                  ) : null}
                                  <tbody>
                                    {body.table.rows.map((r: string[], n: number) => (
                                      <tr key={n}>{r.map((c, m) => <td key={m}>{c}</td>)}</tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div className="ox-acc__panel">{body.text}</div>
                            )
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </Mark>
              ) : null}
            </div>
          </section>

          {ctx.reviewsEnabled && store?.id ? (
            <div className="ox-reviews">
              <ProductReviewsPanel
                enabled
                summary={reviews.summary}
                reviews={reviews.reviews}
                storeId={store.id}
                productId={product.id}
                storeName={store.name}
                productName={product.name}
              />
            </div>
          ) : null}
        </div>
      </Mark>

      {finish.enabled !== false ? (
        <Mark id="onyx_finish" label="Finish banner">
          <section className="ox-finish">
            {str(finish.image) ? <img src={str(finish.image)} alt={str(finish.imageAlt)} loading="lazy" {...field(ctx.isPreview, "image")} /> : null}
            <div className="ox-finish__copy">
              <h2 className="ox-display ox-finish__title" {...field(ctx.isPreview, "heading")}>{str(finish.heading)}</h2>
              {finishLine.length ? <p className="ox-finish__sub" {...field(ctx.isPreview, "subtext")}>{finishLine.join(" / ")}</p> : null}
            </div>
          </section>
        </Mark>
      ) : null}

      {pairings.enabled !== false && pairs.length > 0 ? (
        <Mark id="onyx_pairings" label="Complete the look">
          <section className="ox-section ox-section--pairs">
            <div className="ox-wrap">
              <div className="ox-section__head">
                <h2 className="ox-display ox-section__title" {...field(ctx.isPreview, "title")}>
                  {str(pairings.title, "Complete the look")}
                </h2>
              </div>
              <div className="ox-grid">
                {pairs.map((item) => (
                  <OxCard key={item.id} product={item} />
                ))}
              </div>
            </div>
          </section>
        </Mark>
      ) : null}

      {showSticky ? (
        <div className={barOn ? "ox-sticky is-on" : "ox-sticky"}>
          <Mark id="onyx_sticky" label="Phone buy bar">
            <span>{formatPrice(price, currency)}</span>
          </Mark>
          <button type="button" className="ox-btn" disabled={soldOut} onClick={stickyAdd}>
            {soldOut ? soldOutWords : str(sticky.buttonLabel, "Add to bag")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
