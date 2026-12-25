"use client";

import React, { useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallItemFreePostage } from "@/lib/stalls/shipping";
import { DEMO_STALL_NOTE, useStall } from "@/components/themes/stall-kit/StallContext";
import { StallContactSheet } from "@/components/themes/stall-kit/StallContactSheet";
import { StallPhoto, StallSaleBadge } from "@/components/themes/stall-kit/StallParts";
import { StallShopPage } from "@/components/themes/stall-kit/StallShopPage";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import { LFB_SAMPLE_PRODUCTS } from "./definition";
import { buildStallCategoryHref, formatLfbCardPrice } from "./hypeAndLooks";
import { LaFamousFooter, LaFamousHeader } from "./LaFamousChrome";
import { LfbIcon } from "./icons";
import { lfbSectionAttrs } from "./sectionColours";
import { useLfbWishlist } from "./useLfbWishlist";

const BASE = "/themes/la-famous-boutique";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const bool = (v: unknown, fallback = true) => (typeof v === "boolean" ? v : fallback);

export interface LaFamousShopPageProps {
  items: StallItemData[];
  categories: StallCategoryNode[];
  sec: (id: string) => SectionRecord;
  itemHref: (item: StallItemData) => string;
  cartHref: string;
  initialCategory?: string;
}

