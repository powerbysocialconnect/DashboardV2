import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Morrow Fen live-store standard, on a real storefront render (not the demo): no fake
 * delivery / returns / press / sign-up claims, no dead links or buttons, nothing sideways at 390,
 * owner values (saved and cleared) respected, Theme & Design colours and fonts applied.
 *
 * Runs only against a local TEST store on the TEST database. It saves a few values and puts
 * every one back. Set LIVE_STANDARD_STORE_URL (e.g. http://kai-test.localhost:5421) and
 * LIVE_STANDARD_SUBDOMAIN (e.g. kai-test) to run it.
 */

const STORE_URL = process.env.LIVE_STANDARD_STORE_URL || "";
const SUBDOMAIN = process.env.LIVE_STANDARD_SUBDOMAIN || "";
const THEME = "morrowfen";
const TEST_REF = "cxxejzrxeqydygwxpalz";
const LIVE_REF = "lsfyeemzwegsakcosmxa";
const CLAIM = /free (delivery|shipping)|away from free|complimentary|easy returns|uk delivery|as seen in|fast dispatch|dedicated support|quality checked/i;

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

const db = STORE_URL && SUBDOMAIN ? testDb() : null;
test.skip(!db, "needs LIVE_STANDARD_STORE_URL, LIVE_STANDARD_SUBDOMAIN and the TEST database");
test.describe.configure({ mode: "serial" });
// A dev server compiles each route on first hit; the link sweep needs room.
test.setTimeout(180_000);

let storeId = "";
let original: { theme_code: string; theme_settings: any } | null = null;

async function saveSettings(patch: (s: any) => any) {
  const { data } = await db!.from("store_theme_configs").select("theme_settings").eq("store_id", storeId).single();
  const next = patch(structuredClone(data!.theme_settings ?? {}));
  const { error } = await db!.from("store_theme_configs").update({ theme_settings: next }).eq("store_id", storeId);
  expect(error).toBeNull();
}

test.beforeAll(async () => {
  const { data: store } = await db!.from("stores").select("id").eq("subdomain", SUBDOMAIN).single();
  storeId = store!.id;
  const { data: cfg } = await db!.from("store_theme_configs").select("theme_code, theme_settings").eq("store_id", storeId).single();
  original = cfg as any;
  // A fresh store: this theme, nothing saved.
  await db!.from("store_theme_configs").update({ theme_code: THEME, theme_settings: { themeCode: THEME, version: 1, tokens: {}, sections: {} } }).eq("store_id", storeId);
});

test.afterAll(async () => {
  if (original) await db!.from("store_theme_configs").update(original).eq("store_id", storeId);
});

async function open(page: Page, p = "/") {
  await page.goto(STORE_URL + p, { waitUntil: "networkidle" });
  await page.waitForSelector("header");
}

async function pageFacts(page: Page) {
  return page.evaluate(() => {
    const ids = new Set([...document.querySelectorAll("[id]")].map((e) => e.id));
    const links = [...document.querySelectorAll<HTMLAnchorElement>("a")].map((a) => a.getAttribute("href") || "");
    return {
      text: document.body.innerText,
      links,
      deadAnchors: links.filter((h) => /^\/?#./.test(h)).filter((h) => !ids.has(h.replace(/^\/?#/, ""))),
      emptyHrefs: links.filter((h) => h === "" || h === "#"),
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
}

for (const width of [1440, 390]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("a fresh live store: no claims, no dead links, nothing sideways", async ({ page }) => {
      for (const p of ["/", "/collections/all"]) {
        await open(page, p);
        const f = await pageFacts(page);
        expect(f.text.match(CLAIM)?.[0] ?? null, `claim on ${p}`).toBeNull();
        expect(f.deadAnchors, `dead anchors on ${p}`).toEqual([]);
        expect(f.emptyHrefs, `empty links on ${p}`).toEqual([]);
        expect(f.sideways, `sideways scroll on ${p}`).toBe(false);
        const unique = new Set(
          f.links
            .filter((l) => l.startsWith("/") || /^https?:/.test(l))
            .map((l) => {
              const u = new URL(l, page.url());
              u.hash = "";
              return u.toString();
            })
        );
        for (const h of unique) {
          // Ask the browser: Node cannot resolve *.localhost subdomains on Windows.
          const status = await page.evaluate(
            async (url) => (await fetch(url, { redirect: "follow" })).status,
            h
          );
          expect(status, `${h} on ${p}`).toBeLessThan(400);
        }
      }
    });

    test("the bag shows no free-delivery promise until the owner turns it on", async ({ page }) => {
      await open(page, "/collections/all");
      await page.getByRole("button", { name: /bag|cart/i }).first().click();
      await page.waitForTimeout(400);
      expect(await page.locator("body").innerText()).not.toMatch(/free delivery|complimentary/i);
    });
  });
}

test("owner announcement text renders when saved and disappears when cleared", async ({ page }) => {
  await saveSettings((s) => ({ ...s, sections: { ...s.sections, announcement_bar: { enabled: true, text: "Closed for stocktake on Monday" } } }));
  await open(page);
  await expect(page.locator("body")).toContainText("Closed for stocktake on Monday");
  await saveSettings((s) => ({ ...s, sections: { ...s.sections, announcement_bar: { enabled: true, text: "" } } }));
  await open(page);
  await expect(page.locator("body")).not.toContainText("Closed for stocktake on Monday");
  await saveSettings((s) => ({ ...s, sections: {} }));
});

test("Theme & Design colours and fonts apply to the storefront", async ({ page }) => {
  await saveSettings((s) => ({ ...s, tokens: { ...s.tokens, accent: "#CC2244", background: "#EEF3FF", headingFont: "Playfair Display" } }));
  await open(page);
  const vars = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>("[data-pc-theme]")!;
    const cs = getComputedStyle(root);
    return { bg: cs.getPropertyValue("--pc-bg").trim().toLowerCase(), accent: cs.getPropertyValue("--pc-accent").trim().toLowerCase(), font: cs.getPropertyValue("--pc-font-heading") };
  });
  expect(vars.bg).toBe("#eef3ff");
  expect(vars.accent).toBe("#cc2244");
  expect(vars.font).toContain("Playfair Display");
  await saveSettings((s) => ({ ...s, tokens: {} }));
});

test("the store name in the header fits at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await open(page);
  const name = page.locator("header .pc-store-name").first();
  await expect(name).toBeVisible();
  const clipped = await name.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  expect(clipped, "header store name is cut off").toBe(false);
});

test("the featured products header stays on one line at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await open(page);
  const link = page.locator('[data-pc-section="featured_products"] a').filter({ hasText: /view|shop|collection/i }).first();
  if ((await link.count()) === 0) test.skip(true, "no featured products link");
  // A wrapped label gives the anchor more than one line box; the arrow must not drop alone.
  const lines = await link.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines, "label wraps onto two lines").toBeLessThanOrEqual(1);
});

test("this theme is what the store renders", async ({ page }) => {
  await open(page);
  await expect(page.locator(`[data-pc-theme="${THEME}"]`).first()).toBeVisible();
});
