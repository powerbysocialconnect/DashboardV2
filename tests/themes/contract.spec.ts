import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.PREVIEW_BASE_URL || "http://localhost:3100";
const ALL_THEMES = [
  "core",
  "glowing",
  "motion",
  "velune",
  "morrowfen",
  "sableacre",
  "rosethimble",
  "beauty-klub",
];
const THEMES = ALL_THEMES.filter((code) =>
  fs.existsSync(path.join(process.cwd(), "themes", code))
);
const THEMES_WITH_HERO = new Set([
  "glowing",
  "motion",
  "velune",
  "morrowfen",
  "sableacre",
  "rosethimble",
]);
// Themes whose product page renders options as a <select> (no per-option buttons)
const THEMES_WITH_SELECT_OPTIONS = new Set(["morrowfen", "sableacre"]);
// Themes whose primary button is drawn in the text colour token (accent is decorative).
const THEMES_BUTTON_USES_TEXT_TOKEN = new Set(["beauty-klub"]);
// Themes that render the announcement under the category menu inside the header group.
const THEMES_ANNOUNCEMENT_BELOW_NAV = new Set(["beauty-klub"]);
// Themes without a featured_products section: the home product grids to toggle/edit instead.
const PRODUCT_GRID_SECTIONS: Record<string, { ids: string[]; headingKey: string }> = {
  "beauty-klub": { ids: ["shelf_new", "shelf_serums", "shelf_hair", "shelf_body"], headingKey: "title" },
};
const gridSections = (code: string) =>
  PRODUCT_GRID_SECTIONS[code] ?? { ids: ["featured_products"], headingKey: "heading" };

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 380, height: 800 },
];

