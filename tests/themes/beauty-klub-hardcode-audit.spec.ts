import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import type { ThemeFieldDefinition } from "../../lib/themes/types";
import { beautyKlubTheme } from "../../themes/beauty-klub/definition";
import { listSocialLinks } from "../../lib/social/links";
import { buildThemeFixture } from "./fixture";

/**
 * Beauty Klub hardcode audit (render-based, not a grep).
 *
 * Every definition field is set to a marker ("§key§" text, "/§url§" links, one test
 * image, test colours and fonts, marker repeater items). The home page (with the
 * search panel and footer), the product page and the bag drawer are rendered and
 * every text node, img src/alt, link href, aria-label, placeholder and title is
 * listed. Anything that is not a marker, product/store data or punctuation/numbers
 * is hardcoded and fails the test.
 *
 * Colours and fonts are checked by difference: the same pages are rendered twice
 * with different marker colours/fonts; a visible element whose colour or font is
 * the same in both runs does not come from a setting.
 */

const BASE_URL = process.env.PREVIEW_BASE_URL || "http://localhost:3100";
const CODE = "beauty-klub";
const IMG_MARKER = "bk-audit-img";
const IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='420'%3E%3C!--" +
  IMG_MARKER +
  "--%3E%3Crect width='640' height='420' fill='%23c8d9e8'/%3E%3C/svg%3E";

type Variant = "A" | "B";
const COLOURS: Record<Variant, string> = { A: "#1A2B3C", B: "#C3B2A1" };
const TOKEN_COLOURS: Record<Variant, string[]> = {
  A: ["#FAFAF0", "#EFEFE0", "#101820", "#4A4A5A", "#E0457B", "#0A0A0A", "#D0D0C0"],
  B: ["#F0FAFA", "#E0EFEF", "#201810", "#5A4A4A", "#45E07B", "#1A1A1A", "#C0D0D0"],
};
const FONTS: Record<Variant, string> = { A: "Audit Font A", B: "Audit Font B" };
const FUTURE = "2031-01-31T23:59";

/** Numbers that must change from the default so the field's output becomes visible. */
const NUMBER_OVERRIDES: Record<string, number> = {
  promoThreshold: 99999,
  lowStockThreshold: 100,
};

function marker(field: ThemeFieldDefinition, variant: Variant): unknown {
  switch (field.type) {
    case "text":
    case "textarea":
    case "richtext":
      if (field.key === "endsAt") return FUTURE;
      if (field.key === "cityOptions") return "§city1§, §city2§";
      // Keep the {placeholders} of template fields so the filled-in parts render too.
      return [`§${field.key}§`, ...(String(field.defaultValue ?? "").match(/\{[a-z]+\}/gi) || [])].join(" ");
    case "image":
      return IMG;
    case "url":
      return "/§url§";
    case "color":
      return COLOURS[variant];
    case "font":
      return FONTS[variant];
    case "boolean":
      return true;
    case "number":
      return NUMBER_OVERRIDES[field.key] ?? field.defaultValue;
    case "repeater": {
      const one = () =>
        Object.fromEntries((field.itemFields || []).map((f) => [f.key, marker(f, variant)]));
      return [one(), one()];
    }
    default:
      return field.defaultValue;
  }
}

function markerConfig(variant: Variant) {
  const sections: Record<string, Record<string, unknown>> = {};
  for (const section of beautyKlubTheme.editableSections) {
    const values: Record<string, unknown> = { enabled: true };
    for (const field of section.fields) {
      const v = marker(field, variant);
      if (v !== undefined) values[field.key] = v;
    }
    sections[section.id] = values;
  }
  // Brand tiles: one tile per text style so every style's font is checked.
  const styles = ["display", "serif", "spaced"];
  sections.brand_strip.items = styles.map((style) => ({ text: `§brand-${style}§`, logo: "", style, url: "/§url§" }));
  const tokens: Record<string, string> = {};
  let c = 0;
  for (const token of beautyKlubTheme.editableTokens ?? []) {
    if (token.type === "color") tokens[token.key] = TOKEN_COLOURS[variant][c++ % 7];
    else if (token.type === "font") tokens[token.key] = `${FONTS[variant]} ${token.key}`;
  }
  return { sections, tokens };
}

function encode(value: unknown): string {
  return encodeURIComponent(Buffer.from(JSON.stringify(value), "utf8").toString("base64"));
}

