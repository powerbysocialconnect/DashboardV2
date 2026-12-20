"use client";

import React, { useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence, stallHeadlinePrice } from "@/lib/stalls/pricing";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import { StallQRCode, downloadStallQR } from "@/components/themes/stall-kit/StallQRCode";
import { StallReportSheet } from "@/components/themes/stall-kit/StallReportSheet";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import type { StallThemePresetOptions } from "@/components/themes/stall-kit/StallThemeDefinition";
import { NoirEditorialHeader } from "./NoirEditorialHeader";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

interface HomeCard {
  key: string;
  title: string;
  category: string;
  price: number;
  postage: number;
  image: string;
  sold: boolean;
  href: string | null;
  badge?: string;
  colour?: string;
}

export interface NoirEditorialHomeProps {
  preset: StallThemePresetOptions;
  items: StallItemData[];
  sec: (id: string) => SectionRecord;
  pick: (value: unknown, example: string, fromStall?: string) => string;
  link: string;
  itemHref: (item: StallItemData) => string;
  sampleHref: string | null;
}

function NoirPriceBlock({ price, postage }: { price: number; postage: number }) {
  const { stall } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const headline = stallHeadlinePrice(price, currency, bpEnabled);
  return (
    <div className="ne-price-block">
      <strong className="ne-price-main">{headline.formattedAllIn}</strong>
      {bpEnabled ? <span className="ne-price-note">incl. Buyer Protection</span> : null}
      <span className="ne-price-note">
        {postage > 0 ? `+ ${formatStallMoney(poundsToPence(postage), currency)} postage` : "Free postage"}
      </span>
      <span className="ne-price-note">{headline.formattedItem} item price</span>
    </div>
  );
}

