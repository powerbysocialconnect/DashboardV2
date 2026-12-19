"use client";

/** The full bag page: lines on the left, order summary on the right. */
import React from "react";
import Link from "next/link";
import { ArrowUpRight, Truck } from "lucide-react";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { editable, str } from "@/components/themes/shop-kit/shared";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import DeliveryPicker from "@/components/themes/shared/DeliveryPicker";
import { usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import Crumbs from "./Crumbs";
import { BagLines, Discount, OrderNote, PayBadges, PayButton, Subtotal, useBag, VatLine } from "./bagParts";

export default function CartPage() {
  const bag = useBag(true);
  const { ctx, t, w, cart, money, checkout, countText } = bag;
  const getStoreLink = useStoreLink();
  usePriceCheckOnOpen();
  const quote = checkout.quote;
  const title = str(w.title, t.shoppingCart);
  const freeLine = bag.freeLine(w.exampleOrderUnlocked);
  const calculating = !ctx.isPreview && !quote.settled;

  // What the delivery row can truthfully say right now; "" hides the row.
  const delivery = ctx.isPreview
    ? bag.bar.show && bag.bar.unlocked
      ? str(w.exampleFree)
      : ""
    : quote.nothingToShip
      ? ""
      : calculating
        ? str(w.calculatingLabel)
        : quote.freeShipping || (checkout.selected && !checkout.shippingAmount)
          ? str(w.freeLabel, "Free")
          : checkout.selected
            ? money(checkout.shippingAmount)
            : "";
  const delivered = Boolean(checkout.selected) || quote.nothingToShip;

  return (
    <section className="lc-cart lc-wrap">
      <Crumbs
        trail={[
          { label: str(w.homeLabel, "Home"), href: getStoreLink("/") },
          { label: str(w.shopLabel, "Shop"), href: getStoreLink("/collections/all") },
          { label: title },
        ]}
      />
      <div className="lc-page-head">
        <h1 {...editable(ctx.isPreview, "title")}>{title}</h1>
        {cart.items.length ? <span>{countText}</span> : null}
      </div>
      <PriceCheckNotice currency={bag.currency} />
      {cart.items.length ? (
        <div className="lc-cart-grid">
          <div>
            {freeLine ? (
              <p className="lc-truck">
                <Truck aria-hidden="true" />
                {freeLine}
              </p>
            ) : null}
            <BagLines bag={bag} />
            <OrderNote bag={bag} />
            <Link href={getStoreLink("/collections/all")} className="lc-under">
              {t.continueShopping}
              <ArrowUpRight aria-hidden="true" />
            </Link>
          </div>
          <aside className="lc-summary">
            <h2>{str(w.summaryHeading, "Order summary")}</h2>
            <Subtotal bag={bag} />
            {!ctx.isPreview ? <DeliveryPicker checkout={checkout} money={money} hideChooseNote /> : null}
            {delivery ? (
              <div className="lc-sum">
                <span>{str(w.deliveryRowLabel, "Standard delivery")}</span>
                <span data-testid="cart-delivery-amount">{delivery}</span>
              </div>
            ) : null}
            <Discount bag={bag} />
            <div className="lc-sum lc-total">
              <span>{ctx.isPreview || delivered ? str(w.estimatedLabel, "Estimated total") : t.totalBeforeDelivery}</span>
              <span data-testid="cart-total">
                {calculating ? str(w.calculatingLabel) : money(delivered ? checkout.grandTotal : cart.total)}
              </span>
            </div>
            {!ctx.isPreview && checkout.mustChoose ? <p className="lc-fine">{str(w.chooseDeliveryText)}</p> : null}
            <VatLine bag={bag} />
            <PayButton bag={bag} />
            <PayBadges />
          </aside>
        </div>
      ) : (
        <div className="lc-bag-empty">
          <h2>{t.cartEmptyTitle}</h2>
          <p>{t.cartEmptyDescription}</p>
          <Link href={getStoreLink("/collections/all")} className="lc-button">
            {t.continueShopping}
          </Link>
        </div>
      )}
    </section>
  );
}
