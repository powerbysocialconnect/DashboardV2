"use client";

import React, { useEffect, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { LfbIcon } from "./icons";

export interface LfbQuickShopItem {
  id: string;
  title: string;
  pricePounds: number;
  postagePounds: number;
  image: string;
  colour: string;
  sizes: string[];
  soldOutSizes?: string[];
  href: string;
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
  const { stall, cart } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const [size, setSize] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSize("");
    setError("");
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item) return null;

  const soldOut = new Set(item.soldOutSizes ?? []);
  const priceLabel = formatStallMoney(poundsToPence(item.pricePounds), currency);

  function handleAdd() {
    if (!item) return;
    if (item.sizes.length > 0 && !size) {
      setError("Select a size");
      return;
    }
    cart.add({
      id: item.id,
      name: item.title,
      pricePounds: item.pricePounds,
      postagePounds: item.postagePounds,
      image: item.image,
      meta: [item.colour, size ? `Size ${size}` : ""].filter(Boolean).join(" / "),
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

        <img className="lfb-qs-img" src={item.image} alt={item.title} />

        <div className="lfb-qs-id">
          <h3>{item.title}</h3>
          <p>{priceLabel}</p>
        </div>

        <div className="lfb-qs-buy">
          {item.sizes.length > 0 ? (
            <>
              <div className="lfb-size-h">
                <p>Size{size ? `: ${size}` : ""}</p>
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
          ) : null}

          <button type="button" className="lfb-btn lfb-qs-add" onClick={handleAdd}>
            ADD TO BAG
          </button>
          <p className="lfb-qs-more">
            <a href={item.href}>View full product details</a>
          </p>
        </div>
      </div>
    </div>
  );
}
