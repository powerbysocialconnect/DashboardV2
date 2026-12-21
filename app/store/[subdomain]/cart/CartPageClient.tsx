"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import OrderNoteField from "@/components/themes/shared/OrderNoteField";
import { useStorefrontOptional, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";
import { useCart, usePriceCheckOnOpen } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import PriceCheckNotice from "@/components/themes/shared/PriceCheckNotice";
import { formatPrice } from "@/lib/currency";
import { createClient } from "@/lib/supabase/client";
import { PUBLIC_STORE_SELECT } from "@/lib/stores/publicStoreFields";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { ShoppingBag, X, Minus, Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useDrawerCheckout } from "@/lib/commerce/useDrawerCheckout";
import DeliveryPicker from "@/components/themes/shared/DeliveryPicker";
import { vatNote } from "@/lib/stores/brandSettings";
import { PageViewSlot } from "@/components/themes/shared/pageViews";

/**
 * CART CONTENT COMPONENT
 * This component uses useCart and is wrapped by CartProvider inside CoreLayout
 */
function QtyControls({ item, updateQuantity }: { item: any; updateQuantity: (id: string, q: number) => void }) {
  const btn = "inline-flex items-center justify-center min-w-11 min-h-11 hover:text-[var(--pc-text)] transition-colors";
  return (
    <div className="flex items-center justify-start md:justify-center gap-1 md:gap-2 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">
      <button type="button" aria-label={`Decrease quantity of ${item.name}`} onClick={() => updateQuantity(item.id, item.quantity - 1)} className={btn}>
        <Minus className="w-4 h-4" />
      </button>
      <span className="text-[var(--pc-text)] font-bold tabular-nums min-w-[1.5ch] text-center" aria-live="polite">{item.quantity}</span>
      <button type="button" aria-label={`Increase quantity of ${item.name}`} onClick={() => updateQuantity(item.id, item.quantity + 1)} className={btn}>
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}

function CartContent({ store, subdomain }: { store: any, subdomain: string }) {
  const { items, subtotal, total, updateQuantity, removeItem, discount, applyDiscount , orderNote, setOrderNote, discountApplies, lineProblems } = useCart();
  usePriceCheckOnOpen();
  const storefront = useStorefrontOptional();
  const getStoreLink = useStoreLink();
  const orderNoteOn = storefront?.cartDrawerConfig?.orderNoteEnabled ?? false;
  const orderNoteLabel = storefront?.cartDrawerConfig?.orderNoteLabel || "Order note";

  const [isApplyingCode, setIsApplyingCode] = useState(false);
  const [promoCode, setPromoCode] = useState("");
  const [showPromoInput, setShowPromoInput] = useState(false);

  // Delivery choice, total and pay button are shared with the cart drawers (same quote, same request).
  const uiStrings = useUIStrings();
  const checkout = useDrawerCheckout({ store, subdomain, open: true, orderNoteOn });
  const quote = checkout.quote;
  const finalTotal = checkout.grandTotal;
  const isCheckoutLoading = checkout.paying;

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

  return (
    <div className="min-h-screen pt-20 pb-32">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 md:px-12">

        <div className="grid grid-cols-1">

          {/* Main Content */}
          <div className="space-y-10 md:space-y-16 min-w-0">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[var(--pc-text)]">
              &mdash; your bag
            </h1>
            <PriceCheckNotice currency={store.currency || "GBP"} />

            {items.length === 0 ? (
              <div className="py-20">
                <p className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] text-lg mb-8">Your bag is currently empty.</p>
                <Link href={getStoreLink("/")} className="inline-block border-b-2 border-[var(--pc-text)] pb-1 font-bold text-sm tracking-widest uppercase">
                  Continue shopping &mdash;
                </Link>
              </div>
            ) : (
              <div>
                <table className="w-full text-left table-fixed md:table-auto">
                  <thead>
                    <tr className="border-b border-[var(--pc-border)] text-[11px] font-bold uppercase tracking-[0.2em] text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                      <th className="pb-6 pr-2 md:pr-4 w-12 font-medium hidden md:table-cell">№</th>
                      <th className="pb-6 px-2 md:px-4 font-medium">Product</th>
                      <th className="pb-6 px-2 md:px-4 font-medium hidden md:table-cell">Colour</th>
                      <th className="pb-6 px-2 md:px-4 font-medium hidden md:table-cell">Size</th>
                      <th className="pb-6 px-2 md:px-4 font-medium text-center hidden md:table-cell">Quantity</th>
                      <th className="pb-6 pl-2 md:pl-4 text-right font-medium w-[84px] md:w-auto">Price</th>
                      <th className="pb-6 pl-1 md:pl-4 w-11"><span className="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05]">
                    {items.map((item, idx) => (
                      <tr key={item.id} className="group">
                        <td className="py-6 md:py-10 pr-2 md:pr-4 text-[14px] font-bold tabular-nums text-[var(--pc-text)] hidden md:table-cell" style={{ verticalAlign: 'top' }}>
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-6 md:py-10 px-0 md:px-4">
                          <div className="flex flex-row gap-4 md:gap-6">
                            <div className="w-16 h-24 md:w-24 md:h-32 flex-shrink-0 bg-[var(--pc-surface)] overflow-hidden">
                              {item.image ? (
                                <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)]">
                                  <ShoppingBag className="w-8 h-8" />
                                </div>
                              )}
                            </div>
                            <div className="space-y-1 min-w-0">
                              <Link href={getStoreLink(`/product/${item.product_id}`)} className="text-[15px] font-bold text-[var(--pc-text)] hover:opacity-60 transition-opacity uppercase tracking-tight">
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
                              <div className="md:hidden pt-2">
                                <QtyControls item={item} updateQuantity={updateQuantity} />
                              </div>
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
                        <td className="py-10 px-2 md:px-4 hidden md:table-cell" style={{ verticalAlign: 'top' }}>
                          <QtyControls item={item} updateQuantity={updateQuantity} />
                        </td>
                        <td className="py-6 md:py-10 pl-2 md:pl-4 text-right" style={{ verticalAlign: 'top' }}>
                          <span className="text-[15px] font-bold text-[var(--pc-text)] tabular-nums">
                            {formatPrice(item.price * item.quantity, store.currency || 'GBP')}
                          </span>
                        </td>
                        <td className="py-6 md:py-10 pl-2 md:pl-4 text-right" style={{ verticalAlign: 'top' }}>
                          <button type="button" aria-label={`Remove ${item.name} from your bag`} onClick={() => removeItem(item.id)} className="inline-flex items-center justify-center min-w-11 min-h-11 -mr-2 md:mr-0 text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] hover:text-[var(--pc-text)] transition-colors">
                            <X className="w-5 h-5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pt-10 md:pt-12 flex flex-col md:flex-row justify-between items-start gap-10 md:gap-12">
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
                      <Link href={getStoreLink("/")} className="inline-block border-b border-[var(--pc-text)] pb-1 font-bold text-[12px] tracking-widest uppercase">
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
                      <DeliveryPicker checkout={checkout} money={(n) => formatPrice(n, store.currency || 'GBP')} />
                      {!quote.nothingToShip && checkout.options.length === 0 && (
                        <div className="flex justify-between items-center text-[14px]">
                          <span className="text-[color-mix(in_srgb,var(--pc-text)_78%,transparent)] font-medium">Delivery</span>
                          <span className="text-[var(--pc-text)] font-bold tabular-nums" data-testid="cart-delivery-amount">
                            {!quote.settled ? "Calculating..." : checkout.selected ? (checkout.shippingAmount > 0 ? formatPrice(checkout.shippingAmount, store.currency || 'GBP') : "FREE") : "—"}
                          </span>
                        </div>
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
                      <span className="text-[18px] font-bold uppercase tracking-tighter">{checkout.totalBeforeDelivery ? 'Total before delivery' : 'Total'}</span>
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
                    {checkout.error && (
                      <p role="alert" className="text-[13px] font-semibold text-red-700" data-testid="cart-checkout-error">{checkout.error}</p>
                    )}
                    <button
                      onClick={() => void checkout.pay()}
                      disabled={!checkout.canPay}
                      className="w-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] py-5 text-[12px] font-black uppercase tracking-[0.2em] transition-all hover:opacity-90 active:scale-[0.98] flex items-center justify-center gap-3 disabled:opacity-70"
                    >
                      {isCheckoutLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      {isCheckoutLoading ? 'Going to payment...' : uiStrings.goToCheckout}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

export default function CartPage({ shell = {}, stall = null }: { shell?: Record<string, unknown>; stall?: Record<string, unknown> | null }) {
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

  const themeStore = stall ? { ...store, stall } : store;
  return (
    <ThemeShell {...shell} store={themeStore} currency={store.currency || 'GBP'} products={[]}>
      {/* A theme with its own bag page draws it here. */}
      <PageViewSlot view="cart" data={{ store: themeStore, subdomain }}>
        <CartContent store={themeStore} subdomain={subdomain} />
      </PageViewSlot>
    </ThemeShell>
  );
}
