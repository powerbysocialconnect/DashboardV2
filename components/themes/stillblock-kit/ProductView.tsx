"use client";

/** The product page: photos, colour and size, add to cart, saved list, three fold-outs and related pieces. */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, X } from "lucide-react";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { specRowsFor } from "@/components/themes/shop-kit/sections";
import { WheeledCartIcon } from "@/components/themes/streetwear-kit/CartIcon";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { defaultStoreTabs, resolveProductTabs, themeTabTitles } from "@/lib/products/resolveTabs";
import { looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import type { Review, ReviewSummary } from "@/lib/reviews/types";
import {
  buildProductGallery,
  getActiveVariants,
  getCardPrice,
  isSoldOut,
  pickDefaultVariant,
  resolveCompareAtPrice,
  resolveImage,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import ProductCard, { useCurrency } from "./ProductCard";
import { optionGroups, variantsWith, type OptionGroup } from "./options";

const fill = (template: string, key: string, value: string) => template.replace(`{${key}}`, value);
const isSize = (name: string) => /size/i.test(name);
const isColour = (name: string) => /^colou?r$/i.test(name.trim());

/** Colour comes picked. A size starts on M, unless a size has run out: then the shopper chooses. */
function firstChoice(product: any, groups: OptionGroup[]): Record<string, string> {
  const own: string[] = (pickDefaultVariant(product)?.product_variant_options ?? []).map((o: any) => String(o.option_value_id));
  const picked: Record<string, string> = {};
  for (const group of groups.filter((g) => !isSize(g.name))) {
    picked[group.id] = (group.values.find((v) => own.includes(v.id)) ?? group.values[0]).id;
  }
  for (const group of groups.filter((g) => isSize(g.name))) {
    const inStock = (id: string) => variantsWith(product, { ...picked, [group.id]: id }).some((v: any) => !isSoldOut(product, v));
    if (group.values.length === 1) picked[group.id] = group.values[0].id;
    else if (group.values.every((v) => inStock(v.id))) {
      const middle = group.values.find((v) => v.value.trim().toUpperCase() === "M");
      if (middle) picked[group.id] = middle.id;
    }
  }
  return picked;
}

function Gallery({ name, images }: { name: string; images: string[] }) {
  const words = useProductPageExtras()?.words;
  const [active, setActive] = useState(0);
  const alt = (i: number) =>
    words?.imageAlt ? fill(fill(words.imageAlt, "product", name), "number", String(i + 1)) : `${name} ${i + 1}`;
  const shown = images[active] ?? images[0];
  const two = (n: number) => String(n).padStart(2, "0");

  if (!shown) return <div className="sb-gallery" />;

  return (
    <div className="sb-gallery">
      <ul className="sb-gallery-grid" data-count={Math.min(images.length, 4)}>
        {images.map((src, i) => (
          <li key={src}>
            <img src={src} alt={alt(i)} />
          </li>
        ))}
      </ul>
      <div className="sb-gallery-phone">
        <img className="sb-gallery-main" src={shown} alt={alt(active)} />
        {images.length > 1 ? (
          <div className="sb-gallery-row">
            <ul>
              {images.map((src, i) => (
                <li key={src}>
                  <button type="button" aria-pressed={i === active} aria-label={alt(i)} onClick={() => setActive(i)}>
                    <img src={src} alt="" />
                  </button>
                </li>
              ))}
            </ul>
            <span aria-hidden="true">
              {two(active + 1)} / {two(images.length)}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The browser keeps focus inside the window and closes it on Escape. */
function SizeGuide({
  title,
  close,
  columns,
  rows,
  note,
  onClose,
}: {
  title: string;
  close: string;
  columns: string[];
  rows: string[][];
  note: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="sb-guide" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="sb-guide-body">
        <div className="sb-filters-head">
          <h2 id={titleId} className="pc-heading">
            {title}
          </h2>
          <button type="button" className="sb-icon" aria-label={close} onClick={() => ref.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div className="sb-guide-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((column, i) => (
                  <th key={i} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {note ? <p>{note}</p> : null}
      </div>
    </dialog>
  );
}

function Fold({ title, field, children }: { title: string; field?: string; children: React.ReactNode }) {
  const { isPreview } = useStorefront();
  return (
    <details>
      <summary>
        <span {...(field ? editable(isPreview, field) : {})}>{title}</span>
        <Plus className="sb-fold-plus" aria-hidden="true" />
        <Minus className="sb-fold-minus" aria-hidden="true" />
      </summary>
      <div className="sb-fold-body">{children}</div>
    </details>
  );
}

/** Customer reviews, only where the store has them switched on. */
function Reviews({ product, store, title }: { product: any; store: any; title: string }) {
  const { reviewsEnabled, isPreview } = useStorefront();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);

  useEffect(() => {
    let active = true;
    if (!reviewsEnabled || !store?.id || !product?.id) return;
    getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((result) => {
      if (!active) return;
      setReviews(result.reviews);
      setSummary(result.summary);
    });
    return () => {
      active = false;
    };
  }, [reviewsEnabled, store?.id, product?.id]);

  if (!reviewsEnabled) return null;

  return (
    <Fold title={title} field="reviewsHeading">
      <ProductReviewsPanel
        enabled={reviewsEnabled}
        summary={summary}
        reviews={reviews}
        storeId={store?.id}
        productId={product?.id}
        storeName={store?.name}
        productName={product?.name}
        isPreview={Boolean(isPreview)}
        onReviewSubmitted={(review, status) => {
          if (status !== "published") return;
          setReviews((previous) => {
            const next = [review, ...previous];
            setSummary({ average: Math.round((next.reduce((sum, r) => sum + r.rating, 0) / next.length) * 10) / 10, count: next.length });
            return next;
          });
        }}
      />
    </Fold>
  );
}

export default function ProductView({ product, store, storeCustomContent, storeTabs }: PageViewData["product"]) {
  const { products, themeDef, settings, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const buy = useKitSection("product_page");
  const sizeSection = useKitSection("size_guide");
  const specs = useKitSection("product_specs");
  const currency = useCurrency();

  const config = useMemo(() => resolveProductPageConfig(themeDef, settings, product), [themeDef, settings, product]);
  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Record<string, string>>(() => firstChoice(product, groups));
  const [guideOpen, setGuideOpen] = useState(false);

  const hasOptions = getActiveVariants(product).length > 0 && groups.length > 0;
  const missing = hasOptions ? groups.find((g) => !picked[g.id]) : undefined;
  const matching = hasOptions ? variantsWith(product, picked) : [];
  const variant = !hasOptions ? pickDefaultVariant(product) : !missing ? matching[0] ?? null : null;
  const shownVariant = variant ?? matching.find((v: any) => v.image_url) ?? matching[0] ?? null;

  const price = shownVariant ? resolvePrice(product, shownVariant) : getCardPrice(product).price;
  const wasPrice = shownVariant ? resolveCompareAtPrice(product, shownVariant) : getCardPrice(product).wasPrice;
  const images = buildProductGallery(product, shownVariant);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const descriptionHtml = useMemo(() => (looksLikeHtml(description) ? sanitizeProductHtml(description) : ""), [description]);
  const guide = content.sizeGuide ?? extras?.sizeGuide ?? null;

  // Sold out: nothing left at all. Out of stock: only the size picked has run out.
  const variants = getActiveVariants(product);
  const soldOut = variants.length > 0 ? variants.every((v: any) => isSoldOut(product, v)) : isSoldOut(product, null);
  const pickedSize = groups.find((g) => isSize(g.name))?.values.find((v) => Object.values(picked).includes(v.id))?.value;
  const outOfStock = !soldOut && !missing && Boolean(variant) && isSoldOut(product, variant);

  const folds = useMemo(() => {
    const tabs = resolveProductTabs(
      storeTabs?.length ? (storeTabs as any) : defaultStoreTabs(),
      Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
      {
        fallbacks: {
          details: [content.detailsIntro, ...content.detailsBullets].filter(Boolean).join("\n\n"),
          materials: content.materials,
          size_fit: content.sizeFit,
          shipping_returns: content.shippingReturns,
        },
        themeTitles: themeTabTitles(config.infoBlockLabels),
      }
    );
    const html = (tab: { key: string; html: string }) => <div key={tab.key} dangerouslySetInnerHTML={{ __html: tab.html }} />;
    const details = tabs.filter((t) => ["details", "materials", "size_fit"].includes(t.key));
    const delivery = tabs.filter((t) => t.key === "shipping_returns");
    const fit = sizeSection.enabled !== false ? str(sizeSection.fitNotes).trim() : "";
    const rows = specs.enabled !== false ? specRowsFor(list(specs.rows), product) : [];
    const lines = list(buy.deliveryLines).map((r) => str(r.text).trim()).filter(Boolean);

    return {
      details:
        details.length || fit || rows.length ? (
          <>
            {details.map(html)}
            {fit ? (
              <p>
                <strong>{str(sizeSection.fitHeading)}</strong> {fit}
              </p>
            ) : null}
            {rows.length ? (
              <dl aria-label={str(specs.heading)}>
                {rows.map((row, i) => (
                  <div key={i}>
                    <dt>{str(row.label)}</dt>
                    <dd>{str(row.value)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </>
        ) : null,
      delivery: delivery.length ? delivery.map(html) : lines.length ? lines.map((line, i) => <p key={i}>{line}</p>) : null,
      others: tabs
        .filter((t) => !["details", "materials", "size_fit", "shipping_returns"].includes(t.key))
        .map((t) => ({ key: t.key, title: t.title, body: html(t) })),
    };
  }, [storeTabs, product, content, config.infoBlockLabels, sizeSection, specs, buy]);

  const related = useMemo(() => {
    const others = products.filter((p: any) => p && p.id !== product.id && p.active !== false);
    const chosen = content.relatedMode === "manual" ? content.relatedIds.map((id: string) => others.find((p: any) => p.id === id)).filter(Boolean) : [];
    return (chosen.length ? chosen : others).slice(0, 2);
  }, [products, product.id, content]);

  // The cart reads the option names from the variant.
  const cartVariant =
    variant && hasOptions
      ? { ...variant, optionDisplayValues: Object.fromEntries(groups.map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""])) }
      : variant;
  const relatedLabel = str(buy.relatedLinkLabel);

  return (
    <div className="sb-product">
      <nav className="sb-crumbs" aria-label={str(buy.catalogLabel)}>
        <Link href={getStoreLink("/")}>{str(buy.homeLabel)}</Link>
        <span aria-hidden="true">/</span>
        <Link href={getStoreLink("/collections/all")}>{str(buy.catalogLabel)}</Link>
        <span aria-hidden="true">/</span>
        <span>{product.name}</span>
      </nav>
      <div className="sb-pdp">
        <Gallery key={images[0]} name={product.name} images={images} />
        <div className="sb-buybox" data-editor-section={isPreview ? "product_page" : undefined}>
          <h1 className="pc-heading">{product.name}</h1>
          <p className="sb-product-price">
            {formatPrice(price, currency)}
            {wasPrice && wasPrice > price ? <s>{formatPrice(wasPrice, currency)}</s> : null}
          </p>
          {descriptionHtml ? (
            <div className="sb-product-text" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
          ) : description ? (
            <p className="sb-product-text">{description}</p>
          ) : null}

          {hasOptions
            ? groups.map((group) => {
                const current = group.values.find((v) => v.id === picked[group.id])?.value;
                const colour = isColour(group.name);
                return (
                  <div key={group.id} className="sb-option">
                    <div className="sb-option-head">
                      <span className="pc-heading">{group.name}</span>
                      {colour && current ? <span aria-live="polite">{current}</span> : null}
                      {isSize(group.name) && guide ? (
                        <button type="button" className="sb-link sb-guide-link" aria-haspopup="dialog" onClick={() => setGuideOpen(true)} {...editable(isPreview, "sizeGuideLabel")}>
                          {extras?.sizeGuideLabel}
                        </button>
                      ) : null}
                    </div>
                    <div className="sb-values" role="group" aria-label={group.name}>
                      {group.values.map((value) => {
                        const next = { ...picked, [group.id]: value.id };
                        // Run out stays pickable, so the shopper is told why it cannot be bought.
                        const gone = !variantsWith(product, next).some((v: any) => !isSoldOut(product, v));
                        // A colour with a swatch in the product's content shows as a square of that colour.
                        const swatch = colour ? content.swatches[value.value] : undefined;
                        return (
                          <button
                            key={value.id}
                            data-swatch={swatch ? true : undefined}
                            style={swatch ? ({ "--sb-swatch": swatch } as React.CSSProperties) : undefined}
                            aria-label={swatch ? value.value : undefined}
                            type="button"
                            aria-pressed={picked[group.id] === value.id}
                            data-gone={gone || undefined}
                            onClick={() => setPicked(next)}
                          >
                            {swatch ? <i aria-hidden="true" /> : value.value}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            : null}

          {outOfStock && pickedSize ? (
            <p className="sb-stock" role="status">
              {fill(str(buy.outOfStockText), "size", pickedSize)}
            </p>
          ) : null}

          <div className="sb-buy">
            {(missing && !soldOut) || outOfStock ? (
              <button type="button" className="sb-button" disabled>
                <span>
                  {outOfStock ? str(buy.outOfStockLabel) : fill(str(buy.chooseOptionLabel), "option", missing!.name.toLowerCase())}
                </span>
              </button>
            ) : (
              <ProductActions
                product={product}
                selectedVariant={cartVariant}
                currentPrice={price}
                currentStock={resolveInventory(product, variant)}
                isSoldOut={soldOut}
                isUnavailable={hasOptions && !variant && !soldOut}
                currency={currency}
                addToCartLabel={str(buy.addToCartLabel)}
                showPriceInButton={false}
                showQuantity={false}
                showBuyNow={buy.showBuyNow === true}
                showLowStockNote={config.showLowStockNote}
                lowStockThreshold={config.lowStockThreshold}
                lowStockTemplate={config.lowStockTemplate}
                buttonIcon={soldOut ? null : <WheeledCartIcon variant="stillblock" />}
                cartImage={variant?.image_url || resolveImage(product, variant)}
              />
            )}
            <WishlistButton productId={product.id} variant="inline" className="sb-save" />
          </div>

          <div className="sb-folds">
            {folds.details ? <Fold title={str(buy.detailsHeading)} field="detailsHeading">{folds.details}</Fold> : null}
            {folds.delivery ? <Fold title={str(buy.deliveryHeading)} field="deliveryHeading">{folds.delivery}</Fold> : null}
            {folds.others.map((fold) => (
              <Fold key={fold.key} title={fold.title}>
                {fold.body}
              </Fold>
            ))}
            <Reviews product={product} store={store} title={str(buy.reviewsHeading)} />
          </div>
        </div>
      </div>

      {config.showRelatedProducts && related.length > 0 ? (
        <section className="sb-related" data-editor-section={isPreview ? "product_page" : undefined}>
          <div className="sb-related-head">
            <h2 className="pc-heading" {...editable(isPreview, "relatedHeading")}>
              {str(buy.relatedHeading)}
            </h2>
            {relatedLabel ? (
              <Link href={getStoreLink("/collections/all")} className="sb-link">
                {relatedLabel}
              </Link>
            ) : null}
          </div>
          <ul>
            {related.map((item: any) => (
              <li key={item.id}>
                <ProductCard product={item} soldOutLabel={str(buy.soldOutLabel)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {guideOpen && guide ? (
        <SizeGuide
          title={str(sizeSection.title, extras?.sizeGuideLabel)}
          close={extras?.closeLabel || "Close"}
          columns={guide.columns}
          rows={guide.rows}
          note={content.sizeGuide ? "" : str(sizeSection.fitNotes)}
          onClose={() => setGuideOpen(false)}
        />
      ) : null}
    </div>
  );
}
