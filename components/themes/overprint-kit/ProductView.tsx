"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Crosshair, Grid, Heart, Minus, Plus, Ruler, Truck, X } from "lucide-react";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { useProductPageExtras } from "@/components/themes/shared/productPageExtras";
import { csv, editable, kitHref, list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { getCardPrice, resolveImage } from "@/lib/commerce/productUtils";
import { formatPrice } from "@/lib/currency";
import OverprintProductCard from "./ProductCard";

export default function OverprintProductView({ product }: PageViewData["product"]) {
  const { currency, isPreview, products = [], store } = useStorefront();
  const getStoreLink = useStoreLink();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const wishlist = useWishlist(store?.id);
  const extras = useProductPageExtras();
  const pdpSection = useKitSection("product_page");
  const sizeGuideSection = useKitSection("size_guide");
  const lookbookSection = useKitSection("overprint_lookbook");

  const images = useMemo<string[]>(() => {
    const raw = Array.isArray(product?.image_urls) ? product.image_urls : Array.isArray(product?.images) ? product.images : [];
    const listUrls = raw.map((u: any) => resolveImage(u)).filter(Boolean);
    if (listUrls.length === 0 && product?.card_image) listUrls.push(String(product.card_image));
    return listUrls;
  }, [product]);

  const optionGroups = Array.isArray(product?.product_option_groups) ? product.product_option_groups : [];
  const variants = Array.isArray(product?.product_variants) ? product.product_variants : [];
  const colourGroup = optionGroups.find((g: any) => /colou?r/i.test(String(g?.name ?? "")));
  const sizeGroup = optionGroups.find((g: any) => /size/i.test(String(g?.name ?? "")));
  const isOneSize = Boolean(product?.custom_content?.one_size || (!sizeGroup && optionGroups.length <= 1));

  const swatchMap: Record<string, string> = product?.custom_content?.swatches ?? {};
  const defaultColour = colourGroup?.product_option_values?.[0]?.value ?? "";
  const [selectedColour, setSelectedColour] = useState<string>(defaultColour);
  const [selectedSize, setSelectedSize] = useState<string>(isOneSize ? "One size" : "");
  const [activeImg, setActiveImg] = useState(0);
  const [sizeHint, setSizeHint] = useState("");
  const [sgOpen, setSgOpen] = useState(false);
  const [openAcc, setOpenAcc] = useState<string | null>(null);
  const lookbookRef = useRef<HTMLDivElement>(null);

  const activeVariant = useMemo(() => {
    if (variants.length === 0) return null;
    const match = variants.find((v: any) => {
      const opts = Array.isArray(v?.product_variant_options) ? v.product_variant_options : [];
      const colOk = !colourGroup || !selectedColour || opts.some((o: any) => o?.product_option_values?.value === selectedColour);
      const sizeOk = isOneSize || !sizeGroup || !selectedSize || opts.some((o: any) => o?.product_option_values?.value === selectedSize);
      return colOk && sizeOk;
    });
    return match ?? variants[0];
  }, [variants, colourGroup, sizeGroup, selectedColour, selectedSize, isOneSize]);

  const isSizeSoldOut = (sz: string) => {
    const match = variants.find((v: any) => {
      const opts = Array.isArray(v?.product_variant_options) ? v.product_variant_options : [];
      const colOk = !colourGroup || !selectedColour || opts.some((o: any) => o?.product_option_values?.value === selectedColour);
      const sizeOk = opts.some((o: any) => o?.product_option_values?.value === sz);
      return colOk && sizeOk;
    });
    return match ? Number(match.stock ?? 0) <= 0 : false;
  };

  const priceInfo = getCardPrice(product);
  const currentPrice = activeVariant?.price != null ? Number(activeVariant.price) : priceInfo.price;
  const comparePrice = activeVariant?.compare_at_price != null ? Number(activeVariant.compare_at_price) : priceInfo.wasPrice;
  const onSale = Boolean(comparePrice && comparePrice > currentPrice);
  const selectedSoldOut = !isOneSize && Boolean(selectedSize) && isSizeSoldOut(selectedSize);

  const saved = Boolean(wishlist?.has(product?.id));
  const sizeRows = list(sizeGuideSection.rows);
  const showSizeGuide = !isOneSize && sizeGuideSection.enabled !== false && sizeRows.length > 0;

  const handleAdd = () => {
    if (!isOneSize && sizeGroup && !selectedSize) {
      setSizeHint("Please select a size first.");
      return;
    }
    if (selectedSoldOut) return;
    addItem({
      productId: product.id,
      variantId: activeVariant?.id ?? undefined,
      name: product.name,
      price: currentPrice,
      compareAtPrice: onSale ? (comparePrice as number) : undefined,
      quantity: 1,
      image: images[0] || "",
      variantTitle: [selectedColour, isOneSize ? "One size" : selectedSize].filter(Boolean).join(" / "),
    });
    openCart();
  };

  const relatedList = useMemo(() => {
    const pickedIds = Array.isArray(pdpSection.lookProducts) ? pdpSection.lookProducts : [];
    if (pickedIds.length > 0) {
      const picked = pickedIds.map((id: any) => products.find((p: any) => p.id === id)).filter(Boolean);
      if (picked.length > 0) return picked.slice(0, 4);
    }
    return products.filter((p: any) => p.id !== product?.id).slice(0, 4);
  }, [products, product?.id, pdpSection.lookProducts]);

  const lookbookPhotos = list(lookbookSection.photos).filter((p) => str(p.image).trim());
  const showLookbook = lookbookSection.enabled !== false && lookbookPhotos.length > 0;

  const scrollLookbook = () => {
    const el = lookbookRef.current;
    if (!el) return;
    const tile = el.querySelector<HTMLElement>(".op-lookbook-tile");
    el.scrollBy({ left: tile ? tile.offsetWidth + 14 : 210, behavior: "smooth" });
  };

  const fabricText = str(product?.custom_content?.fabric_care) || str(pdpSection.fabricDefault);
  const fitText = str(product?.custom_content?.fit_notes) || str(pdpSection.fitDefault);
  const deliveryText = str(pdpSection.deliveryDefault);

  const accordions = [
    { id: "fabric", title: str(pdpSection.fabricHeading, "Fabric & care"), body: fabricText },
    { id: "fit", title: str(pdpSection.fitHeading, "Fit & measurements"), body: fitText },
    { id: "delivery", title: str(pdpSection.deliveryHeading, "Shipping & returns"), body: deliveryText },
  ].filter((a) => a.body);

  return (
    <>
      <section className="op-pdp-section" data-editor-section={isPreview ? "product_page" : undefined}>
        <div className="op-wrap">
          <nav className="op-breadcrumb" aria-label="Breadcrumb">
            <Link href={getStoreLink("/")}>{extras?.homeLabel || "Home"}</Link>
            <span>/</span>
            <Link href={getStoreLink("/collections/all")}>{extras?.shopLabel || "New drops"}</Link>
            <span>/</span>
            <span aria-current="page">{product?.name}</span>
          </nav>

          <div className="op-pdp-grid">
            <div className="op-pdp-gallery">
              <div className="op-pdp-stage">
                {images[activeImg] ? <img src={images[activeImg]} alt={product?.name} /> : null}
              </div>
              {images.length > 1 ? (
                <div className="op-pdp-thumbs">
                  {images.map((src, i) => (
                    <button
                      key={`${src}-${i}`}
                      type="button"
                      className="op-pdp-thumb"
                      aria-current={i === activeImg ? "true" : undefined}
                      onClick={() => setActiveImg(i)}
                      aria-label={`View photo ${i + 1} of ${images.length}`}
                    >
                      <img src={src} alt="" />
                    </button>
                  ))}
                  <span className="op-pdp-thumb-count">
                    {String(activeImg + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="op-pdp-buy">
              <h1 className="op-pdp-title">{product?.name}</h1>
              <div className="op-pdp-price-row">
                <span className="op-pdp-price">{formatPrice(currentPrice, currency)}</span>
                {onSale ? (
                  <>
                    <span className="op-pdp-compare">{formatPrice(comparePrice as number, currency)}</span>
                    <span className="op-save-tag">SAVE {formatPrice((comparePrice as number) - currentPrice, currency).replace(/\.00$/, "")}</span>
                  </>
                ) : null}
              </div>

              {colourGroup?.product_option_values?.length > 0 ? (
                <div className="op-pdp-option">
                  <div className="op-pdp-option-head">
                    <div className="op-pdp-option-meta">
                      <span className="op-pdp-label">{str(pdpSection.colourName, "Colour")}</span>
                      <span className="op-pdp-selected-val">{selectedColour}</span>
                    </div>
                  </div>
                  <div className="op-pdp-swatches" role="radiogroup" aria-label={str(pdpSection.colourName, "Colour")}>
                    {colourGroup.product_option_values.map((opt: any) => {
                      const val = String(opt?.value ?? "");
                      const hex = swatchMap[val] || "var(--op-text)";
                      const isLight = /^#(e|f|d)/i.test(hex);
                      const checked = val === selectedColour;
                      return (
                        <button
                          key={val}
                          type="button"
                          role="radio"
                          aria-checked={checked}
                          aria-label={val}
                          className={`op-pdp-swatch${isLight ? " is-light" : ""}`}
                          onClick={() => setSelectedColour(val)}
                        >
                          <span className="op-pdp-swatch-chip" style={{ background: hex }}>
                            {checked ? <Check size={16} strokeWidth={2.4} aria-hidden="true" /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="op-pdp-option">
                <div className="op-pdp-option-head">
                  <div className="op-pdp-option-meta">
                    <span className="op-pdp-label">{str(pdpSection.sizeName, "Size")}</span>
                    <span className="op-pdp-selected-val">{isOneSize ? "One size" : selectedSize}</span>
                  </div>
                  {showSizeGuide ? (
                    <button type="button" className="op-size-guide-btn" onClick={() => setSgOpen(true)}>
                      <Ruler size={16} strokeWidth={1.7} aria-hidden="true" />
                      <span>{str(sizeGuideSection.title, "Size guide")}</span>
                    </button>
                  ) : null}
                </div>

                {isOneSize ? (
                  <div className="op-pdp-sizes op-pdp-sizes--one">
                    <button type="button" className="op-size-btn" aria-pressed="true">
                      One size
                    </button>
                  </div>
                ) : sizeGroup?.product_option_values?.length > 0 ? (
                  <>
                    <div className="op-pdp-sizes" role="group" aria-label="Size">
                      {sizeGroup.product_option_values.map((opt: any) => {
                        const sz = String(opt?.value ?? "");
                        const sold = isSizeSoldOut(sz);
                        const active = sz === selectedSize;
                        return (
                          <button
                            key={sz}
                            type="button"
                            className={`op-size-btn${sold ? " is-sold-out" : ""}`}
                            aria-pressed={active}
                            aria-label={`Size ${sz}${sold ? ", sold out" : ""}`}
                            onClick={() => {
                              setSelectedSize(sz);
                              setSizeHint("");
                            }}
                          >
                            {sz}
                          </button>
                        );
                      })}
                    </div>
                    <div className={`op-size-hint${selectedSoldOut ? " is-sold" : sizeHint ? " is-error" : ""}`} aria-live="polite">
                      {sizeHint || (selectedSoldOut ? `${selectedSize} is sold out.` : selectedSize ? `Selected size ${selectedSize}` : "Select a size")}
                    </div>
                  </>
                ) : null}
              </div>

              <div className="op-pdp-actions">
                <button
                  type="button"
                  className={`op-btn op-pdp-atc${selectedSoldOut ? " is-sold-out" : ""}`}
                  disabled={selectedSoldOut}
                  onClick={handleAdd}
                >
                  {selectedSoldOut ? (
                    <span>{str(pdpSection.outOfStockLabel, "OUT OF STOCK IN")} {selectedSize}</span>
                  ) : (
                    <>
                      <span>{str(pdpSection.addToCartLabel, "Add to cart")}</span>
                      <ArrowRight size={17} aria-hidden="true" />
                    </>
                  )}
                </button>
                {wishlist ? (
                  <button
                    type="button"
                    className="op-pdp-wish"
                    aria-pressed={saved}
                    onClick={() => wishlist.toggle(product.id)}
                  >
                    <Heart size={18} strokeWidth={1.7} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
                    <span>{saved ? "Saved to wishlist" : "Save to wishlist"}</span>
                  </button>
                ) : null}
              </div>

              {product?.description ? <p className="op-pdp-desc">{product.description}</p> : null}

              <div className="op-pdp-trust">
                <div className="op-pdp-trust-item">
                  <Grid size={19} strokeWidth={1.6} aria-hidden="true" />
                  <span>{str(pdpSection.trust1, "Heavyweight cotton")}</span>
                </div>
                <div className="op-pdp-trust-item">
                  <Crosshair size={19} strokeWidth={1.6} aria-hidden="true" />
                  <span>{str(pdpSection.trust2, "Screen printed")}</span>
                </div>
                <div className="op-pdp-trust-item">
                  <Truck size={19} strokeWidth={1.6} aria-hidden="true" />
                  <span>{str(pdpSection.trust3, "Tracked delivery")}</span>
                </div>
              </div>

              {accordions.length > 0 ? (
                <div className="op-accordions">
                  {accordions.map((acc) => {
                    const isOpen = openAcc === acc.id;
                    return (
                      <div key={acc.id} className="op-acc-item">
                        <button
                          type="button"
                          className="op-acc-trigger"
                          aria-expanded={isOpen}
                          onClick={() => setOpenAcc((v) => (v === acc.id ? null : acc.id))}
                        >
                          <span>{acc.title}</span>
                          {isOpen ? <Minus size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                        </button>
                        {isOpen ? <div className="op-acc-panel">{acc.body}</div> : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {relatedList.length > 0 ? (
        <section className="op-pdp-related">
          <div className="op-wrap">
            <div className="op-section-head op-section-head--center">
              <h2 className="op-heading-outline" {...editable(isPreview, "relatedHeading")}>
                {str(pdpSection.relatedHeading, "ADD THESE TO THE FIT")}
              </h2>
            </div>
            <div className="op-grid-4">
              {relatedList.map((p: any) => (
                <OverprintProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {showLookbook ? (
        <section className="op-pdp-lookbook" data-editor-section={isPreview ? "overprint_lookbook" : undefined}>
          <div className="op-wrap">
            <div className="op-lookbook-head">
              <h2 className="op-heading-outline" {...editable(isPreview, "heading")}>
                {str(lookbookSection.heading, "IN THE LOOKBOOK")}
              </h2>
              <button type="button" className="op-lookbook-arrow" onClick={scrollLookbook} aria-label="Scroll lookbook right">
                <ArrowRight size={19} aria-hidden="true" />
              </button>
            </div>
            <div className="op-lookbook-track" ref={lookbookRef}>
              {lookbookPhotos.map((item, i) => {
                const href = kitHref(item.link, getStoreLink);
                const img = <img src={str(item.image)} alt={str(item.alt) || "Lookbook photo"} loading="lazy" />;
                return href ? (
                  <Link key={`${str(item.image)}-${i}`} href={href} className="op-lookbook-tile">
                    {img}
                  </Link>
                ) : (
                  <div key={`${str(item.image)}-${i}`} className="op-lookbook-tile">
                    {img}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      {sgOpen ? (
        <div className="op-sg-overlay" role="dialog" aria-modal="true" aria-labelledby="op-sg-title">
          <div className="op-sg-backdrop" onClick={() => setSgOpen(false)} aria-hidden="true" />
          <div className="op-sg-dialog" tabIndex={-1}>
            <button type="button" className="op-sg-close" onClick={() => setSgOpen(false)} aria-label="Close size guide">
              <X size={20} aria-hidden="true" />
            </button>
            <div className="op-sg-eyebrow">{product?.name}</div>
            <h2 className="op-sg-title" id="op-sg-title">
              {str(sizeGuideSection.title, "Size guide")}
            </h2>
            {str(sizeGuideSection.intro) ? <p className="op-sg-lead">{str(sizeGuideSection.intro)}</p> : null}
            <table className="op-sg-table">
              <thead>
                <tr>
                  {csv(sizeGuideSection.columns || "Size, Chest, Length, Sleeve").map((col) => (
                    <th key={col}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sizeRows.map((row, idx) => (
                  <tr key={`${str(row.size)}-${idx}`} className={str(row.size) === (selectedSize || "M") ? "is-highlighted" : undefined}>
                    <td>{str(row.size)}</td>
                    {csv(row.values).map((val, j) => (
                      <td key={`${val}-${j}`}>{val}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {str(sizeGuideSection.fitNotes) ? <p className="op-sg-note">{str(sizeGuideSection.fitNotes)}</p> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
