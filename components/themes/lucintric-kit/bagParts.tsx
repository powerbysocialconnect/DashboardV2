"use client";

/** What the bag drawer and the bag page share: lines, delivery words, discount, pay button and badges. */
import React, { useState } from "react";
import Link from "next/link";
import { Loader2, Lock, Minus, Plus } from "lucide-react";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { WishlistButton } from "@/components/themes/shared/Wishlist";
import { csv, str, useKitSection } from "@/components/themes/shop-kit/shared";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import { DEFAULT_CART_DRAWER_CONFIG } from "@/lib/themes/storefrontConfig";
import { resolveFreeBar } from "@/lib/shipping/freeBar";
import { vatNote } from "@/lib/stores/brandSettings";
import { formatPrice } from "@/lib/currency";

export function useBag(open: boolean) {
  const ctx = useStorefront();
  const t = useUIStrings();
  const w = useKitSection("cart_words");
  const cart = useCart();
  const config = ctx.cartDrawerConfig ?? DEFAULT_CART_DRAWER_CONFIG;
  // pc-allow: platform GBP currency fallback
  const currency = ctx.currency ?? "GBP";
  const money = (n: number) => formatPrice(n, currency);
  const checkout = useDrawerCheckout({
    store: ctx.store,
    subdomain: ctx.subdomain ?? "",
    isPreview: ctx.isPreview,
    open,
    orderNoteOn: config.orderNoteEnabled,
  });
  const count = cart.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const countText = str(count === 1 ? w.itemsOne : w.itemsMany, "{count} items").replace("{count}", String(count));
  const bar = resolveFreeBar({
    config,
    quoteFree: checkout.quote.freeShipping,
    subtotal: typeof cart.total === "number" ? cart.total : cart.subtotal,
    format: money,
  });
  /** The free delivery sentence. Previews say it is an example; a live shop only states its own setting. */
  const freeLine = (unlockedWords: unknown) => {
    if (!bar.show) return "";
    if (!ctx.isPreview) return bar.message;
    return bar.unlocked ? str(unlockedWords) : str(w.exampleRemaining).replace("{amount}", money(bar.remaining));
  };
  return { ctx, t, w, cart, config, currency, money, checkout, count, countText, bar, freeLine };
}

export type BagState = ReturnType<typeof useBag>;

