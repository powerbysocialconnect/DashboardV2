import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOKING_LINK_LABEL,
  BOOKING_PATH,
  bookingLinkTarget,
  bookingsLiveFromSettings,
  isBookPath,
  isBookingsLive,
  storeCanHaveBookings,
} from "@/lib/bookings/live";
import { shouldHideBookButtons, withoutBookButtons } from "@/lib/bookings/sectionLinks";
import { renderSanitizedRichTextHtml } from "@/lib/pages/richText";
import { builtInLinkLabel, normalizeLinkValue } from "@/lib/themes/linkValue";
import {
  followMenuLinks,
  menuHasBookLink,
  pageAvailable,
  withAutoBookLink,
} from "@/lib/themes/websiteMenu";
import {
  bookLinkPlace,
  pageAvailable as foldPageAvailable,
} from "@/themes/fold/menu";
import { BOOKINGS_OFF_NOTE, buildLiveLinkContext, markDeadLinks } from "@/lib/menus/deadLinks";
import { resolveSectionConfig } from "@/lib/themes/resolveThemeConfig";
import groundwork from "@/themes/groundwork/definition";
import fold from "@/themes/fold/definition";
import painter from "@/themes/painter/definition";
import plumber from "@/themes/plumber/definition";
import type { StoreMenuItem } from "@/lib/menus/types";

type NavLink = { key: string; label: string; href: string; children?: NavLink[] };

function makeFakeAdmin(opts: { enabled?: boolean | null; error?: Error | null; throwOnCall?: boolean }) {
  let calls = 0;
  const admin = {
    from: (table: string) => {
      calls += 1;
      if (opts.throwOnCall) throw new Error("unexpected db query");
      assert.equal(table, "booking_settings");
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => {
          if (opts.error) return { data: null, error: opts.error };
          if (opts.enabled === undefined) return { data: null, error: null };
          return { data: { enabled: opts.enabled }, error: null };
        },
      };
      return chain;
    },
  } as any;
  return { admin, getCalls: () => calls };
}

test("isBookPath recognizes /book variants and ignores external or unrelated paths", () => {
  assert.equal(isBookPath("/book"), true);
  assert.equal(isBookPath("/book/"), true);
  assert.equal(isBookPath("/book?service=cut"), true);
  assert.equal(isBookPath("/book#slots"), true);
  assert.equal(isBookPath("  /BOOK  "), true);
  assert.equal(isBookPath("/booking"), false);
  assert.equal(isBookPath("/book/confirm"), false);
  assert.equal(isBookPath("https://example.com/book"), false);
  assert.equal(isBookPath(""), false);
  assert.equal(isBookPath(null), false);
});

test("isBookingsLive is true only for a website with the add-on + enabled, and never queries for stalls, stores or websites without it", async () => {
  const off = { bookings_addon_active: false, bookings_addon_admin_grant: false };
  const paid = { ...off, bookings_addon_active: true };
  const bookingWebsite = { id: "s-book", lane: "website", current_plan_name: "pro-site", branding: {}, ...paid };

  {
    const { admin } = makeFakeAdmin({ enabled: true });
    assert.equal(await isBookingsLive(admin, { ...bookingWebsite, ...off, bookings_addon_admin_grant: true }), true);
  }

  {
    const { admin, getCalls } = makeFakeAdmin({ enabled: true });
    assert.equal(await isBookingsLive(admin, bookingWebsite), true);
    assert.equal(getCalls(), 1);
  }
  {
    const { admin, getCalls } = makeFakeAdmin({ enabled: false });
    assert.equal(await isBookingsLive(admin, bookingWebsite), false);
    assert.equal(getCalls(), 1);
  }
  {
    const { admin, getCalls } = makeFakeAdmin({ enabled: undefined });
    assert.equal(await isBookingsLive(admin, bookingWebsite), false);
    assert.equal(getCalls(), 1);
  }
  {
    const { admin } = makeFakeAdmin({ error: new Error("timeout") });
    assert.equal(await isBookingsLive(admin, bookingWebsite), false);
  }
  {
    const { admin } = makeFakeAdmin({ throwOnCall: true });
    assert.equal(await isBookingsLive(admin, bookingWebsite), false);
  }

  // Zero DB queries for stalls, stores (even with the add-on set), or websites without the add-on
  const ineligible = [
    { id: "s-stall-1", lane: "stall", current_plan_name: "stall-free", branding: {}, ...paid },
    { id: "s-stall-2", lane: "stall", current_plan_name: "stall-pro", branding: {}, ...paid },
    { id: "s-shop-1", lane: "store", current_plan_name: "pro", branding: {}, ...paid },
    { id: "s-shop-2", lane: "store", current_plan_name: "starter", branding: {}, ...paid },
    { id: "s-web-entry", lane: "website", current_plan_name: "entry-website", branding: {}, ...off },
    { id: "s-web-blog", lane: "website", current_plan_name: "website-blog", branding: {}, ...off },
    { id: "s-web-bundle", lane: "website", current_plan_name: "website-bookings-blog", branding: {}, ...off },
    { id: "s-web-store", lane: "website", current_plan_name: "website-store-blog", branding: {}, ...off },
  ];
  for (const store of ineligible) {
    const { admin, getCalls } = makeFakeAdmin({ enabled: true });
    assert.equal(storeCanHaveBookings(store), false, `expected ineligible: ${store.id}`);
    assert.equal(await isBookingsLive(admin, store), false, `expected false: ${store.id}`);
    assert.equal(getCalls(), 0, `expected 0 booking_settings queries for ${store.id}`);
  }
});

