"use client";

import React, { useState } from "react";
import { useStall } from "@/components/themes/stall-kit/StallContext";
import { useStallDiscount, useStallDiscountMode } from "@/components/themes/stall-kit/StallDiscount";
import { StallPhoto } from "@/components/themes/stall-kit/StallParts";
import type { StallCategoryNode } from "@/lib/stalls/categories";
import { normalizeStallCurrency } from "@/lib/stalls/currencies";
import { calculateStallOrderTotals, formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { stallBagPostage } from "@/lib/stalls/shipping";
import type { SectionRecord } from "@/components/themes/stall-kit/StallHome";
import { LFB_SAMPLE_PRODUCTS } from "./definition";
import { buildStallCategoryHref } from "./hypeAndLooks";
import { LaFamousFooter, LaFamousHeader } from "./LaFamousChrome";
import { LfbIcon } from "./icons";
import { lfbSectionAttrs } from "./sectionColours";

const BASE = "/themes/la-famous-boutique";
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export interface LaFamousCartPageProps {
  categories: StallCategoryNode[];
  sec: (id: string) => SectionRecord;
  cartHref: string;
  onMessageSeller?: () => void;
  demoNotice?: string;
}

export function LaFamousCartPage({
  categories,
  sec,
  cartHref,
  onMessageSeller,
  demoNotice,
}: LaFamousCartPageProps) {
  const { stall, name, cart, postage, isDemo, isPreview, isSample, homeHref, sectionStyle } = useStall();
  const currency = normalizeStallCurrency(stall?.currency);
  const bpEnabled = stall?.buyerProtection !== false;
  const [checkoutMsg, setCheckoutMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const annSec = sec("announcement_bar");
  const hdrSec = sec("header");
  const cartSec = sec("cart_page");
  const footerSec = sec("footer");
  const shareSec = sec("share_stall");
  const profSec = sec("profile");

  const logoLight = str(hdrSec.logo) || `${BASE}/logo/lafamous-editorial-serif-light.svg`;
  const logoDark = str(hdrSec.logoDark) || `${BASE}/logo/lafamous-editorial-serif-dark.svg`;

  const heading = str(cartSec.heading) || "MY BAG";
  const emptyHeading = str(cartSec.emptyHeading) || "Your Bag Is Empty.";
  const emptyBody = str(cartSec.emptyBody) || "Explore the latest arrivals and find your next look.";
  const continueLabel = str(cartSec.continueLabel) || "CONTINUE SHOPPING";
  const summaryHeading = str(cartSec.summaryHeading) || "Order Summary";
  const checkoutLabel = str(cartSec.checkoutLabel) || "PROCEED TO CHECKOUT";

  const itemLines = cart.items.map((item) => ({
    pricePence: poundsToPence(item.pricePounds),
    quantity: item.quantity || 1,
  }));
  const rawSubtotal = itemLines.reduce((sum, l) => sum + l.pricePence * l.quantity, 0);
  const services = postage?.services ?? [];
  const discountMode = useStallDiscountMode();
  const discount = useStallDiscount({
    subdomain: stall?.subdomain,
    items: cart.items.map((it) => ({ id: it.id, variantId: it.variantId, quantity: it.quantity || 1, offerToken: it.offerToken })),
    shippingServiceId: postage?.selectedId,
    enabled: discountMode.show,
    live: discountMode.live,
  });
  const discountMinor = discount.applied?.discountMinor ?? 0;
  const appliedCode = discount.applied?.code ?? null;
  const bag = stallBagPostage(cart.items, postage, discountMinor, currency);
  const activeService = bag.service;
  const totals = calculateStallOrderTotals(itemLines, bag.postageMinor, currency, bpEnabled, discountMinor);
  const postageMinor = totals.postagePence;
  const displayTotal = totals.totalPence;
  const totalCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  const couponStatusMsg = checkoutMsg || discount.error || discount.note || (appliedCode ? `${appliedCode} applied.` : "");

  return (
    <div id="top" className="lfb-cart-shell">
      <LaFamousHeader
        logoLight={logoLight}
        announcementOn={annSec.enabled !== false}
        announcementText={str(annSec.text)}
        announcementLink={str(annSec.link) || str(annSec.linkUrl)}
        announcementBg={str(annSec.backgroundColor) || undefined}
        announcementTextColor={str(annSec.textColor) || undefined}
        tabLabel={str(hdrSec.tabLabel) || (isSample ? "WOMEN" : "")}
        searchPlaceholder={str(hdrSec.searchPlaceholder) || "Search dresses, sets and more"}
        categories={categories}
        activeCategory=""
        onSelectCategory={(cat) => {
          window.location.href = buildStallCategoryHref(homeHref, isPreview, cat);
        }}
        showPromoAd={hdrSec.showPromoAd !== false}
        promoImageUrl={str(hdrSec.promoImageUrl) || `${BASE}/img/navigation/dresses-promo.jpg`}
        promoHeading={str(hdrSec.promoHeading) || "The Occasion Edit"}
        promoLabel={str(hdrSec.promoLabel) || "Shop Dresses"}
        promoLink={str(hdrSec.promoLink) || "#lfb-arrivals"}
        promoAlt={str(hdrSec.promoAlt) || "Champagne satin dress on a rose backdrop"}
        searchHits={(q) =>
          LFB_SAMPLE_PRODUCTS.filter((p) => p.title.toLowerCase().includes(q.toLowerCase())).map((p) => ({
            id: p.id,
            title: p.title,
            priceLabel: formatStallMoney(poundsToPence(p.price), currency),
            image: p.image,
            href: homeHref,
          }))
        }
        homeHref={homeHref}
        cartHref={cartHref}
        stallName={name}
        profileSocials={profSec.socials}
        messageLabel={str(hdrSec.messageLabel) || "Message us"}
        onMessageSeller={onMessageSeller}
      />

      <main
        className="lfb-main lfb-cart-page"
        data-pc-section="cart_page"
        data-editor-section={isPreview ? "cart_page" : undefined}
        {...lfbSectionAttrs(sectionStyle("cart_page"))}
      >
        <div className="lfb-cart-in">
          <div className="lfb-cart-head">
            <h1>
              {heading}
              {totalCount > 0 ? <small>({totalCount} {totalCount === 1 ? "item" : "items"})</small> : null}
            </h1>
            <a href={homeHref} className="lfb-lk">
              {continueLabel}
            </a>
          </div>
          {demoNotice ? <p className="lfb-item-note" role="status">{demoNotice}</p> : null}

          {cart.items.length === 0 ? (
            <div className="lfb-empty lfb-cart-empty">
              <LfbIcon name="bag-empty" />
              <h2>{emptyHeading}</h2>
              <p>{emptyBody}</p>
              <a href={homeHref} className="lfb-btn">
                {continueLabel}
              </a>
            </div>
          ) : (
            <div className="lfb-cart-grid">
              <section className="lfb-cart-lines" aria-label="Items in your bag">
                {cart.items.map((item) => {
                  const unitMinor = poundsToPence(item.pricePounds);
                  const qty = item.quantity || 1;
                  return (
                    <div key={`${item.id}-${item.meta ?? ""}`} className="lfb-ln">
                      <div className="lfb-ln-i">
                        <StallPhoto src={item.image} alt={item.name} />
                      </div>
                      <div className="lfb-ln-b">
                        <h2>{item.name}</h2>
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
              </section>

              <aside className="lfb-sum lfb-cart-sum" aria-label={summaryHeading}>
                <h2>{summaryHeading}</h2>

                {services.length > 0 ? (
                  <fieldset className="lfb-ship-opts">
                    <legend>Postage option</legend>
                    {services.map((svc) => {
                      const svcMinor = bag.priceOf(svc);
                      const checked = activeService?.id === svc.id;
                      return (
                        <label key={svc.id} className={`lfb-ship-opt${checked ? " is-on" : ""}`}>
                          <input
                            type="radio"
                            name="lfb-delivery"
                            checked={checked}
                            onChange={() => postage?.select(svc.id)}
                          />
                          <span className="lfb-ship-opt-t">
                            <strong>{svc.serviceName || svc.carrierName}</strong>
                            {svc.days ? <small>{svc.days}</small> : null}
                          </span>
                          <span className="lfb-ship-opt-p">
                            {svcMinor === 0 ? "Free" : formatStallMoney(svcMinor, currency)}
                          </span>
                        </label>
                      );
                    })}
                  </fieldset>
                ) : null}

                <dl>
                  <div>
                    <dt>Items subtotal</dt>
                    <dd>{formatStallMoney(rawSubtotal, currency)}</dd>
                  </div>
                  <div>
                    <dt>Postage</dt>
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
                {bag.note ? (
                  <p className="lfb-post-note" role="status">
                    {bag.note}
                  </p>
                ) : null}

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
                  {busy ? "OPENING CHECKOUT" : checkoutLabel}
                </button>

                <p className="lfb-sum-n">
                  <LfbIcon name="lock" />
                  <span>Payment options appear at checkout</span>
                </p>
              </aside>
            </div>
          )}
        </div>
      </main>

      <LaFamousFooter
        logoDark={logoDark}
        stallName={name}
        profileSocials={profSec.socials}
        showShare={footerSec.showShare !== false && shareSec.enabled !== false}
        shareLabel={str(footerSec.shareLabel) || (str(shareSec.heading) || "Share this stall").replace("{name}", name)}
        shareCopyLabel={str(footerSec.shareCopyLabel) || str(shareSec.copyLabel) || "Copy link"}
        shareDownloadLabel={str(footerSec.shareDownloadLabel) || str(shareSec.downloadLabel) || "Download QR"}
      />
    </div>
  );
}
