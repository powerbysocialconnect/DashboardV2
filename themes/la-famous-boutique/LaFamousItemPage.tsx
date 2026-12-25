"use client";

import React, { useRef, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallItemFreePostage } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet, type ContactMode } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto, StallSaleBadge } from "@/components/themes/stall-kit/StallParts";
import { StallVariantPicker, useStallVariant } from "@/components/themes/stall-kit/StallVariantPicker";
import type { StallItemReview } from "@/components/themes/stall-kit/StallItemPage";
import type { StallAcceptedOffer } from "@/lib/stalls/itemChoice";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import { LFB_SAMPLE_PRODUCTS } from "./definition";
import {
  buildStallCategoryHref,
  formatLfbCardPrice,
  formatLfbSizeMeta,
  resolveLfbItemSizes,
} from "./hypeAndLooks";
import { LaFamousFooter, LaFamousHeader } from "./LaFamousChrome";
import { LaFamousItemReviews } from "./LaFamousItemReviews";
import { LfbIcon } from "./icons";
import { lfbSectionAttrs } from "./sectionColours";
import { useLfbWishlist } from "./useLfbWishlist";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";

const BASE = "/themes/la-famous-boutique";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export interface LaFamousItemPageProps {
  item: StallItemData;
  soldOutSizes?: string[];
  colours?: Array<{ name: string; hex: string }>;
  similarItems: Array<{
    id: string;
    title: string;
    pricePounds: number;
    priceFrom?: boolean;
    image: string;
    href: string;
  }>;
  categories: StallCategoryNode[];
  sec: (id: string) => SectionRecord;
  itemHref: (item: StallItemData) => string;
  cartHref: string;
  isNew?: boolean;
  isSampleView?: boolean;
  acceptedOffer?: StallAcceptedOffer | null;
  reviews?: StallItemReview[];
}

