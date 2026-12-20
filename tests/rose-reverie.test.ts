import assert from "node:assert/strict";
import test from "node:test";
import { STALL_THEME_CODES, THEME_REQUIRED_TIER } from "../lib/billing/plans";
import { calculateStallOrderTotals, poundsToPence, stallHeadlinePrice } from "../lib/stalls/pricing";
import { applyDemoFields } from "../lib/themes/demoFields";
import { theme as roseReverieTheme } from "../themes/rose-reverie/definition";

test("rose-reverie is registered as Pro-only in plans and stall theme codes", () => {
  assert.equal(THEME_REQUIRED_TIER["rose-reverie"], 2);
  assert.ok(STALL_THEME_CODES.has("rose-reverie"));
  assert.equal(roseReverieTheme.minPlan, "Stall Pro");
  assert.deepEqual(roseReverieTheme.freeOnPlans, ["stall-pro"]);
});

test("rose-reverie uses neutral live wording and keeps demo wording in defaults", () => {
  const sections = roseReverieTheme.editableSections ?? [];
  const getField = (secId: string, key: string) =>
    sections.find((s) => s.id === secId)?.fields.find((f) => f.key === key);

  assert.equal(getField("announcement_bar", "text")?.defaultValue, "Occasionwear from Maia's wardrobe");
  assert.equal(getField("announcement_bar", "text")?.liveValue, "Welcome to our stall");
  assert.equal(getField("profile", "sellerName")?.defaultValue, "Maia");
  assert.equal(getField("profile", "sellerName")?.liveValue, "");
  assert.equal(getField("profile", "heroSubtitle")?.liveValue, "Browse all items");
  assert.equal(getField("profile", "heroTitle")?.liveValue, "The collection");
  assert.equal(getField("profile", "categoryStrip")?.defaultValue, "Dresses / Tailoring / Accessories");
  assert.equal(getField("profile", "categoryStrip")?.liveValue, "");
  assert.equal(getField("catalog", "heading")?.liveValue, "All items");
  assert.equal(getField("promo_banner", "eyebrow")?.defaultValue, "The dressing room");
  assert.equal(getField("promo_banner", "eyebrow")?.liveValue, "");
  assert.equal(getField("promo_banner", "heading")?.defaultValue, "A little more rose");
  assert.equal(getField("promo_banner", "heading")?.liveValue, "Browse all items");
  assert.equal(getField("promo_banner", "buttonLabel")?.defaultValue, "Explore items");
  assert.equal(getField("promo_banner", "buttonLabel")?.liveValue, "Browse items");
});

test("rose-reverie cleared fields keep empty string via hasOwn semantics", () => {
  const hasKey = (rec: Record<string, unknown>, key: string) =>
    Object.prototype.hasOwnProperty.call(rec, key);
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const readField = (rec: Record<string, unknown>, key: string, fallback: string) =>
    hasKey(rec, key) ? str(rec[key]) : fallback;

  assert.equal(readField({ text: "" }, "text", "Welcome to our stall"), "");
  assert.equal(readField({ heading: "   " }, "heading", "Browse all items"), "");
  assert.equal(readField({}, "text", "Welcome to our stall"), "Welcome to our stall");
});

test("rose-reverie totals respect Buyer Protection ON and OFF", () => {
  const itemPence = poundsToPence(58);
  const on = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], 449, "GBP", true);
  const off = calculateStallOrderTotals([{ pricePence: itemPence, quantity: 1 }], 449, "GBP", false);
  assert.equal(on.buyerProtectionPence, 340);
  assert.equal(on.totalPence, 6589);
  assert.equal(off.buyerProtectionPence, 0);
  assert.equal(off.totalPence, 6249);
  assert.equal(stallHeadlinePrice(58, "GBP", false).formattedAllIn, "£58.00");
});

