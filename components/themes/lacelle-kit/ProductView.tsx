"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowIcon, ChevronIcon, MinusIcon, PlusIcon } from "./icons";
import type { PageViewData } from "@/components/themes/shared/pageViews";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useStorefrontShortUrls } from "@/components/storefront/StorefrontHostProvider";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { ProductReviewsPanel } from "@/components/themes/shared/ProductReviewsSlot";
import ProductModifiers, { type ModifierValues } from "@/components/themes/shared/ProductModifiers";
import { list, str, useKitSection } from "@/components/themes/shop-kit/shared";
import { resolvePickedProducts } from "@/lib/themes/catalogPicker";
import { formatPrice } from "@/lib/currency";
import {
  buildProductGallery,
  getCardPrice,
  hasVariants,
  isSoldOut,
  resolveCompareAtPrice,
  resolveInventory,
  resolvePrice,
} from "@/lib/commerce/productUtils";
import { looksLikeHtml, sanitizeProductHtml } from "@/lib/products/sanitizeProductHtml";
import { cartLineId, toCheckoutItem } from "@/lib/commerce/cartLine";
import { resolveModifiers, type ProductModifier } from "@/lib/commerce/modifiers";
import { startCheckout } from "@/lib/commerce/startCheckout";
import { deliveryChoiceNeeded } from "@/lib/shipping/deliveryChoice";
import { getProductReviews } from "@/lib/reviews/getProductReviews";
import { optionGroups } from "@/components/themes/repvale-kit/options";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import {
  buildLacelleBagLine,
  clampProductQuantity,
  isOptionValueInStock,
  startingPickFor,
  variantForPick,
  type PickedOptions,
} from "./bagLine";
import ProductCard from "./ProductCard";
import { LacelleFaqSection } from "./sections";