test("bookingsLiveFromSettings reads server-derived boolean safely", () => {
  assert.equal(bookingsLiveFromSettings({ bookingsLive: true }), true);
  assert.equal(bookingsLiveFromSettings({ bookingsLive: false }), false);
  assert.equal(bookingsLiveFromSettings({}), false);
  assert.equal(bookingsLiveFromSettings(undefined), false);
});

test("bookingLinkTarget and builtInLinkLabel expose 'Booking page' only when live", () => {
  const target = bookingLinkTarget(true);
  assert.deepEqual(target, {
    type: "page",
    id: "builtin:book",
    label: BOOKING_LINK_LABEL,
    href: BOOKING_PATH,
    subtitle: BOOKING_PATH,
    fixed: true,
  });
  assert.ok(bookingLinkTarget(true, "book"));
  assert.ok(bookingLinkTarget(true, "Booking"));
  assert.ok(bookingLinkTarget(true, "/book"));
  assert.equal(bookingLinkTarget(true, "contact"), null);
  assert.equal(bookingLinkTarget(false), null);
  assert.equal(bookingLinkTarget(false, "book"), null);

  assert.equal(builtInLinkLabel("/book"), "Booking page");
  assert.deepEqual(normalizeLinkValue("/book"), {
    type: "page",
    id: null,
    url: "/book",
    label: "Booking page",
  });
});

test("pageAvailable gates book strictly on bookingsLive (even in preview)", () => {
  const pub = new Set(["about", "services", "work", "contact", "blog", "book"]);
  assert.equal(pageAvailable("book", { isEntry: false, isPreview: true, published: pub, blog: true, book: false }), false);
  assert.equal(pageAvailable("book", { isEntry: false, isPreview: false, published: new Set(), blog: true, book: true }), true);
  assert.equal(foldPageAvailable("book", { isEntry: false, isPreview: true, published: pub, blog: true, book: false }), false);
  assert.equal(foldPageAvailable("book", { isEntry: false, isPreview: false, published: new Set(), blog: true, book: true }), true);
});

test("withAutoBookLink appends Book once, respects cleared label, and deduplicates top-level and dropdown /book links", () => {
  const base = [
    { key: "home", label: "Home", href: "/store/salon" },
    { key: "contact", label: "Contact", href: "/store/salon/contact" },
  ];

  // Live + default label -> appended
  const added = withAutoBookLink(base, { hasBook: true, label: "Book", href: "/store/salon/book" });
  assert.equal(added.length, 3);
  assert.deepEqual(added[2], { key: "book", label: "Book", href: "/store/salon/book" });

  // Bookings off -> unchanged
  assert.equal(withAutoBookLink(base, { hasBook: false, label: "Book", href: "/store/salon/book" }).length, 2);

  // Cleared label -> hidden
  assert.equal(withAutoBookLink(base, { hasBook: true, label: "", href: "/store/salon/book" }).length, 2);
  assert.equal(withAutoBookLink(base, { hasBook: true, label: "   ", href: "/store/salon/book" }).length, 2);

  // Already present at top level -> no second one
  const withTopBook = [...base, { key: "book", label: "Appointments", href: "/store/salon/book" }];
  assert.equal(menuHasBookLink(withTopBook), true);
  assert.equal(withAutoBookLink(withTopBook, { hasBook: true, label: "Book", href: "/store/salon/book" }).length, 3);

  // Already present inside a dropdown -> no second one
  const withDropdownBook: NavLink[] = [
    {
      key: "services",
      label: "Services",
      href: "/store/salon/services",
      children: [{ key: "book", label: "Book online", href: "/store/salon/book" }],
    },
  ];
  assert.equal(menuHasBookLink(withDropdownBook), true);
  assert.equal(withAutoBookLink(withDropdownBook, { hasBook: true, label: "Book", href: "/store/salon/book" }).length, 1);

  // The header button already opens /book -> the theme's own entry stays out, a link the owner saved stays
  const opts = { hasBook: true, label: "Book", href: "/store/salon/book", button: { label: "Reserve", url: "/book" } };
  assert.deepEqual(withAutoBookLink(base, opts), base);
  assert.deepEqual(withAutoBookLink([...base, { key: "book", label: "Book", href: "/store/salon/book" }], opts), base);
  assert.equal(withAutoBookLink(withTopBook, { ...opts, ownerMenu: true }).length, 3);
  // A button with no name does not show, so it does not count
  assert.equal(withAutoBookLink(base, { ...opts, button: { label: "", url: "/book" } }).length, 3);
});

