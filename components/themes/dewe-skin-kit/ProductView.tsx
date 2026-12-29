"use client";

/** The product page: photo with thumbnails, options, quantity, buy and save, drop-downs, highlights, more products and the routine. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { editable, str, useKitDefault, useKitSection } from "@/components/themes/shop-kit/shared";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { defaultStoreTabs, resolveProductTabs } from "@/lib/products/resolveTabs";
import { sanitizeProductHtml, looksLikeHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { buildProductGallery, hasVariants, isSoldOut, pickDefaultVariant, resolveCompareAtPrice, resolveInventory, resolvePrice } from "@/lib/commerce/productUtils";
import { dewePrice } from "./price";
import { optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { bagLine, useAddToBag, useBrandText } from "./shared";
import ProductCard from "./ProductCard";
import { Tips } from "./sections";

type Picked = Record<string, string>;
const HEART = "M12 20 4.9 12.8a4.5 4.5 0 0 1 6.4-6.4l.7.7.7-.7a4.5 4.5 0 0 1 6.4 6.4Z";

function startingPick(product: any): Picked {
  const first = hasVariants(product) ? pickDefaultVariant(product) : null;
  return Object.fromEntries(
    optionGroups(product).map((group) => {
      const own = group.values.find((v) => first && variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === first.id));
      return [group.id, (own ?? group.values[0]).id];
    })
  );
}

/** The row of other products, with the thin scroll bar phones get. */
export function ProductRow({ products, label, image }: { products: any[]; label: string; image?: (p: any) => string | undefined }) {
  const row = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const draw = useCallback(() => {
    const el = row.current;
    const track = bar.current;
    const thumb = track?.firstElementChild as HTMLElement | null;
    if (!el || !track || !thumb || !el.scrollWidth) return;
    const pad = parseFloat(getComputedStyle(el).paddingRight) || 0;
    const size = Math.min(1, (el.clientWidth - pad) / (el.scrollWidth - pad));
    const max = el.scrollWidth - el.clientWidth;
    track.hidden = max < 2;
    thumb.style.width = `${size * 100}%`;
    thumb.style.left = `${max > 0 ? (el.scrollLeft / max) * (1 - size) * 100 : 0}%`;
  }, []);
  useEffect(() => {
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [draw, products]);
  return (
    <>
      <div className="row" ref={row} onScroll={draw} tabIndex={0} aria-label={label}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} image={image?.(p)} />
        ))}
      </div>
      <div className="scrollbar" ref={bar} aria-hidden="true">
        <i />
      </div>
    </>
  );
}