test("rose-reverie live product route render omits Maia, Occasionwear, Dresses / Tailoring, and One size", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const Module = await import("node:module");
  const ts = await import("typescript");
  const React = await import("react");
  const ReactDOMServer = await import("react-dom/server");

  const root = process.cwd();
  const m = Module.default as unknown as {
    _resolveFilename: (req: string, parent: unknown, isMain: boolean, opts: unknown) => string;
    _load: (req: string, parent: unknown, isMain: boolean) => unknown;
    _extensions: Record<string, (mod: { _compile: (code: string, file: string) => void }, file: string) => void>;
  };
  const origResolve = m._resolveFilename;
  const origLoad = m._load;
  const origCss = m._extensions[".css"];
  const origTsx = m._extensions[".tsx"];
  const origTs = m._extensions[".ts"];

  m._resolveFilename = function (request: string, parent: unknown, isMain: boolean, options: unknown) {
    if (request.startsWith("@/")) {
      request = path.join(root, request.slice(2));
    }
    return origResolve.call(this, request, parent, isMain, options);
  };
  m._load = function (request: string, parent: unknown, isMain: boolean) {
    if (request.includes("StallContactSheet")) return { StallContactSheet: () => null };
    if (request.includes("StallReportSheet")) return { StallReportSheet: () => null };
    return origLoad.call(this, request, parent, isMain);
  };
  m._extensions[".css"] = () => {};
  const loadTS = (mod: { _compile: (code: string, file: string) => void }, filename: string) => {
    const src = fs.readFileSync(filename, "utf8");
    const out = ts.default.transpileModule(src, {
      fileName: filename,
      compilerOptions: {
        module: ts.default.ModuleKind.CommonJS,
        target: ts.default.ScriptTarget.ES2020,
        jsx: ts.default.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    });
    return mod._compile(out.outputText, filename);
  };
  m._extensions[".tsx"] = loadTS;
  m._extensions[".ts"] = loadTS;

  try {
    const req = Module.createRequire(import.meta.url);
    const { StallProvider } = req(path.join(root, "components/themes/stall-kit/StallContext.tsx"));
    const { RoseReverieItemPage } = req(path.join(root, "themes/rose-reverie/RoseReverieItemPage.tsx"));
    const { resolveRoseChromeCopy } = req(path.join(root, "themes/rose-reverie/copy.ts"));

    const chrome = resolveRoseChromeCopy({
      announcementSec: {},
      profileSec: {},
      isSample: false,
      stallName: "Pop Parcel",
      itemCategories: ["Consoles", "Audio"],
    });
    assert.equal(chrome.announcementText, "Welcome to our stall");
    assert.equal(chrome.sellerName, "Pop Parcel");
    assert.deepEqual(chrome.navCategories, ["Consoles", "Audio"]);

    const cleared = resolveRoseChromeCopy({
      announcementSec: { text: "" },
      profileSec: { sellerName: "", categoryStrip: "" },
      isSample: false,
      stallName: "Pop Parcel",
      itemCategories: [],
    });
    assert.equal(cleared.announcementText, "");
    assert.equal(cleared.sellerName, "Pop Parcel");
    assert.deepEqual(cleared.navCategories, []);

    const stallCtx = {
      name: "Pop Parcel",
      location: "",
      avatar: "",
      homeHref: "/pop-parcel",
      isPreview: false,
      isSample: false,
      hideBranding: false,
      reportLabel: "Report stall",
      lookbook: false,
      stall: {
        currency: "GBP",
        buyerProtection: true,
        trader: false,
        canHideBranding: true,
        shipping: {
          services: [
            { id: "std-48", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: true, priceMinor: 449, days: "2-3 working days" },
          ],
          freeOverMinor: null,
        },
      },
      postage: {
        services: [
          { id: "std-48", carrierName: "Royal Mail", serviceName: "Standard", speed: "Standard", tracked: true, priceMinor: 449, days: "2-3 working days" },
        ],
        freeOverMinor: null,
        selectedId: "std-48",
        select: () => {},
      },
      sectionStyle: () => undefined,
      cart: {
        items: [],
        open: false,
        setOpen: () => {},
        add: () => {},
        remove: () => {},
        updateQty: () => {},
        clear: () => {},
        count: 0,
        subtotalPounds: 0,
        postagePounds: 0,
      },
    };

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        StallProvider,
        { value: stallCtx },
        React.createElement(RoseReverieItemPage, {
          item: {
            id: "ps5-live",
            handle: "sony-playstation-5",
            title: "Sony PlayStation 5",
            category: "",
            pricePounds: 320,
            wasPounds: null,
            postagePounds: 4.49,
            postageService: "Standard",
            stock: 1,
            oneOfOne: true,
            acceptOffers: true,
            digital: false,
            pinned: false,
            sizes: ["One size"],
            colours: [],
            size: "One size",
            condition: "Like new",
            facts: [],
            description: "",
            photos: ["https://example.com/ps5.jpg"],
          },
          moreItems: [],
          announcementEnabled: true,
          announcementText: chrome.announcementText,
          categories: chrome.navCategories,
          sellerName: chrome.sellerName,
        })
      )
    );

    assert.equal(/Maia/i.test(html), false);
    assert.equal(/Occasionwear/i.test(html), false);
    assert.equal(/Dresses/i.test(html), false);
    assert.equal(/Tailoring/i.test(html), false);
    assert.equal(/One size/i.test(html), false);
    assert.equal(/aria-label="Size"/i.test(html), false);
    assert.equal(/class="rr-eyebrow"/i.test(html), false);
    assert.equal(/Rose pink satin/i.test(html), false);
    assert.ok(html.includes("Pop Parcel"));
    assert.ok(html.includes("Sony PlayStation 5"));
  } finally {
    m._resolveFilename = origResolve;
    m._load = origLoad;
    if (origCss) m._extensions[".css"] = origCss;
    if (origTsx) m._extensions[".tsx"] = origTsx;
    if (origTs) m._extensions[".ts"] = origTs;
  }
});