for (const code of THEMES) {
  test.describe(`theme:${code} contract`, () => {
    for (const vp of VIEWPORTS) {
      test(`[${code}] no horizontal overflow and console-clean at ${vp.name}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (err) => errors.push(err.message));
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(msg.text());
        });

        await page.setViewportSize({ width: vp.width, height: vp.height });

        for (const p of ["home", "product", "cart", "collection"]) {
          await page.goto(`${BASE_URL}/theme-preview/${code}?page=${p}`, {
            waitUntil: "networkidle",
          });
          await expect(page.locator(`[data-pc-theme="${code}"]`)).toBeVisible();

          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth > window.innerWidth
          );
          expect(overflow, `Horizontal overflow on ${code} ${p} (${vp.name})`).toBe(false);
        }

        if (vp.name === "desktop") {
          await page.goto(`${BASE_URL}/theme-preview/${code}?page=home`, {
            waitUntil: "networkidle",
          });
          await page.setViewportSize({ width: 1600, height: 1000 });
          // Test artifact only. The picker images are made by `npm run theme:previews`.
          await page.screenshot({
            path: path.join(process.cwd(), "test-results", "previews", `${code}.png`),
          });
        }

        expect(errors, `Console errors on ${code}: ${errors.join("; ")}`).toEqual([]);
      });
    }

    test(`[${code}] all internal links start with /store/fixture-shop`, async ({ page }) => {
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home`, {
        waitUntil: "networkidle",
      });
      const badLinks = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href^="/"]'));
        return links
          .map((a) => a.getAttribute("href") || "")
          .filter((href) => !href.startsWith("/store/fixture-shop"));
      });
      expect(badLinks).toEqual([]);
    });

    test(`[${code}] currency formatting respects GBP and EUR without USD/$`, async ({ page }) => {
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home&currency=GBP`, {
        waitUntil: "networkidle",
      });
      const gbpText = await page.locator("body").innerText();
      expect(gbpText).not.toContain("$");
      expect(gbpText).not.toContain("USD");
      expect(gbpText).toContain("£");

      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home&currency=EUR`, {
        waitUntil: "networkidle",
      });
      const eurText = await page.locator("body").innerText();
      expect(eurText).toContain("€");
    });

    test(`[${code}] token overrides change computed CSS variables and colors`, async ({ page }) => {
      const tokens = Buffer.from(
        JSON.stringify({
          background: "#FAF0E6",
          [THEMES_BUTTON_USES_TEXT_TOKEN.has(code) ? "text" : "accent"]: "#E11D48",
        }),
        "utf8"
      ).toString("base64");

      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=product&tokens=${encodeURIComponent(tokens)}`,
        { waitUntil: "networkidle" }
      );

      const bg = await page
        .locator(`[data-pc-theme="${code}"]`)
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(bg).toBe("rgb(250, 240, 230)");

      const btnBg = await page
        .locator("button", { hasText: /add to (cart|bag)|buy it now/i })
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(btnBg).toBe("rgb(225, 29, 72)");
    });

    test(`[${code}] toggling featured_products off removes it`, async ({ page }) => {
      const sections = Buffer.from(
        JSON.stringify(
          Object.fromEntries(gridSections(code).ids.map((id) => [id, { enabled: false }]))
        ),
        "utf8"
      ).toString("base64");

      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&sections=${encodeURIComponent(sections)}`,
        { waitUntil: "networkidle" }
      );
      await expect(page.locator('a[href*="/product/"]')).toHaveCount(0);
    });

    test(`[${code}] empty states (0 products, 0 categories, no logo) render without crash`, async ({
      page,
    }) => {
      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&products=0&categories=0&logo=0`,
        { waitUntil: "networkidle" }
      );
      await expect(page.locator(`[data-pc-theme="${code}"]`)).toBeVisible();
      await expect(page.locator("header")).toContainText("Fixture Studio");
    });

    test(`[${code}] product -> add to cart opens drawer with item`, async ({ page }) => {
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=product`, {
        waitUntil: "networkidle",
      });
      await page.locator("button", { hasText: /add to (cart|bag)/i }).click();
      await expect(page.locator("aside", { hasText: /shopping cart|your bag/i })).toContainText(
        "Studio Piece 01"
      );
      const previewCheckoutBtn = page
        .locator("aside", { hasText: /shopping cart|your bag/i })
        .locator("button", { hasText: /preview only/i });
      await expect(previewCheckoutBtn).toBeVisible();
      await expect(previewCheckoutBtn).toBeDisabled();
    });

    test(`[${code}] custom page renders inside theme frame`, async ({ page }) => {
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=page`, {
        waitUntil: "networkidle",
      });
      await expect(page.locator(`[data-pc-theme="${code}"]`)).toBeVisible();
      await expect(page.locator("main")).toContainText("Our Story");
    });

    test(`[${code}] announcement bar renders above header on every page and hides when off`, async ({
      page,
    }) => {
      const onSections = Buffer.from(
        JSON.stringify({
          announcement_bar: {
            enabled: true,
            text: "Free UK delivery this weekend",
          },
        }),
        "utf8"
      ).toString("base64");

      for (const p of ["home", "product", "cart", "collection", "page"]) {
        await page.goto(
          `${BASE_URL}/theme-preview/${code}?page=${p}&sections=${encodeURIComponent(onSections)}`,
          { waitUntil: "networkidle" }
        );
        const bar = page.locator('[data-pc-announcement-bar="true"]');
        await expect(bar, `Announcement bar missing on ${code} ${p}`).toHaveCount(1);
        await expect(bar).toBeVisible();
        await expect(bar).toContainText("Free UK delivery this weekend");

        const isAboveHeader = await page.evaluate(() => {
          const b = document.querySelector('[data-pc-announcement-bar="true"]');
          const h = document.querySelector("header");
          if (!b || !h) return false;
          return b.getBoundingClientRect().top <= h.getBoundingClientRect().top;
        });
        if (!THEMES_ANNOUNCEMENT_BELOW_NAV.has(code)) {
          expect(isAboveHeader, `Announcement bar should be above header on ${code} ${p}`).toBe(
            true
          );
        }
      }

      const offSections = Buffer.from(
        JSON.stringify({ announcement_bar: { enabled: false, text: "Hidden text" } }),
        "utf8"
      ).toString("base64");
      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&sections=${encodeURIComponent(offSections)}`,
        { waitUntil: "networkidle" }
      );
      await expect(page.locator('[data-pc-announcement-bar="true"]')).toHaveCount(0);
    });

    test(`[${code}] announcement bar text, link and colours follow sections override`, async ({
      page,
    }) => {
      const customSections = Buffer.from(
        JSON.stringify({
          announcement_bar: {
            enabled: true,
            text: "Summer Drop Live",
            linkLabel: "Shop now",
            linkUrl: "/collections/all",
            backgroundColor: "#1E3A8A",
            textColor: "#FEF08A",
          },
        }),
        "utf8"
      ).toString("base64");

      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&sections=${encodeURIComponent(customSections)}`,
        { waitUntil: "networkidle" }
      );

      const bar = page.locator('[data-pc-announcement-bar="true"]');
      await expect(bar).toContainText("Summer Drop Live");
      await expect(bar).toContainText("Shop now");
      await expect(bar.locator("a")).toHaveAttribute("href", "/store/fixture-shop/collections/all");

      const styles = await bar.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, color: cs.color };
      });
      expect(styles.bg).toBe("rgb(30, 58, 138)");
      expect(styles.color).toBe("rgb(254, 240, 138)");
    });

    test(`[${code}] hero overrides change images, text and button; mobile image used at 380px`, async ({
      page,
    }) => {
      test.skip(!THEMES_WITH_HERO.has(code), `${code} does not declare a hero section`);
      const desktopImg =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1920' height='800'%3E%3Crect width='100%25' height='100%25' fill='%23111'/%3E%3C/svg%3E";
      const mobileImg =
        "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1080' height='1350'%3E%3Crect width='100%25' height='100%25' fill='%23333'/%3E%3C/svg%3E";

      const heroSections = Buffer.from(
        JSON.stringify({
          hero: {
            enabled: true,
            desktopImage: desktopImg,
            mobileImage: mobileImg,
            overlayHeading: "Autumn Archive 2026",
            ctaLabel: "Explore Drop",
            ctaLink: "/collections/autumn",
          },
        }),
        "utf8"
      ).toString("base64");

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&sections=${encodeURIComponent(heroSections)}`,
        { waitUntil: "networkidle" }
      );

      await expect(page.locator("main")).toContainText("Autumn Archive 2026");
      const cta = page.locator("main a", { hasText: "Explore Drop" });
      await expect(cta).toBeVisible();
      await expect(cta).toHaveAttribute("href", "/store/fixture-shop/collections/autumn");
      await expect(page.locator(`main img[src="${desktopImg}"]`)).toBeVisible();

      await page.setViewportSize({ width: 380, height: 800 });
      await expect(page.locator(`main img[src="${mobileImg}"]`)).toBeVisible();
      await expect(page.locator(`main img[src="${desktopImg}"]`)).toBeHidden();
    });

    test(`[${code}] logo=1 shows header img and logo=0 shows store name`, async ({ page }) => {
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home&logo=1`, {
        waitUntil: "networkidle",
      });
      await expect(page.locator("header img")).toHaveCount(1);
      await expect(page.locator("header img")).toBeVisible();

      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home&logo=0`, {
        waitUntil: "networkidle",
      });
      await expect(page.locator("header img")).toHaveCount(0);
      await expect(page.locator("header")).toContainText("Fixture Studio");
    });

    test(`[${code}] editability check: homepage images, links, currency and section overrides`, async ({
      page,
    }) => {
      const customSections = Buffer.from(
        JSON.stringify({
          [gridSections(code).ids[0]]: {
            enabled: true,
            [gridSections(code).headingKey]: "Custom Curated Grid",
          },
        }),
        "utf8"
      ).toString("base64");

      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=home&currency=EUR&sections=${encodeURIComponent(
          customSections
        )}`,
        { waitUntil: "networkidle" }
      );

      await expect(page.locator("main")).toContainText("Custom Curated Grid");
      await expect(page.locator("main")).not.toContainText("$");

      const badLinks = await page.evaluate(() => {
        const anchors = Array.from(document.querySelectorAll("a"));
        return anchors
          .map((a) => a.getAttribute("href") || "")
          .filter((href) => !href || href === "#" || href.startsWith("#"));
      });
      expect(badLinks).toEqual([]);

      const badImages = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll("img"));
        return imgs
          .map((img) => img.getAttribute("src") || "")
          .filter(
            (src) =>
              !src ||
              src.includes("unsplash.com") ||
              src.includes("pexels.com") ||
              src.includes("shutterstock.com")
          );
      });
      expect(badImages).toEqual([]);
    });

    test(`[${code}] product variants: Black (stock 5) vs Brown (stock 0) image, sold-out state, and cart`, async ({
      page,
    }) => {
      test.skip(
        THEMES_WITH_SELECT_OPTIONS.has(code),
        `${code} uses select-style options; covered by select-variant check`
      );
      // B1: Homepage card for Test Bodysuit (parent stock 0, Black variant stock 5) is NOT Sold Out
      await page.goto(`${BASE_URL}/theme-preview/${code}?page=home`, {
        waitUntil: "networkidle",
      });
      const bodysuitCard = page.locator("main a", { hasText: "Test Bodysuit" }).first();
      await expect(bodysuitCard).toBeVisible();
      await expect(bodysuitCard).not.toContainText(/sold out/i);

      // B2/B4/B5/B6/B8/B10: Variant PDP
      await page.goto(
        `${BASE_URL}/theme-preview/${code}?page=product&product=fixture-prod-bodysuit`,
        { waitUntil: "networkidle" }
      );

      await expect(page.locator("main h1")).toContainText("Test Bodysuit");
      await expect(page.locator("main")).toContainText("Only 5 left");

      const mainImg = page.locator("main img").first();
      const blackSrc = await mainImg.getAttribute("src");
      expect(blackSrc).toContain("%23111111");

      // Variant picker is either buttons or a dropdown (theme optionStyle)
      const picker = page.locator("main select");
      const usesSelect = (await picker.count()) > 0;

      // Select Brown (stock 0): still selectable, switches to brown image, shows Sold Out
      if (usesSelect) {
        await expect(picker.locator("option", { hasText: "Brown" })).toContainText(/sold out/i);
        await picker.selectOption({ label: "Brown (Sold out)" });
      } else {
        const brownBtn = page.locator("main button", { hasText: "Brown" });
        await expect(brownBtn).toContainText(/sold out/i);
        await brownBtn.click();
      }

      await expect(mainImg).toHaveAttribute("src", /%236b4226/);
      await expect(
        page.locator("main").getByRole("button", { name: /^Sold Out$/i })
      ).toBeDisabled();

      // Switch back to Black and add to cart
      if (usesSelect) {
        await picker.selectOption({ label: "Black" });
      } else {
        await page.locator("main button", { hasText: "Black" }).click();
      }
      await expect(mainImg).toHaveAttribute("src", blackSrc!);

      const addBtn = page.locator("main button", { hasText: /add to (cart|bag)/i });
      await expect(addBtn).toBeEnabled();
      await addBtn.click();

      // Cart drawer opens with variant name "Black" and variant image
      const cartDrawer = page.locator("aside", { hasText: "Test Bodysuit" });
      await expect(cartDrawer).toBeVisible();
      await expect(cartDrawer).toContainText("Black");
    });
  });
}
