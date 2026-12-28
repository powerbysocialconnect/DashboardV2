"use client";

import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { useStorefrontShortUrls } from "@/components/storefront/StorefrontHostProvider";
import { formatStoreLink } from "@/lib/storefront/storeLink";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useShippingQuote, type ClientShippingOption } from "@/lib/shipping/useShippingQuote";
import { startCheckout } from "./startCheckout";
import { DEMO_ITEM_PURCHASE_ERROR } from "./demoGuard";
import { focusPriceCheckNotice } from "@/components/themes/shared/PriceCheckNotice";

export const PAUSED_MESSAGE = "Checkout is temporarily paused for this store.";

/**
 * Everything the bag needs to go straight to Stripe: where to ship, which delivery option, the
 * total including delivery (the same number Stripe will charge) and the pay button's behaviour.
 * Used by the cart page and both cart drawers so they cannot drift apart.
 */
export function useDrawerCheckout(opts: {
  store: any;
  subdomain: string;
  isPreview?: boolean;
  /** Drawer open (or the cart page shown): the quote is only requested then. */
  open: boolean;
  orderNoteOn?: boolean;
}) {
  const { items, subtotal, total, discount, discountApplies, orderNote, pricesConfirmed, applyServerPrices } = useCart();
  const storeId: string | null = opts.isPreview ? null : opts.store?.id || null;

  const [shipCountry, setShipCountry] = useState("");
  const [postcode, setPostcode] = useState("");
  const [rateId, setRateId] = useState("");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const payingRef = useRef(false);

  // With one shipping country there is no country picker; once a postcode is typed, the quote must still
  // carry that country (the one the first quote answered with) or the postcode would be dropped.
  const [knownCountry, setKnownCountry] = useState("");
  const router = useContext(AppRouterContext);
  const storefront = useStorefrontOptional();
  const hostShortUrls = useStorefrontShortUrls();
  const shortUrls = hostShortUrls && !opts.isPreview;
  // Pro and Custom stores whose owner turned on the checkout page: the bag opens /checkout instead of
  // paying here. The server decides this (plan AND setting); a plan downgrade switches it off by itself.
  const checkoutPageMode = Boolean(storefront?.checkoutPageActive) && !opts.isPreview;
  const rawQuote = useShippingQuote({
    storeId,
    items,
    country: shipCountry || (postcode.trim() ? knownCountry : "") || null,
    postcode: postcode.trim() || null,
    discountCode: discountApplies ? discount?.code || null : null,
    enabled: opts.open && items.length > 0,
  });
  // On the checkout page the delivery choice is made there, so the bag shows no delivery rows.
  const quote = checkoutPageMode ? { ...rawQuote, options: [], settled: true, nothingToShip: true, error: null } : rawQuote;
  // A sample item cannot be bought on any path: the bag says so instead of opening the checkout page.
  const sampleInBag = checkoutPageMode && rawQuote.error === DEMO_ITEM_PURCHASE_ERROR;
  // The bag's total leaves delivery out when the choice is still to be made (here with several options,
  // or on the checkout page), unless nothing in the bag needs delivering.
  const deliveryNotInTotal = items.length > 0 && !(rawQuote.settled && rawQuote.nothingToShip);

  useEffect(() => {
    if (!shipCountry && quote.destCountry) setKnownCountry(quote.destCountry);
  }, [shipCountry, quote.destCountry]);

  const quotedCountry = shipCountry || quote.destCountry || "";
  const needsPostcode = Boolean(quotedCountry) && quote.postcodeCountries.includes(quotedCountry.toUpperCase());
  const options: ClientShippingOption[] = quote.options;
  // One option is selected for the shopper; with several, nothing is picked until they choose.
  const selected = options.length === 1 ? options[0] : options.find((o) => o.rateId === rateId) ?? null;
  const mustChoose = options.length > 1 && !selected;
  const totalBeforeDelivery = checkoutPageMode ? deliveryNotInTotal : mustChoose;
  const shippingAmount = selected?.amount ?? 0;
  const grandTotal = Math.round((total + shippingAmount) * 100) / 100;
  // A choice that is no longer on offer (country or postcode changed) is dropped, never kept silently.
  useEffect(() => {
    if (rateId && quote.settled && !options.some((o) => o.rateId === rateId)) setRateId("");
  }, [rateId, quote.settled, options]);
  // Back from Stripe can restore this page from the browser cache while still "paying".
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        payingRef.current = false;
        setPaying(false);
      }
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  const postcodeMissing = needsPostcode && postcode.trim().length === 0;

  // Whatever the shopper changes after an error makes the old message stale.
  useEffect(() => {
    setError(null);
  }, [quotedCountry, postcode, selected?.rateId, items.length, discount?.code]);

  const paused = opts.store?.public_status === "paused_checkout";
  const blocked =
    paused ||
    Boolean(opts.isPreview) ||
    sampleInBag ||
    items.length === 0 ||
    !pricesConfirmed ||
    !quote.settled ||
    postcodeMissing ||
    (!quote.nothingToShip && (Boolean(quote.error) || !selected));

  const pay = useCallback(async () => {
    if (blocked || payingRef.current || !storeId) return;
    if (checkoutPageMode) {
      const checkoutHref = formatStoreLink("/checkout", opts.subdomain, shortUrls);
      if (router) router.push(checkoutHref);
      else window.location.assign(checkoutHref);
      return;
    }
    payingRef.current = true;
    setPaying(true);
    setError(null);
    const sentItems = items;
    const result = await startCheckout({
      storeId,
      subdomain: opts.subdomain,
      origin: window.location.origin,
      shortUrls,
      items,
      orderNote: opts.orderNoteOn ? orderNote || null : null,
      discountCode: discountApplies ? discount?.code || null : null,
      expectedSubtotal: subtotal,
      expectedDiscount: discount && discountApplies ? Math.round((subtotal - total) * 100) / 100 : 0,
      country: quote.nothingToShip ? null : quotedCountry,
      postcode: needsPostcode ? postcode : null,
      shippingRateId: quote.nothingToShip ? null : selected?.rateId || null,
    });
    if (result.kind === "redirect") {
      // Stay "paying" while the browser leaves, so a second press cannot start a second session.
      window.location.href = result.url;
      return;
    }
    if (result.kind === "price_changed") {
      applyServerPrices(sentItems, result.error, {
        silentMessage: "Your total has been updated. Check it, then pay again.",
      });
      setTimeout(focusPriceCheckNotice, 60);
    } else {
      setError(result.message);
    }
    payingRef.current = false;
    setPaying(false);
  }, [blocked, checkoutPageMode, router, storeId, items, opts.subdomain, opts.orderNoteOn, orderNote, discountApplies, discount, subtotal, total, quote.nothingToShip, quotedCountry, needsPostcode, postcode, selected, applyServerPrices, shortUrls]);

  return {
    quote,
    options,
    selected,
    setRateId,
    country: quotedCountry,
    setCountry: setShipCountry,
    postcode,
    setPostcode,
    needsPostcode,
    postcodeMissing,
    mustChoose,
    totalBeforeDelivery,
    shippingAmount,
    grandTotal,
    deliverySettled: quote.settled,
    paying,
    error: error ?? (paused ? PAUSED_MESSAGE : sampleInBag ? DEMO_ITEM_PURCHASE_ERROR : null),
    canPay: !blocked && !paying,
    pay,
    checkoutPageMode,
  };
}
export type DrawerCheckout = ReturnType<typeof useDrawerCheckout>;
