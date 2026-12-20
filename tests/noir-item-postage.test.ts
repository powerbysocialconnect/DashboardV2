import test from "node:test";
import assert from "node:assert/strict";
import React, { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Window } from "happy-dom";
import type { SellerShippingService } from "@/lib/stalls/shipping";
import type { StallItemData } from "@/lib/stalls/item";
import { calculateStallOrderTotals, formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { StallProvider, type StallContextValue } from "@/components/themes/stall-kit/StallContext";
import { NoirEditorialItemPage } from "@/themes/noir-editorial/NoirEditorialItemPage";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";

const win = new Window({
  settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, disableIframePageLoading: true } as any,
});
Object.defineProperty(globalThis, "navigator", { value: win.navigator, configurable: true });
Object.assign(globalThis, {
  window: win,
  self: win,
  localStorage: win.localStorage,
  sessionStorage: win.sessionStorage,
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
// happy-dom reports failed <link>/<img> loads as non-bubbling error events; they are not app errors.
(win as unknown as EventTarget).addEventListener("error", (event: Event) => {
  if (event.target !== (win as unknown)) event.stopImmediatePropagation();
}, true);

const services: SellerShippingService[] = [
  { id: "std", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: false, priceMinor: 348 },
  { id: "exp", carrierName: "DPD", serviceName: "Express", speed: "Express", tracked: true, priceMinor: 895 },
];

const item: StallItemData = {
  id: "coat-1",
  handle: "coat-1",
  title: "Noir coat",
  category: "Coats",
  pricePounds: 300,
  wasPounds: null,
  postagePounds: 3.48,
  postageService: "Standard",
  stock: 3,
  oneOfOne: false,
  acceptOffers: false,
  digital: false,
  pinned: false,
  sizes: [],
  colours: [],
  size: "",
  condition: "",
  facts: [],
  description: "",
  photos: ["data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="],
};

type Postage = { services: SellerShippingService[]; freeOverMinor: null; selectedId: string; select: (id: string) => void };

function stallValue(postage: Postage | undefined, cartAdds: unknown[]) {
  return {
    storeId: "store-1",
    look: { iconSet: "line" },
    stall: {
      subdomain: "noir-test",
      checkoutReady: true,
      countryCode: "GB",
      currency: "GBP",
      buyerProtection: true,
      shipping: { services, freeOverMinor: null },
    },
    name: "Noir test stall",
    location: "",
    avatar: "",
    homeHref: "/",
    isPreview: false,
    isSample: false,
    isDemo: false,
    hideBranding: true,
    reportLabel: "",
    postage,
    sectionStyle: () => undefined,
    cart: {
      items: [],
      open: false,
      setOpen: () => {},
      add: (i: unknown) => cartAdds.push(i),
      setQuantity: () => {},
      remove: () => {},
    },
  } as unknown as StallContextValue;
}

async function mount(element: React.ReactElement) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root: Root = createRoot(container);
  await act(async () => root.render(element));
  return { container, root };
}

async function unmount({ container, root }: { container: HTMLElement; root: Root }) {
  await act(async () => root.unmount());
  container.remove();
}

const byText = (container: ParentNode, selector: string, text: string) =>
  Array.from(container.querySelectorAll<HTMLElement>(selector)).find((el) => el.textContent?.trim() === text);

function ItemHarness({ postage, cartAdds }: { postage?: Postage; cartAdds: unknown[] }) {
  return React.createElement(
    StallProvider,
    { value: stallValue(postage, cartAdds) },
    React.createElement(
      ThemeFrame,
      { themeCode: "noir-editorial", store: { name: "Noir test stall" }, products: [], categories: [] } as any,
      React.createElement(NoirEditorialItemPage, {
        item,
        moreItems: [],
        categories: ["Coats"],
      })
    )
  );
}

function PostageHarness({ saved, cartAdds, selects }: { saved: string; cartAdds: unknown[]; selects: string[] }) {
  // The saved choice loads after the first render, as useStallPostageChoice does.
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => setSelectedId(saved), [saved]);
  const postage: Postage = {
    services,
    freeOverMinor: null,
    selectedId,
    select: (id: string) => {
      selects.push(id);
      setSelectedId(id);
    },
  };
  return React.createElement(ItemHarness, { postage, cartAdds });
}

function totalText(container: ParentNode) {
  return Array.from(container.querySelectorAll<HTMLElement>(".ne-postage-total strong")).map((el) => el.textContent ?? "")[0] ?? "";
}

function checkedService(container: ParentNode) {
  const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[name="ne-postage"]'));
  return radios.findIndex((r) => r.checked);
}

test("a saved Express choice shows on the Noir item page with its total", async () => {
  const m = await mount(React.createElement(PostageHarness, { saved: "exp", cartAdds: [], selects: [] }));
  await act(async () => {});
  const expTotal = calculateStallOrderTotals([{ pricePence: poundsToPence(item.pricePounds), quantity: 1 }], services[1].priceMinor, "GBP", true);
  assert.equal(checkedService(m.container), 1, "Express is the checked option");
  assert.equal(totalText(m.container), formatStallMoney(expTotal.totalPence, "GBP"), "total uses the Express price");
  await unmount(m);
});

test("Add to cart keeps the buyer's saved Express choice", async () => {
  const cartAdds: unknown[] = [];
  const selects: string[] = [];
  const m = await mount(React.createElement(PostageHarness, { saved: "exp", cartAdds, selects }));
  await act(async () => {});
  const addButton = byText(m.container, "button", "Add to cart");
  assert.ok(addButton, "Add to cart button is rendered");
  await act(async () => addButton.click());
  assert.deepEqual(selects, [], "Add to cart does not change the saved choice");
  assert.equal(checkedService(m.container), 1, "Express stays checked after Add to cart");
  assert.equal((cartAdds[0] as { postagePounds: number }).postagePounds, 8.95, "the cart line gets the Express price");
  await unmount(m);
});

test("changing the Noir postage radio saves the choice", async () => {
  const selects: string[] = [];
  const m = await mount(React.createElement(PostageHarness, { saved: "std", cartAdds: [], selects }));
  await act(async () => {});
  const radios = Array.from(m.container.querySelectorAll<HTMLInputElement>('input[name="ne-postage"]'));
  await act(async () => radios[1].click());
  assert.deepEqual(selects, ["exp"], "the radio change is saved");
  assert.equal(checkedService(m.container), 1, "Express is checked after the change");
  await unmount(m);
});
