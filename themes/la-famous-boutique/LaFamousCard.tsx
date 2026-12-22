"use client";

import React from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { StallSaleBadge } from "@/components/themes/stall-kit/StallParts";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import type { StallItemData } from "@/lib/stalls/item";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallItemFreePostage } from "@/lib/stalls/shipping";
import { formatLfbCardPrice, resolveLfbCardActionLabel } from "./hypeAndLooks";
import { LfbIcon } from "./icons";
import { useLfbWishlist } from "./useLfbWishlist";

export interface LfbCardView {
  id: string;
  handle?: string | null;
  title: string;
  category: string;
  categoryId?: string | null;
  pricePounds: number;
  priceFrom?: boolean;
  wasPounds?: number | null;
  postagePounds: number;
  freePostage?: boolean;
  image: string;
  colour: string;
  sizes: string[];
  sizeLabel?: string;
  soldOutSizes?: string[];
  sold?: boolean;
  oneOfOne?: boolean;
  digital?: boolean;
  sale?: StallItemData["sale"];
  stallItem?: StallItemData;
  pinned?: boolean;
  createdAt?: string;
  href: string;
}

export function lfbCardFromItem(it: StallItemData, href: string): LfbCardView {
  return {
    id: it.id,
    handle: it.handle,
    title: it.title,
    category: it.category,
    categoryId: it.categoryId ?? null,
    pricePounds: it.pricePounds,
    priceFrom: it.priceFrom,
    wasPounds: it.wasPounds,
    postagePounds: it.postagePounds,
    freePostage: it.freePostage,
    image: it.photos[0] ?? "",
    colour: it.colours[0] ?? "",
    sizes: it.sizes.length > 0 ? it.sizes : it.size ? [it.size] : [],
    sizeLabel: it.sizeLabel,
    soldOutSizes: it.stock <= 0 ? it.sizes : [],
    sold: it.stock <= 0,
    oneOfOne: it.oneOfOne,
    digital: it.digital,
    sale: it.sale,
    pinned: it.pinned,
    createdAt: it.createdAt,
    href,
    stallItem: it,
  };
}

/** The item card on the home page and the wishlist. Without onQuickShop the card only links to the item. */
export function LaFamousCard({
  card,
  onQuickShop,
}: {
  card: LfbCardView;
  onQuickShop?: (card: LfbCardView) => void;
}) {
  const { stall, postage } = useStall();
  const wishlist = useLfbWishlist();
  const currency = normalizeStallCurrency(stall?.currency);
  const formatPrice = (pounds: number) => formatStallMoney(poundsToPence(pounds), currency);
  const wished = wishlist.has(card.id);
  return (
    <article className="lfb-card">
      <div className="lfb-card-m">
        <a href={card.href}>
          <img
            src={card.image}
            srcSet={stallPhotoSrcSet(card.image)}
            sizes={stallPhotoSrcSet(card.image) ? "(max-width: 767px) 50vw, 25vw" : undefined}
            alt={card.title}
            width={600}
            height={800}
            loading="lazy"
            decoding="async"
          />
        </a>
        {card.sold ? (
          <span className="lfb-card-tag">SOLD</span>
        ) : card.oneOfOne ? (
          <span className="lfb-card-tag">1 OF 1</span>
        ) : card.digital ? (
          <span className="lfb-card-tag">DIGITAL</span>
        ) : null}
        {wishlist.enabled ? (
          <button
            type="button"
            className="lfb-card-w"
            aria-pressed={wished}
            aria-label={wished ? `Remove ${card.title} from wishlist` : `Save ${card.title} to wishlist`}
            onClick={() => wishlist.toggle(card.id)}
          >
            <LfbIcon name={wished ? "heart-full" : "heart"} />
          </button>
        ) : null}
        {!card.sold && onQuickShop ? (
          <button
            type="button"
            className="lfb-card-q"
            onClick={() => onQuickShop(card)}
          >
            {resolveLfbCardActionLabel(card)}
          </button>
        ) : null}
      </div>
      <a href={card.href} className="lfb-card-t">
        {card.title}
      </a>
      <p className="lfb-card-p">
        <StallSaleBadge sale={card.sale} />
        <span>{formatLfbCardPrice(card.pricePounds, card.priceFrom, formatPrice)}</span>
        {card.wasPounds && card.wasPounds > card.pricePounds ? (
          <s className="lfb-was-p">{formatPrice(card.wasPounds)}</s>
        ) : null}
      </p>
      {!card.sold && stallItemFreePostage(card, postage) ? <p className="lfb-free-post">Free postage</p> : null}
    </article>
  );
}