export function LaFamousShopPage({
  items,
  categories,
  sec,
  itemHref,
  cartHref,
  initialCategory = "",
}: LaFamousShopPageProps) {
  const { stall, postage, name, isDemo, homeHref, isSample, isPreview, sectionStyle } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const wishlist = useLfbWishlist();
  const [messaging, setMessaging] = useState(false);
  const [demoNotice, setDemoNotice] = useState("");

  const annSec = sec("announcement_bar");
  const hdrSec = sec("header");
  const profSec = sec("profile");
  const shopSec = sec("shop_page");
  const footerSec = sec("footer");
  const shareSec = sec("share_stall");

  const logoLight = str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`;
  const logoDark = str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`;

  const displayItems: StallItemData[] =
    isSample || items.length === 0
      ? LFB_SAMPLE_PRODUCTS.map((p) => ({
          id: p.id,
          handle: p.id,
          title: p.title,
          category: p.category,
          pricePounds: p.price,
          wasPounds: null,
          postagePounds: 3.95,
          postageService: "UK Standard",
          stock: 10,
          oneOfOne: false,
          acceptOffers: true,
          digital: false,
          pinned: false,
          sizes: p.sizes,
          colours: p.colours.map((c) => c.name),
          size: "S",
          condition: "New",
          facts: [],
          description: p.details,
          photos: p.gallery ?? [p.image],
        }))
      : items;

  const heading = str(shopSec.heading) || str(shopSec.navLabel) || "Shop all";
  const showSort = bool(shopSec.showSort, true);
  const pageSize = typeof shopSec.pageSize === "number" && shopSec.pageSize > 0 ? shopSec.pageSize : 24;

  return (
    <div id="top" className="lfb-shop-shell">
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
        activeCategory={initialCategory}
        onSelectCategory={(cat) => {
          window.location.href = buildStallCategoryHref(homeHref, isPreview, cat);
        }}
        showPromoAd={bool(hdrSec.showPromoAd, true)}
        promoImageUrl={str(hdrSec.promoImageUrl) || `${BASE}/img/navigation/dresses-promo.jpg`}
        promoHeading={str(hdrSec.promoHeading) || "The Occasion Edit"}
        promoLabel={str(hdrSec.promoLabel) || "Shop Dresses"}
        promoLink={str(hdrSec.promoLink) || "#lfb-arrivals"}
        promoAlt={str(hdrSec.promoAlt) || "Champagne satin dress on a rose backdrop"}
        searchHits={(q) =>
          displayItems
            .filter((p) => p.title.toLowerCase().includes(q.toLowerCase()))
            .map((p) => ({
              id: p.id,
              title: p.title,
              priceLabel: formatLfbCardPrice(p.pricePounds, p.priceFrom, (pounds) =>
                formatStallMoney(poundsToPence(pounds), currency)
              ),
              image: p.photos[0] ?? "",
              href: itemHref(p),
            }))
        }
        homeHref={homeHref}
        cartHref={cartHref}
        stallName={name}
        profileSocials={profSec.socials}
        messageLabel={str(hdrSec.messageLabel) || "Message us"}
        shopNavLabel={str(shopSec.navLabel) || "Shop all"}
        onMessageSeller={() => (isDemo ? setDemoNotice(DEMO_STALL_NOTE) : setMessaging(true))}
      />

      <main
        className="lfb-main lfb-shop-main"
        data-pc-section="shop_page"
        data-editor-section={isPreview ? "shop_page" : undefined}
        {...lfbSectionAttrs(sectionStyle("shop_page"))}
      >
        {demoNotice ? <p className="lfb-item-note" role="status">{demoNotice}</p> : null}
        <StallShopPage
          items={displayItems}
          categories={categories}
          itemHref={itemHref}
          heading={heading}
          initialCategory={initialCategory}
          showSort={showSort}
          pageSize={pageSize}
          className="lfb-shop"
          renderCard={(item, href, sold) => {
            const idx = displayItems.findIndex((d) => d.id === item.id);
            const firstRow = idx >= 0 && idx < 4;
            const wished = wishlist.has(item.id);
            return (
            <article className="lfb-card">
              <div className="lfb-card-m">
                <a href={href}>
                  <StallPhoto
                    src={item.photos[0] ?? ""}
                    alt={item.title}
                    sizes="(max-width: 767px) 50vw, 25vw"
                    width={600}
                    height={800}
                    loading={firstRow ? "eager" : "lazy"}
                    fetchPriority={idx === 0 ? "high" : undefined}
                    decoding="async"
                  />
                </a>
                {sold ? (
                  <span className="lfb-card-tag">SOLD</span>
                ) : item.oneOfOne ? (
                  <span className="lfb-card-tag">1 OF 1</span>
                ) : item.digital ? (
                  <span className="lfb-card-tag">DIGITAL</span>
                ) : null}
                {wishlist.enabled ? (
                  <button
                    type="button"
                    className="lfb-card-w"
                    aria-pressed={wished}
                    aria-label={wished ? `Remove ${item.title} from wishlist` : `Save ${item.title} to wishlist`}
                    onClick={() => wishlist.toggle(item.id)}
                  >
                    <LfbIcon name={wished ? "heart-full" : "heart"} />
                  </button>
                ) : null}
                {!sold && item.sale ? <StallSaleBadge sale={item.sale} /> : null}
              </div>
              <a href={href} className="lfb-card-t">
                {item.title}
              </a>
              <p className="lfb-card-p">
                {formatLfbCardPrice(item.pricePounds, item.priceFrom, (pounds) =>
                  formatStallMoney(poundsToPence(pounds), currency)
                )}
                {item.wasPounds && item.wasPounds > item.pricePounds ? (
                  <s className="lfb-card-was">
                    {formatStallMoney(poundsToPence(item.wasPounds), currency)}
                  </s>
                ) : null}
              </p>
              {!sold && stallItemFreePostage(item, postage) ? <p className="lfb-free-post">Free postage</p> : null}
            </article>
            );
          }}
        />
      </main>

      <LaFamousFooter
        logoDark={logoDark}
        stallName={name}
        profileSocials={profSec.socials}
        showShare={bool(footerSec.showShare, shareSec.enabled !== false)}
        shareLabel={str(footerSec.shareLabel) || (str(shareSec.heading) || "Share this stall").replace("{name}", name)}
        shareCopyLabel={str(footerSec.shareCopyLabel) || str(shareSec.copyLabel) || "Copy link"}
        shareDownloadLabel={str(footerSec.shareDownloadLabel) || str(shareSec.downloadLabel) || "Download QR"}
      />
      <StallContactSheet mode={messaging ? "message" : null} onClose={() => setMessaging(false)} />
    </div>
  );
}