test("followMenuLinks recognizes /book as themeKey 'book' at top level and in dropdowns", () => {
  const saved = [
    { title: "Home", href: "/" },
    {
      title: "Services",
      href: "/services",
      children: [{ title: "Book now", href: "/book" }],
    },
  ];
  const out = followMenuLinks(saved, { book: "Book" }, { book: "Book" })!;
  assert.equal(out.length, 2);
  assert.equal(out[1].children.length, 1);
  assert.equal(out[1].children[0].themeKey, "book");
  assert.equal(out[1].children[0].label, "Book now");

  // Editor label rename wins over saved menu label
  const renamed = followMenuLinks(saved, { book: "Appointments" }, { book: "Book" })!;
  assert.equal(renamed[1].children[0].label, "Appointments");
});

test("fold shows exactly one booking link and keeps a header button the owner changed", () => {
  const defaults = { navBook: "Book", ctaLabel: "Book a table", ctaUrl: "/visit" };
  const live = { live: true, headerPages: [] };
  // Untouched "Book a table" button becomes the booking link, so there are never two side by side.
  assert.deepEqual(bookLinkPlace(defaults, defaults, live), { place: "button", label: "Book" });
  assert.deepEqual(bookLinkPlace({ ...defaults, navBook: "Appointments" }, defaults, live), { place: "button", label: "Appointments" });
  // A button the owner changed stays as saved; Book goes in the menu.
  assert.deepEqual(bookLinkPlace({ ...defaults, ctaLabel: "Find us" }, defaults, live), { place: "nav", label: "Book" });
  assert.deepEqual(bookLinkPlace({ ...defaults, ctaUrl: "/contact" }, defaults, live), { place: "nav", label: "Book" });
  // The owner's button already opens /book.
  assert.equal(bookLinkPlace({ ...defaults, ctaUrl: "/book" }, defaults, live).place, "none");
  // ...but a /book link the owner saved in the menu stays beside it, only while bookings are live.
  const ownButton = { ...defaults, ctaLabel: "Appointments", ctaUrl: "/book" };
  const ownMenu = [{ title: "Reserve", slug: "book", href: "/book" }];
  assert.deepEqual(bookLinkPlace(ownButton, defaults, { live: true, headerPages: ownMenu }), { place: "nav", label: "Reserve" });
  assert.equal(bookLinkPlace(ownButton, defaults, { live: false, headerPages: ownMenu }).place, "none");
  // A /book button with no name at all does not show, so the menu keeps the link.
  assert.equal(bookLinkPlace({ ...ownButton, ctaLabel: "", navVisit: "" }, defaults, live).place, "nav");
  assert.equal(bookLinkPlace({ ...ownButton, ctaLabel: "", navVisit: "Visit" }, defaults, live).place, "none");
  assert.equal(bookLinkPlace({ ...defaults, navBook: "" }, defaults, live).place, "none");
  assert.equal(bookLinkPlace(defaults, defaults, { live: false, headerPages: [{ title: "Book", href: "/book" }] }).place, "none");
  // The owner's own menu link gives the name, unless the editor name was changed.
  const saved = [{ title: "Reserve", href: "/book" }];
  assert.equal(bookLinkPlace(defaults, defaults, { live: true, headerPages: saved }).label, "Reserve");
  assert.equal(bookLinkPlace({ ...defaults, navBook: "Visits" }, defaults, { live: true, headerPages: saved }).label, "Visits");
  // Fold shows no dropdown links from Menus, so a /book link hidden in one does not count.
  const inDropdown = [{ title: "Menu", href: "/menu", children: saved }];
  assert.equal(bookLinkPlace(defaults, defaults, { live: true, headerPages: inDropdown }).place, "button");
});

