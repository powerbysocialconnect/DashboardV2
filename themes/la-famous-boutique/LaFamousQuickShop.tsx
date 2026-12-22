"use client";

import React, { useEffect, useState } from "react";
import type { StallItemData } from "@/lib/stalls/item";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { StallVariantPicker, useStallVariant } from "@/components/themes/stall-kit/StallVariantPicker";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { formatLfbCardPrice, formatLfbSizeMeta } from "./hypeAndLooks";
import { LfbIcon } from "./icons";
import { stallPhotoSrcSet } from "@/lib/stalls/photoVariants";

export interface LfbQuickShopItem {
  id: string;
  title: string;
  pricePounds: number;
  priceFrom?: boolean;
  postagePounds: number;
  digital?: boolean;
  freePostage?: boolean;
  image: string;
  colour: string;
  sizes: string[];
  sizeLabel?: string;
  soldOutSizes?: string[];
  href: string;
  /** Full item data when the item has colour/size variants. */
  stallItem?: StallItemData;
}

function QuickShopVariantBody({
  item,
  stallItem,
  onClose,
}: {
  item: LfbQuickShopItem;
  stallItem: StallItemData;
  onClose: () => void;
}) {
  const { stall, cart, isLiveEmpty } = useStall();
  const isLiveSample = isLiveEmpty && !item?.stallItem;
  const currency = normalizeStallCurrency(stall?.currency);
  const choice = useStallVariant(stallItem);
  const [error, setError] = useState("");
  const img = choice.view.photos[choice.view.photoIndex >= 0 ? choice.view.photoIndex : 0] ?? item.image;
  const priceLabel = formatStallMoney(poundsToPence(choice.view.pricePounds), currency);

  function handleAdd() {
    if (choice.view.sold) return;
    if (choice.prompt) {
      setError(choice.prompt);
      return;
    }
    cart.add(choice.cartLine());
    onClose();
    cart.setOpen(true);
  }

  return (
    <>
      <img
        className="lfb-qs-img"
        src={img}
        srcSet={stallPhotoSrcSet(img)}
        sizes={stallPhotoSrcSet(img) ? "(max-width: 767px) 100vw, 420px" : undefined}
        alt={item.title}
        width={600}
        height={800}
        decoding="async"
      />
      <div className="lfb-qs-id">
        <h3>{item.title}</h3>
        <p>
          {choice.view.from ? `From ${priceLabel}` : priceLabel}
          {choice.view.wasPounds && choice.view.wasPounds > choice.view.pricePounds ? (
            <>
              {" "}
              <s className="lfb-was-p">{formatStallMoney(poundsToPence(choice.view.wasPounds), currency)}</s>
            </>
          ) : null}
        </p>
        <p style={{ marginTop: 4, fontSize: 12, color: "var(--lfb-text2)" }}>{choice.view.stockLabel}</p>
      </div>
      <div className="lfb-qs-buy">
        <StallVariantPicker
          options={choice.view.options}
          onPick={(opt, val) => {
            setError("");
            choice.pick(opt, val);
          }}
        />
        {error ? (
          <p className="lfb-size-e" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="lfb-btn lfb-qs-add" disabled={choice.view.sold} onClick={handleAdd}>
          {choice.view.sold ? choice.view.stockLabel.toUpperCase() : "ADD TO BAG"}
        </button>
        <p className="lfb-qs-more">
          <a href={item.href}>View full product details</a>
        </p>
      </div>
    </>
  );
}

export function LaFamousQuickShop({
  item,
  sizeGuideText,
  onClose,
}: {
  item: LfbQuickShopItem | null;
  sizeGuideText?: string;
  onClose: () => void;
}) {
  const { stall, cart, isLiveEmpty } = useStall();
  const isLiveSample = isLiveEmpty && !item?.stallItem;
  const currency = normalizeStallCurrency(stall?.currency);
  const [size, setSize] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSize(item?.sizes.length === 1 ? item.sizes[0] : "");
    setError("");
  }, [item?.id, item?.sizes]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;

  const hasVariants = Boolean(item.stallItem?.variants?.length && item.stallItem?.options?.length);
  const soldOut = new Set(item.soldOutSizes ?? []);
  const sizeHeading = item.sizeLabel?.trim() || "Size";
  const priceLabel = formatLfbCardPrice(item.pricePounds, item.priceFrom, (p) =>
    formatStallMoney(poundsToPence(p), currency)
  );

  function handleAdd() {
    if (!item || isLiveSample) return;
    if (item.sizes.length > 1 && !size) {
      setError(`Pick a ${sizeHeading.toLowerCase()} first.`);
      return;
    }
    const effectiveSize = item.sizes.length === 1 ? item.sizes[0] : size;
    cart.add({
      id: item.id,
      name: item.title,
      pricePounds: item.pricePounds,
      postagePounds: item.postagePounds,
      digital: item.digital,
      freePostage: item.freePostage,
      image: item.image,
      meta: [item.colour, formatLfbSizeMeta(effectiveSize, sizeHeading)].filter(Boolean).join(" / "),
      quantity: 1,
    });
    onClose();
    cart.setOpen(true);
  }

  return (
    <div
      className="lfb-quick"
      role="dialog"
      aria-modal="true"
      aria-label={`Quick shop ${item.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lfb-qs">
        <span className="lfb-qs-grab" aria-hidden="true" />
        <h2 className="lfb-qs-h">Quick shop</h2>
        <button type="button" className="lfb-ib lfb-qs-x" aria-label="Close quick shop" onClick={onClose}>
          <LfbIcon name="close-x" />
        </button>

        {hasVariants && item.stallItem ? (
          <QuickShopVariantBody key={item.stallItem.id} item={item} stallItem={item.stallItem} onClose={onClose} />
        ) : (
          <>
            <img
              className="lfb-qs-img"
              src={item.image}
              srcSet={stallPhotoSrcSet(item.image)}
              sizes={stallPhotoSrcSet(item.image) ? "(max-width: 767px) 100vw, 420px" : undefined}
              alt={item.title}
              width={600}
              height={800}
              decoding="async"
            />

            <div className="lfb-qs-id">
              <h3>{item.title}</h3>
              <p>{priceLabel}</p>
            </div>

            <div className="lfb-qs-buy">
              {item.sizes.length > 1 ? (
                <>
                  <div className="lfb-size-h">
                    <p>{sizeHeading}{size ? `: ${size}` : ""}</p>
                    {sizeGuideText ? <span className="lfb-lk">Size Guide</span> : null}
                  </div>
                  <div className="lfb-sizes" style={{ "--n": Math.min(item.sizes.length, 6) } as React.CSSProperties}>
                    {item.sizes.map((s) => {
                      const isOut = soldOut.has(s);
                      const isOn = size === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={isOut}
                          aria-pressed={isOn}
                          className={`lfb-size${isOn ? " is-on" : ""}${isOut ? " is-out" : ""}`}
                          onClick={() => {
                            setSize(s);
                            setError("");
                          }}
                        >
                          {s}
                        </button>
                      );
                    })}
                  </div>
                  {error ? (
                    <p className="lfb-size-e" role="alert">
                      {error}
                    </p>
                  ) : null}
                </>
              ) : item.sizes.length === 1 ? (
                <p className="lfb-size-meta">{formatLfbSizeMeta(item.sizes[0], sizeHeading)}</p>
              ) : null}

              <button type="button" className="lfb-btn lfb-qs-add" disabled={isLiveSample} onClick={handleAdd}>
                {isLiveSample ? "SAMPLE ITEM" : "ADD TO BAG"}
              </button>
              {isLiveSample ? (
                <p className="lfb-item-note" role="status">
                  Sample item — buying is not available on this stall yet.
                </p>
              ) : null}
              <p className="lfb-qs-more">
                <a href={item.href}>View full product details</a>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
