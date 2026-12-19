"use client";

/** The bag drawer: announcement strip, lines, extras, discount and checkout; saved items on a second tab. */
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Heart, ShoppingBag, Truck, X } from "lucide-react";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { str, useKitSection } from "@/components/themes/shop-kit/shared";
import { bagLine } from "./QuickAdd";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import DeliveryPicker from "@/components/themes/shared/DeliveryPicker";
import { usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useWishlist } from "@/lib/wishlist/useWishlist";
import { isSiteModeStore } from "@/lib/themes/siteMode";
import { getCardPrice, hasVariants, isSoldOut, pickDefaultVariant, quickAddLine, resolveImage } from "@/lib/commerce/productUtils";
import { bagImage, isColourGroup, optionGroups } from "@/components/themes/repvale-kit/options";
import { productPath } from "@/lib/products/handle";
import { Announcement } from "./Header";
import { BagLines, Discount, OrderNote, PayBadges, PayButton, Subtotal, useBag, VatLine } from "./bagParts";

/** One tap can add it only when there is no size or other choice to make; a colour goes in as shown. */
const oneTap = (p: any) =>
  !(p.product_modifiers?.length > 0) &&
  !isSoldOut(p, hasVariants(p) ? pickDefaultVariant(p) : null) &&
  (!hasVariants(p) || (optionGroups(p).length > 0 && optionGroups(p).every((g) => isColourGroup(g.name) || g.values.length === 1)));