function url(page: "home" | "product", variant: Variant, productId = "fixture-prod-bodysuit") {
  const { sections, tokens } = markerConfig(variant);
  const product = page === "product" ? `&product=${productId}` : "";
  return `${BASE_URL}/theme-preview/${CODE}?page=${page}${product}&sections=${encode(sections)}&tokens=${encode(tokens)}`;
}

// ─── store / product data that may appear without a marker ──────────────────

const SEARCHES = ["Studio", "Piece 01", "zzzz-nothing"];

/**
 * Platform attribution, not theme copy: the "Built with PixeoCommerce" link is in every
 * footer of every theme, is switched off only by the platform's showPlatformBadge setting,
 * and is checked by tests/themes/built-with-link.test.mts. The theme cannot change it.
 */
const PLATFORM_COPY = ["Built with PixeoCommerce"];
const PLATFORM_LINKS = ["https://www.pixeocommerce.com"];

const fixture = buildThemeFixture();
const DATA_STRINGS = (() => {
  const out = new Set<string>([fixture.store.name, fixture.store.subdomain]);
  const walk = (v: unknown) => {
    if (typeof v === "string" && v.length > 1 && !v.startsWith("data:") && !v.startsWith("http")) out.add(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  // Product data (names, descriptions, option groups and variant values) and category names.
  fixture.products.forEach(walk);
  for (const c of fixture.categories) out.add(c.name);
  // Store social links: the platform name is the store's own link (Theme & Design > social).
  for (const l of listSocialLinks(fixture.store.social_links)) out.add(l.label);
  // What the shopper typed into the search box.
  for (const q of SEARCHES) out.add(q);
  return [...out].sort((a, b) => b.length - a.length);
})();
const DATA_IMAGES = new Set<string>(
  [...fixture.products.flatMap((p: any) => [...(p.images || []), ...(p.image_urls || [])]), ...fixture.categories.map((c) => c.image_url)].filter(Boolean)
);
const SOCIAL = Object.values(fixture.store.social_links as Record<string, string>);
const STORE_PATH = `/store/${fixture.store.subdomain}`;

/**
 * Structural links that are not content: the logo/back link to the store home
 * and links to the store's own products and collections.
 */
function hrefExplained(raw: string): string | null {
  const href = safeDecode(raw);
  if (href.includes("§url§")) return null;
  if (SOCIAL.includes(raw)) return null;
  const local = href.replace(/^https?:\/\/[^/]+/, "");
  if (local === STORE_PATH || local === `${STORE_PATH}/` || local === "/") return null; // home link (logo, back)
  if (/\/product\/[^/]+$/.test(local)) return null; // a product's own page
  if (local.startsWith(`${STORE_PATH}/collections/`) && fixture.categories.some((c) => local.endsWith(`/${c.slug}`) || local.endsWith(`/${c.id}`))) return null;
  return `href "${raw}"`;
}

function safeDecode(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

/** Text is explained when, after removing markers and store/product data, no letters are left. */
function textExplained(value: string): boolean {
  let rest = value.replace(/§[^§]*§/g, " ");
  for (const d of DATA_STRINGS) rest = rest.split(d).join(" ");
  return !/\p{L}/u.test(rest);
}

type Found = { kind: string; value: string; where: string };

async function collect(page: Page): Promise<Found[]> {
  return page.evaluate(() => {
    const where = (el: Element) => {
      const parts: string[] = [];
      for (let e: Element | null = el; e && e !== document.body && parts.length < 4; e = e.parentElement) {
        const cls = typeof e.className === "string" ? e.className.split(/\s+/).find((c) => c.startsWith("bk-")) : "";
        parts.unshift(e.tagName.toLowerCase() + (cls ? `.${cls}` : ""));
      }
      return parts.join(" > ");
    };
    // Not theme output: the platform's shared search/menu overlays, which the frame mounts
    // hidden for every theme but Beauty Klub never opens (it has its own search panel and
    // menu; the "shared overlays stay closed" check proves it), and the app-wide toast region.
    // Shared overlays are fixed-position boxes the frame mounts directly. The header and footer
    // come through a plain wrapper (display: contents) that is not an overlay, so it is audited.
    const frame = document.querySelector("[data-pc-theme]");
    const sharedOverlays = Array.from(frame?.children || []).filter(
      (c) =>
        !/(^|\s)bk-/.test(String((c as HTMLElement).className || "")) &&
        !/^(MAIN|LINK|STYLE)$/.test(c.tagName) &&
        getComputedStyle(c).position === "fixed"
    );
    const skip = (el: Element | null) =>
      !el ||
      Boolean(el.closest("script,style,noscript,template,nextjs-portal,[data-sonner-toaster],section[aria-label^='Notifications']")) ||
      sharedOverlays.some((o) => o.contains(el));
    const out: { kind: string; value: string; where: string }[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const t = (n.textContent || "").trim();
      if (t && !skip(el)) out.push({ kind: "text", value: t, where: where(el!) });
    }
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      if (skip(el)) continue;
      for (const attr of ["aria-label", "placeholder", "title", "alt"]) {
        const v = el.getAttribute(attr);
        if (v && v.trim()) out.push({ kind: attr, value: v.trim(), where: where(el) });
      }
      if (el.tagName === "IMG") out.push({ kind: "src", value: el.getAttribute("src") || "", where: where(el) });
      if (el.tagName === "A") out.push({ kind: "href", value: el.getAttribute("href") || "", where: where(el) });
      if (el.tagName === "INPUT" && ["submit", "button"].includes((el as HTMLInputElement).type))
        out.push({ kind: "value", value: (el as HTMLInputElement).value, where: where(el) });
    }
    return out;
  });
}

/** Visible elements' colours and (for elements with their own text) font family, keyed by DOM path. */
async function styles(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    const root = document.querySelector(".bk-root") || document.body;
    const all = [root, ...Array.from(root.querySelectorAll("*"))];
    const key = (el: Element) => {
      const parts: string[] = [];
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const i = e.parentElement ? Array.from(e.parentElement.children).indexOf(e) : 0;
        parts.unshift(`${e.tagName.toLowerCase()}:${i}`);
      }
      return parts.join("/");
    };
    const label = (el: Element) => {
      const cls = typeof el.className === "string" ? el.className.split(/\s+/).filter((c) => c.startsWith("bk-")).join(".") : "";
      return `${el.tagName.toLowerCase()}${cls ? "." + cls : ""}`;
    };
    const transparent = (c: string) => c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
    for (const el of all) {
      if (el.closest("script,style,svg,nextjs-portal")) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
      const k = `${key(el)}|${label(el)}`;
      const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent || "").trim());
      const isField = /^(INPUT|TEXTAREA|BUTTON|SELECT)$/.test(el.tagName);
      if (ownText || isField) {
        out[`${k}|color`] = cs.color;
        out[`${k}|font`] = cs.fontFamily;
      }
      if (!transparent(cs.backgroundColor)) out[`${k}|background`] = cs.backgroundColor;
      for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
        const w = parseFloat((cs as any)[`border${side}Width`]);
        const c = (cs as any)[`border${side}Color`] as string;
        if (w > 0 && (cs as any)[`border${side}Style`] !== "none" && !transparent(c)) out[`${k}|border${side}`] = c;
      }
    }
    return out;
  });
}