export function BagLines({ bag, onNavigate, showTags }: { bag: BagState; onNavigate?: () => void; showTags?: boolean }) {
  const { ctx, t, w, cart, money } = bag;
  const getStoreLink = useStoreLink();
  return (
    <ul className="lc-lines">
      {cart.items.map((item: any) => {
        const productId = item.product_id || item.id;
        const product = (ctx.products ?? []).find((p: any) => p.id === productId);
        const href = getStoreLink(`/product/${productId}`);
        return (
          <li key={item.id} className="lc-line">
            <Link href={href} tabIndex={-1} aria-hidden="true" onClick={onNavigate}>
              {item.image ? <img src={item.image} alt="" /> : <span />}
            </Link>
            <div>
              {showTags && product?.new_arrival && str(w.newTag) ? <span className="lc-tag">{str(w.newTag)}</span> : null}
              <h3>
                <Link href={href} onClick={onNavigate}>
                  {item.name}
                </Link>
              </h3>
              {item.variant_name ? <p>{String(item.variant_name).replaceAll(" / ", " · ")}</p> : null}
              <p className="lc-line-price">{money(item.price * item.quantity)}</p>
            </div>
            <WishlistButton productId={productId} className="lc-heart" />
            <div className="lc-qty">
              <button
                type="button"
                aria-label={item.quantity <= 1 ? `${t.remove}: ${item.name}` : `Decrease quantity: ${item.name}`}
                onClick={() => cart.updateQuantity(item.id, item.quantity - 1)}
              >
                <Minus aria-hidden="true" />
              </button>
              <span aria-live="polite">{item.quantity}</span>
              <button type="button" aria-label={`Increase quantity: ${item.name}`} onClick={() => cart.updateQuantity(item.id, item.quantity + 1)}>
                <Plus aria-hidden="true" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function OrderNote({ bag }: { bag: BagState }) {
  const { config, cart } = bag;
  if (!config.orderNoteEnabled) return null;
  return <OrderNoteField className="lc-note" rows={2} label={config.orderNoteLabel || "Order note"} value={cart.orderNote} onChange={cart.setOrderNote} />;
}

export function Discount({ bag }: { bag: BagState }) {
  const { ctx, t, w, cart } = bag;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const apply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await cart.applyDiscount(code, ctx.store?.id ?? "");
    if (result.success) setCode("");
    else setError(result.message);
    setBusy(false);
  };
  return (
    <div className="lc-discount">
      <h3>{t.discountCode}</h3>
      {cart.discount ? (
        <p className="lc-applied">
          <b>{cart.discount.code}</b>
          <button type="button" className="lc-under" onClick={cart.removeDiscount}>
            {t.remove}
          </button>
        </p>
      ) : (
        <form onSubmit={apply}>
          <input
            type="text"
            aria-label={t.discountCode}
            placeholder={t.discountCodePlaceholder}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError("");
            }}
          />
          <button type="submit" className="lc-button" disabled={busy || !code.trim()}>
            {busy ? t.applying : t.apply}
          </button>
        </form>
      )}
      {error ? <p role="alert">{error}</p> : null}
      {str(w.giftCardNote) ? <p className="lc-fine">{str(w.giftCardNote)}</p> : null}
    </div>
  );
}

/** Subtotal, with the price before a discount and what it takes off. */
export function Subtotal({ bag }: { bag: BagState }) {
  const { t, cart, money } = bag;
  return (
    <>
      <div className="lc-sum">
        <span>{t.subtotal}</span>
        <span>{money(cart.subtotal)}</span>
      </div>
      {cart.discount && cart.discountApplies && cart.subtotal > cart.total ? (
        <div className="lc-sum">
          <span>
            {t.discount} ({cart.discount.code})
          </span>
          <span>-{money(cart.subtotal - cart.total)}</span>
        </div>
      ) : null}
    </>
  );
}

export function PayButton({ bag }: { bag: BagState }) {
  const { ctx, t, w, checkout } = bag;
  const waiting = !ctx.isPreview && checkout.mustChoose;
  return (
    <>
      {checkout.error ? (
        <p role="alert" className="lc-error" data-testid="drawer-checkout-error">
          {checkout.error}
        </p>
      ) : null}
      <button
        type="button"
        className="lc-button lc-block lc-pay"
        disabled={Boolean(ctx.isPreview) || !checkout.canPay}
        aria-busy={checkout.paying}
        onClick={() => void checkout.pay()}
      >
        {checkout.paying ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Lock aria-hidden="true" />}
        {checkout.paying ? t.goingToPayment : waiting ? str(w.chooseDeliveryButton) : t.goToCheckout}
      </button>
      {ctx.isPreview && !ctx.store?.isShowcase ? <p className="lc-fine lc-center">Preview only: checkout is off here.</p> : null}
    </>
  );
}

export function VatLine({ bag }: { bag: BagState }) {
  const line = vatNote(bag.ctx.store?.branding, "cart");
  return line ? (
    <p className="lc-fine" data-testid="drawer-vat-note">
      {line}
    </p>
  ) : null;
}

/** Payment names, only where payments are connected. The same owner switch as the footer. */
export function PayBadges() {
  const { store, isPreview } = useStorefront();
  const footer = useKitSection("footer");
  const badges = Boolean(store?.stripe_connected ?? isPreview) && footer.showPayments !== false ? csv(footer.paymentBadges) : [];
  if (!badges.length) return null;
  return (
    <ul className="lc-chips lc-pay-badges">
      {badges.map((badge) => (
        <li key={badge}>{badge}</li>
      ))}
    </ul>
  );
}
