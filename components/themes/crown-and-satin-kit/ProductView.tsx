"use client";

/** The product page: gallery with zoom, options, quantity, buy and save, highlights, notes and more products. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { sanitizeProductHtml, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { buildProductGallery, hasVariants, isSoldOut, pickDefaultVariant, resolveCompareAtPrice, resolveInventory, resolvePrice } from "@/lib/commerce/productUtils";
import { optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useDialogKeys } from "@/components/themes/shared/useDialogKeys";
import { formatPrice } from "@/lib/currency";
import { CloseIcon, FeatureIcon, HeartIcon, Minus, Next, Plus, Prev, Zoom } from "./icons";
import { cartLine, useAddToCart } from "./shared";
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

/** "Label: value" lines print with the label in bold. */
function Bullet({ text }: { text: string }) {
  const at = text.indexOf(":");
  return at > 0 && at < 30 ? (
    <li>
      <b>{text.slice(0, at + 1)}</b>
      {text.slice(at + 1)}
    </li>
  ) : (
    <li>{text}</li>
  );
}

export default function ProductView({ product, store, storeCustomContent }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const router = useRouter();
  const w = useKitSection("product_page");
  const points = useKitSection("crown_points");
  const know = useKitSection("crown_goodtoknow");
  const isPreview = ctx.isPreview;
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const wishlist = useWishlist(store?.id ?? null);
  const add = useAddToCart();
  const { items, addItem } = useCart();
  const { openCart } = useUI();

  const config = useMemo(() => resolveProductPageConfig(ctx.themeDef, ctx.settings, product), [ctx.themeDef, ctx.settings, product]);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const groups = optionGroups(product);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = hasVariants(product) && groups.every((g) => picked[g.id]) ? variantsWith(product, picked)[0] ?? null : null;
  const isUnavailable = hasVariants(product) && !variant;
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const gone = !isUnavailable && isSoldOut(product, variant);
  const needsActions = (product.product_modifiers?.length ?? 0) > 0 || (hasVariants(product) && groups.length === 0);

  const gallery: string[] = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const [index, setIndex] = useState(0);
  const at = Math.max(0, Math.min(index, gallery.length - 1));
  useEffect(() => setIndex(0), [variant?.id]);
  const [zoomed, setZoomed] = useState(false);
  const zoom = useRef<HTMLDivElement>(null);
  useDialogKeys(zoomed, zoom, () => setZoomed(false));
  const [quantity, setQuantity] = useState(1);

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

  const others = useMemo(() => {
    const rest = (ctx.products ?? []).filter((p: any) => p && p.id !== product.id && p.active !== false);
    const manual = content.relatedMode === "manual" && Array.isArray(content.relatedIds)
      ? content.relatedIds.map((id: string) => rest.find((p: any) => p.id === id)).filter(Boolean)
      : [];
    if (manual.length) return manual.slice(0, 3);
    const same = (p: any) => Number(Boolean(product.category_id) && p.category_id === product.category_id);
    return [...rest].sort((a: any, b: any) => same(b) - same(a)).slice(0, 3);
  }, [ctx.products, product, content.relatedMode, content.relatedIds]);

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const saved = wishlist.has(product.id);
  const addLabel = gone ? str(w.soldOutLabel) : isUnavailable ? str(w.unavailableLabel) : config.addToCartLabel || str(w.addToCartLabel);
  const line = () => cartLine(product, variant, quantity);
  const inCart = items.filter((i: any) => (i.product_id || i.id) === product.id).reduce((n, i) => n + i.quantity, 0);
  // Buy it now: into the cart, then on to checkout (or the cart drawer, which takes delivery choices).
  const buyNow = () => {
    if (isPreview) return add(line());
    addItem(line());
    if (ctx.checkoutPageActive) router.push(getStoreLink("/checkout"));
    else openCart();
  };
  const step = (by: number) => setIndex((at + by + gallery.length) % gallery.length);
  const pointItems = list(points.items).filter((p) => str(p.title));
  const knowItems = list(know.items).filter((p) => str(p.title) || str(p.text));

  return (
    <>
      <div className="cs-wrap cs-product" data-editor-section={isPreview ? "product_page" : undefined}>
        <nav className="cs-crumbs" aria-label={str(w.breadcrumbLabel)}>
          <Link href={getStoreLink("/")}>{str(w.homeLabel)}</Link> / <Link href={getStoreLink("/collections/all")}>{str(w.shopLabel)}</Link> / <span>{product.name}</span>
        </nav>
        <div className="cs-pdp">
          <div className="cs-gallery">
            <div className="cs-stage">
              <div
                className="cs-slides"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const first = el.firstElementChild as HTMLElement | null;
                  if (first && el.scrollWidth > el.clientWidth) setIndex(Math.round(el.scrollLeft / (first.offsetWidth + 4)));
                }}
              >
                {gallery.map((src, i) => (
                  <img key={`${src}-${i}`} className={i === at ? "is-current" : ""} src={src} alt={i === 0 ? product.name : `${product.name} ${i + 1}`} />
                ))}
              </div>
              {gallery.length ? (
                <button type="button" className="cs-zoom" aria-label={str(w.zoomLabel)} onClick={() => setZoomed(true)}>
                  <Zoom />
                </button>
              ) : null}
            </div>
            {gallery.length > 1 ? (
              <>
                <div className="cs-thumbs">
                  {gallery.map((src, i) => (
                    <button key={`${src}-${i}`} type="button" aria-label={`${str(w.photoLabel)} ${i + 1} / ${gallery.length}`} aria-pressed={at === i} onClick={() => setIndex(i)}>
                      <img src={src} alt="" />
                    </button>
                  ))}
                </div>
                <p className="cs-count">{at + 1}/{gallery.length}</p>
              </>
            ) : null}
          </div>

          <div className="cs-info">
            <h1>{product.name}</h1>
            <p className="cs-price">
              {formatPrice(price, currency)}
              {compareAt && compareAt > price ? <s>{formatPrice(compareAt, currency)}</s> : null}
            </p>
            {groups.map((group) => (
              <div className="cs-options" key={group.id}>
                <p className="cs-label">{group.name}</p>
                <div role="radiogroup" aria-label={group.name}>
                  {group.values.map((value) => (
                    <button key={value.id} type="button" role="radio" aria-checked={picked[group.id] === value.id} onClick={() => setPicked((now) => ({ ...now, [group.id]: value.id }))}>
                      {value.value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {needsActions ? (
              <ProductActions
                product={product}
                selectedVariant={variant ? { ...variant, optionDisplayValues: cartLine(product, variant).variant_selections } : null}
                currentPrice={price}
                currentStock={resolveInventory(product, variant)}
                isSoldOut={gone}
                isUnavailable={isUnavailable}
                currency={currency}
                addToCartLabel={config.addToCartLabel}
                showPriceInButton={false}
                showQuantity
                showBuyNow
                buyNowPrimary={false}
                showLowStockNote={false}
                lowStockThreshold={config.lowStockThreshold}
                lowStockTemplate={config.lowStockTemplate}
                cartImage={variant?.image_url || product.bag_image}
              />
            ) : (
              <>
                {config.showQuantity !== false ? (
                  <>
                    <p className="cs-label">
                      {str(w.quantityLabel)} {inCart > 0 ? str(w.inCartText).split("{count}").join(String(inCart)) : ""}
                    </p>
                    <div className="cs-step">
                      <button type="button" aria-label={str(w.decreaseLabel)} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}><Minus /></button>
                      <output>{quantity}</output>
                      <button type="button" aria-label={str(w.increaseLabel)} disabled={quantity >= 99} onClick={() => setQuantity((q) => Math.min(99, q + 1))}><Plus /></button>
                    </div>
                  </>
                ) : null}
                <div className="cs-buy">
                  <button type="button" className="cs-btn" disabled={gone || isUnavailable} onClick={() => add(line())}>
                    <span {...editable(isPreview, "addToCartLabel")}>{addLabel}</span>
                  </button>
                  {!gone && !isUnavailable && str(w.buyNowLabel) ? (
                    <button type="button" className="cs-btn" onClick={buyNow}>
                      <span {...editable(isPreview, "buyNowLabel")}>{str(w.buyNowLabel)}</span>
                    </button>
                  ) : null}
                </div>
              </>
            )}
            {ctx.wishlistEnabled !== false ? (
              <button type="button" className="cs-save" aria-pressed={saved} onClick={() => wishlist.toggle(product.id)}>
                <HeartIcon />
                <span>{str(saved ? w.savedLabel : w.saveLabel)}</span>
              </button>
            ) : null}
            {description ? (
              looksLikeHtml(description) ? (
                <div className="cs-desc" dangerouslySetInnerHTML={{ __html: sanitizeProductHtml(description) }} />
              ) : (
                <p className="cs-desc">{description}</p>
              )
            ) : null}
            {content.detailsIntro ? <p className="cs-desc">{content.detailsIntro}</p> : null}
            {content.detailsBullets.length ? (
              <ul className="cs-specs">
                {content.detailsBullets.map((bullet, i) => (
                  <Bullet key={i} text={bullet} />
                ))}
              </ul>
            ) : null}
            {points.enabled !== false && pointItems.length ? (
              <ul className="cs-points" data-editor-section={isPreview ? "crown_points" : undefined}>
                {pointItems.map((point, i) => (
                  <li key={i}>
                    <FeatureIcon name={str(point.icon, "heart")} />
                    <span>{str(point.title)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </div>

      {know.enabled !== false && knowItems.length ? (
        <section className="cs-know" data-editor-section={isPreview ? "crown_goodtoknow" : undefined}>
          <div className="cs-wrap">
            <h2 {...editable(isPreview, "title")}>{str(know.title)}</h2>
            <div>
              {knowItems.map((item, i) => (
                <article key={i}>
                  <h3>{str(item.title)}</h3>
                  <p>{str(item.text)}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {config.showRelatedProducts && others.length ? (
        <section className="cs-related">
          <div className="cs-wrap">
            <h2 {...editable(isPreview, "relatedHeading")}>{str(w.relatedHeading)}</h2>
            <div className="cs-grid3">
              {others.map((p: any) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {ctx.reviewsEnabled ? (
        <section className="cs-reviews" id="reviews">
          <div className="cs-wrap">
            <ProductReviewsPanel
              enabled={ctx.reviewsEnabled}
              summary={reviews.summary}
              reviews={reviews.reviews}
              storeId={store?.id}
              productId={product?.id}
              storeName={store?.name}
              productName={product?.name}
              isPreview={Boolean(isPreview)}
              onReviewSubmitted={(review, status) => {
                if (status !== "published") return;
                setReviews((prev) => {
                  const next = [review, ...prev.reviews];
                  const average = Math.round((next.reduce((sum: number, r: any) => sum + r.rating, 0) / next.length) * 10) / 10;
                  return { summary: { average, count: next.length }, reviews: next };
                });
              }}
            />
          </div>
        </section>
      ) : null}

      {zoomed && gallery[at] ? (
        <div className="cs-lightbox" onClick={(e) => e.target === e.currentTarget && setZoomed(false)}>
          <div ref={zoom} role="dialog" aria-modal="true" aria-label={product.name} tabIndex={-1}>
            <img src={gallery[at]} alt={product.name} />
            <button type="button" className="cs-icon cs-lightbox-close" aria-label={str(w.closeLabel)} onClick={() => setZoomed(false)}><CloseIcon /></button>
            {gallery.length > 1 ? (
              <>
                <button type="button" className="cs-icon cs-lightbox-prev" aria-label={`${str(w.photoLabel)} ${((at - 1 + gallery.length) % gallery.length) + 1}`} onClick={() => step(-1)}><Prev /></button>
                <button type="button" className="cs-icon cs-lightbox-next" aria-label={`${str(w.photoLabel)} ${((at + 1) % gallery.length) + 1}`} onClick={() => step(1)}><Next /></button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