// ─── scenarios: home + search + footer, product + bag drawer ─────────────────

async function homeScenario(page: Page, variant: Variant, onState: () => Promise<void>) {
  await page.goto(url("home", variant), { waitUntil: "networkidle" });
  await expect(page.locator(".bk-hero")).toBeVisible();
  await onState();
  // empty bag
  await page.locator(".bk-bag-trigger").first().click();
  await expect(page.locator(".bk-drawer")).toBeVisible();
  await onState();
  await page.keyboard.press("Escape");
  // newsletter: invalid then preview status
  const email = page.locator("#bk-news-email");
  if (await email.count()) {
    await email.fill("nope");
    await page.locator(".bk-white-button").first().click();
    await onState();
    await email.fill("audit@example.com");
    await page.locator(".bk-white-button").first().click();
    await onState();
  }
  // search panel: results, then no results
  await page.locator(".bk-search-trigger").first().click();
  const input = page.locator(".bk-search-panel input").first();
  for (const q of SEARCHES) {
    await input.fill(q);
    await onState();
  }
}

async function productScenario(page: Page, variant: Variant, onState: () => Promise<void>) {
  await page.goto(url("product", variant), { waitUntil: "networkidle" });
  await expect(page.locator(".bk-buy-box")).toBeVisible();
  await onState();
  const add = page.locator(".bk-buy-box .bk-black-button").first();
  if (await add.isEnabled()) await add.click();
  if (!(await page.locator(".bk-drawer").isVisible())) await page.locator(".bk-bag-trigger").first().click();
  await expect(page.locator(".bk-drawer")).toBeVisible();
  for (const toggle of await page.locator(".bk-drawer .bk-cart-extra-toggle").all()) await toggle.click();
  await page.locator(".bk-discount-form input").fill("AUDIT");
  await onState();
  // a product without options (formula label, in-stock label, size chip)
  await page.goto(url("product", variant, "fixture-prod-1"), { waitUntil: "networkidle" });
  await expect(page.locator(".bk-buy-box")).toBeVisible();
  await onState();
}

