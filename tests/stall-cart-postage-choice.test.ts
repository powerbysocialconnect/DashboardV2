import test from "node:test";
import assert from "node:assert/strict";
import React, { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { Window } from "happy-dom";
import type { SellerShippingService } from "@/lib/stalls/shipping";
import { formatStallMoney } from "@/lib/stalls/pricing";
import { StallCartDrawer, type StallCartItem } from "@/components/themes/stall-kit/StallCartDrawer";
import { FoilCart } from "@/themes/foil-pop/FoilCart";
import { LaFamousBagDrawer } from "@/themes/la-famous-boutique/LaFamousBagDrawer";
import { StallProvider, type StallContextValue, useStallPostageChoice } from "@/components/themes/stall-kit/StallContext";

const win = new Window();
Object.defineProperty(globalThis, "navigator", { value: win.navigator, configurable: true });
Object.assign(globalThis, {
  window: win,
  document: win.document,
  Node: win.Node,
  Element: win.Element,
  HTMLElement: win.HTMLElement,
  HTMLInputElement: win.HTMLInputElement,
  HTMLButtonElement: win.HTMLButtonElement,
  Event: win.Event,
  MouseEvent: win.MouseEvent,
  KeyboardEvent: win.KeyboardEvent,
  MutationObserver: win.MutationObserver,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
  cancelAnimationFrame: (id: any) => clearTimeout(id),
  IS_REACT_ACT_ENVIRONMENT: true,
});

const services: SellerShippingService[] = [
  { id: "std", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: false, priceMinor: 350 },
  { id: "exp", carrierName: "DPD", serviceName: "Express", speed: "Express", tracked: true, priceMinor: 895 },
];

const items: StallCartItem[] = [
  { id: "mug|1", name: "Mug", pricePounds: 20, postagePounds: 0, image: "", quantity: 1 },
];

function stallValue(postage: { services: SellerShippingService[]; freeOverMinor: null; selectedId: string; select: (id: string) => void } | undefined) {
  return {
    storeId: "store-1",
    look: { iconSet: "line" },
    stall: {
      subdomain: "postage-test",
      checkoutReady: true,
      countryCode: "GB",
      currency: "GBP",
      shipping: { services, freeOverMinor: null },
    },
    name: "Postage test stall",
    location: "",
    avatar: "",
    homeHref: "/",
    isPreview: false,
    isSample: false,
    isDemo: false,
    hideBranding: false,
    reportLabel: "",
    allInCart: false,
    postage,
    sectionStyle: () => undefined,
    cart: {
      items,
      open: true,
      setOpen: () => {},
      add: () => {},
      setQuantity: () => {},
      remove: () => {},
    },
  } as unknown as StallContextValue;
}

/** Mirrors the real page: the postage choice lives in the page, as useStallPostageChoice does. */
function Harness({ withPostage }: { withPostage: boolean }) {
  const choice = useStallPostageChoice(null);
  const postage = withPostage
    ? { services, freeOverMinor: null, selectedId: choice.selectedId, select: choice.select }
    : undefined;
  return React.createElement(StallProvider, { value: stallValue(postage) }, React.createElement(StallCartDrawer));
}

async function runScenario(withPostage: boolean) {
  const bodies: any[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;

  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(React.createElement(Harness, { withPostage }));
    });

    const radios = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[name="stall-shipping-service"]'));
    const postageTotal = () => {
      const dt = Array.from(container.querySelectorAll("dt")).find((el) => el.textContent === "Postage");
      return dt?.nextElementSibling?.textContent ?? "";
    };
    assert.equal(radios().length, 2, "both postage options are offered");
    assert.equal(postageTotal(), formatStallMoney(350, "GBP"), "the first option is chosen by default");

    await act(async () => {
      radios()[1].click();
    });
    assert.equal(radios()[1].checked, true, "the Express option is now selected");
    assert.equal(postageTotal(), formatStallMoney(895, "GBP"), "the total moves to the Express price");

    const checkout = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Checkout");
    assert.ok(checkout, "checkout button is shown");
    await act(async () => {
      checkout!.click();
    });
    assert.equal(bodies.length, 1, "checkout was requested once");
    assert.equal(bodies[0].shippingServiceId, "exp", "checkout gets the Express service");
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    globalThis.fetch = realFetch;
  }
}

test("choosing another postage option updates the total and checkout service, with the page's postage choice", async () => {
  await runScenario(true);
});

test("choosing another postage option updates the total and checkout service, without the page's postage choice", async () => {
  await runScenario(false);
});

for (const [name, Bag] of [["the shared bag", StallCartDrawer], ["the Foil Pop bag", FoilCart], ["the La Famous Boutique bag", LaFamousBagDrawer]] as const) {
  test(`${name} says how far away free postage is, then charges none`, async () => {
    const show = async (quantity: number, freeOverMinor: number | null) => {
      const value = stallValue({ services, freeOverMinor, selectedId: "", select: () => {} } as never);
      const cart = { ...value.cart, items: [{ ...items[0], quantity }] };
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      await act(async () => {
        root.render(React.createElement(StallProvider, { value: { ...value, cart } as StallContextValue }, React.createElement(Bag as React.ComponentType<{ text: object }>, { text: {} })));
      });
      const text = container.textContent ?? "";
      const total = Array.from(container.querySelectorAll("dt")).find((el) => el.textContent?.startsWith("Postage"))?.nextElementSibling?.textContent;
      await act(async () => root.unmount());
      container.remove();
      return { text, total };
    };
    const under = await show(1, 5000);
    assert.match(under.text, /Spend £30\.00 more for free postage/);
    assert.equal(under.total, "£3.50");
    const over = await show(3, 5000);
    assert.match(over.text, /You've got free postage/);
    assert.match(over.total ?? "", /^(Free|£0\.00)$/);
    assert.doesNotMatch((await show(3, null)).text, /free postage/i);
  });
}
