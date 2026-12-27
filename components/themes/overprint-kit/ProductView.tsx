"use client";

/** The product page: photo stage with thumbnails, colour and size, notes, reviews, more pieces and the lookbook. */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import { useDialogKeys } from "@/components/themes/shared/useDialogKeys";
import { editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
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
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import Icon from "./icons";
import OverprintProductCard from "./ProductCard";
import { PromoTab } from "./PromoPopup";
import WishButton from "./WishButton";
import { LogoStrip } from "./sections";
import { useRowScroll } from "./useRowScroll";
import { bagImage, isColourGroup, optionGroups, variantsWith, type OptionGroup } from "./options";
import { swatchColour } from "./swatches";

type Props = PageViewData["product"];

const fill = (template: string, key: string, value: string | number) => template.replace(`{${key}}`, String(value));
const isSizeGroup = (group: OptionGroup) => /size/i.test(group.name);

/** Pale chips need a dark tick and an outline to be seen. */
function isLight(hex: string): boolean {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex;
  const n = parseInt(full.slice(1, 7), 16);
  if (Number.isNaN(n)) return false;
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
}

/** Colour comes picked; a size is the shopper's own choice. */
function firstChoice(product: any, groups: OptionGroup[]): Record<string, string> {
  const variant = pickDefaultVariant(product);
  const own: string[] = (variant?.product_variant_options ?? []).map((o: any) => String(o.option_value_id));
  return Object.fromEntries(
    groups.flatMap((g) => {
      if (g.values.length === 1) return [[g.id, g.values[0].id]];
      if (isSizeGroup(g)) return [];
      return [[g.id, (g.values.find((v) => own.includes(v.id)) ?? g.values[0]).id]];
    })
  );
}

function Gallery({ name, images }: { name: string; images: string[] }) {
  const words = useProductPageExtras()?.words;
  const [active, setActive] = useState(0);
  const alt = (i: number) => (words?.imageAlt ? fill(fill(words.imageAlt, "product", name), "number", i + 1) : i === 0 ? name : `${name}, photo ${i + 1}`);
  const two = (n: number) => String(n).padStart(2, "0");
  const shown = images[active] ?? images[0];
  return (
    <div className="op-pdp-gallery">
      <div className="op-pdp-stage">{shown ? <img src={shown} alt={alt(active)} /> : null}</div>
      {images.length > 1 ? (
        <div className="op-pdp-thumbs">
          {images.map((src, i) => (
            <button key={src} type="button" className="op-pdp-thumb" aria-current={i === active} aria-label={alt(i)} onClick={() => setActive(i)}>
              <img src={src} alt="" />
            </button>
          ))}
          <span className="op-pdp-thumb-count" aria-hidden="true">
            {two(active + 1)} / {two(images.length)}
          </span>
        </div>
      ) : null}
    </div>
  );
}

type Guide = { columns: string[]; rows: string[][] };

function SizeGuide({ guide, product, picked, title, intro, note, closeLabel, isPreview, onClose }: { guide: Guide; product: string; picked: string; title: string; intro: string; note: string; closeLabel: string; isPreview?: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogKeys(true, ref, onClose);
  return (
    <div className="op-sg-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId} data-editor-section={isPreview ? "size_guide" : undefined}>
      <div className="op-sg-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="op-sg-dialog" ref={ref} tabIndex={-1}>
        <button type="button" className="op-sg-close" onClick={onClose} aria-label={closeLabel}>
          <Icon name="close" />
        </button>
        <div className="op-sg-eyebrow">{product}</div>
        <h2 className="op-sg-title" id={titleId}>
          {title}
        </h2>
        {intro ? <p className="op-sg-lead">{intro}</p> : null}
        <div className="op-sg-scroll">
          <table className="op-sg-table">
            <thead>
              <tr>
                {guide.columns.map((column, i) => (
                  <th key={i} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {guide.rows.map((row, i) => (
                <tr key={i} className={picked && row[0]?.trim().toLowerCase() === picked.toLowerCase() ? "is-highlighted" : undefined}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {note ? <p className="op-sg-note">{note}</p> : null}
      </div>
    </div>
  );
}

type Note = { id: string; label: string; body: React.ReactNode };

function Accordions({ notes }: { notes: Note[] }) {
  const [open, setOpen] = useState<string[]>([]);
  const base = useId();
  if (notes.length === 0) return null;
  return (
    <div className="op-pdp-accordions">
      {notes.map((note) => {
        const shown = open.includes(note.id);
        const panelId = `${base}-${note.id}`;
        return (
          <div key={note.id} className="op-acc-item">
            <button type="button" className="op-acc-trigger" aria-expanded={shown} aria-controls={panelId} onClick={() => setOpen(shown ? open.filter((id) => id !== note.id) : [...open, note.id])}>
              <span>{note.label}</span>
              <Icon name="plus" className="op-acc-plus" />
              <Icon name="minus" className="op-acc-minus" />
            </button>
            <div className="op-acc-panel" id={panelId} hidden={!shown}>
              {note.body}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Lookbook() {
  const s = useKitSection("overprint_lookbook");
  const { isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const { ref: rowRef, ...row } = useRowScroll<HTMLDivElement>(".op-lookbook-tile", 14);
  const photos = list(s.photos).filter((photo) => str(photo.image).trim());
  if (!s.type || s.enabled === false || photos.length === 0) return null;
  const scroll = s.scroll !== false;
  const movable = scroll && row.share < 0.999;
  return (
    <section className="op-pdp-lookbook" data-editor-section={isPreview ? "overprint_lookbook" : undefined}>
      <div className="op-wrap">
        <div className="op-lookbook-head">
          {str(s.heading) ? (
            <h2 className="op-heading-outline" {...editable(isPreview, "heading")}>
              {str(s.heading)}
            </h2>
          ) : null}
          {movable ? (
            <div className="op-lookbook-controls">
              <button type="button" className="op-lookbook-arrow" onClick={() => row.move(1, true)} aria-label={row.end ? "Back to the first photo" : "More photos"}>
                <Icon name="right" stroke={1.7} />
              </button>
            </div>
          ) : null}
        </div>
        <div className={scroll ? "op-lookbook-track" : "op-lookbook-track op-lookbook-track--grid"} ref={rowRef}>
          {photos.map((photo, i) => {
            const href = kitHref(photo.link, getStoreLink);
            const img = <img src={str(photo.image)} alt={str(photo.alt)} loading="lazy" />;
            return href ? (
              <Link key={i} href={href} className="op-lookbook-tile">
                {img}
              </Link>
            ) : (
              <div key={i} className="op-lookbook-tile">
                {img}
              </div>
            );
          })}
        </div>
        {movable ? (
          <div className="op-lookbook-progress" aria-hidden="true">
            <div className="op-lookbook-progress__bar" style={row.bar} />
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Reviews({ product, store }: { product: any; store: any }) {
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
    <div className="op-pdp-reviews op-wrap">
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
          const next = [review, ...reviews];
          setReviews(next);
          setSummary({ average: Math.round((next.reduce((sum, r) => sum + r.rating, 0) / next.length) * 10) / 10, count: next.length });
        }}
      />
    </div>
  );
}

export default function OverprintProductView({ product, store, storeCustomContent, storeTabs }: Props) {
  const { currency: siteCurrency, products, themeDef, settings, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const buy = useKitSection("product_page");
  const sizing = useKitSection("size_guide");
  const cards = useKitSection("product_cards");
  const page = useKitSection("collection_page");
  const logos = useKitSection("overprint_logos");
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || siteCurrency || "GBP";

  const config = useMemo(() => resolveProductPageConfig(themeDef, settings, product), [themeDef, settings, product]);
  const content = useMemo(() => resolveProductContentFields(product, storeCustomContent, ""), [product, storeCustomContent]);
  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Record<string, string>>(() => firstChoice(product, groups));
  const [asked, setAsked] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  const missingRef = useRef<HTMLDivElement>(null);

  const hasOptions = getActiveVariants(product).length > 0 && groups.length > 0;
  const missing = hasOptions ? groups.find((g) => !picked[g.id]) : undefined;
  const matching = hasOptions ? variantsWith(product, picked) : [];
  const variant = !hasOptions ? pickDefaultVariant(product) : !missing ? matching[0] ?? null : null;
  // While a choice is open, the colour already picked decides the price and photo.
  const shownVariant = variant ?? matching.find((v: any) => v.image_url) ?? matching[0] ?? null;
  const cardPrice = getCardPrice(product);
  const price = shownVariant ? resolvePrice(product, shownVariant) : cardPrice.price;
  const wasPrice = shownVariant ? resolveCompareAtPrice(product, shownVariant) : cardPrice.wasPrice;
  const onSale = Boolean(wasPrice && wasPrice > price);
  const saving = onSale ? formatPrice((wasPrice as number) - price, currency).replace(/\.00$/, "") : "";

  const noneLeft = matching.length > 0 && matching.every((v: any) => isSoldOut(product, v));
  const soldOut = noneLeft || (!missing && isSoldOut(product, variant));
  const sizeGroup = hasOptions ? groups.find(isSizeGroup) : undefined;
  const pickedSize = sizeGroup?.values.find((v) => v.id === picked[sizeGroup.id])?.value ?? "";
  const cartVariant =
    variant && hasOptions
      ? { ...variant, optionDisplayValues: Object.fromEntries(groups.map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""])) }
      : variant;

  const images = useMemo(() => {
    const back = str(product.custom_content?.back_image);
    const all = [...buildProductGallery(product, shownVariant), back].filter(Boolean);
    return all.length > 0 ? [...new Set(all)] : [str(product.card_image)].filter(Boolean);
  }, [product, shownVariant]);

  const description = str(product.description).trim();
  const descriptionHtml = useMemo(() => (looksLikeHtml(description) ? sanitizeProductHtml(description) : ""), [description]);

  const oneSize = !sizeGroup && Boolean(product.custom_content?.one_size) ? str(buy.oneSizeLabel).trim() : "";
  const guide: Guide | null = sizeGroup ? content.sizeGuide ?? extras?.sizeGuide ?? null : null;
  // The lines around the table describe the theme's own table, not one the owner wrote for a product.
  const ownTable = !content.sizeGuide;

  const trust = [
    { key: "trust1", icon: "fabric" as const, words: str(buy.trust1).trim() },
    { key: "trust2", icon: "registration" as const, words: str(buy.trust2).trim() },
    { key: "trust3", icon: "truck" as const, words: str(buy.trust3).trim() },
  ].filter((item) => item.words);

  const notes = useMemo<Note[]>(() => {
    const tabs = resolveProductTabs(
      storeTabs?.length ? (storeTabs as any) : defaultStoreTabs(),
      Array.isArray(product.product_tab_overrides) ? product.product_tab_overrides : [],
      {
        fallbacks: {
          details: content.detailsBullets.length || content.detailsIntro ? [content.detailsIntro, ...content.detailsBullets].filter(Boolean).join("\n\n") : "",
          materials: content.materials,
          size_fit: content.sizeFit,
          shipping_returns: content.shippingReturns,
        },
        themeTitles: themeTabTitles(config.infoBlockLabels),
      }
    );
    const fromTab = (tab: { key: string; title: string; html: string }): Note => ({ id: tab.key, label: tab.title, body: <div dangerouslySetInnerHTML={{ __html: tab.html }} /> });
    // The owner's own product tab wins over the theme's standard line for the same subject.
    const either = (key: string, heading: unknown, text: unknown): Note[] => {
      const own = tabs.filter((tab) => tab.key === key).map(fromTab);
      if (own.length > 0) return own;
      const label = str(heading).trim();
      const body = str(text).trim();
      return label && body ? [{ id: key, label, body }] : [];
    };
    const known = ["details", "materials", "size_fit", "shipping_returns"];
    return [
      ...tabs.filter((tab) => tab.key === "details").map(fromTab),
      ...either("materials", buy.fabricHeading, buy.fabricDefault),
      ...either("size_fit", buy.fitHeading, buy.fitDefault),
      ...either("shipping_returns", buy.deliveryHeading, buy.deliveryDefault),
      ...tabs.filter((tab) => !known.includes(tab.key)).map(fromTab),
    ];
  }, [storeTabs, product, content, config.infoBlockLabels, buy]);

  const related = useMemo(() => {
    const others = products.filter((p: any) => p && p.id !== product.id && p.active !== false);
    const chosen = [...(content.relatedMode === "manual" ? content.relatedIds : []), ...(Array.isArray(buy.lookProducts) ? buy.lookProducts : [])]
      .map((id) => others.find((p: any) => p.id === id))
      .filter(Boolean);
    if (chosen.length > 0) return [...new Set(chosen)].slice(0, 4);
    const paired = others.filter((p: any) => p.custom_content?.pair).sort((a: any, b: any) => a.custom_content.pair - b.custom_content.pair);
    return [...paired, ...others.filter((p: any) => !paired.includes(p))].slice(0, 4);
  }, [products, product.id, buy.lookProducts, content]);

  const choose = (groupId: string, valueId: string) => {
    setPicked((old) => ({ ...old, [groupId]: valueId }));
    setAsked(false);
  };
  const askForChoice = () => {
    setAsked(true);
    missingRef.current?.querySelector<HTMLButtonElement>("[role=group] button")?.focus();
  };

  const labelFor = (group: OptionGroup) => (isColourGroup(group.name) ? str(buy.colourName) || group.name : isSizeGroup(group) ? str(buy.sizeName) || group.name : group.name);
  const hintFor = (group: OptionGroup) => {
    const value = group.values.find((v) => v.id === picked[group.id])?.value;
    if (value && soldOut && !missing) return { text: fill(str(buy.soldOutHint, "{size} is sold out."), "size", value), tone: "is-sold" };
    if (value) return { text: fill(str(buy.selectedSizeLabel, "Selected size {size}"), "size", value), tone: "" };
    return asked ? { text: str(buy.missingSizeLabel, "Please select a size first."), tone: "is-error" } : { text: str(buy.selectSizeLabel, "Select a size"), tone: "" };
  };
  const addLabel = str(buy.addToCartLabel) || "Add to cart";
  const stockLabel = str(buy.outOfStockLabel, "Out of stock");
  const crumb = str(buy.crumbLabel) || str(page.shopLabel, "Shop");

  const renderGroup = (group: OptionGroup) => {
    const colour = isColourGroup(group.name);
    const sized = isSizeGroup(group);
    const current = group.values.find((v) => v.id === picked[group.id])?.value ?? "";
    const hint = sized ? hintFor(group) : null;
    const label = labelFor(group);
    return (
      <div key={group.id} className="op-pdp-option" ref={group === missing ? missingRef : undefined}>
        <div className="op-pdp-option__head">
          <div className="op-pdp-option__meta">
            <span className="op-pdp-label">{label}</span>
            <span className="op-pdp-selected-val">{current}</span>
          </div>
          {sized && guide ? (
            <button type="button" className="op-pdp-size-guide-btn" aria-haspopup="dialog" onClick={() => setGuideOpen(true)}>
              <Icon name="ruler" stroke={1.65} />
              <span {...editable(isPreview, "sizeGuideLabel")}>{extras?.sizeGuideLabel || "Size guide"}</span>
            </button>
          ) : null}
        </div>
        <div className={colour ? "op-pdp-swatches" : "op-pdp-sizes"} role="group" aria-label={label}>
          {group.values.map((value) => {
            const hex = colour ? swatchColour(value.value, cards.swatches, content.swatches) : "";
            const on = picked[group.id] === value.id;
            if (hex) {
              return (
                <button key={value.id} type="button" className={`op-pdp-swatch${isLight(hex) ? " is-light" : ""}`} aria-pressed={on} aria-label={value.value} title={value.value} onClick={() => choose(group.id, value.id)}>
                  <span className="op-pdp-swatch__chip" style={{ background: hex }}>
                    <Icon name="tick" stroke={2.4} className="op-pdp-swatch__tick" />
                  </span>
                </button>
              );
            }
            const gone = !variantsWith(product, { ...picked, [group.id]: value.id }).some((v: any) => !isSoldOut(product, v));
            return (
              <button key={value.id} type="button" className={`op-pdp-size-btn${gone ? " is-sold-out" : ""}`} aria-pressed={on} aria-label={gone ? `${value.value}, ${stockLabel.toLowerCase()}` : undefined} onClick={() => choose(group.id, value.id)}>
                {value.value}
              </button>
            );
          })}
        </div>
        {hint ? (
          <div className={`op-pdp-size-hint ${hint.tone}`} aria-live="polite">
            {hint.text}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <section className="op-pdp-section" data-editor-section={isPreview ? "product_page" : undefined}>
        <div className="op-wrap">
          <nav className="op-breadcrumb" aria-label="Breadcrumb">
            <Link href={getStoreLink("/")}>{str(page.homeLabel, "Home")}</Link>
            <span className="op-breadcrumb__sep" aria-hidden="true">
              /
            </span>
            <Link href={getStoreLink("/collections/all")} {...editable(isPreview, "crumbLabel")}>
              {crumb}
            </Link>
            <span className="op-breadcrumb__sep" aria-hidden="true">
              /
            </span>
            <span aria-current="page">{product.name}</span>
          </nav>
          <div className="op-pdp-grid">
            <Gallery key={images[0]} name={product.name} images={images} />
            <div className="op-pdp-buy">
              <h1 className="op-pdp-title">{product.name}</h1>
              <div className="op-pdp-price-row">
                <span className="op-pdp-price">{formatPrice(price, currency)}</span>
                {onSale ? (
                  <>
                    <s className="op-pdp-compare">{formatPrice(wasPrice as number, currency)}</s>
                    <span className="op-pdp-save-tag">{fill(str(buy.saveLabel, "SAVE {amount}"), "amount", saving)}</span>
                  </>
                ) : null}
              </div>
              {hasOptions ? groups.filter((g) => !(oneSize && isSizeGroup(g))).map(renderGroup) : null}
              {oneSize ? (
                <div className="op-pdp-option">
                  <div className="op-pdp-option__head">
                    <div className="op-pdp-option__meta">
                      <span className="op-pdp-label">{str(buy.sizeName) || "Size"}</span>
                      <span className="op-pdp-selected-val">{oneSize}</span>
                    </div>
                  </div>
                  <div className="op-pdp-sizes is-one-size">
                    <span className="op-pdp-size-btn" aria-hidden="true" data-on="true">
                      {oneSize}
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="op-pdp-actions">
                {missing && !noneLeft ? (
                  <button type="button" className="op-btn-stamp op-pdp-atc-btn" onClick={askForChoice}>
                    <span {...editable(isPreview, "addToCartLabel")}>{addLabel}</span>
                    <Icon name="right" className="op-btn-arrow" />
                  </button>
                ) : soldOut ? (
                  <button type="button" className="op-btn-stamp op-pdp-atc-btn is-sold-out" disabled>
                    <span>{pickedSize ? fill(str(buy.outOfStockInLabel, "OUT OF STOCK IN {size}"), "size", pickedSize) : stockLabel}</span>
                  </button>
                ) : (
                  <ProductActions
                    product={product}
                    selectedVariant={cartVariant}
                    currentPrice={price}
                    currentStock={resolveInventory(product, variant)}
                    isSoldOut={soldOut}
                    isUnavailable={hasOptions && !variant}
                    currency={currency}
                    addToCartLabel={addLabel}
                    showPriceInButton={config.showPriceInButton}
                    showQuantity={config.showQuantity}
                    showBuyNow={config.showBuyNow}
                    showLowStockNote={config.showLowStockNote}
                    lowStockThreshold={config.lowStockThreshold}
                    lowStockTemplate={config.lowStockTemplate}
                    buttonIcon={<Icon name="right" className="op-btn-arrow" />}
                    cartImage={bagImage(product, cartVariant)}
                  />
                )}
                <WishButton product={product} className="op-pdp-wish-btn">
                  {(saved) => <span>{saved ? str(buy.savedWishLabel, "Saved to wishlist") : str(buy.saveWishLabel, "Save to wishlist")}</span>}
                </WishButton>
              </div>

              {descriptionHtml ? <div className="op-pdp-desc" dangerouslySetInnerHTML={{ __html: descriptionHtml }} /> : description ? <p className="op-pdp-desc">{description}</p> : null}

              {trust.length > 0 ? (
                <ul className="op-pdp-trust">
                  {trust.map((item) => (
                    <li key={item.key} className="op-pdp-trust__item">
                      <Icon name={item.icon} stroke={1.6} />
                      <span {...editable(isPreview, item.key)}>{item.words}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Accordions key={product.id} notes={notes} />
            </div>
          </div>
        </div>
      </section>

      <Reviews product={product} store={store} />

      {config.showRelatedProducts && related.length > 0 ? (
        <section className="op-pdp-related" data-editor-section={isPreview ? "product_page" : undefined}>
          <div className="op-wrap">
            {str(buy.relatedHeading) ? (
              <div className="op-section-head op-section-head--center">
                <h2 className="op-heading-outline" {...editable(isPreview, "relatedHeading")}>
                  {str(buy.relatedHeading)}
                </h2>
              </div>
            ) : null}
            <div className="op-product-grid">
              {related.map((item: any) => (
                <OverprintProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <Lookbook />
      <LogoStrip s={logos} marked />
      <PromoTab />

      {guideOpen && guide ? (
        <SizeGuide
          guide={guide}
          product={product.name}
          picked={pickedSize}
          title={str(sizing.title) || "Size guide"}
          intro={ownTable ? str(sizing.intro) : ""}
          note={ownTable ? str(sizing.fitNotes) : ""}
          closeLabel={extras?.closeLabel || "Close"}
          isPreview={isPreview}
          onClose={closeGuide}
        />
      ) : null}
    </>
  );
}
