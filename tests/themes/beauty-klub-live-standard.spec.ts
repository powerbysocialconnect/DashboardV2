import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Beauty Klub live-store standard (a real storefront render, not the demo):
 * no fake sale or offer tabs, no dead links, the app card only with a link, empty footer
 * columns dropped, owner-saved links respected.
 *
 * Runs only against the local TEST store (super-test on the TEST database): it turns one
 * product's discount off and on and saves a custom menu, then puts every value back.
 * Set BK_LIVE_STORE_URL (e.g. http://super-test.localhost:5420) to run it.
 */

const STORE_URL = process.env.BK_LIVE_STORE_URL || "";
const STORE_ID = "22222222-2222-4222-8222-222222222203";
const TEST_REF = "cxxejzrxeqydygwxpalz";
const LIVE_REF = "lsfyeemzwegsakcosmxa";

function testDb(): SupabaseClient | null {
  const file = path.join(process.cwd(), ".env.preview.local");
  if (!fs.existsSync(file)) return null;
  const env = Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")])
  );
  const url = String(env.NEXT_PUBLIC_SUPABASE_URL || "");
  if (!url.includes(TEST_REF) || url.includes(LIVE_REF) || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(url, env.SUPABASE_SERVICE_ROLE_KEY);
}

const db = STORE_URL ? testDb() : null;
test.skip(!db, "needs BK_LIVE_STORE_URL and the TEST database");
test.describe.configure({ mode: "serial" });

interface Facts {
  nav: string[];
  highlighted: string[];
  hrefs: string[];
  dead: string[];
  footerCols: string[];
  legal: number;
  socials: number;
  appCard: string | null;
  scrollsSideways: boolean;
}

async function facts(page: Page): Promise<Facts> {
  return page.evaluate(() => {
    const ids = new Set([...document.querySelectorAll("[id]")].map((e) => e.id));
    const text = (e: Element) => (e.textContent || "").replace(/\s+/g, " ").trim();
    const links = [...document.querySelectorAll<HTMLAnchorElement>("header a, .bk-root a, footer a")];
    const hrefs = [...new Set(links.map((a) => a.getAttribute("href") || ""))];
    const card = document.querySelector(".bk-app-card");
    return {
      nav: [...document.querySelectorAll("#bk-main-nav > a")].map(text),
      highlighted: [...document.querySelectorAll("#bk-main-nav > a.bk-nav-highlight")].map(text),
      hrefs,
      dead: hrefs.filter((h) => !h || (h.includes("#") && !ids.has(h.split("#")[1]))),
      footerCols: [...document.querySelectorAll(".bk-footer-grid > section:not(.bk-newsletter)")].map(
        (s) => `${text(s.querySelector("h3") || s)}: ${[...s.querySelectorAll("a")].map(text).join("|")}`
      ),
      legal: document.querySelectorAll(".bk-footer-line:not(.bk-bottom) > div > a").length,
      socials: document.querySelectorAll(".bk-bottom a").length,
      appCard: card ? `${card.tagName}:${card.getAttribute("href") || ""}` : null,
      scrollsSideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  });
}

async function open(page: Page, width: number, pathname = "/"): Promise<Facts> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${STORE_URL}${pathname}`, { waitUntil: "networkidle" });
  return facts(page);
}

let saleProduct: { id: string; compare_at_price: number | null; price: number } | null = null;
let savedSections: Record<string, any> = {};
let ready = false;
let discounts: { id: string; compare_at_price: number | null }[] = [];
let tempVariantId: string | null = null;

async function setSection(id: string, value: any) {
  const { data } = await db!.from("store_theme_configs").select("theme_settings").eq("store_id", STORE_ID).single();
  const sections = { ...(data!.theme_settings?.sections || {}) };
  if (value === undefined) delete sections[id];
  else sections[id] = value;
  await db!.from("store_theme_configs").update({ theme_settings: { ...data!.theme_settings, sections } }).eq("store_id", STORE_ID);
}

async function setDiscount(compareAt: number | null) {
  await db!.from("products").update({ compare_at_price: compareAt }).eq("id", saleProduct!.id).eq("store_id", STORE_ID);
}

test.beforeAll(async () => {
  const { data: cfg } = await db!.from("store_theme_configs").select("theme_code, theme_settings").eq("store_id", STORE_ID).single();
  test.skip(cfg?.theme_code !== "beauty-klub", "super-test is not on Beauty Klub");
  savedSections = cfg?.theme_settings?.sections || {};
  const { data: pages } = await db!.from("store_pages").select("id").eq("store_id", STORE_ID).eq("is_published", true);
  test.skip((pages?.length ?? 0) > 0, "super-test must have no published pages");
  const { data: products } = await db!
    .from("products")
    .select("id, price, compare_at_price")
    .eq("store_id", STORE_ID)
    .eq("active", true)
    .order("created_at", { ascending: false });
  saleProduct = products?.find((p) => p.compare_at_price != null) ?? products?.[0] ?? null;
  test.skip(!saleProduct, "super-test has no products");
  // Remember every discount first, then start from a store without any discount.
  discounts = (products ?? []).filter((p) => p.compare_at_price != null);
  ready = true;
  for (const p of discounts) await db!.from("products").update({ compare_at_price: null }).eq("id", p.id);
});

test.afterAll(async () => {
  // Put back only what this run changed (nothing when setup skipped).
  if (!db || !ready) return;
  if (tempVariantId) await db.from("product_variants").delete().eq("id", tempVariantId);
  for (const p of discounts) {
    await db.from("products").update({ compare_at_price: p.compare_at_price }).eq("id", p.id);
  }
  await setSection("category_nav", savedSections.category_nav);
  await setSection("footer", savedSections.footer);
});

test("no sale, no pages: only tabs that lead somewhere, no placeholder links, empty columns dropped", async ({ page }) => {
  await setSection("category_nav", undefined);
  await setSection("footer", undefined);
  for (const width of [1440, 390]) {
    const f = await open(page, width);
    expect(f.nav, `${width}`).toEqual(["New Arrivals"]);
    expect(f.highlighted, "a hidden Sale tab never passes its highlight on").toEqual([]);
    expect(f.dead, "dead links").toEqual([]);
    expect(f.hrefs.filter((h) => h.endsWith("#footer") || h.includes("#sale") || h.includes("#brands"))).toEqual([]);
    expect(f.footerCols).toEqual(["Shop: New Arrivals"]);
    expect(f.legal).toBe(0);
    expect(f.socials).toBe(0);
    expect(f.appCard, "app card without a link").toBeNull();
    expect(f.scrollsSideways).toBe(false);
  }
  // Pages without the product list read it themselves: same menu on a collection page.
  const c = await open(page, 1440, "/collections/all");
  expect(c.nav).toEqual(["New Arrivals"]);
  // No discounted product: the built-in sale page does not exist either.
  const sale = await page.goto(`${STORE_URL}/collections/sale`);
  expect(sale?.status()).toBe(404);
});

test("one discounted product: Sale appears, opens the sale page that lists it", async ({ page }) => {
  await setDiscount(Number(saleProduct!.price) + 4);
  for (const width of [1440, 390]) {
    const f = await open(page, width);
    expect(f.nav, `${width}`).toEqual(["New Arrivals", "Sale"]);
    expect(f.highlighted).toEqual(["Sale"]);
    expect(f.hrefs.some((h) => h.endsWith("/collections/sale"))).toBe(true);
    expect(f.dead).toEqual([]);
  }
  await page.goto(`${STORE_URL}/collections/sale`, { waitUntil: "networkidle" });
  await expect(page.locator("h1").first()).toHaveText("Sale");
  await expect(page.locator(`a[href$="${saleProduct!.id}"], a[href*="/product/"]`).first()).toBeVisible();
  await setDiscount(null);
});

test("a discount on one variant only: Sale appears and the sale page lists the product", async ({ page }) => {
  const price = Number(saleProduct!.price);
  const { data, error } = await db!
    .from("product_variants")
    .insert({ product_id: saleProduct!.id, sku: "bk-live-spec-variant", price, compare_at_price: price + 6, stock: 5, active: true })
    .select("id")
    .single();
  expect(error, error?.message).toBeNull();
  tempVariantId = data!.id;
  const f = await open(page, 1440);
  expect(f.nav).toEqual(["New Arrivals", "Sale"]);
  // A first visit to a page without the product list reads it in the browser.
  await page.evaluate(() => sessionStorage.clear());
  const c = await open(page, 1440, "/collections/all");
  expect(c.nav).toEqual(["New Arrivals", "Sale"]);
  const sale = await page.goto(`${STORE_URL}/collections/sale`, { waitUntil: "networkidle" });
  expect(sale?.status()).toBe(200);
  await expect(page.locator(`a[href*="/product/"]`).first()).toBeVisible();
  await db!.from("product_variants").delete().eq("id", tempVariantId);
  tempVariantId = null;
});

test("owner-saved links are kept; only jumps to a missing section are hidden; app card with a link shows", async ({ page }) => {
  await setSection("category_nav", {
    enabled: true,
    highlightLast: true,
    items: [
      { label: "Skincare", url: "/collections/all" },
      { label: "Lookbook", url: "/#lookbook" },
      { label: "Promotions", url: "/collections/all" },
      { label: "Spring Promotions", url: "/#sale" },
      { label: "Brands", url: "/#brands" },
    ],
  });
  await setSection("footer", { ...(savedSections.footer || {}), showApp: true, appText: "Get the app", appUrl: "https://example.com/app" });
  const f = await open(page, 1440);
  // An owner tab to "/#sale" is judged by target: the sale row renders, so it stays.
  expect(f.nav).toEqual(["Skincare", "Promotions", "Spring Promotions"]);
  expect(f.highlighted, "the owner's last item is hidden, so nothing is highlighted").toEqual([]);
  expect(f.appCard).toBe("A:https://example.com/app");
  expect(f.dead).toEqual([]);
});
