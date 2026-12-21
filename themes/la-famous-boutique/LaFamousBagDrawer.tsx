"use client";

import React, { useEffect, useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { useStallDiscount, useStallDiscountMode } from "@/components/themes/stall-kit/StallDiscount";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { calculateStallOrderTotals, formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { computeCartPostageMinor } from "@/lib/stalls/shipping";
import { LfbIcon } from "./icons";

export function LaFamousBagDrawer() {
  const { stall, cart, postage, isDemo, isPreview } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const [checkoutMsg, setCheckoutMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const itemLines = cart.items.map((item) => ({
    pricePence: poundsToPence(item.pricePounds),
    quantity: item.quantity || 1,
    postagePence: item.digital ? 0 : poundsToPence(item.postagePounds || 0),
  }));
  const rawSubtotal = itemLines.reduce((sum, l) => sum + l.pricePence * l.quantity, 0);
  const activeService = postage?.services?.find((s) => s.id === postage.selectedId) ?? postage?.services?.[0] ?? null;
  const overridePostage = activeService
    ? computeCartPostageMinor(activeService, rawSubtotal, postage?.freeOverMinor ?? null)
    : undefined;

  const baseTotals = calculateStallOrderTotals(itemLines, overridePostage, currency, bpEnabled);
  const discountMode = useStallDiscountMode();
  const discount = useStallDiscount({
    subdomain: stall?.subdomain,
    items: cart.items.map((it) => ({ id: it.id, quantity: it.quantity || 1, offerToken: it.offerToken })),
    postageMinor: baseTotals.postagePence,
    enabled: discountMode.show,
    live: discountMode.live,
  });
  const discountMinor = discount.applied?.discountMinor ?? 0;
  const appliedCode = discount.applied?.code ?? null;
  const totals = calculateStallOrderTotals(itemLines, overridePostage, currency, bpEnabled, discountMinor);
  const postageMinor = totals.postagePence;
  const displayTotal = totals.totalPence;
  const totalCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  useEffect(() => {
    if (!cart.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") cart.setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart]);

  if (!cart.open) return null;

  const couponStatusMsg = checkoutMsg || discount.error || discount.note || (appliedCode ? `${appliedCode} applied.` : "");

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
                          disabled={item.oneOfOne || qty >= (typeof item.stock === "number" ? Math.min(10, item.stock) : 10)}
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
                          discount.remove();
                          setCheckoutMsg("");
                        }}
                      >
                        Remove
                      </button>
                    </dt>
                    <dd>&minus;{formatStallMoney(discountMinor, currency)}</dd>
                  </div>
                ) : null}
              </dl>

              {discountMode.show ? (
                <form
                  className="lfb-code"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setCheckoutMsg("");
                    void discount.apply();
                  }}
                >
                  <label htmlFor="lfb-coupon-input">Discount code</label>
                  <div>
                    <input
                      id="lfb-coupon-input"
                      type="text"
                      value={discount.code}
                      onChange={(e) => discount.setCode(e.target.value.toUpperCase())}
                      placeholder="Enter code"
                      autoCapitalize="characters"
                      autoComplete="off"
                      maxLength={40}
                    />
                    <button type="submit" className="lfb-btn" disabled={busy || discount.busy || !discount.code.trim()}>
                      {discount.busy ? "CHECKING" : "APPLY"}
                    </button>
                  </div>
                  {couponStatusMsg ? (
                    <p className={discount.error ? "lfb-code-msg" : "lfb-code-msg is-ok"} role={discount.error ? "alert" : "status"}>
                      {couponStatusMsg}
                    </p>
                  ) : null}
                </form>
              ) : null}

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
                    setCheckoutMsg("Checkout is disabled in preview mode.");
                    return;
                  }
                  setBusy(true);
                  setCheckoutMsg("");
                  try {
                    const res = await fetch(`/api/stalls/${encodeURIComponent(stall.subdomain)}/checkout`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        items: cart.items.map((i) => ({
                          productId: i.id.split("|")[0],
                          quantity: i.quantity || 1,
                          ...(i.variantId ? { variantId: i.variantId } : {}),
                          ...(i.offerToken ? { offerToken: i.offerToken } : {}),
                        })),
                        ...(activeService ? { shippingServiceId: activeService.id } : {}),
                        ...(appliedCode ? { discountCode: appliedCode } : {}),
                      }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (res.ok && typeof data?.url === "string") {
                      window.location.href = data.url;
                    } else {
                      setCheckoutMsg(typeof data?.error === "string" ? data.error : "Could not start checkout.");
                    }
                  } catch {
                    setCheckoutMsg("Could not start checkout right now.");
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