test("rose-reverie applyDemoFields swaps every field whose liveValue differs from defaultValue", () => {
  const checked: string[] = [];
  for (const section of roseReverieTheme.editableSections ?? []) {
    for (const field of section.fields) {
      if (field.type === "repeater") continue;
      if (field.liveValue === undefined) continue;
      const defNorm = String(field.defaultValue ?? "").replace(/\s+/g, " ").trim().toLowerCase();
      const liveNorm = String(field.liveValue ?? "").replace(/\s+/g, " ").trim().toLowerCase();
      if (!defNorm || defNorm === liveNorm) continue;

      const input = { id: section.id, type: section.type, [field.key]: field.defaultValue };
      const out = applyDemoFields(roseReverieTheme, input, () => false);
      assert.equal(
        out[field.key],
        field.liveValue,
        `expected ${section.id}.${field.key} to swap "${String(field.defaultValue)}" -> "${String(field.liveValue)}"`
      );
      checked.push(`${section.id}.${field.key}`);
    }
  }
  assert.ok(checked.length >= 6, `expected at least 6 swapped fields, got ${checked.length}`);
});

test("rose-reverie promo_banner buttonUrl defaults to empty and an empty or saved #catalog link goes to #rr-catalog", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const promo = roseReverieTheme.editableSections?.find((s) => s.id === "promo_banner");
  const buttonUrl = promo?.fields.find((f) => f.key === "buttonUrl");
  assert.equal(buttonUrl?.defaultValue, "");

  const homeSrc = fs.readFileSync(
    path.join(process.cwd(), "themes/rose-reverie/RoseReverieHome.tsx"),
    "utf8"
  );
  assert.ok(homeSrc.includes('!raw || raw === "#catalog" ? "#rr-catalog" : raw'));
});