const WIDTHS = [1440, 390];

test.describe("beauty-klub hardcode audit", () => {
  test.setTimeout(240_000);

  test("every visible text, link, image and label comes from a setting or store data", async ({ page }) => {
    const found: Found[] = [];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      const grab = async () => {
        found.push(...(await collect(page)));
      };
      await homeScenario(page, "A", grab);
      await productScenario(page, "A", grab);
    }

    const unexplained = new Map<string, Found>();
    for (const f of found) {
      let problem: string | null = null;
      if (f.kind === "href") problem = PLATFORM_LINKS.includes(f.value) ? null : hrefExplained(f.value);
      else if (f.kind === "src") problem = f.value.includes(IMG_MARKER) || DATA_IMAGES.has(f.value) ? null : `img src "${f.value}"`;
      else if (PLATFORM_COPY.includes(f.value)) problem = null;
      else if (!textExplained(f.value)) problem = `${f.kind} "${f.value}"`;
      if (problem) unexplained.set(`${problem} @ ${f.where}`, f);
    }
    report("text", [...unexplained.keys()]);
    // Guard against a vacuous pass: the pages really rendered the markers.
    const markers = new Set(found.flatMap((f) => f.value.match(/§[^§]+§/g) || []));
    console.log(`audit: ${found.length} items, ${markers.size} distinct markers`);
    const textKeys = new Set(
      beautyKlubTheme.editableSections.flatMap((sec) =>
        sec.fields.flatMap((f) => [f, ...(f.itemFields || [])]).filter((f) => ["text", "textarea"].includes(f.type)).map((f) => `§${f.key}§`)
      )
    );
    report("unrendered", [...textKeys].filter((k) => !markers.has(k)));
    expect(markers.size).toBeGreaterThan(85);
    expect([...unexplained.keys()], "hardcoded text/links/images (not from a setting or store data)").toEqual([]);
  });

  test("the platform's shared search and menu overlays stay closed in Beauty Klub", async ({ page }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      const check = async () => {
        const open = await page.evaluate(() => {
          const frame = document.querySelector("[data-pc-theme]");
          return Array.from(frame?.children || [])
            .filter((c) => !/(^|\s)bk-/.test(String((c as HTMLElement).className || "")) && !/^(MAIN|LINK|STYLE)$/.test(c.tagName))
            .filter((c) => getComputedStyle(c).position === "fixed")
            .filter((c) => c.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
            // A closed menu drawer is slid off the left edge (translate), which checkVisibility
            // does not see, so "open" also needs the box to be on screen.
            .filter((c) => {
              const r = c.getBoundingClientRect();
              return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
            })
            .map((c) => `${c.tagName} ${(c.textContent || "").slice(0, 40)}`);
        });
        expect(open).toEqual([]);
      };
      await homeScenario(page, "A", check);
      await productScenario(page, "A", check);
    }
  });

  test("every visible colour and font follows a setting", async ({ page }) => {
    const changed = new Set<string>();
    const fixed = new Map<string, string>();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 1000 });
      for (const scenario of [homeScenario, productScenario]) {
        const runs: Record<string, string>[][] = [[], []];
        for (const [i, variant] of (["A", "B"] as Variant[]).entries()) {
          await scenario(page, variant, async () => {
            runs[i].push(await styles(page));
          });
        }
        runs[0].forEach((a, step) => {
          const b = runs[1][step] || {};
          for (const [k, v] of Object.entries(a)) {
            if (!(k in b)) continue;
            const [domPath, label, prop] = k.split("|");
            if (b[k] !== v) changed.add(k);
            else fixed.set(k, `${label} ${prop} = ${v}  [${domPath.split("/").slice(-4).join("/")}]`);
          }
        });
      }
    }
    // An element counts as fixed only if it never changed in any state.
    const unexplained = [...fixed.entries()].filter(([name]) => !changed.has(name)).map(([, v]) => v);
    report("style", unexplained);
    console.log(`audit: ${changed.size} style values follow settings, ${unexplained.length} fixed`);
    expect(changed.size).toBeGreaterThan(300);
    expect(unexplained, "colours/fonts that do not follow any setting").toEqual([]);
  });
});

function report(name: string, lines: string[]) {
  const dir = path.join(process.cwd(), "test-results");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `bk-hardcode-audit-${name}.txt`), lines.sort().join("\n") + "\n");
}