test("markDeadLinks hides saved /book menu links when bookings are off on websites, with website wording", () => {
  const item: StoreMenuItem = {
    id: "m1",
    menuId: "h1",
    parentId: null,
    label: "Book",
    linkType: "custom",
    targetId: null,
    targetUrl: "/book",
    resolvedHref: "/book",
    openInNewTab: false,
    position: 0,
  };

  assert.ok(!BOOKINGS_OFF_NOTE.toLowerCase().includes("store"));
  assert.ok(BOOKINGS_OFF_NOTE.toLowerCase().includes("website"));

  const ctxOff = buildLiveLinkContext({ themeCode: "groundwork", sections: [], products: null, bookingsLive: false });
  const markedOff = markDeadLinks([item], ctxOff, { promote: true });
  assert.equal(markedOff[0].targetMissing, true);
  assert.equal(markedOff[0].missingReason, BOOKINGS_OFF_NOTE);

  const ctxOn = buildLiveLinkContext({ themeCode: "groundwork", sections: [], products: null, bookingsLive: true });
  const markedOn = markDeadLinks([item], ctxOn, { promote: true });
  assert.equal(markedOn[0].targetMissing, undefined);

  // Stalls and stores pass bookingsLive: null -> unchanged
  const ctxShop = buildLiveLinkContext({ themeCode: "motion", sections: [], products: null, bookingsLive: null });
  const markedShop = markDeadLinks([item], ctxShop, { promote: true });
  assert.equal(markedShop[0].targetMissing, undefined);
});

test("all four website themes define 'Menu: Book' with default 'Book' and preserve cleared values", () => {
  for (const def of [groundwork, fold, painter, plumber]) {
    const header = def.editableSections.find((s) => s.id === "header");
    assert.ok(header, `${def.code} should have header section`);
    const field = header.fields.find((f) => f.key === "navBook");
    assert.ok(field, `${def.code} header should have navBook field`);
    assert.equal(field.label, "Menu: Book", `${def.code} navBook label`);
    assert.equal(field.defaultValue, "Book", `${def.code} navBook defaultValue`);

    // Existing saved header without navBook gets default "Book"
    const existing = resolveSectionConfig(def, "header", { header: { brandName: "Existing Site" } });
    assert.equal(existing?.navBook, "Book", `${def.code} existing site default`);

    // Cleared navBook stays "" so the owner can hide it
    const cleared = resolveSectionConfig(def, "header", { header: { brandName: "Existing Site", navBook: "" } });
    assert.equal(cleared?.navBook, "", `${def.code} cleared navBook stays empty`);
  }
});

test("page parts lose only their /book button, and only on a live website with bookings off", () => {
  assert.equal(shouldHideBookButtons({ isSiteMode: true, settings: {} }), true);
  assert.equal(shouldHideBookButtons({ isSiteMode: true, settings: { bookingsLive: true } }), false);
  assert.equal(shouldHideBookButtons({ isSiteMode: true, isPreview: true, settings: {} }), false);
  assert.equal(shouldHideBookButtons({ isSiteMode: false, settings: {} }), false);
  assert.equal(shouldHideBookButtons(null), false);

  assert.deepEqual(
    withoutBookButtons({ type: "cta_banner", cta_heading: "Hi", cta_button_text: "Book", cta_button_url: "/book" }),
    { type: "cta_banner", cta_heading: "Hi", cta_button_text: "", cta_button_url: "" }
  );
  assert.deepEqual(withoutBookButtons({ ctaLabel: "Book", ctaLink: "/book?service=cut", heading: "Cuts" }), {
    ctaLabel: "",
    ctaLink: "",
    heading: "Cuts",
  });
  assert.deepEqual(
    withoutBookButtons({ tiles: [{ title: "A", buttonLabel: "Book", buttonLink: "/book" }, { title: "B", buttonLabel: "Go", buttonLink: "/about" }] }),
    { tiles: [{ title: "A", buttonLabel: "", buttonLink: "" }, { title: "B", buttonLabel: "Go", buttonLink: "/about" }] }
  );
  const untouched = { ctaLabel: "Contact", ctaLink: "/contact", tiles: [{ buttonLink: "https://example.com/book" }] };
  assert.equal(withoutBookButtons(untouched), untouched);
});

test("a hidden link in written text keeps its words", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Pick a time", marks: [{ type: "link", attrs: { href: "/book" } }] }],
      },
    ],
  };
  const off = renderSanitizedRichTextHtml(doc, (href) => (isBookPath(href) ? "" : href));
  assert.ok(off.includes("Pick a time"));
  assert.ok(!off.includes("href"));
  assert.ok(renderSanitizedRichTextHtml(doc, (href) => href).includes('href="/book"'));
});
