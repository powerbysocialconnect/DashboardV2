"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useStorefrontOptional } from "@/components/themes/shared/ThemeFrame";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import PriceCheckNotice, { focusPriceCheckNotice } from "@/components/themes/shared/PriceCheckNotice";
import { formatPrice } from "@/lib/currency";
import { createClient } from "@/lib/supabase/client";
import { PUBLIC_STORE_SELECT } from "@/lib/stores/publicStoreFields";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { ShoppingBag, X, Minus, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useShippingQuote } from "@/lib/shipping/useShippingQuote";
import ShipToCountrySelect from "@/components/themes/shared/ShipToCountrySelect";
import { toCheckoutItem } from "@/lib/commerce/cartLine";
import { vatNote } from "@/lib/stores/brandSettings";
import { readErrorMessage } from "@/lib/apiErrorMessage";

/**
 * CART CONTENT COMPONENT
 * This component uses useCart and is wrapped by CartProvider inside CoreLayout
 */
function CartContent({ store, subdomain }: { store: any, subdomain: string }) {
  const router = useRouter();
  const { items, subtotal, total, updateQuantity, removeItem, discount, applyDiscount , orderNote, setOrderNote, pricesConfirmed, applyServerPrices, discountApplies, lineProblems } = useCart();
  usePriceCheckOnOpen();
  const storefront = useStorefrontOptional();
  const orderNoteOn = storefront?.cartDrawerConfig?.orderNoteEnabled ?? false;
  const orderNoteLabel = storefront?.cartDrawerConfig?.orderNoteLabel || "Order note";

  const [isApplyingCode, setIsApplyingCode] = useState(false);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [showPromoInput, setShowPromoInput] = useState(false);

  // Estimate for the store's default destination; checkout charges the same engine's price.
  // Shoppers pick where to ship before paying, so Stripe is locked to a country we quoted.
  const [shipCountry, setShipCountry] = useState<string>("");
  const quote = useShippingQuote({ storeId: store?.id, items, country: shipCountry || null, discountCode: discountApplies ? discount?.code || null : null });
  const quotedCountry = shipCountry || quote.destCountry || "";
  const cheapestShipping = quote.options[0]?.amount || 0;
  const finalTotal = total + cheapestShipping;

  const handleApplyPromo = async () => {
    if (!promoCode.trim() || !store) return;
    setIsApplyingCode(true);
    const result = await applyDiscount(promoCode, store.id);
    setIsApplyingCode(false);
    if (result.success) {
      toast.success(result.message);
      setShowPromoInput(false);
    } else {
      toast.error(result.message);
    }
  };

  const handleProcessOrder = async () => {
    if (items.length === 0 || !store || !pricesConfirmed || !quote.settled) return;
    setIsCheckoutLoading(true);
    const sentItems = items;

    try {
      const response = await fetch(`/api/headless/stores/${store.id}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((item) => toCheckoutItem(item as any)),
          order_note: orderNoteOn ? orderNote || null : null,
          discount_code: discountApplies ? discount?.code || null : null,
          expected_subtotal: subtotal,
          expected_discount: discount && discountApplies ? Math.round((subtotal - total) * 100) / 100 : 0,
          ...(quotedCountry ? { shipping_address: { country: quotedCountry, postcode: null } } : {}),
          success_url: `${window.location.origin}/store/${subdomain}/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${window.location.origin}/store/${subdomain}/cart`,
        }),
      });

      const data = await response.json();
      if (response.status === 409 && data?.error?.code === "PRICE_CHANGED") {
        // The server priced the bag differently: show the new total and wait for another press.
        applyServerPrices(sentItems, data.error, {
          silentMessage: "Your total has been updated. Check it, then pay again.",
        });
        setIsCheckoutLoading(false);
        // Phone: the notice sits at the top of the page, so bring it into view and focus it.
        setTimeout(focusPriceCheckNotice, 60);
        return;
      }
      if (data.url) {
        window.location.href = data.url;
      } else {
        toast.error(readErrorMessage(data, "Failed to initiate checkout"));
        setIsCheckoutLoading(false);
      }
    } catch (err) {
      toast.error("An error occurred. Please try again.");
      setIsCheckoutLoading(false);
    }
  };

  return (
    <div className="min-h-screen pt-20 pb-32">
      <div className="max-w-[1400px] mx-auto px-6 md:px-12">

        <div className="grid grid-cols-1 lg:grid-cols-[250px_1fr_350px] gap-12 lg:gap-24">

          {/* Sidebar Navigation */}
          <div className="hidden lg:block space-y-4 pt-2">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3" aria-current="step">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--pc-text)]"></span>
                <span className="text-[13px] font-bold tracking-widest uppercase">Cart</span>
              </div>
              <div className="flex items-center gap-3 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                <span className="w-1.5 h-1.5 rounded-full border border-current"></span>
                <span className="text-[13px] font-bold tracking-widest uppercase">Shipping</span>
              </div>
              <div className="flex items-center gap-3 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                <span className="w-1.5 h-1.5 rounded-full border border-current"></span>
                <span className="text-[13px] font-bold tracking-widest uppercase">Payment</span>
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="space-y-16">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--pc-text)]">
              &mdash; your bag
            </h1>
            <PriceCheckNotice currency={store.currency || "GBP"} />

            {items.length === 0 ? (
              <div className="py-20">
                <p className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] text-lg mb-8">Your bag is currently empty.</p>
                <Link href={`/store/${subdomain}`} className="inline-block border-b-2 border-[var(--pc-text)] pb-1 font-bold text-sm tracking-widest uppercase">
                  Continue shopping &mdash;
                </Link>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[var(--pc-border)] text-[11px] font-bold uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                      <th className="pb-6 pr-2 md:pr-4 w-12 font-medium">№</th>
                      <th className="pb-6 px-2 md:px-4 font-medium">Product</th>
                      <th className="pb-6 px-2 md:px-4 font-medium hidden md:table-cell">Colour</th>
                      <th className="pb-6 px-2 md:px-4 font-medium hidden md:table-cell">Size</th>
                      <th className="pb-6 px-2 md:px-4 font-medium text-center">Quantity</th>
                      <th className="pb-6 pl-2 md:pl-4 text-right font-medium">Price</th>
                      <th className="pb-6 pl-2 md:pl-4 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {items.map((item, idx) => (
                      <tr key={item.id} className="group">
                        <td className="py-10 pr-2 md:pr-4 text-[14px] font-bold tabular-nums text-[var(--pc-text)]" style={{ verticalAlign: 'top' }}>
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-10 px-2 md:px-4">
                          <div className="flex flex-col md:flex-row gap-6">
                            <div className="w-24 h-32 flex-shrink-0 bg-[var(--pc-surface)] overflow-hidden">
                              {item.image ? (
                                <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                                  <ShoppingBag className="w-8 h-8" />
                                </div>
                              )}
                            </div>
                            <div className="space-y-1">
                              <Link href={`/store/${subdomain}/product/${item.product_id}`} className="text-[15px] font-bold text-[var(--pc-text)] hover:opacity-60 transition-opacity uppercase tracking-tight">
                                {item.name}
                              </Link>
                              {(item as any).variant_name && (
                                <p className="text-[12px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">
                                  {(item as any).variant_name}
                                </p>
                              )}
                              <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">
                                Ref: {item.product_id.split('-')[0].toUpperCase()}
                              </p>
                              {lineProblems[item.id] ? (
                                <p className="text-[11px] font-bold uppercase tracking-widest underline decoration-2 underline-offset-4" data-testid="line-problem-mark">
                                  {lineProblems[item.id].code === "UNAVAILABLE" ? "No longer available" : "Needs attention"}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td className="py-10 px-2 md:px-4 hidden md:table-cell" style={{ verticalAlign: 'top' }}>
                          <span className="text-[14px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium capitalize">
                            {(item as any).variant_selections?.Colour ||
                              (item as any).variant_selections?.colour ||
                              (item as any).variant_selections?.Color ||
                              (item as any).variant_selections?.color ||
                              "—"}
                          </span>
                        </td>
                        <td className="py-10 px-2 md:px-4 hidden md:table-cell" style={{ verticalAlign: 'top' }}>
                           <span className="text-[14px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase">
                            {(item as any).variant_selections?.Size ||
                              (item as any).variant_selections?.size ||
                              "—"}
                          </span>
                        </td>
                        <td className="py-10 px-2 md:px-4" style={{ verticalAlign: 'top' }}>
                          <div className="flex items-center justify-center gap-4 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">
                            <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="hover:text-[var(--pc-text)] transition-colors">
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="text-[var(--pc-text)] font-bold tabular-nums">{item.quantity}</span>
                            <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="hover:text-[var(--pc-text)] transition-colors">
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                        <td className="py-10 pl-2 md:pl-4 text-right" style={{ verticalAlign: 'top' }}>
                          <span className="text-[15px] font-bold text-[var(--pc-text)] tabular-nums">
                            {formatPrice(item.price * item.quantity, store.currency || 'GBP')}
                          </span>
                        </td>
                        <td className="py-10 pl-2 md:pl-4 text-right" style={{ verticalAlign: 'top' }}>
                          <button onClick={() => removeItem(item.id)} className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors">
                            <X className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pt-12 flex flex-col md:flex-row justify-between items-start gap-12">
                  <div className="space-y-6">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id="promo-toggle"
                        className="w-4 h-4 accent-black cursor-pointer"
                        checked={showPromoInput}
                        onChange={(e) => setShowPromoInput(e.target.checked)}
                      />
                      <label htmlFor="promo-toggle" className="text-[13px] font-bold text-[var(--pc-text)] cursor-pointer select-none">I have a promocode</label>
                    </div>

                    {showPromoInput && (
                      <div className="flex items-center border-b border-[var(--pc-text)] pb-1 max-w-[250px]">
                        <input
                          type="text"
                          placeholder="ENTER CODE"
                          className="bg-transparent text-[12px] font-bold uppercase tracking-widest flex-1 outline-none"
                          value={promoCode}
                          onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                        />
                        <button
                          className="text-[12px] font-black tracking-widest text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors p-2"
                          onClick={handleApplyPromo}
                          disabled={isApplyingCode}
                        >
                          {isApplyingCode ? '...' : 'APPLY'}
                        </button>
                      </div>
                    )}

                    <div className="pt-8">
                      <Link href={`/store/${subdomain}`} className="inline-block border-b border-[var(--pc-text)] pb-1 font-bold text-[12px] tracking-widest uppercase">
                        Continue shopping &mdash;
                      </Link>
                    </div>
                  </div>

                  <div className="w-full md:w-[350px] space-y-6">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center text-[14px]">
                        <span className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">Subtotal</span>
                        <span className="text-[var(--pc-text)] font-bold tabular-nums">{formatPrice(subtotal, store.currency || 'GBP')}</span>
                      </div>
                      {quote.countries.length > 0 && !quote.nothingToShip && (
                        <div className="flex justify-between items-center gap-4 text-[14px]">
                          <label htmlFor="pc-cart-ship-to" className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium shrink-0">Ship to</label>
                          <ShipToCountrySelect
                            id="pc-cart-ship-to"
                            countries={quote.countries}
                            value={quotedCountry}
                            onChange={setShipCountry}
                            className="min-h-[44px] max-w-[60%] bg-transparent text-right font-bold text-[var(--pc-text)] outline-none cursor-pointer"
                          />
                        </div>
                      )}
                      <div className="flex justify-between items-center text-[14px]">
                        <span className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">Estimated delivery costs</span>
                        <span className="text-[var(--pc-text)] font-bold tabular-nums">
                          {!quote.settled ? "Calculating..." : quote.error ? "—" : quote.options.length > 0 ? (cheapestShipping > 0 ? formatPrice(cheapestShipping, store.currency || 'GBP') : "FREE") : quote.nothingToShip ? "FREE" : "—"}
                        </span>
                      </div>
                      {quote.error && (
                        <p role="alert" className="text-[13px] font-semibold text-red-600">{quote.error}</p>
                      )}
                      {discount && discountApplies && subtotal - total > 0 && (
                        <div className="flex justify-between items-center text-[14px] text-green-600">
                           <span className="font-medium">Discount ({discount.code})</span>
                           <span className="font-bold tabular-nums">
                             -{formatPrice(subtotal - total, store.currency || 'GBP')}
                           </span>
                        </div>
                      )}
                    </div>
                    <div className="pt-6 border-t border-[var(--pc-border)] flex justify-between items-baseline">
                      <span className="text-[18px] font-bold uppercase tracking-tighter">Total</span>
                      <div className="text-right">
                        <span className="flex items-center justify-end h-10 text-4xl font-bold tabular-nums tracking-tighter" data-testid="cart-total">
                          {quote.settled ? formatPrice(finalTotal, store.currency || 'GBP') : <span className="text-base tracking-normal text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Calculating...</span>}
                        </span>
                        {vatNote(store?.branding, "cart") && <p className="text-[10px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] mt-1 uppercase tracking-widest font-bold" data-testid="cart-vat-note">{vatNote(store?.branding, "cart")}</p>}
                      </div>
                    </div>

                    {orderNoteOn && (
                      <OrderNoteField label={orderNoteLabel} value={orderNote} onChange={setOrderNote} />
                    )}
                    <button
                      onClick={handleProcessOrder}
                      disabled={isCheckoutLoading || !pricesConfirmed || !quote.settled}
                      className="w-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] py-5 text-[12px] font-black uppercase tracking-[0.2em] transition-all hover:opacity-90 active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-70"
                    >
                      {isCheckoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      {isCheckoutLoading ? 'Directing to secure payment...' : 'Process order'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="hidden xl:block"></div>
        </div>
      </div>
    </div>
  );
}

export default function CartPage({ shell = {} }: { shell?: Record<string, unknown> }) {
  const params = useParams<{ subdomain: string }>();
  const subdomain = params.subdomain;
  const supabase = createClient();

  const [store, setStore] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      const { data: storeData } = await supabase
        .from("stores")
        .select(PUBLIC_STORE_SELECT)
        .eq("subdomain", subdomain)
        .single();

      if (storeData) {
        setStore(storeData);
      }
      setLoading(false);
    }
    fetchData();
  }, [subdomain, supabase]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--pc-bg)]">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--pc-text)]" />
      </div>
    );
  }

  if (!store) return <div>Store not found</div>;

  return (
    <ThemeShell {...shell} store={store} currency={store.currency || 'GBP'} products={[]}>
      <CartContent store={store} subdomain={subdomain} />
    </ThemeShell>
  );
}
