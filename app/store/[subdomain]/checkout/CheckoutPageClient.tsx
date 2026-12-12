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
import { ShoppingBag, X, Minus, Plus, Loader2, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { useShippingQuote } from "@/lib/shipping/useShippingQuote";
import ShipToCountrySelect from "@/components/themes/shared/ShipToCountrySelect";
import { toCheckoutItem } from "@/lib/commerce/cartLine";
import { readCheckoutHandoff, keepIfOffered } from "@/lib/commerce/checkoutHandoff";
import { vatNote } from "@/lib/stores/brandSettings";
import { readErrorMessage } from "@/lib/apiErrorMessage";

/**
 * CHECKOUT CONTENT COMPONENT
 * Handles 2 Steps: 'shipping' and 'payment'
 */
function CheckoutContent({ store, subdomain }: { store: any, subdomain: string }) {
  const router = useRouter();
  const { items, subtotal, total, updateQuantity, removeItem, discount, applyDiscount, removeDiscount, clearCart , orderNote, setOrderNote, pricesConfirmed, applyServerPrices, discountApplies, priceStatus, lineProblems } = useCart();
  usePriceCheckOnOpen();
  const storefront = useStorefrontOptional();
  const orderNoteOn = storefront?.cartDrawerConfig?.orderNoteEnabled ?? false;
  const orderNoteLabel = storefront?.cartDrawerConfig?.orderNoteLabel || "Order note";

  const [step, setStep] = useState<'shipping' | 'payment'>('shipping');
  const [isApplyingCode, setIsApplyingCode] = useState(false);
  const [isCheckoutLoading, setIsCheckoutLoading] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [showPromoInput, setShowPromoInput] = useState(false);

  // Form State
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    address: "",
    city: "",
    zip: "",
    // Filled from the store's own country once the first quote returns; never assumed.
    country: ""
  });

  // Delivery options are quoted on the server for this address (same engine as the charge).
  const quote = useShippingQuote({
    storeId: store?.id,
    items,
    country: form.country,
    postcode: form.zip,
    discountCode: discountApplies ? discount?.code || null : null,
  });
  const shippingMethods = quote.options.map((o) => ({
    id: o.rateId,
    name: o.name,
    rate: o.amount,
    description: o.estimatedDays || (o.kind === "pickup" ? "Collect in person" : ""),
  }));
  useEffect(() => {
    if (!form.country && quote.destCountry) setForm((f) => (f.country ? f : { ...f, country: quote.destCountry! }));
  }, [quote.destCountry, form.country]);
  const [selectedShippingId, setSelectedShippingId] = useState<string>("");
  // The bag's country, postcode and delivery choice, carried over once. The choice stays only if the
  // server still offers it for that address (checked below once the quote has settled).
  const [carriedRate, setCarriedRate] = useState("");
  useEffect(() => {
    const h = readCheckoutHandoff(subdomain);
    if (!h) return;
    setForm((f) => ({ ...f, country: f.country || h.country, zip: f.zip || h.postcode }));
    setCarriedRate(h.rateId);
  }, [subdomain]);
  useEffect(() => {
    if (!quote.settled) return;
    const offered = shippingMethods.map((m) => m.id);
    if (offered.includes(selectedShippingId)) return;
    // One option is selected for the shopper; with several they choose, a carried choice only if still offered.
    const carried = keepIfOffered(carriedRate, offered);
    setSelectedShippingId(offered.length === 1 ? offered[0] : carried);
    if (carriedRate && !carried) setCarriedRate("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote.options, quote.settled, carriedRate]);
  const selectedShipping = shippingMethods.find(m => m.id === selectedShippingId);
  const shippingCost = selectedShipping?.rate || 0;

  const finalTotal = total + shippingCost;
  // No delivery figure (and no total that leaves it out) until the quote matches the bag on screen.
  const shippingPending = !quote.settled || (shippingMethods.length > 0 && !selectedShipping);

  const handleApplyPromo = async () => {
    if (!promoCode.trim() || !store) return;
    setIsApplyingCode(true);
    const result = await applyDiscount(promoCode, store.id);
    setIsApplyingCode(false);
    if (result.success) {
      toast.success(result.message);
      setPromoCode("");
    } else {
      toast.error(result.message);
    }
  };

  const handleProcessOrder = async () => {
    if (items.length === 0 || !store || !pricesConfirmed || shippingPending) return;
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
          success_url: `${window.location.origin}/store/${subdomain}/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${window.location.origin}/store/${subdomain}/checkout`,
          customer_details: form,
          shipping_address: { country: form.country, postcode: form.zip || null },
          shipping_rate_id: selectedShippingId || null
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

  if (items.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="text-center space-y-8">
           <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--pc-text)]">&mdash; your bag</h1>
           <p className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] text-lg">Your bag is currently empty.</p>
           <Link href={`/store/${subdomain}`} className="inline-block border-b-2 border-[var(--pc-text)] pb-1 font-bold text-sm tracking-widest uppercase text-[var(--pc-text)]">
             Continue shopping &mdash;
           </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-20 pb-32">
      <div className="max-w-[1400px] mx-auto px-6 md:px-12">

        <div className="grid grid-cols-1 xl:grid-cols-[200px_minmax(0,1fr)_300px] gap-12 xl:gap-8">

          {/* Sidebar Navigation */}
          <div className="hidden xl:block space-y-4 pt-2">
            <div className="flex flex-col gap-6">
              <div aria-current={step === 'shipping' ? "step" : undefined} className={`flex items-center gap-3 ${step !== 'shipping' ? 'text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]' : 'text-[var(--pc-text)]'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${step !== 'shipping' ? 'border border-current' : 'bg-[var(--pc-text)]'}`}></span>
                <span className="text-[13px] font-bold tracking-[0.2em] uppercase">01. Shipping</span>
              </div>
              <div aria-current={step === 'payment' ? "step" : undefined} className={`flex items-center gap-3 ${step !== 'payment' ? 'text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]' : 'text-[var(--pc-text)]'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${step !== 'payment' ? 'border border-current' : 'bg-[var(--pc-text)]'}`}></span>
                <span className="text-[13px] font-bold tracking-[0.2em] uppercase">02. Payment</span>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="space-y-16">
            <PriceCheckNotice currency={store.currency || "GBP"} />

            {/* STEP 1: SHIPPING FORM */}
            {step === 'shipping' && (
              <div className="space-y-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--pc-text)]">&mdash; Shipping</h1>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                  <div className="space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">First Name</label>
                    <input
                      type="text"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.firstName}
                      onChange={(e) => setForm({...form, firstName: e.target.value})}
                      placeholder="Jane"
                    />
                  </div>
                  <div className="space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Last Name</label>
                    <input
                      type="text"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.lastName}
                      onChange={(e) => setForm({...form, lastName: e.target.value})}
                      placeholder="Doe"
                    />
                  </div>
                  <div className="col-span-full space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Email Address</label>
                    <input
                      type="email"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.email}
                      onChange={(e) => setForm({...form, email: e.target.value})}
                      placeholder="jane@example.com"
                    />
                  </div>
                  <div className="col-span-full space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Delivery Address</label>
                    <input
                      type="text"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.address}
                      onChange={(e) => setForm({...form, address: e.target.value})}
                      placeholder="Street name and number"
                    />
                  </div>
                  <div className="space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">City</label>
                    <input
                      type="text"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.city}
                      onChange={(e) => setForm({...form, city: e.target.value})}
                      placeholder="London"
                    />
                  </div>
                  <div className="space-y-1 border-b border-[var(--pc-border)] pb-2">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Zip / Postal Code</label>
                    <input
                      type="text"
                      className="w-full bg-transparent outline-none font-bold text-[15px] placeholder:text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]"
                      value={form.zip}
                      onChange={(e) => setForm({...form, zip: e.target.value})}
                      placeholder="Postcode / ZIP"
                    />
                  </div>
                  <div className="space-y-2 border-b border-[var(--pc-border)] pb-2 relative">
                    <label className="text-[10px] font-black uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Country</label>
                    <ShipToCountrySelect
                      label="Country"
                      countries={quote.countries}
                      value={form.country || quote.destCountry || ""}
                      onChange={(code) => setForm({ ...form, country: code })}
                      className="w-full min-h-[44px] bg-transparent outline-none font-bold text-[15px] cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-8 pt-6">
                  <h3 className="text-[11px] font-black uppercase tracking-[0.25em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">02. Delivery Method</h3>
                  <div className="space-y-4">
                    {quote.error && (
                      <p role="alert" className="text-[13px] font-medium text-red-700">{quote.error}</p>
                    )}
                    {quote.nothingToShip && (
                      <p className="text-[13px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Nothing in your bag needs delivery.</p>
                    )}
                    {shippingMethods.length > 1 && !selectedShippingId && (
                      <p role="status" className="text-[13px] font-medium text-[var(--pc-text)]">Choose a delivery option</p>
                    )}
                    {shippingMethods.map((method) => (
                      <button
                        key={method.id}
                        onClick={() => setSelectedShippingId(method.id)}
                        className={`w-full flex items-center justify-between p-6 border transition-all duration-300 ${selectedShippingId === method.id ? 'border-[var(--pc-text)] bg-[var(--pc-surface)]' : 'border-[var(--pc-border)] hover:border-[var(--pc-border)]'}`}
                      >
                        <div className="flex items-center gap-4 text-left">
                          <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${selectedShippingId === method.id ? 'border-[var(--pc-text)]' : 'border-[var(--pc-border)]'}`}>
                            {selectedShippingId === method.id && <div className="w-2 h-2 rounded-full bg-[var(--pc-text)]"></div>}
                          </div>
                          <div>
                            <p className="text-[13px] font-bold uppercase tracking-tight">{method.name}</p>
                            <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">{method.description || 'Standard delivery'}</p>
                          </div>
                        </div>
                        <span className="text-[14px] font-black tabular-nums">{method.rate === 0 ? 'FREE' : formatPrice(method.rate, store.currency || 'GBP')}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => {
                    if (!form.firstName || !form.email || !form.address) {
                      toast.error("Please fill in the required fields");
                      return;
                    }
                    if (!selectedShippingId && !quote.nothingToShip) {
                      toast.error("Choose a delivery option", { style: { color: "#b91c1c" } });
                      return;
                    }
                    if (!pricesConfirmed) {
                      toast.error(priceStatus === "error" ? "We could not check the latest prices. Use Try again at the top of the page." : priceStatus === "problem" ? "An item in your bag needs attention. See the notice at the top of the page." : "Prices are still being checked. Try again in a moment.");
                      document.querySelector('[data-testid="price-check-notice"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
                      return;
                    }
                    setStep('payment');
                    window.scrollTo(0, 0);
                  }}
                  className="w-full md:w-auto px-12 py-5 bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[11px] font-black uppercase tracking-[0.25em] hover:opacity-90 transition-all active:scale-[0.98]"
                >
                  Continue to Payment
                </button>
              </div>
            )}

            {/* STEP 2: PAYMENT / REVIEW */}
            {step === 'payment' && (
              <div className="space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="flex flex-col items-start md:flex-row md:items-end justify-between gap-4">
                   <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--pc-text)]">&mdash; Payment</h1>
                   <button onClick={() => setStep('shipping')} className="text-[11px] font-black uppercase tracking-widest text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors border-b border-transparent hover:border-[var(--pc-text)] pb-0.5">Edit shipping</button>
                </div>

                <div className="overflow-x-auto pt-4">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-[var(--pc-border)] text-[11px] font-bold uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                        <th className="pb-6 pr-2 md:pr-4 w-12 font-medium">№</th>
                        <th className="pb-6 px-2 md:px-4 font-medium">Product</th>
                        <th className="pb-6 px-2 md:px-4 font-medium hidden md:table-cell">Option</th>
                        <th className="pb-6 px-2 md:px-4 font-medium text-center">Quantity</th>
                        <th className="pb-6 pl-2 md:pl-4 text-right font-medium">Price</th>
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
                              <div className="w-20 md:w-24 h-32 flex-shrink-0 bg-[var(--pc-surface)] overflow-hidden">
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
                                {item.variant_name ? (
                                  <p className="md:hidden text-[12px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">{item.variant_name}</p>
                                ) : null}
                                <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">Ref: {item.product_id.split('-')[0].toUpperCase()}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-10 px-2 md:px-4 hidden md:table-cell" style={{ verticalAlign: 'top' }}>
                             <span className="text-[14px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase">
                              {item.variant_name || "—"}
                            </span>
                          </td>
                          <td className="py-10 px-2 md:px-4 text-center" style={{ verticalAlign: 'top' }}>
                            <span className="text-[var(--pc-text)] font-bold tabular-nums text-[14px]">{item.quantity}</span>
                          </td>
                          <td className="py-10 pl-2 md:pl-4 text-right" style={{ verticalAlign: 'top' }}>
                            <span className="text-[15px] font-bold text-[var(--pc-text)] tabular-nums">{formatPrice(item.price * item.quantity, store.currency || 'GBP')}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="pt-12">
                   {/* Promo logic */}
                   <div className="space-y-6">
                    {discount ? (
                        <div className="flex items-center gap-6 bg-[var(--pc-surface)] border border-[var(--pc-border)] p-6 max-w-[400px]">
                          <div className="flex-1">
                            <p className="text-[12px] font-black uppercase tracking-widest mb-1">PROMO APPLIED: {discount.code}</p>
                            <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">
                              {discount.type === 'percentage' ? `${discount.value}% OFF` : `${formatPrice(discount.value, store.currency || 'GBP')} OFF`}
                            </p>
                          </div>
                          <button
                            onClick={removeDiscount}
                            className="text-[11px] font-black uppercase tracking-widest border-b border-[var(--pc-text)] pb-0.5 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors"
                          >
                            REMOVE
                          </button>
                        </div>
                      ) : (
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
                                className="bg-transparent text-[12px] font-bold uppercase tracking-widest flex-1 outline-none font-sans"
                                value={promoCode}
                                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                                onKeyDown={(e) => e.key === 'Enter' && handleApplyPromo()}
                              />
                              <button
                                className="text-[12px] font-black tracking-widest text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors p-2"
                                onClick={handleApplyPromo}
                                disabled={isApplyingCode || !promoCode.trim()}
                              >
                                {isApplyingCode ? '...' : 'APPLY'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                   </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: Order Summary (Always Visible) */}
          <div className="w-full space-y-12">
            <div className="bg-[var(--pc-surface)] p-8 space-y-8 border border-[var(--pc-border)]">
              <h2 className="text-[11px] font-black uppercase tracking-[0.25em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Your Order</h2>

              <div className="space-y-6 max-h-[400px] overflow-y-auto pr-2 scrollbar-hide">
                {items.map((item) => (
                  <div key={item.id} className="flex gap-4">
                    <div className="w-16 h-20 bg-[var(--pc-surface)] flex-shrink-0 overflow-hidden border border-[var(--pc-border)]">
                       {item.image ? (
                         <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                       ) : (
                         <div className="w-full h-full flex items-center justify-center text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]" role="img" aria-label={item.name}>
                           <ShoppingBag className="w-5 h-5" />
                         </div>
                       )}
                    </div>
                    <div className="flex-1 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-tight line-clamp-1">{item.name}</p>
                      <p className="text-[10px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">Qty: {item.quantity}</p>
                      {item.variant_name ? (
                        <p className="text-[10px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest">{item.variant_name}</p>
                      ) : null}
                      {lineProblems[item.id] ? (
                        <p className="text-[10px] font-bold uppercase tracking-widest underline decoration-2 underline-offset-4" data-testid="line-problem-mark">
                          {lineProblems[item.id].code === "UNAVAILABLE" ? "No longer available" : "Needs attention"}
                        </p>
                      ) : null}
                      <p className="text-[12px] font-bold tabular-nums">{formatPrice(item.price * item.quantity, store.currency || 'GBP')}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-4 pt-8 border-t border-[var(--pc-border)]">
                <div className="flex justify-between items-center text-[13px]">
                  <span className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest text-[10px]">Subtotal</span>
                  <span className="text-[var(--pc-text)] font-bold tabular-nums">{formatPrice(subtotal, store.currency || 'GBP')}</span>
                </div>
                <div className="flex justify-between items-center text-[13px]">
                  <span className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium uppercase tracking-widest text-[10px]">Shipping</span>
                  <span className="text-[var(--pc-text)] font-bold tabular-nums">
                    {shippingPending ? 'Calculating...' : selectedShippingId ? (shippingCost === 0 ? 'FREE' : formatPrice(shippingCost, store.currency || 'GBP')) : '—'}
                  </span>
                </div>
                {discount && discountApplies && subtotal - total > 0 && (
                  <div className="flex justify-between items-center text-[13px] text-green-600">
                    <span className="font-medium uppercase tracking-widest text-[10px]">Discount</span>
                    <span className="font-bold tabular-nums">
                      -{formatPrice(subtotal - total, store.currency || 'GBP')}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-6 border-t border-[var(--pc-text)] flex justify-between items-baseline">
                <span className="text-[16px] font-black uppercase tracking-tighter text-[var(--pc-text)]">Total</span>
                <div className="text-right">
                  <span className="flex items-center justify-end h-9 text-3xl font-black tabular-nums tracking-tighter text-[var(--pc-text)]" data-testid="checkout-total">
                    {shippingPending ? <span className="text-sm tracking-normal text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">Calculating...</span> : formatPrice(finalTotal, store.currency || 'GBP')}
                  </span>
                  {vatNote(store?.branding, "checkout") && <p className="text-[9px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] mt-1 uppercase tracking-widest font-bold" data-testid="checkout-vat-note">{vatNote(store?.branding, "checkout")}</p>}
                </div>
              </div>

              {orderNoteOn && (
                <OrderNoteField label={orderNoteLabel} value={orderNote} onChange={setOrderNote} />
              )}
              {step === 'payment' && (
                <div className="pt-4">
                  <button
                    onClick={handleProcessOrder}
                    disabled={isCheckoutLoading || items.length === 0 || !pricesConfirmed || shippingPending}
                    className="w-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] py-5 text-[11px] font-black uppercase tracking-[0.3em] transition-all hover:opacity-90 active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    {isCheckoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Pay with Card
                  </button>
                </div>
              )}
            </div>

            <div className="px-4 py-8 border-l-2 border-[var(--pc-border)] space-y-4">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--pc-text)]">Secure Checkout</p>
                <p className="text-[11px] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] leading-relaxed font-medium">All transactions are processed securely via Stripe. Your data is protected under industry standards.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutPage({ shell = {} }: { shell?: Record<string, unknown> }) {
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
  if (store.public_status === "paused_checkout") {
    return (
      <main className="mx-auto max-w-lg space-y-4 px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Checkout is temporarily paused</h1>
        <Link className="underline" href={"/store/" + subdomain}>Continue browsing</Link>
      </main>
    );
  }

  return (
    <ThemeShell {...shell} store={store} currency={store.currency || 'GBP'} products={[]}>
      <CheckoutContent store={store} subdomain={subdomain} />
    </ThemeShell>
  );
}
