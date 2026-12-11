import fs from "node:fs";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Glowing live-store standard, on a real storefront render (not the demo): no fake
 * delivery / returns / press claims, no dead links or buttons, nothing sideways at 390,
 * owner values (saved and cleared) respected, Theme & Design colours and fonts applied.
 *
 * Runs only against a local TEST store on the TEST database. It saves a few values and puts
 * every one back. Set LIVE_STANDARD_STORE_URL (e.g. http://kai-test.localhost:5421) and
 * LIVE_STANDARD_SUBDOMAIN (e.g. kai-test) to run it.
 */

const STORE_URL = process.env.LIVE_STANDARD_STORE_URL || "";
const SUBDOMAIN = process.env.LIVE_STANDARD_SUBDOMAIN || "";
const THEME = "glowing";
const TEST_REF = "cxxejzrxeqydygwxpalz";
const LIVE_REF = "lsfyeemzwegsakcosmxa";
// The newsletter and sample social grid ("Glow with us") are fixed in the shared branch
// (fix/live-standard-shared), so they are not part of this theme's check.
const CLAIM = /free (delivery|shipping)|away from free|complimentary|easy returns|uk delivery|as seen in|fast dispatch|dedicated support|quality checked|small-batch formulas|honest ingredients/i;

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

let storeId = "";
let productId = "";
let original: { theme_code: string; theme_settings: any } | null = null;
let originalContent: any = null;
let tempProfileId: string | null = null;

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
  const { data: product } = await db!.from("products").select("id, custom_content").eq("store_id", storeId).eq("active", true).limit(1).single();
  productId = product!.id;
  originalContent = product!.custom_content ?? {};
  // The bag checks assume a store without its own shipping set-up.
  const { data: profiles } = await db!.from("shipping_profiles").select("id").eq("store_id", storeId);
  test.skip((profiles?.length ?? 0) > 0, "the test store must have no shipping profiles");
  // A fresh store: this theme, nothing saved.
  // themeCode is kept as a real save stores it; without it the store draws a bare product grid.
  await db!
    .from("store_theme_configs")
    .update({ theme_code: THEME, theme_settings: { version: 1, themeCode: THEME, tokens: {}, sections: {} } })
    .eq("store_id", storeId);
});

async function removeTempShipping() {
  if (!tempProfileId) return;
  const { data: zones } = await db!.from("shipping_zones").select("id").eq("profile_id", tempProfileId);
  const zoneIds = (zones ?? []).map((z) => z.id);
  if (zoneIds.length) await db!.from("shipping_rates").delete().in("zone_id", zoneIds);
  await db!.from("shipping_zones").delete().eq("profile_id", tempProfileId);
  await db!.from("shipping_profiles").delete().eq("id", tempProfileId);
  tempProfileId = null;
}

test.afterAll(async () => {
  if (original) await db!.from("store_theme_configs").update(original).eq("store_id", storeId);
  if (productId && originalContent) await db!.from("products").update({ custom_content: originalContent }).eq("id", productId);
  await removeTempShipping();
});

async function open(page: Page, p = "/") {
  await page.goto(STORE_URL + p, { waitUntil: "networkidle" });
  await page.waitForSelector("header");
}

