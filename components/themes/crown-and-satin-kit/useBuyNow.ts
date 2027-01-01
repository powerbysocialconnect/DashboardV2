"use client";

/**
 * "Buy it now": into the cart, then straight to payment when there is no delivery choice to make
 * (one option, one country, no postcode needed, or nothing to ship). Otherwise, and on any problem,
 * the cart opens and the shopper goes on from there. A store on the checkout page goes to that page.
 * The same path as the shared ProductActions.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { useStorefrontShortUrls } from "@/components/storefront/StorefrontHostProvider";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { toCheckoutItem } from "@/lib/commerce/cartLine";
import { startCheckout } from "@/lib/commerce/startCheckout";
import { deliveryChoiceNeeded } from "@/lib/shipping/deliveryChoice";
import type { CartLine } from "./shared";

export function useBuyNow() {
  const ctx = useStorefront();
  const getStoreLink = useStoreLink();
  const shortUrls = useStorefrontShortUrls();
  const router = useRouter();
  const { openCart } = useUI();
  const { items, addItem, subtotal, total, discount, discountApplies, orderNote } = useCart();
  const [lineId, setLineId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Back from payment can restore this page while the button is still waiting.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setBusy(false);
      setLineId(null);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    if (!lineId || !items.some((item) => item.id === lineId)) return;
    setLineId(null);
    if (ctx.checkoutPageActive) {
      setBusy(false);
      router.push(getStoreLink("/checkout"));
      return;
    }
    const storeId = ctx.store?.id;
    const showCart = () => {
      setBusy(false);
      openCart();
    };
    if (!storeId) return showCart();
    const code = discountApplies ? discount?.code || null : null;
    (async () => {
      try {
        const res = await fetch(`/api/headless/stores/${storeId}/shipping-quote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: items.map((item) => toCheckoutItem(item as any)), discount_code: code }),
        });
        const quote = await res.json().catch(() => null);
        if (!deliveryChoiceNeeded(quote)) {
          const result = await startCheckout({
            storeId,
            subdomain: ctx.subdomain || "",
            origin: window.location.origin,
            shortUrls,
            items: items as any,
            orderNote: ctx.cartDrawerConfig?.orderNoteEnabled ? orderNote || null : null,
            discountCode: code,
            expectedSubtotal: subtotal,
            expectedDiscount: discount && discountApplies ? Math.round((subtotal - total) * 100) / 100 : 0,
            country: quote?.ok ? quote.dest?.country : null,
            postcode: null,
            shippingRateId: quote?.ok ? quote.options?.[0]?.rateId : null,
          });
          if (result.kind === "redirect") {
            window.location.href = result.url;
            return;
          }
        }
      } catch {
        // The cart explains what is wrong.
      }
      showCart();
    })();
    // Runs once per press, when the new line has reached the cart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineId, items]);

  return {
    busy,
    buyNow: (line: CartLine) => {
      if (busy) return;
      setBusy(true);
      addItem(line);
      setLineId(String(line.id));
    },
  };
}