export function LaFamousItemPage({
  item,
  soldOutSizes = [],
  colours = [],
  similarItems,
  categories,
  sec,
  cartHref,
  isNew = false,
  isSampleView = false,
  acceptedOffer = null,
  reviews,
}: LaFamousItemPageProps) {
  const { stall, name, cart, postage, homeHref, isPreview, isDemo, isSample, sectionStyle } = useStall();
  const catalogAttrs = lfbSectionAttrs(sectionStyle("catalog"));
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;

  const annSec = sec("announcement_bar");
  const hdrSec = sec("header");
  const profSec = sec("profile");
  const catSec = sec("catalog");
  const itemSec = sec("item_page");
  const deliveryReturnsText = str(itemSec.deliveryReturns);
  const descriptionText = (item.description ?? "").trim();
  const careText = (item.careNotes ?? "").trim();
  const showDetails = isSample || Boolean(descriptionText);
  const showCare = isSample || Boolean(careText);

  const hasVariants = Boolean(item.variants?.length && item.options?.length);
  const [photoIdx, setPhotoIdx] = useState(0);
  const choice = useStallVariant(item, {
    acceptedOffer,
    onPhoto: (idx) => setPhotoIdx(idx),
  });
  const photos =
    hasVariants && choice.view.photos.length > 0
      ? choice.view.photos
      : item.photos.length > 0
        ? item.photos
        : [];
  const safePhotoIdx = photoIdx >= 0 && photoIdx < photos.length ? photoIdx : 0;
  const sizes = resolveLfbItemSizes(item, isSample);
  const sizeHeading = item.sizeLabel?.trim() || "Size";
  const [selectedSize, setSelectedSize] = useState(
    sizes.length === 1 ? sizes[0] : ""
  );
  const [selectedColour, setSelectedColour] = useState(colours[0]?.name ?? "");
  const wishlist = useLfbWishlist();
  const wished = wishlist.has(item.id);
  const [sizeError, setSizeError] = useState("");
  const choicesRef = useRef<HTMLDivElement | null>(null);
  const [openAcc, setOpenAcc] = useState<"details" | "delivery" | "care" | null>(
    showDetails ? "details" : "delivery"
  );
  const [contactMode, setContactMode] = useState<ContactMode | null>(null);
  const [demoNotice, setDemoNotice] = useState("");
  const soldOut = new Set(soldOutSizes);

  function revealChoicesError(message: string) {
    setSizeError(message);
    if (typeof window === "undefined") return;
    requestAnimationFrame(() => {
      const el = choicesRef.current;
      if (!el) return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    });
  }

  const sold = hasVariants ? choice.view.sold : item.stock <= 0;
  const buyDisabled = sold || isSampleView;
  const heldOffer = hasVariants ? choice.view.offer : acceptedOffer;
  const effectivePricePounds = hasVariants
    ? choice.view.pricePounds
    : acceptedOffer
      ? acceptedOffer.pricePence / 100
      : item.pricePounds;
  const wasPounds = hasVariants
    ? choice.view.wasPounds
    : acceptedOffer
      ? item.pricePounds
      : item.wasPounds;
  const freePostage = !sold && stallItemFreePostage({ ...item, pricePounds: effectivePricePounds }, postage);
  const activeSale = hasVariants ? choice.view.sale : item.sale;
  const priceLabel = formatStallMoney(poundsToPence(effectivePricePounds), currency);
  const logoLight = str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`;
  const logoDark = str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`;
  const sizeGuideText = str(catSec.sizeGuideText);
  const makeOfferLabel = str(catSec.makeOfferLabel) || "Make an offer";

  function addToBag() {
    if (buyDisabled) return;
    if (hasVariants) {
      if (choice.prompt) {
        revealChoicesError(choice.prompt);
        return;
      }
      setSizeError("");
      cart.add(choice.cartLine());
      cart.setOpen(true);
      return;
    }
    if (sizes.length > 1 && !selectedSize) {
      revealChoicesError(`Pick a ${sizeHeading.toLowerCase()} first.`);
      return;
    }
    const effectiveSize = sizes.length === 1 ? sizes[0] : selectedSize;
    cart.add({
      id: item.id,
      name: item.title,
      pricePounds: effectivePricePounds,
      postagePounds: item.postagePounds,
      image: photos[0] ?? "",
      meta: [selectedColour, formatLfbSizeMeta(effectiveSize, sizeHeading)].filter(Boolean).join(" / "),
      quantity: 1,
      oneOfOne: item.oneOfOne,
      digital: item.digital,
      freePostage: item.freePostage,
      stock: acceptedOffer ? 1 : item.stock,
      ...(acceptedOffer ? { offerToken: acceptedOffer.token, offerExpiresAt: acceptedOffer.expiresAt } : {}),
    });
    cart.setOpen(true);
  }

  return (
    <div id="top">
      <LaFamousHeader
        logoLight={logoLight}
        announcementOn={annSec.enabled !== false}
        announcementText={str(annSec.text)}
        announcementLink={str(annSec.link) || str(annSec.linkUrl)}
        announcementBg={str(annSec.backgroundColor) || undefined}
        announcementTextColor={str(annSec.textColor) || undefined}
        tabLabel={str(hdrSec.tabLabel) || (isSample ? "WOMEN" : "")}
        searchPlaceholder={str(hdrSec.searchPlaceholder) || "Search dresses, sets and more"}
        categories={categories}
        activeCategory={item.categoryId || item.category || ""}
        onSelectCategory={(cat) => {
          window.location.href = buildStallCategoryHref(homeHref, isPreview, cat);
        }}
        showPromoAd={hdrSec.showPromoAd !== false}
        promoImageUrl={str(hdrSec.promoImageUrl) || `${BASE}/img/navigation/dresses-promo.jpg`}
        promoHeading={str(hdrSec.promoHeading) || "The Occasion Edit"}
        promoLabel={str(hdrSec.promoLabel) || "Shop Dresses"}
        promoLink={str(hdrSec.promoLink) || "#lfb-arrivals"}
        promoAlt={str(hdrSec.promoAlt) || "Champagne satin dress on a rose backdrop"}
        searchHits={(q) =>
          LFB_SAMPLE_PRODUCTS.filter((p) => p.title.toLowerCase().includes(q.toLowerCase())).map((p) => ({
            id: p.id,
            title: p.title,
            priceLabel: formatStallMoney(poundsToPence(p.price), currency),
            image: p.image,
            href: homeHref,
          }))
        }
        homeHref={homeHref}
        cartHref={cartHref}
        stallName={name}
        profileSocials={profSec.socials}
        messageLabel={str(hdrSec.messageLabel) || "Message us"}
        onMessageSeller={() => (isDemo ? setDemoNotice(DEMO_STALL_NOTE) : setContactMode("message"))}
      />

      <main
        className="lfb-main lfb-item-main"
        data-pc-section="catalog"
        data-editor-section={isPreview ? "catalog" : undefined}
        data-own-bg={catalogAttrs["data-own-bg"]}
        data-own-bg-dark={catalogAttrs["data-own-bg-dark"]}
        data-own-ink={catalogAttrs["data-own-ink"]}
        style={{ paddingBottom: 80, ...catalogAttrs.style }}
      >
        <nav className="lfb-crumb" aria-label="Breadcrumb">
          {item.category ? (
            <>
              <a href={buildStallCategoryHref(homeHref, isPreview, item.categoryId || item.category)}>
                {item.category}
              </a>
              <span> / </span>
            </>
          ) : isSample ? (
            <>
              <span>Dresses</span>
              <span> / </span>
            </>
          ) : null}
          <span aria-current="page">{item.title}</span>
        </nav>

        <div
          className="lfb-pd"
          data-pc-section="catalog"
          data-editor-section={isPreview ? "catalog" : undefined}
          {...lfbSectionAttrs(sectionStyle("catalog"))}
        >
          <div className="lfb-gal">
            {photos.length > 1 ? (
              <div className="lfb-thumbs">
                {photos.map((src, i) => (
                  <button
                    key={`${src}-${i}`}
                    type="button"
                    className="lfb-thumb"
                    aria-current={i === safePhotoIdx ? "true" : undefined}
                    onClick={() => setPhotoIdx(i)}
                  >
                    <img
                      src={src}
                      srcSet={stallPhotoSrcSet(src)}
                      sizes={stallPhotoSrcSet(src) ? "80px" : undefined}
                      alt={`${item.title} view ${i + 1}`}
                      width={80}
                      height={107}
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                ))}
              </div>
            ) : null}

            <div className="lfb-stage">
              <div className="lfb-track">
                <StallPhoto
                  src={photos[safePhotoIdx] ?? photos[0] ?? ""}
                  alt={item.title}
                  sizes="(max-width: 767px) 100vw, 50vw"
                  width={900}
                  height={1200}
                  loading="eager"
                  decoding="sync"
                  fetchPriority="high"
                />
              </div>
              {isNew ? <span className="lfb-tag">{str(catSec.newTagLabel) || "NEW"}</span> : null}
              {photos.length > 1 ? (
                <>
                  <button
                    type="button"
                    className="lfb-arr lfb-arr-l"
                    aria-label="Previous photo"
                    onClick={() => setPhotoIdx((safePhotoIdx - 1 + photos.length) % photos.length)}
                  >
                    <LfbIcon name="arrow-left" />
                  </button>
                  <button
                    type="button"
                    className="lfb-arr lfb-arr-r"
                    aria-label="Next photo"
                    onClick={() => setPhotoIdx((safePhotoIdx + 1) % photos.length)}
                  >
                    <LfbIcon name="arrow-right" />
                  </button>
                </>
              ) : null}
              {photos.length > 0 ? (
                <span className="lfb-pg">
                  {safePhotoIdx + 1} / {photos.length}
                </span>
              ) : null}
            </div>
          </div>

          <div className="lfb-buy">
            <div className="lfb-buy-t">
              <h1>{item.title}</h1>
              <button
                type="button"
                className="lfb-ib"
                aria-label="Share item"
                onClick={() => navigator.clipboard?.writeText(window.location.href).catch(() => {})}
              >
                <LfbIcon name="share" />
              </button>
            </div>
            <p className="lfb-buy-p">
              {heldOffer && !sold ? (
                <span className="lfb-offer-held" role="status">
                  Your accepted price, held until{" "}
                  <time dateTime={heldOffer.expiresAt} suppressHydrationWarning>
                    {new Intl.DateTimeFormat("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(heldOffer.expiresAt))}
                  </time>
                </span>
              ) : null}
              {!heldOffer ? <StallSaleBadge sale={activeSale} /> : null}
              <span>{hasVariants && choice.view.from ? `From ${priceLabel}` : priceLabel}</span>
              {wasPounds && wasPounds > effectivePricePounds ? (
                <s className="lfb-was-p">{formatStallMoney(poundsToPence(wasPounds), currency)}</s>
              ) : null}
              {freePostage ? <span className="lfb-free-post">Free postage</span> : null}
              {item.oneOfOne || item.digital || sold || hasVariants ? (
                <span className="lfb-item-flags">
                  {item.oneOfOne ? <span className="lfb-item-badge is-one">One of one</span> : null}
                  {hasVariants ? (
                    <span className="lfb-item-badge is-stock">{choice.view.stockLabel}</span>
                  ) : sold ? (
                    <span className="lfb-item-badge is-sold">Sold</span>
                  ) : null}
                  {item.digital ? <span className="lfb-item-badge is-quiet">Digital download</span> : null}
                </span>
              ) : null}
              {bpEnabled ? (
                <span className="lfb-buy-p-bp" style={{ display: "block", marginTop: 2, font: "400 12px/16px Arial, sans-serif", color: "var(--lfb-text2)" }}>
                  Buyer Protection available at checkout
                </span>
              ) : null}
            </p>

            {hasVariants ? (
              <div ref={choicesRef} className="lfb-choices-wrap">
                <StallVariantPicker
                  options={choice.view.options}
                  onPick={(opt, val) => {
                    setSizeError("");
                    choice.pick(opt, val);
                  }}
                />
                {sizeError ? (
                  <p className="lfb-size-e" role="alert">
                    {sizeError}
                  </p>
                ) : null}
              </div>
            ) : (
              <>
                {colours.length > 0 ? (
                  <div className="lfb-buy-c">
                    <p>Colour: {selectedColour}</p>
                    <div className="lfb-sws">
                      {colours.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          className={`lfb-sw${selectedColour === c.name ? " is-on" : ""}`}
                          aria-label={c.name}
                          aria-pressed={selectedColour === c.name}
                          onClick={() => setSelectedColour(c.name)}
                        >
                          <span style={{ background: c.hex }} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {sizes.length > 1 ? (
                  <div ref={choicesRef} className="lfb-choices-wrap">
                    <div className="lfb-size-h">
                      <p>{sizeHeading}{selectedSize ? `: ${selectedSize}` : ""}</p>
                      {sizeGuideText ? <span className="lfb-lk">{sizeGuideText}</span> : null}
                    </div>
                    <div className="lfb-sizes" style={{ "--n": Math.min(sizes.length, 8) } as React.CSSProperties}>
                      {sizes.map((s) => {
                        const isOut = soldOut.has(s);
                        const isOn = selectedSize === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            disabled={isOut}
                            aria-pressed={isOn}
                            className={`lfb-size${isOn ? " is-on" : ""}${isOut ? " is-out" : ""}`}
                            onClick={() => {
                              setSelectedSize(s);
                              setSizeError("");
                            }}
                          >
                            {s}
                          </button>
                        );
                      })}
                    </div>
                    {sizeError ? (
                      <p className="lfb-size-e" role="alert">
                        {sizeError}
                      </p>
                    ) : null}
                  </div>
                ) : sizes.length === 1 ? (
                  <p className="lfb-size-meta">{formatLfbSizeMeta(sizes[0], sizeHeading)}</p>
                ) : null}
              </>
            )}

            <div className="lfb-buy-a">
              <button type="button" className="lfb-btn" disabled={buyDisabled} onClick={addToBag}>
                {isSampleView
                  ? "SAMPLE ITEM"
                  : sold
                    ? (hasVariants ? choice.view.stockLabel.toUpperCase() : "SOLD")
                    : "ADD TO BAG"}
              </button>
              {wishlist.enabled ? (
                <button
                  type="button"
                  className="lfb-wr"
                  aria-pressed={wished}
                  aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
                  onClick={() => wishlist.toggle(item.id)}
                >
                  <LfbIcon name={wished ? "heart-full" : "heart"} />
                </button>
              ) : null}
            </div>
            {isSampleView ? (
              <p className="lfb-item-note" role="status">
                Sample item — buying is not available on this stall yet.
              </p>
            ) : null}
            {!isSampleView && (hasVariants ? choice.contactItem.acceptOffers : item.acceptOffers) && !sold && !heldOffer ? (
              <button
                type="button"
                className="lfb-btn lfb-btn-line lfb-offer-btn"
                onClick={() => {
                  if (isDemo) return setDemoNotice(DEMO_STALL_NOTE);
                  if (hasVariants && choice.prompt) {
                    revealChoicesError(choice.prompt);
                    return;
                  }
                  setContactMode("offer");
                }}
              >
                {makeOfferLabel}
              </button>
            ) : null}

            <div className="lfb-infs">
              <p>
                <LfbIcon name="truck-delivery" />
                <span>UK delivery options at checkout</span>
              </p>
              <p>
                <LfbIcon name="package" />
                <span>See delivery and returns information</span>
              </p>
              {demoNotice ? <p className="lfb-item-note" role="status">{demoNotice}</p> : null}
            </div>

            <div
              className="lfb-accs"
              data-pc-section="item_page"
              data-editor-section={isPreview ? "item_page" : undefined}
              {...lfbSectionAttrs(sectionStyle("item_page"))}
            >
              {showDetails ? (
                <div className="lfb-acc">
                  <button
                    type="button"
                    aria-expanded={openAcc === "details"}
                    onClick={() => setOpenAcc(openAcc === "details" ? null : "details")}
                  >
                    <span>Product Details</span>
                    <LfbIcon name="chevron-down" />
                  </button>
                  {openAcc === "details" ? (
                    <p>{descriptionText || "Details added by the stall owner."}</p>
                  ) : null}
                </div>
              ) : null}
              <div className="lfb-acc">
                <button
                  type="button"
                  aria-expanded={openAcc === "delivery"}
                  onClick={() => setOpenAcc(openAcc === "delivery" ? null : "delivery")}
                >
                  <span>Delivery &amp; Returns</span>
                  <LfbIcon name="chevron-down" />
                </button>
                {openAcc === "delivery" ? (
                  <p>
                    {deliveryReturnsText ||
                      (bpEnabled
                        ? "UK delivery options and Buyer Protection appear at checkout."
                        : "UK delivery options and returns details appear at checkout.")}
                  </p>
                ) : null}
              </div>
              {showCare ? (
                <div className="lfb-acc">
                  <button
                    type="button"
                    aria-expanded={openAcc === "care"}
                    onClick={() => setOpenAcc(openAcc === "care" ? null : "care")}
                  >
                    <span>Fabric &amp; Care</span>
                    <LfbIcon name="chevron-down" />
                  </button>
                  {openAcc === "care" ? (
                    <p>{careText || "Sample care note: the stall owner adds fabric and washing details here."}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {!isSampleView ? <LaFamousItemReviews productId={item.id} initialReviews={reviews} /> : null}

        {similarItems.length > 0 ? (
          <section
            className="lfb-sec lfb-sim"
            data-pc-section="catalog"
            data-editor-section={isPreview ? "catalog" : undefined}
            {...lfbSectionAttrs(sectionStyle("catalog"))}
          >
            <div className="lfb-sec-h">
              <h2>Shop Similar</h2>
              <a href={buildStallCategoryHref(homeHref, isPreview, item.categoryId || item.category || "")} className="lfb-lk">
                VIEW {(item.category || "DRESSES").toUpperCase()}
              </a>
            </div>
            <div className="lfb-cards lfb-rail">
              {similarItems.map((s) => (
                <article key={s.id} className="lfb-card">
                  <div className="lfb-card-m">
                    <a href={s.href}>
                      <img
                        src={s.image}
                        srcSet={stallPhotoSrcSet(s.image)}
                        sizes={stallPhotoSrcSet(s.image) ? "(max-width: 767px) 50vw, 25vw" : undefined}
                        alt={s.title}
                        width={600}
                        height={800}
                        loading="lazy"
                        decoding="async"
                      />
                    </a>
                  </div>
                  <a href={s.href} className="lfb-card-t">
                    {s.title}
                  </a>
                  <p className="lfb-card-p">
                    {formatLfbCardPrice(s.pricePounds, s.priceFrom, (p) =>
                      formatStallMoney(poundsToPence(p), currency)
                    )}
                  </p>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <div className="lfb-pin">
        <button type="button" className="lfb-btn" disabled={buyDisabled} onClick={addToBag}>
          {isSampleView
            ? "SAMPLE ITEM"
            : sold
              ? (hasVariants ? choice.view.stockLabel.toUpperCase() : "SOLD")
              : `ADD TO BAG · ${hasVariants && choice.view.from ? `From ${priceLabel}` : priceLabel}`}
        </button>
        {wishlist.enabled ? (
          <button
            type="button"
            className="lfb-wr"
            aria-pressed={wished}
            aria-label={wished ? "Remove from wishlist" : "Save to wishlist"}
            onClick={() => wishlist.toggle(item.id)}
          >
            <LfbIcon name={wished ? "heart-full" : "heart"} />
          </button>
        ) : null}
      </div>

      <LaFamousFooter
        logoDark={logoDark}
        stallName={name}
        profileSocials={profSec.socials}
        reportLabel="Report item"
        productId={item.id}
        showShare={sec("footer").showShare !== false && sec("share_stall").enabled !== false}
        shareLabel={str(sec("footer").shareLabel) || (str(sec("share_stall").heading) || "Share this stall").replace("{name}", name)}
        shareCopyLabel={str(sec("footer").shareCopyLabel) || str(sec("share_stall").copyLabel) || "Copy link"}
        shareDownloadLabel={str(sec("footer").shareDownloadLabel) || str(sec("share_stall").downloadLabel) || "Download QR"}
      />
      <StallContactSheet
        mode={contactMode}
        onClose={() => setContactMode(null)}
        item={hasVariants ? choice.contactItem : item}
        onResume={hasVariants ? choice.selectVariant : undefined}
      />
    </div>
  );
}
