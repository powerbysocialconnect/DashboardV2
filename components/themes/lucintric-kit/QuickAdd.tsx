"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { getCardPrice, getProductCardImageSrc, hasVariants, isProductSoldOut, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import { bagImage, isColourGroup, optionGroups, variantsWith } from "@/components/themes/repvale-kit/options";
import { dotColour } from "./dots";

/** Words shared by the card button and its window. */
function useWords() {
  const card = useKitSection("product_cards");
  const page = useKitSection("product_page");
  return {
    quickAdd: str(card.quickAddLabel, "Quick add"),
    choose: str(card.chooseLabel, "Choose your options"),
    viewProduct: str(card.viewLabel, "View product"),
    add: str(page.addToCartLabel, "Add to cart"),
    close: str(page.closeLabel, "Close"),
    soldOut: str(page.soldOutLabel, "Sold out"),
    swatches: card.swatches,
  };
}

/** Adds lines to the bag, then shows it: the drawer, or the bag page where the shop uses one. */
export function useAddAndShow() {
  const { cartDrawerConfig } = useStorefront();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const router = useRouter();
  const getStoreLink = useStoreLink();
  return (...lines: Parameters<typeof addItem>[0][]) => {
    lines.forEach((line) => addItem(line));
    if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };
}

/** The bag line for a product and, where it has options, the picked variant. */
export function bagLine(product: any, variant: any | null) {
  const names = variant
    ? optionGroups(product).map((group) => {
        const own = group.values.find((v) => variantsWith(product, { [group.id]: v.id }).some((x: any) => x.id === variant.id));
        return [group.name, own?.value ?? ""];
      })
    : [];
  return {
    id: cartLineId(product.id, variant?.id ?? null),
    product_id: product.id,
    variant_id: variant?.id ?? null,
    variant_name: names.map(([, value]) => value).filter(Boolean).join(" / ") || null,
    variant_selections: Object.fromEntries(names),
    name: product.name,
    price: variant ? resolvePrice(product, variant) : getCardPrice(product).price,
    image: bagImage(product, variant),
    quantity: 1,
  };
}

/** Quick add on a product photo. A product with options asks for them first. */
export default function QuickAdd({ product }: { product: any }) {
  const words = useWords();
  const getStoreLink = useStoreLink();
  const add = useAddAndShow();
  const [open, setOpen] = useState(false);
  if (isProductSoldOut(product)) return null;

  const groups = optionGroups(product);
  const needsPage = (product.product_modifiers?.length ?? 0) > 0 || (hasVariants(product) && groups.length === 0);
  const label = `${words.quickAdd}: ${product.name}`;
  const face = (
    <>
      <Plus aria-hidden="true" />
      <span>{words.quickAdd}</span>
    </>
  );

  if (needsPage) {
    return (
      <Link href={getStoreLink(productPath(product))} className="lc-quick" aria-label={label}>
        {face}
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        className="lc-quick"
        aria-label={label}
        aria-haspopup={hasVariants(product) ? "dialog" : undefined}
        onClick={() => (hasVariants(product) ? setOpen(true) : add(bagLine(product, null)))}
      >
        {face}
      </button>
      {open ? <Picker product={product} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Picker({ product, onClose }: { product: any; onClose: () => void }) {
  const { currency } = useStorefront();
  const words = useWords();
  const getStoreLink = useStoreLink();
  const add = useAddAndShow();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const groups = optionGroups(product);
  // A group with one value needs no choice.
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.filter((g) => g.values.length === 1).map((g) => [g.id, g.values[0].id]))
  );

  useEffect(() => {
    const element = dialog.current;
    // showModal keeps the keyboard inside the window and closes it on Escape.
    if (element && !element.open) element.showModal();
  }, []);

  const complete = groups.every((g) => picked[g.id]);
  const variant = complete ? variantsWith(product, picked).find((v: any) => (v.stock ?? 0) > 0) ?? null : null;
  const price = variant ? resolvePrice(product, variant) : getCardPrice(product).price;
  const image = variant?.image_url || product.card_image || getProductCardImageSrc(product.image_urls ?? product.images);

  return (
    <dialog
      ref={dialog}
      className="lc-picker"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="lc-picker-inner">
        <div className="lc-picker-top">
          <img src={image} alt="" />
          <div>
            <h2 id={titleId}>{product.name}</h2>
            <p>{formatPrice(price, currency)}</p>
            <Link href={getStoreLink(productPath(product))} className="lc-under">
              {words.viewProduct}
            </Link>
          </div>
          <button type="button" className="lc-icon" aria-label={words.close} onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </div>
        {groups.map((group) => (
          <fieldset key={group.id}>
            <legend>
              {group.name}
              {picked[group.id] ? <b>{group.values.find((v) => v.id === picked[group.id])?.value}</b> : null}
            </legend>
            <div className="lc-picker-values">
              {group.values.map((value) => {
                const others = { ...picked };
                delete others[group.id];
                const inStock = variantsWith(product, { ...others, [group.id]: value.id }).some((v: any) => (v.stock ?? 0) > 0);
                const dot = isColourGroup(group.name) ? dotColour(value.value, words.swatches, product.custom_content?.swatches) : "";
                return (
                  <button
                    key={value.id}
                    type="button"
                    className={dot ? "lc-dot" : "lc-size"}
                    style={dot ? ({ "--lc-dot": dot } as React.CSSProperties) : undefined}
                    aria-pressed={picked[group.id] === value.id}
                    aria-label={inStock ? value.value : `${value.value}, ${words.soldOut}`}
                    disabled={!inStock}
                    onClick={() => setPicked({ ...picked, [group.id]: value.id })}
                  >
                    {dot ? null : value.value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          className="lc-button lc-block"
          disabled={!variant}
          onClick={() => {
            if (!variant) return;
            dialog.current?.close();
            add(bagLine(product, variant));
          }}
        >
          <span aria-live="polite">{variant ? words.add : words.choose}</span>
        </button>
      </div>
    </dialog>
  );
}
