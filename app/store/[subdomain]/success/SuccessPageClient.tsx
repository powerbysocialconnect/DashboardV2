"use client";

import { clearStallBagOnce } from "@/lib/stalls/clearBagAfterOrder";
import { useEffect, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { ThemeShell } from "@/components/themes/ThemeRenderer";
import { useStoreLink } from "@/components/themes/shared/ThemeFrame";
import { SaveOrderToAccount } from "@/components/stalls/chat/SaveOrderToAccount";
import type { SuccessClaimOrder } from "@/lib/storefront/loadOrderBySession";
import { CheckCircle2, ArrowRight, ShoppingBag } from "lucide-react";
import Link from "next/link";
import type { Store } from "@/types/database";

/**
 * SUCCESS CONTENT COMPONENT
 * This sits INSIDE CoreLayout so it can access the CartProvider context
 */
function SuccessContent({
  store,
  subdomain,
  sessionId,
  degraded,
  initialOrder,
}: {
  store: any;
  subdomain: string;
  sessionId: string | null;
  degraded: boolean;
  initialOrder: SuccessClaimOrder | null;
}) {
  const router = useRouter();
  const getStoreLink = useStoreLink();
  const { clearCart, isHydrated } = useCart();
  const [countdown, setCountdown] = useState(7);
  const [order, setOrder] = useState<SuccessClaimOrder | null>(initialOrder);
  const [paused, setPaused] = useState(Boolean(initialOrder));

  useEffect(() => {
    // Empty the bag after a payment, but only once the saved bag has loaded: clearing
    // earlier is undone when the load puts the paid items back.
    if (isHydrated && sessionId) clearCart();
  }, [isHydrated, sessionId, clearCart]);

  useEffect(() => {
    // A store that was a stall keeps the stall's own bag. Stripe only sends buyers here after paying.
    if (!sessionId) return;
    clearStallBagOnce({
      storage: window.localStorage,
      orderId: sessionId,
      subdomain,
      paidParam: "1",
      order: { paymentStatus: "paid" },
    });
  }, [sessionId, subdomain]);

  useEffect(() => {
    if (!sessionId || order || !subdomain) return;
    let cancelled = false;
    let tries = 0;
    const poll = async () => {
      tries += 1;
      const res = await fetch(
        `/api/storefront/orders/session?subdomain=${encodeURIComponent(subdomain)}&session_id=${encodeURIComponent(sessionId)}`,
        { cache: "no-store" }
      ).catch(() => null);
      const json = res?.ok ? await res.json().catch(() => null) : null;
      if (!cancelled && json?.order?.orderId && json?.order?.token) {
        setOrder(json.order as SuccessClaimOrder);
        setPaused(true);
        return;
      }
      if (!cancelled && tries < 8) {
        timer = setTimeout(() => void poll(), 1500);
      }
    };
    let timer: ReturnType<typeof setTimeout> = setTimeout(() => void poll(), 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [sessionId, order, subdomain]);

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          // In fallback mode (theme read failed) stay on the order confirmation.
          if (!degraded) router.push(getStoreLink("/"));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [subdomain, router, degraded, getStoreLink, paused]);

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-6 py-20 bg-white font-sans">
      <div className="max-w-xl w-full text-center space-y-10 animate-in fade-in slide-in-from-bottom-8 duration-1000">

        {/* Status Icon */}
        <div className="flex justify-center">
          <div className="w-24 h-24 rounded-full bg-black/5 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10 text-black stroke-[1.25]" />
          </div>
        </div>

        {/* Typography */}
        <div className="space-y-4">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-black">
            Thank You
          </h1>
          <p className="text-gray-600 text-lg md:text-xl font-medium max-w-md mx-auto leading-relaxed">
            Your order has been received and is being processed.
            A confirmation email will be sent to you shortly.
          </p>
        </div>

        {/* Order Reference */}
        {sessionId && (
          <div className="pt-8 border-t border-black/[0.05]">
            <p className="text-xs uppercase font-bold tracking-[0.2em] text-gray-600 mb-2 font-black">Order Reference</p>
            <code className="text-[13px] font-bold text-black bg-gray-50 px-3 py-1.5 rounded uppercase tracking-tighter">
              {order ? order.orderNumber : sessionId.slice(-12)}
            </code>
          </div>
        )}

        {/* Optional: save order to buyer account */}
        {order ? (
          <div className="pt-2">
            <SaveOrderToAccount
              orderId={order.orderId}
              token={order.token}
              subdomain={subdomain}
              kind="store"
              onInteract={() => setPaused(true)}
            />
          </div>
        ) : null}

        {/* Action Buttons */}
        <div className="pt-4 flex flex-col items-center justify-center gap-6">
          <Link
            href={getStoreLink("/")}
            className="group flex items-center gap-3 text-xs font-black uppercase tracking-[0.2em] text-black border-b-2 border-black pb-1 hover:gap-5 transition-all"
          >
            Continue Shopping <ArrowRight className="w-4 h-4" />
          </Link>
          {!degraded && !paused && (
            <p className="text-xs text-gray-600 uppercase font-bold tracking-widest">
              Redirecting to homepage in {countdown}s
            </p>
          )}
        </div>

        {/* Secondary Links */}
        <div className="pt-12">
            <div className="flex justify-center items-center gap-4 text-gray-600">
              <ShoppingBag className="w-4 h-4" />
              <span className="w-px h-4 bg-gray-400" />
              <p className="text-xs uppercase font-bold tracking-[0.25em]">PixeoCommerce Checkout</p>
            </div>
        </div>
      </div>
    </div>
  );
}

export default function SuccessPageClient({
  store,
  themeCode,
  shell = {},
  degraded = false,
  initialOrder = null,
}: {
  store: Store;
  themeCode: string;
  shell?: Record<string, unknown>;
  degraded?: boolean;
  initialOrder?: SuccessClaimOrder | null;
}) {
  const params = useParams<{ subdomain: string }>();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");

  // Clear the cart immediately on mount (using subdomain to target the correct cart)
  useEffect(() => {
    const storageKey = params.subdomain ? `cart_${params.subdomain}` : 'cart_default';
    const discountKey = params.subdomain ? `discount_${params.subdomain}` : 'discount_default';

    try {
      localStorage.removeItem(storageKey);
      localStorage.removeItem(discountKey);
      console.log(`[success] Cart cleared for ${params.subdomain}`);
    } catch (e) {
      console.error("Failed to clear cart directly", e);
    }
  }, [params.subdomain]);

  return (
    <ThemeShell themeCode={themeCode} {...shell} store={store} currency={store.currency || 'GBP'} products={[]}>
      <SuccessContent
        store={store}
        subdomain={params.subdomain}
        sessionId={sessionId}
        degraded={degraded}
        initialOrder={initialOrder}
      />
    </ThemeShell>
  );
}
