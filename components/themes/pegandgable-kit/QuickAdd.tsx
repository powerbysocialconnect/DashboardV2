"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, X } from "lucide-react";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useKitSection, str } from "@/components/themes/shop-kit/shared";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { getCardPrice, getProductCardImageSrc, hasVariants, isProductSoldOut, resolvePrice } from "@/lib/commerce/productUtils";
import { cartLineId } from "@/lib/commerce/cartLine";
import { productPath } from "@/lib/products/handle";
import { formatPrice } from "@/lib/currency";
import { bagImage, isColourGroup, optionGroups, variantsWith } from "./options";
import { swatchColour } from "./swatches";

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

function useAddAndShow() {
  const { cartDrawerConfig } = useStorefront();
  const { addItem } = useCart();
  const { openCart } = useUI();
  const router = useRouter();
  const getStoreLink = useStoreLink();
  return (line: Parameters<typeof addItem>[0]) => {
    addItem(line);
    if (cartDrawerConfig?.cartType === "page") router.push(getStoreLink("/cart"));
    else openCart();
  };
}

/** Add to cart on a product photo, or the round plus on the large photo (`spot`). A product with options asks for them first. */
export default function QuickAdd({ product, spot }: { product: any; spot?: boolean }) {
  const words = useWords();
  const getStoreLink = useStoreLink();
  const add = useAddAndShow();
  const [open, setOpen] = useState(false);
  if (isProductSoldOut(product)) return null;

  const groups = optionGroups(product);
  const needsPage = (product.product_modifiers?.length ?? 0) > 0 || (hasVariants(product) && groups.length === 0);
  const label = `${words.quickAdd}: ${product.name}`;

  const face = spot ? (
    <Plus aria-hidden="true" />
  ) : (
    <span>
      {words.add}
      <ArrowRight aria-hidden="true" />
    </span>
  );

  if (needsPage) {
    return (
      <Link href={getStoreLink(productPath(product))} className={spot ? "pg-spot-add" : "pg-quick"} aria-label={label}>
        {face}
      </Link>
    );
  }

  const onClick = () => {
    if (hasVariants(product)) {
      setOpen(true);
      return;
    }
    add({
      id: cartLineId(product.id, null),
      product_id: product.id,
      variant_id: null,
      variant_name: null,
      name: product.name,
      price: getCardPrice(product).price,
      image: bagImage(product),
      quantity: 1,
    });
  };

  return (
    <>
      <button type="button" className={spot ? "pg-spot-add" : "pg-quick"} aria-label={label} aria-haspopup={hasVariants(product) ? "dialog" : undefined} onClick={onClick}>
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
  const image = variant?.image_url || getProductCardImageSrc(product.image_urls ?? product.images);

  const submit = () => {
    if (!variant) return;
    const names = groups.map((g) => [g.name, g.values.find((v) => v.id === picked[g.id])?.value ?? ""]);
    dialog.current?.close();
    add({
      id: cartLineId(product.id, variant.id),
      product_id: product.id,
      variant_id: variant.id,
      variant_name: names.map(([, value]) => value).filter(Boolean).join(" / ") || null,
      variant_selections: Object.fromEntries(names),
      name: product.name,
      price,
      image: bagImage(product, variant),
      quantity: 1,
    });
  };

  return (
    <dialog
      ref={dialog}
      className="pg-picker"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="pg-picker-inner">
        <div className="pg-picker-top">
          <img src={image} alt="" />
          <div>
            <h2 id={titleId} className="pg-picker-name pc-heading">
              {product.name}
            </h2>
            <p className="pg-picker-price">{formatPrice(price, currency)}</p>
            <Link href={getStoreLink(productPath(product))} className="pg-picker-view">
              {words.viewProduct}
            </Link>
          </div>
          <button type="button" className="pg-picker-close" aria-label={words.close} onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </div>
        {groups.map((group) => (
          <fieldset key={group.id}>
            <legend>
              {group.name}
              {picked[group.id] ? `: ${group.values.find((v) => v.id === picked[group.id])?.value}` : ""}
            </legend>
            <div className="pg-picker-values">
              {group.values.map((value) => {
                const others = { ...picked };
                delete others[group.id];
                const inStock = variantsWith(product, { ...others, [group.id]: value.id }).some((v: any) => (v.stock ?? 0) > 0);
                const dot = isColourGroup(group.name) ? swatchColour(value.value, words.swatches, product.custom_content?.swatches) : "";
                return (
                  <button
                    key={value.id}
                    type="button"
                    className={dot ? "pg-picker-colour" : "pg-picker-value"}
                    aria-pressed={picked[group.id] === value.id}
                    aria-label={inStock ? value.value : `${value.value}, ${words.soldOut}`}
                    disabled={!inStock}
                    onClick={() => setPicked({ ...picked, [group.id]: value.id })}
                  >
                    {dot ? <span style={{ background: dot }} /> : value.value}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <button type="button" className="pg-picker-add" disabled={!variant} onClick={submit}>
          <span aria-live="polite">{variant ? words.add : words.choose}</span>
          <ArrowRight aria-hidden="true" />
        </button>
      </div>
    </dialog>
  );
}
