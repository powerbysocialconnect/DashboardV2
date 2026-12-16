"use client";

/** The product page: gallery, colours, sizes, accordions and Complete the look. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Star } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { csv, list, str, useKitSection, type KitSection } from "@/components/themes/shop-kit/shared";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { defaultStoreTabs, resolveProductTabs } from "@/lib/products/resolveTabs";
import { looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import {
  buildProductGallery,
  getCardPrice,
  hasVariants,
  isSoldOut,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import { isColourGroup, optionGroups, variantsWith, type OptionGroup } from "@/components/themes/repvale-kit/options";
import { dotColour } from "./dots";
import Crumbs from "./Crumbs";
import { bagLine, useAddAndShow } from "./QuickAdd";

type Picked = Record<string, string>;

/** The value ids of the variant a visitor sees first. */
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

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function Accordion({ id, title, open, onToggle, children }: { id: string; title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="lc-acc" id={`lc-acc-${id}`}>
      <h2>
        <button type="button" aria-expanded={open} aria-controls={`lc-acc-body-${id}`} onClick={onToggle}>
          {title}
          <ChevronDown aria-hidden="true" />
        </button>
      </h2>
      <div className="lc-acc-body" id={`lc-acc-body-${id}`} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="lc-stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} fill={n <= Math.floor(value) ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

export default function ProductView({ product, store, storeCustomContent, storeTabs }: PageViewData["product"]) {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const w = useKitSection("product_page");
  const cards = useKitSection("product_cards");
  const guideWords = useKitSection("size_guide");
  const isPreview = ctx.isPreview;
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || ctx.currency || "GBP";

  const config = useMemo(() => resolveProductPageConfig(ctx.themeDef, ctx.settings, product), [ctx.themeDef, ctx.settings, product]);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const groups = optionGroups(product);
  const [picked, setPicked] = useState<Picked>(() => startingPick(product));
  const variant = variantFor(product, picked);
  const isUnavailable = hasVariants(product) && !variant;
  const price = resolvePrice(product, variant);
  const compareAt = resolveCompareAtPrice(product, variant);
  const soldOut = !isUnavailable && isSoldOut(product, variant);

  const gallery: string[] = useMemo(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);
  const photoNames = csv(w.photoNames);
  const rail = useRef<HTMLDivElement>(null);
  const [photo, setPhoto] = useState(0);
  const showPhoto = (index: number) => {
    const el = rail.current;
    const target = el?.children[index] as HTMLElement | undefined;
    if (el && target) el.scrollTo({ left: target.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: "smooth" });
    setPhoto(index);
  };

  // Words under the name: the product's own short line, then the picked colour.
  const colourGroup = groups.find((g) => isColourGroup(g.name));
  const colour = colourGroup?.values.find((v) => v.id === picked[colourGroup.id])?.value ?? "";
  const tagline = content.collectionLabel ?? "";
  const subline = tagline && colour ? str(w.taglineTemplate, "{tagline} in {colour}").replace("{tagline}", tagline).replace("{colour}", colour) : tagline;

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const descriptionHtml = useMemo(() => (looksLikeHtml(description) ? sanitizeProductHtml(description) : ""), [description]);
  const long = description.length > 100;
  const [more, setMore] = useState(false);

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
  // The design preview shows a rating marked as sample; a live shop shows only its own reviews.
  const sampleRating = !real && isPreview ? Number(str(w.sampleRating)) || 0 : 0;

  // Accordions: the shop's product tabs, the size table, then delivery.
  const legacyDetails = `${content.detailsIntro ? `<p>${escapeHtml(content.detailsIntro)}</p>` : ""}${
    content.detailsBullets.length ? `<ul>${content.detailsBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""
  }`;
  const tabs = resolveProductTabs(
    storeTabs && storeTabs.length ? storeTabs : defaultStoreTabs(),
    Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
    {
      fallbacks: {
        details: legacyDetails,
        materials: content.materials,
        size_fit: content.sizeFit,
        shipping_returns: content.shippingReturns,
      },
      themeTitles: { details: str(w.detailsHeading) || undefined, shipping_returns: str(w.deliveryHeading) || undefined },
    }
  );
  const sizeGuide = content.sizeGuide ?? extras?.sizeGuide ?? null;
  const themeGuide = !content.sizeGuide && Boolean(extras?.sizeGuide);
  const deliveryLines = list(w.deliveryLines)
    .map((row: KitSection) => str(row.text).trim())
    .filter(Boolean);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setOpen((now) => ({ ...now, [id]: !now[id] }));
  const openGuide = () => {
    setOpen((now) => ({ ...now, guide: true }));
    requestAnimationFrame(() => document.getElementById("lc-acc-guide")?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };

  const namedGroups = list(w.colourGroups)
    .map((row: KitSection) => ({ label: str(row.label), names: csv(row.colours).map((n) => n.toLowerCase()) }))
    .filter((row) => row.label && row.names.length);

  const values = (group: OptionGroup, shownValues: OptionGroup["values"], dots: boolean) =>
    shownValues.map((value) => {
      const available = variantsWith(product, { ...picked, [group.id]: value.id }).some((v: any) => (v.stock ?? 0) > 0);
      const dot = dots ? dotColour(value.value, cards.swatches, content.swatches) : "";
      return (
        <button
          key={value.id}
          type="button"
          className={dot ? "lc-dot" : "lc-size"}
          style={dot ? ({ "--lc-dot": dot } as React.CSSProperties) : undefined}
          aria-pressed={picked[group.id] === value.id}
          aria-label={available ? value.value : `${value.value}, ${str(w.soldOutLabel, "Sold out")}`}
          data-out={!available || undefined}
          onClick={() => setPicked((now) => ({ ...now, [group.id]: value.id }))}
        >
          {dot ? null : value.value}
        </button>
      );
    });

  const optionBlock = (group: OptionGroup) => {
    if (isColourGroup(group.name)) {
      const used = new Set<string>();
      const rows = namedGroups
        .map((row) => {
          const own = group.values.filter((v) => !used.has(v.id) && row.names.includes(v.value.trim().toLowerCase()));
          own.forEach((v) => used.add(v.id));
          return { label: row.label, own };
        })
        .filter((row) => row.own.length);
      const rest = group.values.filter((v) => !used.has(v.id));
      if (rest.length) rows.push({ label: str(w.colourName, group.name), own: rest });
      return rows.map((row) => {
        const chosen = row.own.find((v) => v.id === picked[group.id])?.value;
        return (
          <div className="lc-option" key={`${group.id}-${row.label}`} role="group" aria-label={row.label}>
            <p className="lc-option-name">
              <b>{row.label}</b>
              {chosen ? <span>{chosen}</span> : null}
            </p>
            <div className="lc-dots">{values(group, row.own, true)}</div>
          </div>
        );
      });
    }
    const isSize = /size/i.test(group.name);
    const name = isSize ? str(w.sizeName, group.name) : group.name;
    return (
      <div className="lc-option" key={group.id} role="group" aria-label={name}>
        <p className="lc-option-name">
          <b>{name}</b>
          {isSize && sizeGuide ? (
            <button type="button" className="lc-under" onClick={openGuide}>
              {extras?.sizeGuideLabel || "Size guide"}
            </button>
          ) : null}
        </p>
        <div className="lc-sizes">{values(group, group.values, false)}</div>
      </div>
    );
  };

  const look = useMemo(() => {
    const others = (ctx.products ?? []).filter((p: any) => p && p.id !== product.id && p.active !== false);
    const byId = (ids: unknown) =>
      (Array.isArray(ids) ? ids : []).map((id) => others.find((p: any) => p.id === id)).filter(Boolean) as any[];
    const chosen = byId(w.lookProducts);
    const manual = content.relatedMode === "manual" ? byId(content.relatedIds) : [];
    const category = (p: any) => String(p.categories?.id ?? p.category_id ?? "");
    const auto = [...others].sort((a: any, b: any) => Number(category(a) === category(product)) - Number(category(b) === category(product)));
    return (chosen.length ? chosen : manual.length ? manual : auto).slice(0, 2);
  }, [ctx.products, product, w.lookProducts, content.relatedMode, content.relatedIds]);

  const home = str(w.homeLabel) || extras?.homeLabel || "Home";
  const shop = str(w.shopLabel) || extras?.shopLabel || "Shop";
  const imageAlt = (n: number) =>
    str(w.imageAlt) ? str(w.imageAlt).replace("{product}", product.name).replace("{number}", String(n)) : `${product.name}, photo ${n}`;

  return (
    <div className="lc-pdp lc-wrap">
      <Crumbs trail={[{ label: home, href: getStoreLink("/") }, { label: shop, href: getStoreLink("/collections/all") }, { label: product.name }]} />
      <div className="lc-pdp-grid">
        <div className="lc-gallery-col">
          <div
            className="lc-gallery"
            ref={rail}
            data-single={gallery.length < 2 || undefined}
            onScroll={(e) => {
              const el = e.currentTarget;
              const step = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0;
              if (step && el.scrollWidth > el.clientWidth) setPhoto(Math.min(gallery.length - 1, Math.round(el.scrollLeft / step)));
            }}
          >
            {gallery.map((src, i) => (
              <img key={`${src}-${i}`} src={src} alt={imageAlt(i + 1)} loading={i < 2 ? "eager" : "lazy"} />
            ))}
          </div>
          {gallery.length > 1 ? (
            <div className="lc-photo-chips" role="group">
              {gallery.map((src, i) => (
                <button key={`${src}-${i}`} type="button" aria-pressed={photo === i} aria-label={imageAlt(i + 1)} onClick={() => showPhoto(i)}>
                  <span>{photoNames[i] || i + 1}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="lc-buy">
          <h1>{product.name}</h1>
          {subline ? <p className="lc-subline">{subline}</p> : null}
          <div className="lc-price-row">
            <p className="lc-price">
              {compareAt && compareAt > price ? <s>{formatPrice(compareAt, currency)}</s> : null}
              {formatPrice(price, currency)}
            </p>
            {real ? (
              <p className="lc-rating">
                <Stars value={real.average} />
                <span className="sr-only">{str(w.ratedLabel).replace("{average}", String(real.average))}</span>
                <a className="lc-under" href="#lc-reviews">
                  {Number(real.average).toFixed(1)} · {str(real.count === 1 ? w.reviewCountOne : w.reviewCountMany, "{count}").replace("{count}", String(real.count))}
                </a>
              </p>
            ) : sampleRating ? (
              <p className="lc-rating">
                <Stars value={sampleRating} />
                <span>
                  {str(w.sampleRating)} · {str(w.sampleCountLabel)}
                </span>
              </p>
            ) : null}
          </div>

          {groups.map(optionBlock)}
          {str(w.modelNote) ? <p className="lc-model">{str(w.modelNote)}</p> : null}

          <div className="lc-buy-row">
            <div className="lc-add">
              <ProductActions
                product={product}
                selectedVariant={variant ? { ...variant, optionDisplayValues: bagLine(product, variant).variant_selections } : null}
                currentPrice={price}
                currentStock={resolveInventory(product, variant)}
                isSoldOut={soldOut}
                isUnavailable={isUnavailable}
                currency={currency}
                addToCartLabel={config.addToCartLabel}
                showPriceInButton={config.showPriceInButton}
                showQuantity={config.showQuantity}
                showBuyNow={config.showBuyNow}
                buyNowPrimary={config.buyNowPrimary}
                showLowStockNote={config.showLowStockNote}
                lowStockThreshold={config.lowStockThreshold}
                lowStockTemplate={config.lowStockTemplate}
                cartImage={variant?.image_url || product.bag_image}
              />
            </div>
            <WishlistButton productId={product.id} className="lc-heart" />
          </div>

          {description ? (
            <div className="lc-description">
              {descriptionHtml ? (
                <div data-clamp={(long && !more) || undefined} dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
              ) : (
                <p data-clamp={(long && !more) || undefined}>{description}</p>
              )}
              {long ? (
                <button type="button" className="lc-under" aria-expanded={more} onClick={() => setMore((now) => !now)}>
                  {more ? str(w.readLessLabel, "Read less") : str(w.readMoreLabel, "Read more")}
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="lc-accs">
            {tabs.map((tab) => (
              <Accordion key={tab.key} id={tab.key} title={tab.title} open={Boolean(open[tab.key])} onToggle={() => toggle(tab.key)}>
                <div dangerouslySetInnerHTML={{ __html: tab.html }} />
              </Accordion>
            ))}
            {sizeGuide ? (
              <Accordion id="guide" title={extras?.sizeGuideTitle || extras?.sizeGuideLabel || "Size guide"} open={Boolean(open.guide)} onToggle={() => toggle("guide")}>
                {themeGuide && str(guideWords.intro) ? <p>{str(guideWords.intro)}</p> : null}
                <div className="lc-table">
                  <table>
                    <thead>
                      <tr>
                        {sizeGuide.columns.map((c, i) => (
                          <th key={i} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sizeGuide.rows.map((row, i) => (
                        <tr key={i}>
                          {row.map((cell, j) =>
                            j === 0 ? (
                              <th key={j} scope="row">
                                {cell}
                              </th>
                            ) : (
                              <td key={j}>{cell}</td>
                            )
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {themeGuide && str(guideWords.fitNotes) ? (
                  <p>
                    <strong>{str(guideWords.fitHeading)}</strong> {str(guideWords.fitNotes)}
                  </p>
                ) : null}
              </Accordion>
            ) : null}
            {!tabs.some((t) => t.key === "shipping_returns") && deliveryLines.length ? (
              <Accordion id="delivery" title={str(w.deliveryHeading, "Delivery")} open={Boolean(open.delivery)} onToggle={() => toggle("delivery")}>
                {deliveryLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </Accordion>
            ) : null}
          </div>

          {config.showRelatedProducts && look.length ? (
            <CompleteTheLook key={look.map((p) => p.id).join()} products={look} currency={currency} heading={str(w.relatedHeading, "Complete the look")} />
          ) : null}
          {sampleRating && str(w.sampleNote) ? <p className="lc-sample-note">{str(w.sampleNote)}</p> : null}
        </div>
      </div>

      {ctx.reviewsEnabled ? (
        <div className="lc-reviews" id="lc-reviews">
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
                  const avg =
                    Math.round((next.reduce((acc: number, r: any) => acc + r.rating, 0) / next.length) * 10) / 10;
                  return { summary: { average: avg, count: next.length }, reviews: next };
                });
              }
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Two pieces to wear with it, each with its own options, and one button for both. */
function CompleteTheLook({ products, currency, heading }: { products: any[]; currency: string; heading: string }) {
  const getStoreLink = useStoreLink();
  const w = useKitSection("product_page");
  const cards = useKitSection("product_cards");
  const add = useAddAndShow();
  const [picks, setPicks] = useState<Record<string, Picked>>(() => Object.fromEntries(products.map((p) => [p.id, startingPick(p)])));

  const rows = products.map((p) => {
    const picked = picks[p.id] ?? startingPick(p);
    const variant = variantFor(p, picked);
    // Custom options, or variants without named options, are chosen on the product's own page.
    const needsPage = (p.product_modifiers?.length ?? 0) > 0 || (hasVariants(p) && optionGroups(p).length === 0);
    const addable = !needsPage && (!hasVariants(p) || Boolean(variant)) && !isSoldOut(p, variant);
    return { product: p, picked, variant, needsPage, addable, price: variant ? resolvePrice(p, variant) : getCardPrice(p).price };
  });
  const ready = rows.filter((r) => r.addable);
  const total = ready.reduce((sum, r) => sum + r.price, 0);

  return (
    <section className="lc-look">
      <h2>{heading}</h2>
      {rows.map((r) => (
        <article key={r.product.id} className="lc-look-item">
          <Link href={getStoreLink(productPath(r.product))} tabIndex={-1} aria-hidden="true">
            <img src={buildProductGallery(r.product, r.variant)[0] || r.product.card_image} alt="" loading="lazy" />
          </Link>
          <div>
            <div className="lc-look-head">
              <h3>
                <Link href={getStoreLink(productPath(r.product))}>{r.product.name}</Link>
              </h3>
              <p>{formatPrice(r.price, currency)}</p>
            </div>
            {r.needsPage ? (
              <Link className="lc-under" href={getStoreLink(productPath(r.product))}>
                {str(cards.viewLabel, "View product")}
              </Link>
            ) : (
              <>
                <div className="lc-look-selects">
                  {optionGroups(r.product).map((group) => (
                    <select
                      key={group.id}
                      aria-label={`${group.name}: ${r.product.name}`}
                      value={r.picked[group.id]}
                      onChange={(e) => setPicks((now) => ({ ...now, [r.product.id]: { ...r.picked, [group.id]: e.target.value } }))}
                    >
                      {group.values.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.value}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
                <button type="button" className="lc-outline" disabled={!r.addable} onClick={() => add(bagLine(r.product, r.variant))}>
                  {r.addable ? `+ ${str(cards.quickAddLabel, "Quick add")}` : str(w.soldOutLabel, "Sold out")}
                </button>
              </>
            )}
          </div>
        </article>
      ))}
      {ready.length > 1 ? (
        <button type="button" className="lc-outline lc-block" onClick={() => add(...ready.map((r) => bagLine(r.product, r.variant)))}>
          {str(w.addAllLabel, "Add all · {total}").replace("{total}", formatPrice(total, currency))}
        </button>
      ) : null}
    </section>
  );
}
