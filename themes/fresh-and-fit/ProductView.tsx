"use client";

/** The product page: photo, options, add to cart, saved list, fold-outs and related products. */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront } from "@/components/themes/shared/ThemeFrame";
import { SectionColourScope } from "@/components/themes/shared/SectionColourScope";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { editable, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { specRowsFor } from "@/components/themes/shop-kit/sections";
import { MAIN_LOOK, buttonColourStyle } from "@/lib/themes/buttonColours";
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
import { ProductCard, useCurrency } from "./shared";
import { optionGroups, variantsWith, type OptionGroup } from "./options";

const fill = (template: string, key: string, value: string) => template.replace(`{${key}}`, value);
const isSize = (name: string) => /size/i.test(name);

/** A size waits for the shopper. Colour and other choices start on the usual one. */
function firstChoice(product: any, groups: OptionGroup[]): Record<string, string> {
  const own: string[] = (pickDefaultVariant(product)?.product_variant_options ?? []).map((o: any) => String(o.option_value_id));
  const picked: Record<string, string> = {};
  for (const group of groups) {
    if (group.values.length === 1) picked[group.id] = group.values[0].id;
    else if (!isSize(group.name)) picked[group.id] = (group.values.find((v) => own.includes(v.id)) ?? group.values[0]).id;
  }
  return picked;
}

function Gallery({ name, images, altTemplate }: { name: string; images: string[]; altTemplate: string }) {
  const [active, setActive] = useState(0);
  const alt = (i: number) =>
    altTemplate ? fill(fill(altTemplate, "product", name), "number", String(i + 1)) : images.length > 1 ? `${name} ${i + 1}` : name;
  const shown = images[active] ?? images[0];

  return (
    <div className="product-media">
      {shown ? <img src={shown} alt={alt(active)} /> : null}
      {images.length > 1 ? (
        <ul className="thumbs">
          {images.map((src, i) => (
            <li key={src}>
              <button type="button" aria-pressed={i === active} aria-label={alt(i)} onClick={() => setActive(i)}>
                <img src={src} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Fold({
  title,
  field,
  section,
  open,
  children,
}: {
  title: string;
  field?: string;
  section?: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  const { isPreview } = useStorefront();
  return (
    <details className="disclosure" open={open} data-editor-section={isPreview ? section : undefined}>
      <summary>
        <span {...(field ? editable(isPreview, field) : {})}>{title}</span>
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}

const Html = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;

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
  const { products = [], themeDef, settings, isPreview, wishlistEnabled } = useStorefront();
  const extras = useProductPageExtras();
  const buy = useKitSection("product_page");
  const sizeSection = useKitSection("size_guide");
  const specs = useKitSection("product_specs");
  const grid = useKitSection("catalog_grid");
  const header = useKitSection("header");
  const currency = useCurrency();
  const fieldId = useId();
  const form = useRef<HTMLDivElement>(null);

  const config = useMemo(() => resolveProductPageConfig(themeDef, settings, product), [themeDef, settings, product]);
  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Record<string, string>>(() => firstChoice(product, groups));
  const [asked, setAsked] = useState(false);

  const variants = getActiveVariants(product);
  const hasOptions = variants.length > 0 && groups.length > 0;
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

  // Sold out: nothing left at all. Out of stock: only the choice picked has run out.
  const soldOut = variants.length > 0 ? variants.every((v: any) => isSoldOut(product, v)) : isSoldOut(product, null);
  const outOfStock = !soldOut && !missing && Boolean(variant) && isSoldOut(product, variant);
  const sizeGroup = groups.find((g) => isSize(g.name));
  const lastChoice = (sizeGroup ?? groups[0])?.values.find((v) => Object.values(picked).includes(v.id))?.value;

  const tabs = useMemo(
    () =>
      resolveProductTabs(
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
      ),
    [storeTabs, product, content, config.infoBlockLabels]
  );
  const delivery = tabs.filter((t) => t.key === "shipping_returns");
  const lines = list(buy.deliveryLines).map((r) => str(r.text).trim()).filter(Boolean);
  const rows = specs.enabled !== false ? specRowsFor(list(specs.rows), product) : [];
  const sizeSectionOn = sizeSection.enabled !== false;
  // Two editor fields name this fold: the size guide's own title wins once the owner changes it.
  const ownSizeTitle = str(sizeSection.title) !== "Size guide" ? str(sizeSection.title) : "";
  const guide = content.sizeGuide ?? (sizeSectionOn ? extras?.sizeGuide : null) ?? null;
  const fitNotes = content.sizeGuide || !sizeSectionOn ? "" : str(sizeSection.fitNotes).trim();

  const related = useMemo(() => {
    const others = products.filter((p: any) => p && p.id !== product.id && p.active !== false);
    const chosen = content.relatedMode === "manual" ? content.relatedIds.map((id: string) => others.find((p: any) => p.id === id)).filter(Boolean) : [];
    return (chosen.length ? chosen : others).slice(0, 4);
  }, [products, product.id, content]);

  // The cart reads the option names from the variant.
  const cartVariant =
    variant && hasOptions
      ? { ...variant, optionDisplayValues: Object.fromEntries(groups.map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""])) }
      : variant;

  const message =
    missing && asked
      ? fill(str(buy.chooseOptionText), "option", missing.name.toLowerCase())
      : outOfStock && lastChoice
        ? fill(str(buy.outOfStockText), "size", lastChoice)
        : "";

  /** Add to cart and Buy now wait for every choice; the quantity buttons do not. */
  const guard = (event: React.MouseEvent) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!missing || soldOut || !button || button.hasAttribute("data-pc-wishlist-button")) return;
    if (/quantity/i.test(button.getAttribute("aria-label") ?? "")) return;
    event.preventDefault();
    event.stopPropagation();
    setAsked(true);
    form.current?.querySelector<HTMLInputElement>(`input[name="${fieldId}-${missing.id}"]`)?.focus();
  };

  const money = (value: number) => formatPrice(value, currency);
  const sale = Boolean(wasPrice && wasPrice > price);
  const relatedLabel = str(buy.relatedHeading);

  return (
    <SectionColourScope section={buy}>
      <div className="ff-product" data-editor-section={isPreview ? "product_page" : undefined}>
        <div className="product">
          <Gallery key={images[0]} name={product.name} images={images} altTemplate={str(buy.imageAlt)} />
          <div className="product-info">
            <h1>{product.name}</h1>
            <p className="price">
              {sale ? (
                <>
                  <s>
                    <span className="sr">{str(grid.wasLabel)} </span>
                    {money(wasPrice as number)}
                  </s>{" "}
                  <span className="sr">{str(grid.nowLabel)} </span>
                </>
              ) : null}
              <span>{money(price)}</span>
            </p>

            <div className="product-form" ref={form}>
              {hasOptions
                ? groups.map((group) => {
                    const current = group.values.find((v) => v.id === picked[group.id])?.value;
                    return (
                      <fieldset key={group.id}>
                        <legend>
                          {group.name}
                          {current ? ` · ${current}` : ""}
                        </legend>
                        <div className="sizes">
                          {group.values.map((value) => (
                            <label key={value.id}>
                              <input
                                type="radio"
                                name={`${fieldId}-${group.id}`}
                                value={value.id}
                                checked={picked[group.id] === value.id}
                                onChange={() => setPicked({ ...picked, [group.id]: value.id })}
                              />
                              <span>{value.value}</span>
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    );
                  })
                : null}

              <p className="feedback" role="status">
                {message}
              </p>

              <div
                className="buy"
                data-wishlist={wishlistEnabled || undefined}
                data-buy-now={buy.showBuyNow === true || undefined}
                style={buttonColourStyle(buy, "addToCartLabel", "main", MAIN_LOOK)}
                onClickCapture={guard}
              >
                <ProductActions
                  product={product}
                  selectedVariant={cartVariant}
                  currentPrice={price}
                  currentStock={missing ? Math.max(0, ...variants.map((v: any) => resolveInventory(product, v))) : resolveInventory(product, variant)}
                  isSoldOut={soldOut || outOfStock}
                  isUnavailable={hasOptions && !missing && !variant && !soldOut}
                  currency={currency}
                  addToCartLabel={str(buy.addToCartLabel)}
                  showPriceInButton={false}
                  showQuantity
                  showBuyNow={buy.showBuyNow === true}
                  showLowStockNote={!missing && config.showLowStockNote}
                  lowStockThreshold={config.lowStockThreshold}
                  lowStockTemplate={config.lowStockTemplate}
                  buttonIcon={null}
                  cartImage={variant?.image_url || resolveImage(product, variant)}
                />
                <WishlistButton productId={product.id} variant="overlay" className="wishlist" />
              </div>
            </div>

            <div className="product-details">
              {description ? (
                <Fold title={str(buy.descriptionHeading)} field="descriptionHeading" open>
                  {descriptionHtml ? <Html html={descriptionHtml} /> : <p className="pre">{description}</p>}
                </Fold>
              ) : null}
              {tabs
                .filter((t) => t.key !== "shipping_returns")
                .map((t) => (
                  <Fold key={t.key} title={t.title}>
                    <Html html={t.html} />
                  </Fold>
                ))}
              {rows.length ? (
                <Fold title={str(specs.heading)} section="product_specs">
                  <dl>
                    {rows.map((row, i) => (
                      <div key={i}>
                        <dt>{str(row.label)}</dt>
                        <dd>{str(row.value)}</dd>
                      </div>
                    ))}
                  </dl>
                </Fold>
              ) : null}
              {/* The editor preview loads no options, so show the fold there for owners to check and click. */}
              {(sizeGroup || isPreview) && (guide || fitNotes) ? (
                <Fold title={ownSizeTitle || extras?.sizeGuideLabel || str(sizeSection.title)} section="size_guide">
                  {guide ? (
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            {guide.columns.map((column: string, i: number) => (
                              <th key={i} scope="col">
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {guide.rows.map((row: string[], i: number) => (
                            <tr key={i}>
                              {row.map((cell, j) => (
                                <td key={j}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                  {fitNotes && str(sizeSection.fitHeading) ? <h3 {...editable(Boolean(isPreview), "fitHeading")}>{str(sizeSection.fitHeading)}</h3> : null}
                  {fitNotes ? <p>{fitNotes}</p> : null}
                </Fold>
              ) : null}
              {delivery.length || lines.length ? (
                <Fold title={str(buy.deliveryHeading)} field="deliveryHeading">
                  {delivery.length
                    ? delivery.map((t) => <Html key={t.key} html={t.html} />)
                    : lines.map((line, i) => <p key={i}>{line}</p>)}
                </Fold>
              ) : null}
              <Reviews product={product} store={store} title={str(buy.reviewsHeading)} />
            </div>
          </div>
        </div>

        {buy.showRelated === true && related.length > 0 ? (
          <section className="sub">
            <h2 {...editable(isPreview, "relatedHeading")}>{relatedLabel}</h2>
            <ul className="catalog four">
              {related.map((item: any) => (
                <ProductCard key={item.id} product={item} words={grid} hearts={header.showHearts === true} />
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </SectionColourScope>
  );
}