function resolveProductOwnRowText(product: any, rowTitle: string): string {
  if (!product || !rowTitle) return "";
  const slug = rowTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  const direct = product[slug];
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  const meta = product.metadata;
  if (meta && typeof meta === "object") {
    const val = (meta as Record<string, unknown>)[slug];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "";
}

export default function LacelleProductView({ product }: PageViewData["product"]) {
  const s = useKitSection("product_page");
  const h = useKitSection("header");
  const faq = useKitSection("lacelle_faq");
  const router = useRouter();
  const hostShortUrls = useStorefrontShortUrls();
  const {
    store,
    subdomain,
    products = [],
    currency,
    isPreview,
    reviewsEnabled,
    reviewSummaries,
    cartDrawerConfig,
    checkoutPageActive,
  } = useStorefront();
  const getStoreLink = useStoreLink();
  const { items, addItem, subtotal, total, discount, discountApplies, orderNote } = useCart();
  const { openCart } = useUI();
  const trackRef = useRef<HTMLDivElement>(null);
  const rowButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const cartType = cartDrawerConfig?.cartType ?? "drawer";

  const groups = useMemo(() => optionGroups(product), [product]);
  const [picked, setPicked] = useState<PickedOptions>(() => startingPickFor(product));

  useEffect(() => {
    setPicked(startingPickFor(product));
  }, [product?.id]);

  const variant = useMemo(() => variantForPick(product, picked), [product, picked]);
  const isUnavailable = hasVariants(product) && !variant;
  const soldOut = !isUnavailable && isSoldOut(product, variant);
  const stock = resolveInventory(product, variant);
  const maxQty = Math.min(99, Math.max(1, stock > 0 ? stock : 1));

  const modifierDefs: ProductModifier[] = Array.isArray(product?.product_modifiers) ? product.product_modifiers : [];
  const [modifierValues, setModifierValues] = useState<ModifierValues>({});
  const [modifierError, setModifierError] = useState<string | null>(null);
  const modifierInputs = useMemo(
    () =>
      Object.entries(modifierValues)
        .filter(([, v]) => v !== "" && v !== false)
        .map(([id, value]) => ({ id, value })),
    [modifierValues]
  );
  const resolvedModifiers = useMemo(
    () => resolveModifiers(modifierDefs, modifierInputs),
    [modifierDefs, modifierInputs]
  );

  const basePrice = variant ? resolvePrice(product, variant) : getCardPrice(product).price;
  const compareAt = resolveCompareAtPrice(product, variant);
  const showCompareAt = compareAt !== null && compareAt > basePrice;
  const modifierTotal = resolvedModifiers.ok ? resolvedModifiers.total : 0;
  const unitPrice = basePrice + modifierTotal;

  const gallery = useMemo<string[]>(() => buildProductGallery(product, variant).filter(Boolean), [product, variant]);

  const [qty, setQty] = useState(1);
  const [activeSlide, setActiveSlide] = useState(0);
  const [adding, setAdding] = useState(false);
  const [buyNowLine, setBuyNowLine] = useState<string | null>(null);

  useEffect(() => {
    setQty((prev) => clampProductQuantity(prev, stock));
  }, [stock, variant?.id]);

  // Reset gallery slide and thumbnails whenever the product or chosen option changes.
  useEffect(() => {
    setActiveSlide(0);
    if (trackRef.current) trackRef.current.scrollTo({ left: 0, behavior: "auto" });
  }, [product?.id, variant?.id]);

  // Reset button state if shopper navigates back from Stripe (bfcache restore).
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        setAdding(false);
        setBuyNowLine(null);
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const [reviewsState, setReviewsState] = useState<{ summary: any; reviews: any[]; loaded: boolean }>({
    summary: reviewSummaries?.[product?.id] ?? null,
    reviews: [],
    loaded: false,
  });

  useEffect(() => {
    let active = true;
    if (!reviewsEnabled || !store?.id || !product?.id) {
      setReviewsState({ summary: null, reviews: [], loaded: false });
      return;
    }
    getProductReviews({ storeId: store.id, productId: product.id, enabled: true }).then((res) => {
      if (active) setReviewsState({ summary: res.summary, reviews: res.reviews, loaded: true });
    });
    return () => {
      active = false;
    };
  }, [reviewsEnabled, store?.id, product?.id]);

  const resolvedRows = useMemo(() => {
    return list(s.rows)
      .map((row) => {
        const title = str(row.rowTitle).trim();
        const useOwn = row.rowSource !== false;
        const ownText = useOwn ? resolveProductOwnRowText(product, title) : "";
        const text = ownText || str(row.rowText).trim();
        return {
          title,
          text,
          open: Boolean(row.rowOpen),
        };
      })
      .filter((row) => row.title && row.text);
  }, [s.rows, product]);

  const [openRows, setOpenRows] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(resolvedRows.map((r, i) => [i, r.open]))
  );

  const related = useMemo(() => {
    const limit = Math.max(1, Number(s.relatedLimit ?? 4) || 4);
    const source = str(s.relatedSource, "auto");
    const pickedIds = Array.isArray(s.relatedProductIds) ? (s.relatedProductIds as string[]) : [];
    const categoryId = str(s.relatedCategoryId).trim();
    const others = products.filter((p: any) => p.id !== product?.id);
    if (source === "manual" && pickedIds.length > 0) {
      return resolvePickedProducts(pickedIds, others, { isPreview: Boolean(isPreview) }).items.slice(0, limit);
    }
    if (source === "category" && categoryId) {
      return others.filter((p: any) => p.category_id === categoryId).slice(0, limit);
    }
    return others.slice(0, limit);
  }, [products, product?.id, s.relatedLimit, s.relatedSource, s.relatedProductIds, s.relatedCategoryId, isPreview]);

  const hasBundleOption = groups.some((g) => /bundle/i.test(g.name));
  const soldOutLabel = "soldOutLabel" in s ? str(s.soldOutLabel) : "Sold out";
  const unavailableLabel = str(s.unavailableLabel).trim() || "Unavailable";
  const swipeLabel = str(s.swipeLabel).trim();
  const stickyBtnLabel = str(s.stickyBarLabel).trim() || str(s.addToCartLabel).trim() || "Add to bag";

  function showBag() {
    if (cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  }

  function addSelectionToCart(): boolean {
    if (isUnavailable || soldOut || !product) return false;
    if (!resolvedModifiers.ok) {
      setModifierError(resolvedModifiers.message);
      return false;
    }
    setModifierError(null);
    const line = buildLacelleBagLine(product, variant, {
      quantity: qty,
      modifierSelections: resolvedModifiers.selections,
      modifierKey: resolvedModifiers.key,
      modifierInputs: resolvedModifiers.selections.map((m) => ({ id: m.id, value: modifierValues[m.id] })),
      modifierTotal: resolvedModifiers.total,
    });
    addItem(line);
    return true;
  }

  function handleAdd() {
    if (isUnavailable || soldOut || adding || !product) return;
    if (!addSelectionToCart()) return;
    setAdding(true);
    setTimeout(() => {
      setAdding(false);
      showBag();
    }, 200);
  }

  function handleBuyNow() {
    if (isUnavailable || soldOut || adding || isPreview || !product) return;
    if (!addSelectionToCart()) return;
    if (!resolvedModifiers.ok) return;
    setAdding(true);
    setBuyNowLine(cartLineId(product.id, variant?.id ?? null, resolvedModifiers.key));
  }

  useEffect(() => {
    if (!buyNowLine || !items.some((i) => i.id === buyNowLine)) return;
    setBuyNowLine(null);
    if (checkoutPageActive) {
      setAdding(false);
      router.push(getStoreLink("/checkout"));
      return;
    }
    const storeId = store?.id;
    if (!storeId) {
      setAdding(false);
      showBag();
      return;
    }
    (async () => {
      try {
        const res = await fetch(`/api/headless/stores/${storeId}/shipping-quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((i) => toCheckoutItem(i as any)),
            discount_code: discountApplies ? discount?.code || null : null,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!deliveryChoiceNeeded(data)) {
          const result = await startCheckout({
            storeId,
            subdomain: subdomain || "",
            origin: window.location.origin,
            shortUrls: hostShortUrls && !isPreview,
            items: items as any,
            orderNote: cartDrawerConfig?.orderNoteEnabled ? orderNote || null : null,
            discountCode: discountApplies ? discount?.code || null : null,
            expectedSubtotal: subtotal,
            expectedDiscount: discount && discountApplies ? Math.round((subtotal - total) * 100) / 100 : 0,
            country: data?.ok ? data.dest?.country : null,
            postcode: null,
            shippingRateId: data?.ok ? data.options?.[0]?.rateId : null,
          });
          if (result.kind === "redirect") {
            window.location.href = result.url;
            return;
          }
        }
      } catch {
        // Fall through to the bag view so the shopper can continue.
      }
      setAdding(false);
      showBag();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyNowLine, items]);

  const lengthGuideRowIdx = useMemo(() => {
    const exact = resolvedRows.findIndex((r) => /length\s*guide/i.test(r.title));
    return exact >= 0 ? exact : resolvedRows.findIndex((r) => /length/i.test(r.title));
  }, [resolvedRows]);

  function openLengthGuide(e: React.MouseEvent<HTMLAnchorElement>) {
    if (lengthGuideRowIdx < 0) return;
    e.preventDefault();
    setOpenRows((prev) => ({ ...prev, [lengthGuideRowIdx]: true }));
    requestAnimationFrame(() => {
      const btn = rowButtonRefs.current[lengthGuideRowIdx];
      if (btn) {
        btn.scrollIntoView({ behavior: "smooth", block: "center" });
        btn.focus({ preventScroll: true });
      }
    });
  }

  function scrollToSlide(idx: number) {
    setActiveSlide(idx);
    const track = trackRef.current;
    if (track) track.scrollTo({ left: track.clientWidth * idx, behavior: "smooth" });
  }

  const quantityBlock = (
    <div className="lc-opt">
      <div className="lc-opt-head">
        <strong>{str(s.quantityLabel) || "Quantity"}</strong>
      </div>
      <div className="lc-qty">
        <button
          type="button"
          aria-label="Decrease quantity"
          disabled={qty <= 1}
          onClick={() => setQty((q) => Math.max(1, q - 1))}
        >
          <MinusIcon size={16} />
        </button>
        <span>{qty}</span>
        <button
          type="button"
          aria-label="Increase quantity"
          disabled={qty >= maxQty || soldOut || isUnavailable}
          onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
        >
          <PlusIcon size={16} />
        </button>
      </div>
    </div>
  );

  const primaryDisabled = soldOut || isUnavailable || adding;
  const primaryLabel = isUnavailable
    ? unavailableLabel
    : soldOut
      ? soldOutLabel || "Sold out"
      : adding
        ? str(s.addingLabel) || "Adding..."
        : str(s.addToCartLabel) || "Add to bag";

  const hasReviewsContent = Boolean(reviewsEnabled);

  return (
    <div className="lc-pdp-wrap" data-editor-section={isPreview ? "product_page" : undefined}>
      {s.showBreadcrumb !== false ? (
        <nav className="lc-crumbs" aria-label="Breadcrumb">
          <Link href={getStoreLink("/")}>{str(s.homeLabel) || "Home"}</Link>
          <span aria-hidden="true">/</span>
          <Link href={getStoreLink("/collections/all")}>{str(s.shopLabel) || "Shop"}</Link>
          <span aria-hidden="true">/</span>
          <span>{product?.name}</span>
        </nav>
      ) : null}

      <div className="lc-pdp">
        <div>
          <div className="lc-gal-main">
            <div
              ref={trackRef}
              className="lc-gal-track"
              onScroll={(e) => {
                const el = e.currentTarget;
                if (el.clientWidth > 0) setActiveSlide(Math.round(el.scrollLeft / el.clientWidth));
              }}
            >
              {gallery.map((src, idx) => (
                <div key={`${src}-${idx}`} className="lc-gal-slide">
                  <img src={src} alt={`${product?.name} photo ${idx + 1}`} />
                </div>
              ))}
            </div>
            {s.showPhotoCount !== false && gallery.length > 1 ? (
              <span className="lc-gal-count">
                {activeSlide + 1} / {gallery.length}
              </span>
            ) : null}
          </div>

          {s.showThumbs !== false && gallery.length > 1 ? (
            <div className="lc-thumbs">
              {gallery.map((src, idx) => (
                <button
                  key={`${src}-thumb-${idx}`}
                  type="button"
                  className="lc-thumb"
                  aria-current={activeSlide === idx ? "true" : undefined}
                  aria-label={`View photo ${idx + 1}`}
                  onClick={() => scrollToSlide(idx)}
                >
                  <img src={src} alt="" />
                </button>
              ))}
              {swipeLabel ? (
                <span className="lc-gal-swipe">
                  <span>{swipeLabel}</span>
                  <ArrowIcon size={14} />
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div>
          <h1 className="lc-pdp-title">{product?.name}</h1>
          <p className="lc-pdp-price">
            <span>{formatPrice(unitPrice, currency)}</span>
            {showCompareAt ? <s>{formatPrice(compareAt + modifierTotal, currency)}</s> : null}
          </p>
          {product?.description ? (
            looksLikeHtml(product.description) ? (
              <div
                className="lc-pdp-blurb lc-pdp-blurb-html"
                dangerouslySetInnerHTML={{ __html: sanitizeProductHtml(product.description) }}
              />
            ) : (
              <p className="lc-pdp-blurb">{product.description}</p>
            )
          ) : null}

          {groups.map((group) => {
            const selectedValue = group.values.find((v) => v.id === picked[group.id])?.value ?? "";
            const showGuide = s.showLengthGuide !== false && /length/i.test(group.name) && lengthGuideRowIdx >= 0;
            const isBundle = /bundle/i.test(group.name);
            const optionEl = (
              <div className="lc-opt">
                <div className="lc-opt-head">
                  <strong>{group.name}</strong>
                  <span>
                    {selectedValue || str(s.chooseOptionLabel).replace("{option}", group.name.toLowerCase())}
                    {showGuide && str(s.lengthGuideLabel).trim() ? (
                      <>
                        {" · "}
                        <a
                          href="#lc-pdp-rows"
                          className="lc-view-all"
                          style={{ minHeight: 0 }}
                          onClick={openLengthGuide}
                        >
                          {str(s.lengthGuideLabel)}
                        </a>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className="lc-opt-grid" data-count={group.values.length} data-option={group.name.toLowerCase()}>
                  {group.values.map((val) => {
                    const inStock = isOptionValueInStock(product, picked, group, val.id);
                    return (
                      <button
                        key={val.id}
                        type="button"
                        className="lc-chip"
                        aria-pressed={picked[group.id] === val.id}
                        data-sold-out={!inStock ? "true" : undefined}
                        onClick={() => setPicked((prev) => ({ ...prev, [group.id]: val.id }))}
                      >
                        {val.value}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
            if (isBundle) {
              return (
                <div key={group.id} className="lc-opt-row">
                  {optionEl}
                  {quantityBlock}
                </div>
              );
            }
            return <React.Fragment key={group.id}>{optionEl}</React.Fragment>;
          })}

          {!hasBundleOption ? quantityBlock : null}

          {modifierDefs.length > 0 ? (
            <div className="lc-pdp-modifiers">
              <ProductModifiers
                modifiers={modifierDefs}
                values={modifierValues}
                onChange={(next) => {
                  setModifierValues(next);
                  setModifierError(null);
                }}
                currency={currency}
                error={modifierError}
              />
            </div>
          ) : null}

          <div className="lc-pdp-actions">
            <button
              type="button"
              className="lc-btn lc-btn-dark lc-btn-lg"
              disabled={primaryDisabled}
              onClick={handleAdd}
            >
              {primaryLabel}
            </button>
            {s.showBuyNow !== false && !soldOut && !isUnavailable ? (
              <button
                type="button"
                className="lc-btn lc-btn-outline lc-btn-lg"
                disabled={primaryDisabled || Boolean(isPreview)}
                onClick={handleBuyNow}
              >
                {str(s.buyNowLabel) || "Buy now"}
              </button>
            ) : null}
            {h.showWishlist !== false ? (
              <WishlistButton productId={product.id} variant="inline" className="lc-btn lc-btn-outline lc-btn-lg" />
            ) : null}
          </div>

          {isUnavailable ? (
            <p className="lc-pdp-msg">{str(s.unavailableNote).trim() || "This combination is not available."}</p>
          ) : soldOut && str(s.soldOutNote).trim() ? (
            <p className="lc-pdp-msg">{str(s.soldOutNote)}</p>
          ) : null}

          {resolvedRows.length > 0 ? (
            <div id="lc-pdp-rows" className="lc-acc lc-pdp-acc">
              {resolvedRows.map((row, idx) => {
                const open = Boolean(openRows[idx]);
                return (
                  <div key={`${row.title}-${idx}`} className="lc-acc-item" data-open={open ? "true" : "false"}>
                    <button
                      ref={(el) => {
                        rowButtonRefs.current[idx] = el;
                      }}
                      type="button"
                      className="lc-acc-btn"
                      aria-expanded={open}
                      onClick={() => setOpenRows((prev) => ({ ...prev, [idx]: !open }))}
                    >
                      <span>{row.title}</span>
                      <ChevronIcon size={21} />
                    </button>
                    {open ? <div className="lc-acc-body">{row.text}</div> : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>

      {hasReviewsContent ? (
        <div style={{ marginTop: 48 }}>
          {str(s.reviewsHeading).trim() ? <h2 className="lc-pairs-title">{str(s.reviewsHeading)}</h2> : null}
          <ProductReviewsPanel
            enabled={Boolean(reviewsEnabled)}
            summary={reviewsState.summary}
            reviews={reviewsState.reviews}
            storeId={store?.id}
            storeName={store?.name}
            productId={product?.id}
            productName={product?.name}
            isPreview={Boolean(isPreview)}
            onReviewSubmitted={(rev, status) => {
              if (status === "published") {
                setReviewsState((prev) => {
                  const next = [rev, ...prev.reviews];
                  const avg =
                    Math.round((next.reduce((acc: number, r: any) => acc + r.rating, 0) / next.length) * 10) / 10;
                  return { summary: { average: avg, count: next.length }, reviews: next, loaded: true };
                });
              }
            }}
          />
        </div>
      ) : null}

      {related.length > 0 ? (
        <section className="lc-pairs">
          {str(s.relatedHeading).trim() ? <h2 className="lc-pairs-title">{str(s.relatedHeading)}</h2> : null}
          <div className="lc-grid">
            {related.map((item: any) => (
              <ProductCard key={item.id} product={item} soldOutLabel={soldOutLabel} />
            ))}
          </div>
        </section>
      ) : null}

      {faq.enabled !== false && list(faq.items).length > 0 ? (
        <div className="lc-pdp-faq">
          <EditorSectionMarker sectionId={String(faq.id || "faq")} isPreview={Boolean(isPreview)} section={faq}>
            <LacelleFaqSection section={faq} />
          </EditorSectionMarker>
        </div>
      ) : null}

      {s.stickyBarOnPhone !== false ? (
        <div className="lc-sticky-bar">
          <strong>{formatPrice(unitPrice, currency)}</strong>
          <button
            type="button"
            className="lc-btn lc-btn-dark"
            disabled={primaryDisabled}
            onClick={handleAdd}
          >
            {isUnavailable ? unavailableLabel : soldOut ? soldOutLabel || "Sold out" : stickyBtnLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
