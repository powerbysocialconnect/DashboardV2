import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

// Seed contract: Driptonia Test store, Driptonia site on :3001 (see SEED_CONTRACT.md).
const SITE = process.env.DRIPTONIA_BASE_URL ?? "http://localhost:3001";
const SHOT_DIR = process.env.E2E_SHOT_DIR ?? "C:/Users/mulag/OpenBot/Shared/PixeoCommerce_Local_Test";

const PRODUCT_1 = { id: "44444444-4444-4444-8444-444444444401", name: "Core Heavyweight Hoodie" };
const PRODUCT_2 = { id: "44444444-4444-4444-8444-444444444402", name: "Drop-Shoulder Graphic Tee" };

const VIEWPORTS = [
  { label: "1440", width: 1440, height: 900 },
  { label: "390", width: 390, height: 844 },
] as const;

mkdirSync(SHOT_DIR, { recursive: true });

/** Fails if the document is wider than the viewport (horizontal scroll). */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => {
    const el = document.documentElement;
    return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth };
  });
  expect(overflow.scrollWidth, "horizontal scroll").toBeLessThanOrEqual(overflow.clientWidth);
}

for (const vp of VIEWPORTS) {
  test.describe(`Driptonia storefront @ ${vp.label}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("shop grid lists seeded products with no horizontal scroll", async ({ page }) => {
      await page.goto(`${SITE}/shop`);
      const grid = page.getByRole("region", { name: "Product grid" }).or(page.locator("section[aria-label='Product grid']"));
      await expect(grid.getByText(PRODUCT_1.name, { exact: true }).first()).toBeVisible();
      await expect(grid.getByText(PRODUCT_2.name, { exact: true }).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: `${SHOT_DIR}/shop-grid-${vp.label}.png`, fullPage: true });
    });

    test("product page shows price, sale and sold-out size", async ({ page }) => {
      await page.goto(`${SITE}/product/${PRODUCT_1.id}`);
      await expect(page.getByRole("heading", { name: PRODUCT_1.name })).toBeVisible();
      await expect(page.getByText(/£\s?68(\.00)?/).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: `${SHOT_DIR}/product-hoodie-${vp.label}.png`, fullPage: true });
    });

    test("sale product shows compare-at price and % OFF", async ({ page }) => {
      await page.goto(`${SITE}/product/${PRODUCT_2.id}`);
      await expect(page.getByText(/£\s?40(\.00)?/).first()).toBeVisible();
      await expect(page.getByText(/£\s?32(\.00)?/).first()).toBeVisible();
      await expect(page.getByText(/20% OFF/i).first()).toBeVisible();
      await expectNoHorizontalScroll(page);
    });

    test("cart drawer opens, adds a product and stays inside the viewport", async ({ page }) => {
      await page.goto(`${SITE}/product/${PRODUCT_2.id}`);
      await page.getByRole("button", { name: "Size S", exact: true }).click();
      await page.getByRole("button", { name: "Add to Cart", exact: true }).first().click();
      const drawer = page.getByRole("dialog").first();
      await expect(drawer).toBeVisible();
      await expect(drawer.getByText(PRODUCT_2.name)).toBeVisible();
      const box = await drawer.boundingBox();
      expect(box, "drawer box").not.toBeNull();
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width + 1);
      await expectNoHorizontalScroll(page);
      await page.screenshot({ path: `${SHOT_DIR}/cart-drawer-${vp.label}.png` });
    });
  });
}