export default function Bag() {
  const { isCartOpen, closeCart } = useUI();
  const bag = useBag(isCartOpen);
  const { ctx, t, w, cart, config, money, checkout, countText } = bag;
  const getStoreLink = useStoreLink();
  const cards = useKitSection("product_cards");
  const wishlist = useWishlist(ctx.store?.id ?? null);
  const [tab, setTab] = useState<"bag" | "saved">("bag");
  const close = useRef<HTMLButtonElement>(null);
  usePriceCheckOnOpen(isCartOpen);

  useEffect(() => {
    if (!isCartOpen) return;
    setTab("bag");
    const before = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    // The panel is only focusable once it has slid into view.
    const frame = requestAnimationFrame(() => close.current?.focus());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [isCartOpen, closeCart]);

  if (ctx.isSiteMode || isSiteModeStore(ctx.store) || config.cartType === "page") return null;

  const products = ctx.products ?? [];
  const inBag = new Set(cart.items.map((item: any) => item.product_id || item.id));
  const available = products.filter((p: any) => p && !inBag.has(p.id) && p.active !== false);
  const extras = !config.upsellEnabled
    ? []
    : (config.upsellSource === "manual" && config.upsellProductIds.length
        ? (config.upsellProductIds.map((id) => available.find((p: any) => p.id === id)).filter(Boolean) as any[])
        : available.filter(oneTap)
      ).slice(0, Math.max(1, config.upsellMaxItems || 2));
  const saved = ctx.wishlistEnabled ? (products.filter((p: any) => wishlist.has(p.id)) as any[]) : [];
  const showSaved = ctx.wishlistEnabled && tab === "saved";
  const title = str(w.title, t.shoppingCart);
  const freeLine = bag.freeLine(w.exampleUnlocked);
  const deliveryInfo = str(w.deliveryInfoText).trim();

  return (
    <>
      <div className="lc-shade" data-open={isCartOpen || undefined} onClick={closeCart} />
      <aside className="lc-drawer" data-open={isCartOpen || undefined} role="dialog" aria-modal="true" aria-label={title} inert={!isCartOpen}>
        <Announcement inBag />
        <div className="lc-drawer-head">
          <h2>{showSaved ? str(w.wishlistTabLabel, "Saved items") : title}</h2>
          <div>
            {ctx.wishlistEnabled ? (
              <>
                <button type="button" className="lc-tab" aria-pressed={!showSaved} aria-label={str(w.bagTabLabel, title)} onClick={() => setTab("bag")}>
                  <ShoppingBag aria-hidden="true" />
                </button>
                <button type="button" className="lc-tab" aria-pressed={showSaved} aria-label={str(w.wishlistTabLabel, "Saved items")} onClick={() => setTab("saved")}>
                  <Heart aria-hidden="true" />
                </button>
              </>
            ) : null}
            <button ref={close} type="button" className="lc-tab" data-close aria-label="Close" onClick={closeCart}>
              <X aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lc-drawer-body">
          {showSaved ? (
            saved.length ? (
              <ul className="lc-lines">
                {saved.map((p: any) => (
                  <li key={p.id} className="lc-line">
                    <Link href={getStoreLink(productPath(p))} tabIndex={-1} aria-hidden="true" onClick={closeCart}>
                      <img src={bagImage(p)} alt="" />
                    </Link>
                    <div>
                      <h3>
                        <Link href={getStoreLink(productPath(p))} onClick={closeCart}>
                          {p.name}
                        </Link>
                      </h3>
                      <p className="lc-line-price">{money(getCardPrice(p).price)}</p>
                      <button type="button" className="lc-under" onClick={() => wishlist.remove(p.id)}>
                        {t.remove}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="lc-bag-empty">
                <p>{t.wishlistEmptyTitle}</p>
              </div>
            )
          ) : (
            <>
              {deliveryInfo ? (
                <details className="lc-delivery-info">
                  <summary>
                    <Truck aria-hidden="true" />
                    <span>{str(w.deliveryInfoLabel, "Delivery information")}</span>
                    <ChevronDown aria-hidden="true" />
                  </summary>
                  <p>{deliveryInfo}</p>
                </details>
              ) : null}
              {cart.items.length ? (
                <>
                  {str(w.reserveNote) ? <p className="lc-soft-note">{str(w.reserveNote)}</p> : null}
                  <BagLines showTags bag={bag} onNavigate={closeCart} />
                  {extras.length || freeLine ? (
                    <div className="lc-extras">
                      {extras.length ? <h3>{config.upsellHeading}</h3> : null}
                      {freeLine ? <p>{freeLine}</p> : null}
                      {extras.length ? (
                        <ul>
                          {extras.map((p: any) => (
                            <li key={p.id}>
                              <img src={bagImage(p)} alt="" />
                              <div>
                                <Link href={getStoreLink(productPath(p))} onClick={closeCart}>
                                  {p.name}
                                </Link>
                                <p>{money(getCardPrice(p).price)}</p>
                                {oneTap(p) ? (
                                  <button
                                    type="button"
                                    className="lc-under"
                                    onClick={() => cart.addItem(hasVariants(p) ? bagLine(p, pickDefaultVariant(p)) : quickAddLine(p, resolveImage(p) || ""))}
                                  >
                                    + {str(w.upsellAddLabel, "Add")}
                                  </button>
                                ) : (
                                  <Link className="lc-under" href={getStoreLink(productPath(p))} onClick={closeCart}>
                                    {str(cards.viewLabel, "View product")}
                                  </Link>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}
                  <OrderNote bag={bag} />
                  {!ctx.isPreview ? <DeliveryPicker checkout={checkout} money={money} hideChooseNote /> : null}
                  <Discount bag={bag} />
                </>
              ) : (
                <div className="lc-bag-empty">
                  <h3>{t.cartEmptyTitle}</h3>
                  <p>{t.cartEmptyDescription}</p>
                  <button type="button" className="lc-button" onClick={closeCart}>
                    {t.continueShopping}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {!showSaved && cart.items.length ? (
          <div className="lc-drawer-foot">
            {isCartOpen ? <PriceCheckNotice currency={bag.currency} /> : null}
            <Subtotal bag={bag} />
            {!ctx.isPreview && (checkout.selected || checkout.quote.nothingToShip) ? (
              <div className="lc-sum lc-total">
                <span>{str(t.total)}</span>
                <span data-testid="drawer-total">{money(checkout.grandTotal)}</span>
              </div>
            ) : null}
            <VatLine bag={bag} />
            <PayButton bag={bag} />
            <PayBadges />
            <Link href={getStoreLink("/cart")} className="lc-under lc-center" onClick={closeCart}>
              {str(w.viewBagLabel, "View full bag")}
            </Link>
          </div>
        ) : null}
      </aside>
    </>
  );
}