async function addToBag(page: Page) {
  // The bag opens by itself after adding. A click before the page is interactive does
  // nothing, so retry until the bag shows its checkout button.
  await expect(async () => {
    await page.getByRole("button", { name: /add to bag/i }).first().click();
    await expect(page.getByText(/go to checkout/i).first()).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await page.waitForTimeout(800);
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

    test("a fresh live store: no claims, no dead links, nothing sideways", async ({ page, request }) => {
      // Every linked page is fetched; on a dev server each first visit compiles.
      test.setTimeout(180_000);
      for (const p of ["/", "/collections/all"]) {
        await open(page, p);
        const f = await pageFacts(page);
        expect(f.text.match(CLAIM)?.[0] ?? null, `claim on ${p}`).toBeNull();
        expect(f.deadAnchors, `dead anchors on ${p}`).toEqual([]);
        expect(f.emptyHrefs, `empty links on ${p}`).toEqual([]);
        expect(f.sideways, `sideways scroll on ${p}`).toBe(false);
        for (const h of new Set(f.links.filter((l) => l.startsWith("/") && !l.startsWith("/#")))) {
          // Node does not resolve *.localhost on Windows: ask 127.0.0.1 and send the store host.
          const url = new URL(h.split("#")[0], STORE_URL);
          const host = url.host;
          url.hostname = "127.0.0.1";
          const r = await request.get(url.toString(), { failOnStatusCode: false, headers: { host } });
          expect(r.status(), `${h} on ${p}`).toBeLessThan(400);
        }
      }
    });

    test("product page and bag: no sample trust row, no sample free-delivery bar", async ({ page }) => {
      await open(page, `/product/${productId}`);
      const pdp = await pageFacts(page);
      expect(pdp.text.match(CLAIM)?.[0] ?? null, "claim on the product page").toBeNull();
      await addToBag(page);
      expect(await page.locator("body").innerText()).not.toMatch(/away from free|free delivery|complimentary/i);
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

test("owner's own trust items and real free-delivery rate render; removed, they go", async ({ page }) => {
  test.setTimeout(120_000);
  // Owner controls on a live store: trust items typed on the product, and a real
  // "free over" shipping rate (Settings > Shipping). TEST rows only, removed below.
  await db!
    .from("products")
    .update({ custom_content: { ...originalContent, productPage: { trustRowEnabled: true, trustRowItems: [{ label: "Hand-poured in Leeds" }] } } })
    .eq("id", productId);
  const { data: profile, error: pErr } = await db!
    .from("shipping_profiles")
    .insert({ store_id: storeId, name: "Live standard spec", is_default: true })
    .select("id")
    .single();
  expect(pErr, pErr?.message).toBeNull();
  tempProfileId = profile!.id;
  const { data: zone, error: zErr } = await db!
    .from("shipping_zones")
    .insert({ profile_id: tempProfileId, name: "United Kingdom", countries: ["GB"], postcode_patterns: [], position: 0 })
    .select("id")
    .single();
  expect(zErr, zErr?.message).toBeNull();
  const { error: rErr } = await db!.from("shipping_rates").insert([
    { zone_id: zone!.id, name: "Standard", kind: "flat", amount: 4.95, active: true, position: 0 },
    { zone_id: zone!.id, name: "Free delivery", kind: "free_over", amount: 0, free_over_amount: 400, active: true, position: 1 },
  ]);
  expect(rErr, rErr?.message).toBeNull();

  await open(page, `/product/${productId}`);
  const body = page.locator("body");
  await expect(body).toContainText("Hand-poured in Leeds");
  await addToBag(page);
  await expect(body).toContainText(/£386\.00 away from free delivery/i);

  await db!.from("products").update({ custom_content: originalContent }).eq("id", productId);
  await removeTempShipping();
  await page.evaluate(() => localStorage.clear());
  await open(page, `/product/${productId}`);
  await expect(body).not.toContainText("Hand-poured in Leeds");
  await addToBag(page);
  await expect(body).not.toContainText(/away from free delivery/i);
});

test("an owner's footer page with no matching sample label shows in the footer and opens", async ({ page }) => {
  const slug = "live-spec-our-story";
  await db!.from("store_pages").delete().eq("store_id", storeId).eq("slug", slug);
  const { error } = await db!.from("store_pages").insert({
    store_id: storeId,
    title: "Our Story Spec",
    slug,
    is_published: true,
    show_in_header: false,
    show_in_footer: true,
    content_json: [{ id: "sec-spec", type: "text", heading: "Our Story Spec", content: "Spec page." }],
  });
  expect(error, error?.message).toBeNull();
  try {
    await open(page);
    const link = page.locator("footer").getByRole("link", { name: "Our Story Spec" });
    await expect(link).toHaveCount(1);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/${slug}$`));
    await expect(page.getByRole("heading", { name: "Our Story Spec" }).first()).toBeVisible();
  } finally {
    await db!.from("store_pages").delete().eq("store_id", storeId).eq("slug", slug);
  }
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

test("this theme is what the store renders, with its full home (hero included)", async ({ page }) => {
  await open(page);
  await expect(page.locator(`[data-pc-theme="${THEME}"]`).first()).toBeVisible();
  await expect(page.locator("body")).toContainText("Glow, gently.");
});
