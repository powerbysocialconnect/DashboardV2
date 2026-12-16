"use client";

/**
 * The product page: photos in a two by two grid (one and four thumbnails on phones), colour and size,
 * the fit, fabric and delivery notes, reviews, then four more pieces.
 */
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, Star, X } from "lucide-react";
import ProductActions from "@/app/store/[subdomain]/product/[id]/ProductActions";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { useKitSection, editable, list, str, csv, type KitSection } from "@/components/themes/shop-kit/shared";
import { specRowsFor } from "@/components/themes/shop-kit/sections";
import { resolveProductContentFields, resolveProductPageConfig } from "@/lib/themes/storefrontConfig";
import { defaultStoreTabs, resolveProductTabs, themeTabTitles } from "@/lib/products/resolveTabs";
import { looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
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
import FitPhoto from "./FitPhoto";
import ProductCard, { lineName } from "./ProductCard";
import { bagImage, isColourGroup, optionGroups, variantsWith, type OptionGroup } from "./options";
import { swatchColour } from "./swatches";

type Props = PageViewData["product"];

const fill = (template: string, key: string, value: string | number) => template.replace(`{${key}}`, String(value));

/** Colour comes picked; a size (and anything with sizes in its name) is the shopper's choice. */
function firstChoice(product: any, groups: OptionGroup[]): Record<string, string> {
  const variant = pickDefaultVariant(product);
  const own: string[] = (variant?.product_variant_options ?? []).map((o: any) => String(o.option_value_id));
  return Object.fromEntries(
    groups.flatMap((g) => {
      if (g.values.length === 1) return [[g.id, g.values[0].id]];
      if (/size/i.test(g.name)) return [];
      const value = g.values.find((v) => own.includes(v.id)) ?? g.values[0];
      return [[g.id, value.id]];
    })
  );
}

function Gallery({ name, images, names }: { name: string; images: string[]; names: string[] }) {
  const words = useProductPageExtras()?.words;
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [images[0]]);
  const alt = (i: number) =>
    names[i]
      ? `${name}, ${names[i].toLowerCase()}`
      : words?.imageAlt
        ? fill(fill(words.imageAlt, "product", name), "number", i + 1)
        : `${name} ${i + 1}`;

  if (images.length === 0) return <div className="rv-gallery" />;
  const shown = images[active] ?? images[0];

  return (
    <div className="rv-gallery">
      <ul className="rv-gallery-grid" data-count={images.length}>
        {images.map((src, i) => (
          <li key={src} className="rv-fit">
            <FitPhoto src={src} alt={alt(i)} />
          </li>
        ))}
      </ul>
      <div className="rv-gallery-phone">
        <div className="rv-fit rv-gallery-main">
          <FitPhoto key={shown} src={shown} alt={alt(active)} />
        </div>
        {images.length > 1 ? (
          <ul className="rv-thumbs">
            {images.map((src, i) => (
              <li key={src}>
                <button type="button" aria-pressed={i === active} aria-label={alt(i)} onClick={() => setActive(i)}>
                  <span className="rv-fit">
                    <FitPhoto src={src} alt="" />
                  </span>
                  {names[i] ? <small aria-hidden="true">{names[i]}</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

/** A labelled window with the size table; the browser keeps focus inside and closes it on Escape. */
function SizeGuide({
  title,
  close,
  columns,
  rows,
  intro,
  note,
  onClose,
}: {
  title: string;
  close: string;
  columns: string[];
  rows: string[][];
  intro: string;
  note: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="rv-guide" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="rv-guide-body">
        <h2 id={titleId} className="pc-heading">
          {title}
        </h2>
        <button type="button" className="rv-guide-close" aria-label={close} onClick={() => ref.current?.close()}>
          <X aria-hidden="true" />
        </button>
        {intro ? <p className="rv-guide-intro">{intro}</p> : null}
        <div className="rv-guide-scroll">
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
        {note ? <p className="rv-guide-note">{note}</p> : null}
      </div>
    </dialog>
  );
}

type Note = { id: string; label: string; body: React.ReactNode };

function Notes({ notes }: { notes: Note[] }) {
  const [open, setOpen] = useState<string | null>(notes[0]?.id ?? null);
  const base = useId();
  if (notes.length === 0) return null;
  return (
    <div className="rv-notes">
      {notes.map((note) => {
        const shown = open === note.id;
        return (
          <div key={note.id} className="rv-note">
            <h2>
              <button type="button" aria-expanded={shown} aria-controls={`${base}-${note.id}`} onClick={() => setOpen(shown ? null : note.id)}>
                {note.label}
                {shown ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}
              </button>
            </h2>
            <div id={`${base}-${note.id}`} className="rv-note-body" hidden={!shown}>
              {note.body}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stars({ average }: { average: number }) {
  return (
    <span className="rv-stars" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i}>
          <Star />
          <i style={{ width: `${Math.round(Math.min(1, Math.max(0, average - i)) * 100)}%` }}>
            <Star />
          </i>
        </span>
      ))}
    </span>
  );
}

/** Real reviews where the website has them; the owner's samples only in a preview. */
function Reviews({ product, store, words }: { product: any; store: any; words: KitSection }) {
  const { reviewsEnabled, isPreview } = useStorefront();
  const [real, setReal] = useState<Array<{ name: string; rating: number; text: string }>>([]);
  const [summary, setSummary] = useState<{ average: number; count: number } | null>(null);

  useEffect(() => {
    let active = true;
    if (!reviewsEnabled || !store?.id || !product?.id) return;
    getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((result) => {
      if (!active) return;
      setReal(result.reviews.map((r: any) => ({ name: r.author, rating: r.rating, text: r.body || r.title || "" })));
      setSummary(result.summary);
    });
    return () => {
      active = false;
    };
  }, [reviewsEnabled, store?.id, product?.id]);

  const samples =
    real.length === 0 && isPreview
      ? list(words.sampleReviews)
          .map((r) => ({ name: str(r.name), rating: Number(r.rating) || 0, text: str(r.text) }))
          .filter((r) => r.text && r.rating > 0)
      : [];
  const rows = real.length > 0 ? real : samples;
  if (rows.length === 0) return null;

  const count = real.length > 0 ? summary?.count ?? rows.length : rows.length;
  const average = real.length > 0 && summary ? summary.average : rows.reduce((sum, r) => sum + r.rating, 0) / rows.length;
  const template =
    real.length === 0
      ? str(words.sampleCountLabel, "{count} sample reviews")
      : count === 1
        ? str(words.reviewCountOne, "{count} review")
        : str(words.reviewCountMany, "{count} reviews");

  return (
    <section className="rv-reviews kit-wrap">
      <h2 className="rv-block-title pc-heading">{str(words.reviewsHeading, "Customer reviews")}</h2>
      <p className="rv-score">
        <Stars average={average} />
        <span className="sr-only">{fill(str(words.ratedLabel, "Rated {average} out of 5"), "average", average.toFixed(1))}. </span>
        <strong>
          <span aria-hidden="true">{average.toFixed(1)} / 5 · </span>
          {fill(template, "count", count)}
        </strong>
      </p>
      <ul>
        {rows.map((review, i) => (
          <li key={i}>
            <strong>{review.name}</strong>
            <span>{review.rating} / 5</span>
            <p>{review.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ProductView({ product, store, storeCustomContent, storeTabs }: Props) {
  const { currency: siteCurrency, categories, products, themeDef, settings, isPreview } = useStorefront();
  const getStoreLink = useStoreLink();
  const extras = useProductPageExtras();
  const buy = useKitSection("product_page");
  const sizeSection = useKitSection("size_guide");
  const specs = useKitSection("product_specs");
  const cards = useKitSection("product_cards");
  // pc-allow: platform GBP currency fallback
  const currency = store?.currency || siteCurrency || "GBP";

  const config = useMemo(() => resolveProductPageConfig(themeDef, settings, product), [themeDef, settings, product]);
  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<Record<string, string>>(() => firstChoice(product, groups));
  const [guideOpen, setGuideOpen] = useState(false);
  const firstMissing = useRef<HTMLDivElement>(null);

  const hasOptions = getActiveVariants(product).length > 0 && groups.length > 0;
  const missing = hasOptions ? groups.find((g) => !picked[g.id]) : undefined;
  const matching = hasOptions ? variantsWith(product, picked) : [];
  // With a choice still open, the colour already picked decides the price and photo.
  const variant = !hasOptions ? pickDefaultVariant(product) : !missing ? matching[0] ?? null : null;
  const shownVariant = variant ?? matching.find((v: any) => v.image_url) ?? matching[0] ?? null;

  const price = shownVariant ? resolvePrice(product, shownVariant) : getCardPrice(product).price;
  const wasPrice = shownVariant ? resolveCompareAtPrice(product, shownVariant) : getCardPrice(product).wasPrice;
  const onSale = Boolean(wasPrice && wasPrice > price);
  const badge = onSale ? str(cards.saleLabel, "Sale") : product.new_arrival ? str(cards.newLabel, "New") : "";

  const primaryCategory = lineName(product, categories);
  const crumb = product.product_categories?.[0]?.categories?.name || primaryCategory;
  const content = useMemo(
    () => resolveProductContentFields(product, storeCustomContent, ""),
    [product, storeCustomContent]
  );
  const eyebrow = [content.collectionLabel || primaryCategory, badge].filter(Boolean).join(" / ");
  const images = buildProductGallery(product, shownVariant);

  const description = typeof product.description === "string" ? product.description.trim() : "";
  const descriptionHtml = useMemo(() => (looksLikeHtml(description) ? sanitizeProductHtml(description) : ""), [description]);

  const guide = content.sizeGuide ?? extras?.sizeGuide ?? null;
  // The lines around the table describe the theme's own table, not a product's.
  const ownTable = !content.sizeGuide;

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
    const used = new Set(tabs.map((tab) => tab.key));
    const fromTab = (tab: { key: string; title: string; html: string }): Note => ({
      id: tab.key,
      label: tab.title,
      body: <div dangerouslySetInnerHTML={{ __html: tab.html }} />,
    });
    const tab = (key: string) => tabs.filter((t) => t.key === key).map(fromTab);

    const fit = sizeSection.enabled !== false ? str(sizeSection.fitNotes).trim() : "";
    const rows = specs.enabled !== false ? specRowsFor(list(specs.rows), product) : [];
    const lines = list(buy.deliveryLines).map((r) => str(r.text).trim()).filter(Boolean);

    return [
      ...tab("details"),
      ...(used.has("size_fit") || !fit ? tab("size_fit") : [{ id: "fit", label: str(sizeSection.fitHeading, "Fit notes"), body: <p>{fit}</p> }]),
      ...(used.has("materials") || rows.length === 0
        ? tab("materials")
        : [
            {
              id: "fabric",
              label: str(specs.heading, "Fabric & care"),
              body: (
                <dl>
                  {rows.map((row, i) => (
                    <div key={i}>
                      <dt>{str(row.label)}</dt>
                      <dd>{str(row.value)}</dd>
                    </div>
                  ))}
                </dl>
              ),
            },
          ]),
      ...(used.has("shipping_returns") || lines.length === 0
        ? tab("shipping_returns")
        : [{ id: "delivery", label: str(buy.deliveryHeading, "Delivery & returns"), body: lines.map((line, i) => <p key={i}>{line}</p>) }]),
      ...tabs.filter((t) => !["details", "size_fit", "materials", "shipping_returns"].includes(t.key)).map(fromTab),
    ];
  }, [storeTabs, product, content, config.infoBlockLabels, sizeSection, specs, buy]);

  const look = useMemo(() => {
    const others = products.filter((p: any) => p && p.id !== product.id && p.active !== false);
    const chosen = [...(Array.isArray(buy.lookProducts) ? buy.lookProducts : []), ...(content.relatedMode === "manual" ? content.relatedIds : [])]
      .map((id) => others.find((p: any) => p.id === id))
      .filter(Boolean);
    if (chosen.length > 0) return [...new Set(chosen)].slice(0, 4);
    const same = others.filter((p: any) => primaryCategory && lineName(p, categories) === primaryCategory);
    return [...same, ...others.filter((p: any) => !same.includes(p))].slice(0, 4);
  }, [products, product.id, buy.lookProducts, content, categories, primaryCategory]);

  // The bag reads the option names from the variant.
  const cartVariant = variant && hasOptions
    ? {
        ...variant,
        optionDisplayValues: Object.fromEntries(groups.map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""])),
      }
    : variant;
  // Nothing left for the whole product, or for the colour already picked: say so before asking for a size.
  const noneLeft = matching.length > 0 && matching.every((v: any) => isSoldOut(product, v));
  const soldOut = noneLeft || (!missing && isSoldOut(product, variant));
  const addLabel = str(buy.addToCartLabel, "Add to bag");

  const askForChoice = () => firstMissing.current?.querySelector<HTMLButtonElement>("[role=group] button:not([disabled])")?.focus();

  return (
    <>
      <div className="rv-product kit-wrap">
        <nav className="rv-crumbs" aria-label={str(buy.shopLabel, "Shop")}>
          <Link href={getStoreLink("/collections/all")}>{str(buy.shopLabel, "Shop")}</Link>
          {crumb ? <span> / {crumb}</span> : null}
        </nav>
        <Gallery key={images[0]} name={product.name} images={images} names={csv(buy.photoNames)} />
        <div className="rv-buybox" data-editor-section={isPreview ? "product_page" : undefined}>
          {eyebrow ? <p className="rv-eyebrow">{eyebrow}</p> : null}
          <h1 className="rv-product-name pc-heading">{product.name}</h1>
          <p className="rv-product-price">
            {formatPrice(price, currency)}
            {onSale ? <s>{formatPrice(wasPrice as number, currency)}</s> : null}
          </p>
          {descriptionHtml ? (
            <div className="rv-product-text" dangerouslySetInnerHTML={{ __html: descriptionHtml }} />
          ) : description ? (
            <p className="rv-product-text">{description}</p>
          ) : null}

          {hasOptions
            ? groups.map((group) => {
                const current = group.values.find((v) => v.id === picked[group.id])?.value;
                const colour = isColourGroup(group.name);
                const sized = /size/i.test(group.name) && Boolean(guide);
                const label = current
                  ? `${group.name}: ${current}`
                  : fill(str(buy.chooseOptionLabel, "Choose {option}"), "option", group.name.toLowerCase());
                return (
                  <div key={group.id} className="rv-option" ref={group === missing ? firstMissing : undefined}>
                    <div className="rv-option-head">
                      <span aria-live="polite">{label}</span>
                      {sized ? (
                        <button type="button" aria-haspopup="dialog" onClick={() => setGuideOpen(true)} {...editable(isPreview, "sizeGuideLabel")}>
                          {extras?.sizeGuideLabel || "Size guide"}
                        </button>
                      ) : null}
                    </div>
                    <div className={colour ? "rv-colours" : "rv-sizes"} role="group" aria-label={group.name}>
                      {group.values.map((value) => {
                        const dot = colour ? swatchColour(value.value, cards.swatches, content.swatches) : "";
                        const others = { ...picked, [group.id]: value.id };
                        // A colour is always pickable; a size greys out when that colour has none left.
                        const gone = !colour && !variantsWith(product, others).some((v: any) => !isSoldOut(product, v));
                        return (
                          <button
                            key={value.id}
                            type="button"
                            disabled={gone}
                            aria-pressed={picked[group.id] === value.id}
                            aria-label={colour && dot ? value.value : undefined}
                            title={colour && dot ? value.value : undefined}
                            className={dot ? "rv-dot" : undefined}
                            style={dot ? { background: dot } : undefined}
                            onClick={() => setPicked(others)}
                          >
                            {dot ? null : value.value}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            : null}

          <div className="rv-buy">
            {missing && !noneLeft ? (
              <button type="button" className="rv-buy-choose" onClick={askForChoice}>
                {fill(str(buy.selectOptionLabel, "Select a {option}"), "option", missing.name.toLowerCase())}
              </button>
            ) : (
              <ProductActions
                product={product}
                selectedVariant={cartVariant}
                currentPrice={price}
                currentStock={resolveInventory(product, variant)}
                isSoldOut={soldOut}
                isUnavailable={hasOptions && !variant && !noneLeft}
                currency={currency}
                addToCartLabel={addLabel}
                showPriceInButton={false}
                showQuantity={false}
                showBuyNow={config.showBuyNow}
                showLowStockNote={config.showLowStockNote}
                lowStockThreshold={config.lowStockThreshold}
                lowStockTemplate={config.lowStockTemplate}
                buttonIcon={soldOut ? null : <Plus aria-hidden="true" />}
                cartImage={bagImage(product, cartVariant)}
              />
            )}
            <WishlistButton productId={product.id} variant="inline" />
          </div>

          <Notes key={product.id} notes={notes} />
        </div>
      </div>

      <Reviews product={product} store={store} words={buy} />

      {config.showRelatedProducts && look.length > 0 ? (
        <section className="rv-look kit-wrap">
          <h2 className="rv-block-title pc-heading">{str(buy.relatedHeading, "Complete the look")}</h2>
          <ul>
            {look.map((item: any) => (
              <li key={item.id}>
                <ProductCard product={item} fit />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {guideOpen && guide ? (
        <SizeGuide
          title={str(sizeSection.title, extras?.sizeGuideLabel || "Size guide")}
          close={extras?.closeLabel || "Close"}
          columns={guide.columns}
          rows={guide.rows}
          intro={ownTable ? str(sizeSection.intro) : ""}
          note={ownTable ? str(sizeSection.note) : ""}
          onClose={() => setGuideOpen(false)}
        />
      ) : null}
    </>
  );
}
