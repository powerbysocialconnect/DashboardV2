import test from "node:test";
import assert from "node:assert/strict";
import React, { act, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Window } from "happy-dom";
import type { SellerShippingService } from "@/lib/stalls/shipping";
import type { StallItemData } from "@/lib/stalls/item";
import { calculateStallOrderTotals, formatStallMoney, poundsToPence } from "@/lib/stalls/pricing";
import { StallProvider, type StallContextValue } from "@/components/themes/stall-kit/StallContext";
import { RoseReverieHeader } from "@/themes/rose-reverie/RoseReverieHeader";
import { RoseReverieItemPage, type RoseReverieItemPageProps } from "@/themes/rose-reverie/RoseReverieItemPage";
import { ThemeFrame } from "@/components/themes/shared/ThemeFrame";


const win = new Window({ settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableJavaScriptEvaluation: true, disableIframePageLoading: true } as any });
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
  id: "dress-1",
  handle: "dress-1",
  title: "Rose dress",
  category: "Dresses",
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

function stallValue(postage: Postage | undefined, cartAdds: unknown[], cartOpen = false) {
  return {
    storeId: "store-1",
    look: { iconSet: "line" },
    stall: {
      subdomain: "rose-test",
      checkoutReady: true,
      countryCode: "GB",
      currency: "GBP",
      buyerProtection: true,
      shipping: { services, freeOverMinor: null },
    },
    name: "Rose test stall",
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
      open: cartOpen,
      setOpen: () => {},
      add: (i: unknown) => cartAdds.push(i),
      setQuantity: () => {},
      remove: () => {},
    },
  } as unknown as StallContextValue;
}

function keydown(key: string, target: EventTarget = document) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, "value")!.set!;
  setter.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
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

// ---------- Header: phone menu, desktop search, cart on top ----------

function HeaderHarness({ cartOpen }: { cartOpen: boolean }) {
  const [query, setQuery] = useState("");
  return React.createElement(
    StallProvider,
    { value: stallValue(undefined, [], cartOpen) },
    React.createElement(RoseReverieHeader, {
      announcementEnabled: false,
      announcementText: "",
      categories: ["Dresses"],
      activeCategory: "All",
      onSelectCategory: () => {},
      searchQuery: query,
      onSearchChange: setQuery,
    })
  );
}

test("Escape closes the phone menu and returns focus to the menu button", async () => {
  const m = await mount(React.createElement(HeaderHarness, { cartOpen: false }));
  const menuButton = () => m.container.querySelector<HTMLButtonElement>('button[aria-label="Open menu"], button[aria-label="Close menu"]')!;
  await act(async () => menuButton().click());
  assert.ok(m.container.querySelector('[aria-label="Stall menu"]'), "menu is open");
  await act(async () => keydown("Escape"));
  assert.ok(!m.container.querySelector('[aria-label="Stall menu"]'), "menu closes on Escape");
  assert.ok(document.activeElement === menuButton(), "focus returns to the menu button");
  await unmount(m);
});

test("Escape closes the desktop search, clears its query and returns focus to the search button", async () => {
  const m = await mount(React.createElement(HeaderHarness, { cartOpen: false }));
  const searchButton = () => m.container.querySelector<HTMLButtonElement>('button[aria-label="Search items"]')!;
  await act(async () => searchButton().click());
  const input = m.container.querySelector<HTMLInputElement>('input[aria-label="Search items in this stall"]')!;
  assert.ok(input, "search bar is open");
  await act(async () => setInputValue(input, "silk"));
  await act(async () => keydown("Escape", input));
  assert.ok(!m.container.querySelector('input[aria-label="Search items in this stall"]'), "search bar closes");
  await act(async () => searchButton().click());
  const reopened = m.container.querySelector<HTMLInputElement>('input[aria-label="Search items in this stall"]')!;
  assert.equal(reopened.value, "", "the hidden query is cleared, so no filter is left behind");
  await act(async () => keydown("Escape", reopened));
  assert.ok(document.activeElement === searchButton(), "focus returns to the search button");
  await unmount(m);
});

test("with the cart open, Escape closes only the cart: the phone menu stays open", async () => {
  const m = await mount(React.createElement(HeaderHarness, { cartOpen: true }));
  const menuButton = m.container.querySelector<HTMLButtonElement>('button[aria-label="Open menu"]')!;
  await act(async () => menuButton.click());
  await act(async () => keydown("Escape"));
  assert.ok(m.container.querySelector('[aria-label="Stall menu"]'), "menu is still open while the cart is the top layer");
  await unmount(m);
});

// ---------- Item page: photo zoom ----------

function ItemHarness({ postage, cartAdds }: { postage?: Postage; cartAdds: unknown[] }) {
  return React.createElement(
    StallProvider,
    { value: stallValue(postage, cartAdds) },
    React.createElement(
      ThemeFrame,
      { themeCode: "rose-reverie", store: { name: "Rose test stall" }, products: [], categories: [] } as any,
      React.createElement(RoseReverieItemPage, {
        item,
        moreItems: [],
        announcementEnabled: false,
        announcementText: "",
        categories: ["Dresses"],
        sellerName: "Maia",
      } as RoseReverieItemPageProps)
    )
  );
}

test("photo zoom: focus moves to the close button, Tab stays inside, Escape closes and returns focus to the zoom button", async () => {
  const m = await mount(React.createElement(ItemHarness, { cartAdds: [] }));
  const zoomButton = m.container.querySelector<HTMLButtonElement>('button[aria-label="Zoom photo"]')!;
  await act(async () => zoomButton.click());
  const dialog = () => m.container.querySelector('[role="dialog"][aria-label="Zoomed photo"]');
  assert.ok(dialog(), "zoom dialog is open");
  const closeButton = m.container.querySelector<HTMLButtonElement>('button[aria-label="Close zoom"]')!;
  assert.ok(document.activeElement === closeButton, "focus moves to the close button on open");

  await act(async () => keydown("Tab"));
  assert.ok(document.activeElement === closeButton, "Tab does not leave the dialog");

  await act(async () => keydown("Escape"));
  assert.ok(!dialog(), "zoom closes on Escape");
  assert.ok(document.activeElement === zoomButton, "focus returns to the zoom button");
  await unmount(m);
});

// ---------- Item page: saved postage choice ----------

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
  return container.querySelector(".rr-postage-total strong")?.textContent ?? "";
}

function checkedService(container: ParentNode) {
  const radios = Array.from(container.querySelectorAll<HTMLInputElement>('input[name="rr-postage"]'));
  return radios.findIndex((r) => r.checked);
}

test("a saved Express choice shows on the item page with its total", async () => {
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
  const addButton = byText(m.container, "button", "Add to cart")!;
  await act(async () => addButton.click());
  assert.deepEqual(selects, [], "Add to cart does not change the saved choice");
  assert.equal(checkedService(m.container), 1, "Express stays checked after Add to cart");
  assert.equal((cartAdds[0] as { postagePounds: number }).postagePounds, 8.95, "the cart line gets the Express price");
  await unmount(m);
});

test("with no saved postage services (sample page), the local choice still works", async () => {
  const m = await mount(React.createElement(ItemHarness, { cartAdds: [] }));
  await act(async () => {});
  const radios = Array.from(m.container.querySelectorAll<HTMLInputElement>('input[name="rr-postage"]'));
  assert.equal(radios.length, 1, "one default option when the stall has no services");
  await unmount(m);
});
