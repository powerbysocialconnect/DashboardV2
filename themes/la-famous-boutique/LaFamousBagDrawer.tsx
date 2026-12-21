"use client";

import React, { useEffect, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { calculateStallOrderTotals, formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { computeCartPostageMinor } from "@/lib/stalls/shipping";
import { LfbIcon } from "./icons";

export function LaFamousBagDrawer() {
  const { stall, cart, postage, isDemo, isPreview } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const [couponCode, setCouponCode] = useState("");
  const [couponMsg, setCouponMsg] = useState("");
  const [discountMinor, setDiscountMinor] = useState(0);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!cart.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cart.setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart]);

  if (!cart.open) return null;

  const itemLines = cart.items.map((item) => ({
    pricePence: poundsToPence(item.pricePounds),
    quantity: item.quantity || 1,
  }));
  const rawSubtotal = itemLines.reduce((sum, l) => sum + l.pricePence * l.quantity, 0);
  const activeService = postage?.services?.find((s) => s.id === postage.selectedId) ?? postage?.services?.[0] ?? null;
  const postageMinor = activeService
    ? computeCartPostageMinor(activeService, rawSubtotal, postage?.freeOverMinor ?? null)
    : cart.items.reduce((sum, i) => sum + poundsToPence(i.postagePounds || 0) * (i.quantity || 1), 0);

  const totals = calculateStallOrderTotals(itemLines, postageMinor, currency, bpEnabled);
  const displayTotal = Math.max(0, totals.totalPence - discountMinor);
  const totalCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  async function applyCoupon() {
    const trimmed = couponCode.trim().toUpperCase();
    if (!trimmed) {
      setCouponMsg("Enter a discount code.");
      return;
    }
    if (isPreview || isDemo || !stall?.subdomain) {
      setCouponMsg("Discount codes are checked at live checkout.");
      return;
    }
    setBusy(true);
    setCouponMsg("");
    try {
      const res = await fetch(`/api/stalls/${encodeURIComponent(stall.subdomain)}/discounts/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimmed,
          items: cart.items.map((i) => ({ productId: i.id, quantity: i.quantity || 1 })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.valid) {
        setDiscountMinor(0);
        setAppliedCode(null);
        setCouponMsg(typeof data?.error === "string" ? data.error : "That code could not be applied.");
      } else {
        setDiscountMinor(Number(data.discountMinor) || 0);
        setAppliedCode(trimmed);
        setCouponMsg(`${trimmed} applied.`);
      }
    } catch {
      setCouponMsg("Could not check code right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="lfb-bag-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="My bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) cart.setOpen(false);
      }}
    >
      <div className="lfb-bag-panel">
        <div className="lfb-bag-h">
          <h2>
            MY BAG
            {totalCount > 0 ? <small>({totalCount} {totalCount === 1 ? "item" : "items"})</small> : null}
          </h2>
          <button type="button" className="lfb-ib" aria-label="Close bag" onClick={() => cart.setOpen(false)}>
            <LfbIcon name="close-x" />
          </button>
        </div>

        {cart.items.length === 0 ? (
          <div className="lfb-empty">
            <LfbIcon name="bag-empty" />
            <h3>Your Bag Is Empty.</h3>
            <p>Explore the latest arrivals and find your next look.</p>
            <button type="button" className="lfb-btn" onClick={() => cart.setOpen(false)}>
              CONTINUE SHOPPING
            </button>
          </div>
        ) : (
          <>
            <div className="lfb-lines">
              {cart.items.map((item) => {
                const unitMinor = poundsToPence(item.pricePounds);
                const qty = item.quantity || 1;
                return (
                  <div key={`${item.id}-${item.meta ?? ""}`} className="lfb-ln">
                    <div className="lfb-ln-i">
                      <img src={item.image} alt={item.name} />
                    </div>
                    <div className="lfb-ln-b">
                      <h3>{item.name}</h3>
                      <p className="lfb-ln-m">
                        {[item.meta, `Unit ${formatStallMoney(unitMinor, currency)}`].filter(Boolean).join(" / ")}
                      </p>
                      <div className="lfb-step" aria-label="Quantity">
                        <button
                          type="button"
                          aria-label="Decrease quantity"
                          disabled={qty <= 1}
                          onClick={() => cart.setQuantity(item.id, qty - 1)}
                        >
                          &minus;
                        </button>
                        <span>{qty}</span>
                        <button
                          type="button"
                          aria-label="Increase quantity"
                          disabled={item.oneOfOne || qty >= 10}
                          onClick={() => cart.setQuantity(item.id, qty + 1)}
                        >
                          +
                        </button>
                      </div>
                      <p className="lfb-ln-a">
                        <button type="button" onClick={() => cart.remove(item.id)}>
                          Remove
                        </button>
                      </p>
                      <p className="lfb-ln-p">{formatStallMoney(unitMinor * qty, currency)}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="lfb-sum">
              <h3>Order Summary</h3>
              <dl>
                <div>
                  <dt>Items subtotal</dt>
                  <dd>{formatStallMoney(rawSubtotal, currency)}</dd>
                </div>
                <div>
                  <dt>Estimated delivery</dt>
                  <dd>{postageMinor === 0 ? "Free" : formatStallMoney(postageMinor, currency)}</dd>
                </div>
                {bpEnabled ? (
                  <div>
                    <dt>Buyer Protection</dt>
                    <dd>{formatStallMoney(totals.buyerProtectionPence, currency)}</dd>
                  </div>
                ) : null}
                {appliedCode && discountMinor > 0 ? (
                  <div>
                    <dt>
                      Discount ({appliedCode})
                      <button
                        type="button"
                        className="lfb-lk"
                        style={{ marginLeft: 6, color: "var(--lfb-red)" }}
                        onClick={() => {
                          setAppliedCode(null);
                          setDiscountMinor(0);
                          setCouponCode("");
                          setCouponMsg("");
                        }}
                      >
                        Remove
                      </button>
                    </dt>
                    <dd>&minus;{formatStallMoney(discountMinor, currency)}</dd>
                  </div>
                ) : null}
              </dl>

              <div className="lfb-code">
                <label htmlFor="lfb-coupon-input">Discount code</label>
                <div>
                  <input
                    id="lfb-coupon-input"
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="Enter code"
                    autoComplete="off"
                  />
                  <button type="button" className="lfb-btn" disabled={busy} onClick={applyCoupon}>
                    {busy ? "CHECKING" : "APPLY"}
                  </button>
                </div>
                {couponMsg ? (
                  <p className="lfb-code-msg" role="status">
                    {couponMsg}
                  </p>
                ) : null}
              </div>

              <div className="lfb-tot">
                <span>Estimated total</span>
                <b>{formatStallMoney(displayTotal, currency)}</b>
              </div>

              <button
                type="button"
                className="lfb-btn"
                disabled={busy}
                onClick={async () => {
                  if (isPreview || isDemo || !stall?.subdomain) {
                    setCouponMsg("Checkout is disabled in preview mode.");
                    return;
                  }
                  setBusy(true);
                  setCouponMsg("");
                  try {
                    const res = await fetch(`/api/stalls/${encodeURIComponent(stall.subdomain)}/checkout`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        items: cart.items.map((i) => ({ productId: i.id, quantity: i.quantity || 1 })),
                        ...(activeService ? { shippingServiceId: activeService.id } : {}),
                        ...(appliedCode ? { discountCode: appliedCode } : {}),
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && typeof data?.url === "string") {
                      window.location.href = data.url;
                    } else {
                      setCouponMsg(typeof data?.error === "string" ? data.error : "Could not start checkout.");
                    }
                  } catch {
                    setCouponMsg("Could not start checkout right now.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "OPENING CHECKOUT" : "PROCEED TO CHECKOUT"}
              </button>

              <p className="lfb-sum-n">
                <LfbIcon name="lock" />
                <span>Payment options appear at checkout</span>
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