export function NoirEditorialHome({
  preset,
  items,
  sec,
  pick,
  link,
  itemHref,
  sampleHref,
}: NoirEditorialHomeProps) {
  const { stall, name, location, avatar, isPreview, isSample, hideBranding, reportLabel, sectionStyle } = useStall();
  const { sample } = preset;

  const [activeCategory, setActiveCategory] = useState("All");
  const [messaging, setMessaging] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [tickerPaused, setTickerPaused] = useState(false);
  const [notice, setNotice] = useState<{ place: string; text: string } | null>(null);

  const address = `https://${link}`;
  const profileSec = sec("profile");
  const heroTitle = str(profileSec.heroTitle) || sample.heroTitle;
  const heroLines = heroTitle.split(/\r?\n/).filter(Boolean);
  const heroFirst = heroLines[0] ?? "AFTER";
  const heroSecond = heroLines.slice(1).join(" ") || "HOURS.";
  const heroSub = str(profileSec.heroSubtitle) || sample.heroSubtitle;
  const heroScript = str(profileSec.heroScript) || "The late edit";
  const heroWatermark = str(profileSec.heroWatermark) || "VA";
  const heroBtnLabel = str(profileSec.heroButtonLabel) || "Shop now";
  const heroBtnUrl = str(profileSec.heroButtonUrl) || "#ne-catalog";
  const bannerImage = str(profileSec.bannerImage) || sample.bannerImage;
  const bio = pick(profileSec.bio, sample.bio, stall?.bio);

  const catalogSec = sec("catalog");
  const catalogHeading = pick(catalogSec.heading, sample.catalogHeading);
  const ownRows = catalogSec.items;
  const sampleRows = (Array.isArray(ownRows) ? ownRows : sample.items) as Array<Record<string, unknown>>;
  const allCards: HomeCard[] = isSample
    ? sampleRows.map((row, i) => ({
        key: `${str(row.id) || "sample"}-${i}`,
        title: str(row.title) || "Sample item",
        category: str(row.category),
        price: Number(row.price) || 0,
        postage: Number(row.postage ?? sample.pinnedPostage),
        image: str(row.image),
        sold: row.sold === true,
        href: sampleHref,
        badge: str(row.condition) === "New in" ? "NEW IN" : str(row.condition) === "Just dropped" ? "JUST DROPPED" : undefined,
        colour: i === 2 ? "Pearl" : i === 3 ? "Graphite" : "Black",
      }))
    : items.map((item) => ({
        key: item.id,
        title: item.title,
        category: item.category,
        price: item.pricePounds,
        postage: item.postagePounds,
        image: item.photos[0] ?? "",
        sold: item.stock <= 0,
        href: itemHref(item),
        badge: item.stock <= 0 ? "SOLD" : undefined,
        colour: item.colours[0] ?? undefined,
      }));

  const categories = [...new Set(allCards.map((c) => c.category).filter(Boolean))];
  const shownCards =
    activeCategory === "All"
      ? allCards
      : allCards.filter((c) => c.category.toLowerCase() === activeCategory.toLowerCase());

  const pinnedSec = sec("pinned_item");
  const pinnedEnabled = pinnedSec.enabled !== false;
  const realPinned = items.find((i) => i.pinned) ?? null;
  const pinnedItem = isSample
    ? {
        title: pick(pinnedSec.title, sample.pinnedTitle),
        meta: str(pinnedSec.meta) || sample.pinnedMeta,
        price: Number(pinnedSec.price ?? sample.pinnedPrice),
        postage: Number(pinnedSec.postage ?? sample.pinnedPostage),
        image: str(pinnedSec.image) || sample.pinnedImage,
        href: sampleHref,
      }
    : realPinned
      ? {
          title: realPinned.title,
          meta: [realPinned.size, realPinned.condition].filter(Boolean).join(" · "),
          price: realPinned.pricePounds,
          postage: realPinned.postagePounds,
          image: realPinned.photos[0] ?? "",
          href: itemHref(realPinned),
        }
      : null;

  const promoSec = sec("promo_banner");
  const promoEnabled = promoSec.enabled !== false;
  const promoScript = str(promoSec.scriptLine) || "Make it an evening";
  const promoHeading = str(promoSec.heading) || "THE NIGHT IS YOURS.";
  const promoButton = str(promoSec.buttonLabel) || "Shop now";
  const promoUrl = str(promoSec.buttonUrl) || "#ne-catalog";
  const promoImage = str(promoSec.image) || "/themes/noir-editorial/banners/midnight-pair.webp";

  const tickerSec = sec("ticker_strip");
  const tickerEnabled = tickerSec.enabled !== false;
  const tickerText = str(tickerSec.text) || "NEW DROPS WEEKLY";
  const tickerSpeed = Math.max(8, Number(tickerSec.speedSeconds) || 24);

  const shareSec = sec("share_stall");
  const shareEnabled = shareSec.enabled !== false;
  const shareHeading = str(shareSec.heading) || "Share this stall";
  const shareQr = isSample ? str(shareSec.qrImage) || sample.qrImage : undefined;

  async function copyLink(place: string) {
    try {
      await navigator.clipboard.writeText(address);
      setNotice({ place, text: "Link copied." });
    } catch {
      setNotice({ place, text: `Copy this link: ${address}` });
    }
  }

  async function shareStall() {
    if (typeof navigator.share !== "function") return copyLink("profile");
    try {
      await navigator.share({ title: name, url: address });
    } catch {
      // cancelled
    }
  }

  return (
    <div className="ne-page">
      <NoirEditorialHeader
        categories={categories}
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
        onShare={shareStall}
      />

      {/* ─── Hero Campaign Banner (1600×520 upload slot) ──────────────────── */}
      <section
        className="ne-hero"
        data-pc-section="profile"
        data-editor-section={isPreview ? "profile" : undefined}
      >
        <img src={bannerImage} alt={`${name} campaign`} className="ne-hero-img" />
        {heroWatermark ? (
          <span className="ne-hero-watermark" aria-hidden="true">
            {heroWatermark}
          </span>
        ) : null}
        <div className="ne-hero-copy">
          <span className="ne-eyebrow">{name}</span>
          <h1 className="ne-hero-title">
            <span>{heroFirst}</span>
            <em>{heroSecond}</em>
          </h1>
          <p className="ne-hero-script">{heroScript}</p>
          <p className="ne-hero-sub">{heroSub}</p>
          <a href={heroBtnUrl} className="ne-btn ne-btn-outline ne-hero-cta">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
            <span>{heroBtnLabel}</span>
          </a>
        </div>
      </section>

      {/* ─── Seller Strip ─────────────────────────────────────────────────── */}
      <section className="ne-seller-strip" style={sectionStyle("profile")}>
        <div className="ne-seller-left">
          <div className="ne-seller-mark">
            {avatar ? <img src={avatar} alt={name} /> : <span>{name.charAt(0).toUpperCase()}</span>}
          </div>
          <div>
            <h2 className="ne-seller-name">{name}</h2>
            <p className="ne-seller-meta">
              {location || "Leeds, UK"} · {stall?.trader ? "Trader seller" : "Individual seller"}
            </p>
          </div>
        </div>
        <p className="ne-seller-bio">{bio}</p>
        <div className="ne-seller-actions">
          <button type="button" className="ne-btn ne-btn-outline" onClick={() => setMessaging(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Message</span>
          </button>
          <button type="button" className="ne-btn ne-btn-outline" onClick={shareStall}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="18" cy="5" r="2.5" />
              <circle cx="6" cy="12" r="2.5" />
              <circle cx="18" cy="19" r="2.5" />
              <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
            </svg>
            <span>Share</span>
          </button>
        </div>
        {notice?.place === "profile" ? <p className="ne-inline-note" role="status">{notice.text}</p> : null}
      </section>

      {/* ─── Pinned Item ──────────────────────────────────────────────────── */}
      {pinnedEnabled && pinnedItem ? (
        <section
          className="ne-pinned-wrap"
          data-pc-section="pinned_item"
          data-editor-section={isPreview ? "pinned_item" : undefined}
          style={sectionStyle("pinned_item")}
        >
          <div className="ne-pinned">
            <div className="ne-pinned-media">
              <StallPhoto src={pinnedItem.image} alt={pinnedItem.title} />
            </div>
            <div className="ne-pinned-copy">
              <span className="ne-eyebrow">Pinned item</span>
              <h2 className="ne-pinned-title">{pinnedItem.title}</h2>
              {pinnedItem.meta ? <p className="ne-pinned-meta">{pinnedItem.meta}</p> : null}
              <NoirPriceBlock price={pinnedItem.price} postage={pinnedItem.postage} />
              {pinnedItem.href ? (
                <a href={pinnedItem.href} className="ne-btn ne-btn-primary ne-pinned-cta">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                  <span>View item</span>
                </a>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* ─── New In Grid ──────────────────────────────────────────────────── */}
      <section
        id="ne-catalog"
        className="ne-catalog"
        data-pc-section="catalog"
        data-editor-section={isPreview ? "catalog" : undefined}
        style={sectionStyle("catalog")}
      >
        <div className="ne-catalog-head">
          <div className="ne-rule-title">
            <span className="ne-rule" />
            <h2 className="ne-catalog-title">{catalogHeading}</h2>
            <span className="ne-rule" />
          </div>
          <div className="ne-cat-links" role="tablist" aria-label="Filter items">
            {["All", ...categories].map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat}
                className={`ne-cat-link${activeCategory === cat ? " is-active" : ""}`}
                onClick={() => setActiveCategory(cat)}
              >
                {cat === "All" ? "All items" : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="ne-grid">
          {shownCards.map((c) => {
            const inner = (
              <>
                <div className="ne-card-media">
                  <StallPhoto src={c.image} alt={c.title} />
                  {c.badge ? <span className={`ne-badge${c.sold ? " is-sold" : ""}`}>{c.badge}</span> : null}
                </div>
                <h3 className="ne-card-title">{c.title}</h3>
                <NoirPriceBlock price={c.price} postage={c.postage} />
                {c.colour ? (
                  <p className="ne-card-colour">
                    <span className="ne-colour-dot" aria-hidden="true" />
                    <span>{c.colour}</span>
                  </p>
                ) : null}
              </>
            );
            return c.href ? (
              <a key={c.key} href={c.href} className="ne-card">
                {inner}
              </a>
            ) : (
              <div key={c.key} className="ne-card">
                {inner}
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── Second Campaign Banner (1600×520 upload slot) ────────────────── */}
      {(() => {
        if (!promoEnabled) return null;
        switch ("stall_promo_banner") {
          case "stall_promo_banner":
            return (
              <section
                className="ne-promo"
                data-pc-section="promo_banner"
                data-editor-section={isPreview ? "promo_banner" : undefined}
                style={sectionStyle("promo_banner")}
              >
                <img src={promoImage} alt={promoHeading} className="ne-promo-img" />
                <div className="ne-promo-copy">
                  <p className="ne-promo-script">{promoScript}</p>
                  <h2 className="ne-promo-title">{promoHeading}</h2>
                  <a href={promoUrl} className="ne-btn ne-btn-outline ne-promo-cta">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                    <span>{promoButton}</span>
                  </a>
                </div>
              </section>
            );
          default:
            return null;
        }
      })()}

      {/* ─── Ticker Strip (editable, pauseable, reduced-motion safe) ──────── */}
      {(() => {
        if (!tickerEnabled) return null;
        switch ("stall_ticker_strip") {
          case "stall_ticker_strip":
            return (
              <div
                className={`ne-ticker${tickerPaused ? " is-paused" : ""}`}
                data-pc-section="ticker_strip"
                data-editor-section={isPreview ? "ticker_strip" : undefined}
                style={{ "--ne-ticker-speed": `${tickerSpeed}s` } as React.CSSProperties}
                onClick={() => setTickerPaused((v) => !v)}
                role="marquee"
                aria-label={tickerText}
              >
                <div className="ne-ticker-track">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <span key={i}>{tickerText.toUpperCase()}</span>
                  ))}
                </div>
              </div>
            );
          default:
            return null;
        }
      })()}

      {/* ─── Share Block ──────────────────────────────────────────────────── */}
      {shareEnabled ? (
        <section
          className="ne-share"
          data-pc-section="share_stall"
          data-editor-section={isPreview ? "share_stall" : undefined}
          style={sectionStyle("share_stall")}
        >
          <div className="ne-share-left">
            <div className="ne-qr-box">
              <StallQRCode url={address} fallbackImageSrc={shareQr} alt={`QR code for ${name}`} />
            </div>
            <div>
              <h2 className="ne-share-title">{shareHeading}</h2>
              <p className="ne-share-sub">Scan to open {name}.</p>
            </div>
          </div>
          <div className="ne-share-actions">
            <button
              type="button"
              className="ne-btn ne-btn-outline"
              onClick={() => downloadStallQR(address, name.toLowerCase().replace(/\s+/g, "-"), shareQr)}
            >
              Download QR
            </button>
            <button type="button" className="ne-btn ne-btn-outline" onClick={() => copyLink("share")}>
              Copy link
            </button>
          </div>
          {notice?.place === "share" ? <p className="ne-inline-note" role="status">{notice.text}</p> : null}
          <button type="button" className="ne-report-link" onClick={() => setReportOpen(true)}>
            {reportLabel}
          </button>
        </section>
      ) : null}

      <footer
        className="ne-footer"
        data-pc-section="footer"
        data-editor-section={isPreview ? "footer" : undefined}
        style={sectionStyle("footer")}
      >
        <span>{name}</span>
        {!hideBranding ? (
          <span>
            Made with{" "}
            <a href="https://www.pixeocommerce.com" target="_blank" rel="noopener noreferrer">
              PixeoCommerce
            </a>
          </span>
        ) : null}
      </footer>

      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
      <StallReportSheet open={reportOpen} onClose={() => setReportOpen(false)} title={reportLabel} />
    </div>
  );
}