export default function ProductView({ product, store, storeCustomContent, storeTabs }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const w = useKitSection("product_page");
  const cards = useKitSection("product_cards");
  const benefits = useKitSection("dewe_benefits");
  const routine = useKitSection("dewe_product_routine");
  const brand = useBrandText();
  const isPreview = ctx.isPreview;
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";
  const wishlist = useWishlist(store?.id ?? null);
  const add = useAddToBag();

  const config = useMemo(() => resolveProductPageConfig(ctx.themeDef, ctx.settings, product), [ctx.themeDef, ctx.settings, product]);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const groups = optionGroups(product);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = hasVariants(product) && groups.every((g) => picked[g.id]) ? variantsWith(product, picked)[0] ?? null : null;
  const isUnavailable = hasVariants(product) && !variant;
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const soldOut = !isUnavailable && isSoldOut(product, variant);
  const needsActions = (product.product_modifiers?.length ?? 0) > 0 || (hasVariants(product) && groups.length === 0);

  const gallery: string[] = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const [index, setIndex] = useState(0);
  const photo = gallery[Math.min(index, gallery.length - 1)];
  useEffect(() => setIndex(0), [variant?.id]);
  const [quantity, setQuantity] = useState(1);
  const [open, setOpen] = useState<Record<string, boolean>>({});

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

  // The sample drop-down words are for previews only; a live shop shows a drop-down once it has its own words.
  const ingredientsSample = useKitDefault("product_page", "ingredientsText");
  const howSample = useKitDefault("product_page", "howText");
  const shippingSample = useKitDefault("product_page", "shippingText");
  const fallback = (value: unknown, sample: unknown) => {
    const text = str(value).trim();
    if (!text || (!isPreview && text === sample)) return "";
    return `<p>${escapeHtml(text)}</p>`;
  };
  const ownDetails = `${content.detailsIntro ? `<p>${escapeHtml(content.detailsIntro)}</p>` : ""}${
    content.detailsBullets.length ? `<ul>${content.detailsBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""
  }`;
  const ORDER = ["materials", "details", "shipping_returns"];
  const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length);
  const tabs = resolveProductTabs(
    storeTabs && storeTabs.length ? storeTabs : defaultStoreTabs(),
    Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
    {
      fallbacks: {
        materials: content.materials || fallback(w.ingredientsText, ingredientsSample),
        details: ownDetails || fallback(w.howText, howSample),
        size_fit: content.sizeFit,
        shipping_returns: content.shippingReturns || fallback(w.shippingText, shippingSample),
      },
      themeTitles: {
        materials: str(w.ingredientsTitle) || undefined,
        details: str(w.howTitle) || undefined,
        shipping_returns: str(w.shippingTitle) || undefined,
      },
    }
  )
    .filter((t) => t.key !== "size_fit" && t.html)
    .sort((a, b) => rank(a.key) - rank(b.key));

  const others = useMemo(() => {
    const rest = (ctx.products ?? []).filter((p: any) => p && p.id !== product.id && p.active !== false);
    const manual = content.relatedMode === "manual" && Array.isArray(content.relatedIds)
      ? content.relatedIds.map((id: string) => rest.find((p: any) => p.id === id)).filter(Boolean)
      : [];
    if (manual.length) return manual.slice(0, 3);
    const same = (p: any) => Number(Boolean(product.category_id) && p.category_id === product.category_id);
    return [...rest].sort((a: any, b: any) => same(b) - same(a)).slice(0, 3);
  }, [ctx.products, product, content.relatedMode, content.relatedIds]);

  const onlyFor: string[] = Array.isArray(benefits.productIds) ? benefits.productIds : [];
  const showBenefits = benefits.enabled !== false && (onlyFor.length === 0 || onlyFor.includes(product.id));
  const plain = gallery.length <= 1 && !showBenefits;

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const home = str(w.homeLabel) || extras?.homeLabel || "Home";
  const saved = wishlist.has(product.id);
  const showHeart = ctx.wishlistEnabled !== false;
  const saveText = str(saved ? w.savedLabel : w.saveLabel);
  const addLabel = soldOut ? str(w.soldOutLabel) : isUnavailable ? str(w.unavailableLabel) : config.addToCartLabel || str(w.addToCartLabel);

  return (
    <>
      <div className="wrap">
        <nav className="crumbs" aria-label={str(w.breadcrumbLabel)}>
          <Link href={getStoreLink("/")}>{home}</Link> / <Link href={getStoreLink("/collections/all")}>{str(w.shopLabel) || extras?.shopLabel}</Link> / <span>{product.name}</span>
        </nav>
        <div className={`pdp${plain ? " plain" : ""}${String(product.name).length <= 24 ? " short" : ""}`} data-editor-section={isPreview ? "product_page" : undefined}>
          <div className="gallery">
            <div className="photo">{photo ? <img src={photo} alt={product.name} /> : null}</div>
            {gallery.length > 1 ? (
              <div className="thumbs">
                {gallery.map((src, i) => (
                  <button key={`${src}-${i}`} type="button" aria-label={`${str(w.photoLabel)} ${i + 1} / ${gallery.length}`} aria-pressed={index === i} onClick={() => setIndex(i)}>
                    <img src={src} alt="" />
                  </button>
                ))}
                <span>{Math.min(index, gallery.length - 1) + 1} / {gallery.length}</span>
              </div>
            ) : null}
          </div>
          <div className="info">
            <h1>{String(product.name).toUpperCase()}</h1>
            <p className="price">
              {dewePrice(price, currency)}
              {compareAt && compareAt > price ? <s>{dewePrice(compareAt, currency)}</s> : null}
            </p>
            {description ? (
              looksLikeHtml(description) ? (
                <div className="desc" dangerouslySetInnerHTML={{ __html: sanitizeProductHtml(description) }} />
              ) : (
                <p className="desc">
                  {description}
                </p>
              )
            ) : null}
            {groups.map((group) => (
              <div className="size" key={group.id}>
                <h2>{group.name.toUpperCase()}</h2>
                <div className="chips" role="radiogroup" aria-label={group.name}>
                  {group.values.map((value) => (
                    <button key={value.id} type="button" role="radio" className="chip" aria-checked={picked[group.id] === value.id} onClick={() => setPicked((now) => ({ ...now, [group.id]: value.id }))}>
                      {value.value}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {needsActions ? (
              <div className="own-buy">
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
                  showQuantity
                  showBuyNow={false}
                  buyNowPrimary={false}
                  showLowStockNote={false}
                  lowStockThreshold={config.lowStockThreshold}
                  lowStockTemplate={config.lowStockTemplate}
                  cartImage={variant?.image_url || product.bag_image}
                />
              </div>
            ) : (
              <>
                {config.showQuantity !== false ? (
                  <>
                    <h2>{str(w.quantityLabel)}</h2>
                    <div className="step">
                      <button type="button" aria-label={str(w.decreaseLabel)} disabled={quantity <= 1} onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
                        <img src="/themes/dewe-skin/icons/minus.svg" alt="" />
                      </button>
                      <output>{quantity}</output>
                      <button type="button" aria-label={str(w.increaseLabel)} disabled={quantity >= 99} onClick={() => setQuantity((q) => Math.min(99, q + 1))}>
                        <img src="/themes/dewe-skin/icons/plus.svg" alt="" />
                      </button>
                    </div>
                  </>
                ) : null}
                <button type="button" className="btn fill add" disabled={soldOut || isUnavailable} onClick={() => add(bagLine(product, variant, quantity))}>
                  <span {...editable(isPreview, "addToCartLabel")}>{addLabel}</span>
                </button>
              </>
            )}
            {showHeart ? (
              <button type="button" className="btn save" aria-pressed={saved} onClick={() => wishlist.toggle(product.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={HEART} />
                </svg>
                <span>{saveText}</span>
              </button>
            ) : null}
            {tabs.length > 0 ? (
              <div className="accs">
                {tabs.map((tab) => (
                  <div className="acc" key={tab.key}>
                    <button type="button" aria-expanded={Boolean(open[tab.key])} onClick={() => setOpen((now) => ({ ...now, [tab.key]: !now[tab.key] }))}>
                      {tab.title}
                      <svg className="pm" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6 12h12" />
                        <path className="v" d="M12 6v12" />
                      </svg>
                    </button>
                    <div className="acc__b" hidden={!open[tab.key]} dangerouslySetInnerHTML={{ __html: tab.html }} />
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {showBenefits ? (
        <section className="benefits" data-editor-section={isPreview ? "dewe_benefits" : undefined}>
          <div className="wrap">
            {[
              { n: 1, icon: benefits.icon1, title: benefits.title1, text: benefits.text1 },
              { n: 2, icon: benefits.icon2, title: benefits.title2, text: benefits.text2 },
              { n: 3, icon: benefits.icon3, title: benefits.title3, text: benefits.text3 },
            ].map(({ n, icon, title, text }) =>
              str(title) || str(text) ? (
                <div key={n}>
                  {str(icon) ? <img src={str(icon)} alt="" /> : null}
                  <h2 {...editable(isPreview, `title${n}`)}>{str(title)}</h2>
                  <p {...editable(isPreview, `text${n}`)}>{str(text)}</p>
                </div>
              ) : null
            )}
          </div>
        </section>
      ) : null}

      {config.showRelatedProducts && others.length > 0 ? (
        <section className="recs">
          <div className="wrap">
            <h2>
              {str(w.relatedHeading)} <span className="wide">{str(w.relatedWide)} </span>
              {str(w.relatedEnd)}
            </h2>
            <ProductRow products={others} label={str(cards.listLabel)} image={(p) => p.range_image} />
          </div>
        </section>
      ) : null}

      {ctx.reviewsEnabled ? (
        <section className="reviews" id="reviews">
          <div className="wrap">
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

      {routine.enabled !== false ? (
        <section className="routine" data-editor-section={isPreview ? "dewe_product_routine" : undefined}>
          <div className="wrap">
            <h2 {...editable(isPreview, "title")}>{brand(routine.title)}</h2>
            <Tips s={routine} />
          </div>
        </section>
      ) : null}
    </>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
