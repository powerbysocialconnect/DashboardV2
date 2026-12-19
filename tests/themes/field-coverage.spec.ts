import { test, expect, type Page } from "@playwright/test";

/**
 * Field-coverage contract: inject marker values into every merchant-editable
 * field of Core and Glowing through the preview's `sections` override and assert
 * the storefront actually shows the result.
 *
 * If a theme declares a field it does not render, this spec fails even when the
 * static `theme:contract` gate passes — the two checks guard different mistakes.
 */

const BASE_URL = process.env.PREVIEW_BASE_URL || "http://localhost:3100";

const IMG =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiPjxyZWN0IHdpZHRoPSIxIiBoZWlnaHQ9IjEiLz48L3N2Zz4=";

function encode(sections: Record<string, unknown>): string {
  return encodeURIComponent(
    Buffer.from(JSON.stringify(sections), "utf8").toString("base64")
  );
}

async function gotoHome(page: Page, code: string, sections: Record<string, unknown>) {
  await page.goto(`${BASE_URL}/theme-preview/${code}?page=home&sections=${encode(sections)}`, {
    waitUntil: "networkidle",
  });
}

function productLinks(page: Page) {
  return page.locator('main a[href*="/product/"]');
}

test.describe("core field coverage", () => {
  test("featured_products honours heading, CTA, limit, columns, source, category and sort", async ({
    page,
  }) => {
    await gotoHome(page, "core", {
      featured_products: {
        enabled: true,
        heading: "PC-FEATURED-HEADING",
        ctaLabel: "PC-FEATURED-CTA",
        ctaLink: "/collections/pc-marker",
        limit: 2,
        columns: "2",
        sortBy: "name_asc",
        sourceType: "latest",
      },
    });

    const main = page.locator("main");
    await expect(main).toContainText("PC-FEATURED-HEADING");
    const cta = main.locator("a", { hasText: "PC-FEATURED-CTA" });
    await expect(cta).toHaveAttribute("href", "/store/fixture-shop/collections/pc-marker");
    await expect(productLinks(page)).toHaveCount(2);
    await expect(main).toContainText("Heavyweight Double-Faced Cashmere Overcoat Limited Archive Edition");
    await expect(main).toContainText("Studio Piece 01");

    const gridClass = await page
      .locator("main section div.grid")
      .first()
      .getAttribute("class");
    expect(gridClass).toContain("md:grid-cols-2");

    // Manual selection
    await gotoHome(page, "core", {
      featured_products: {
        enabled: true,
        sourceType: "manual",
        productIds: ["fixture-prod-bodysuit"],
      },
    });
    await expect(productLinks(page)).toHaveCount(1);
    await expect(page.locator("main")).toContainText("Test Bodysuit");
    await expect(page.locator("main")).not.toContainText("Studio Piece 01");

    // Category selection
    await gotoHome(page, "core", {
      featured_products: {
        enabled: true,
        sourceType: "category",
        categoryId: "cat-1",
      },
    });
    await expect(page.locator("main")).toContainText("Studio Piece 01");
    await expect(page.locator("main")).toContainText(
      "Heavyweight Double-Faced Cashmere Overcoat Limited Archive Edition"
    );
    await expect(page.locator("main")).toContainText("Studio Piece 09");
    await expect(page.locator("main")).not.toContainText("Studio Piece 02");
  });

  test("footer shows the store name, description, copyright and honours showSocialLinks", async ({
    page,
  }) => {
    await gotoHome(page, "core", {
      footer: {
        brandName: "PC-FOOTER-BRAND",
        brandDescription: "PC-FOOTER-DESC",
        copyrightText: "PC-FOOTER-COPY",
        showSocialLinks: false,
      },
    });
    const footer = page.locator("footer");
    // The store name comes from Brand and logo (one store name, all 9 themes); the
    // footer's own brandName field is owner-hidden and never shown.
    await expect(footer).not.toContainText("PC-FOOTER-BRAND");
    // Core uses the store name as the letter badge when the store has no logo.
    await expect(footer.locator("a").first()).toContainText("F");
    await expect(footer).toContainText("PC-FOOTER-DESC");
    await expect(footer).toContainText("PC-FOOTER-COPY");
    await expect(footer.locator('a[href*="instagram.com"]')).toHaveCount(0);

    await gotoHome(page, "core", {
      footer: { brandName: "PC-FOOTER-BRAND", showSocialLinks: true },
    });
    await expect(page.locator("footer").locator('a[href*="instagram.com"]')).toHaveCount(1);
  });
});

test.describe("glowing field coverage", () => {
  test("brand statement, service features and logo cloud render marker values", async ({
    page,
  }) => {
    await gotoHome(page, "glowing", {
      brand_statement: {
        enabled: true,
        heading: "PC-BRAND-HEADING",
        body: "PC-BRAND-BODY",
      },
      service_features: {
        enabled: true,
        items: [{ title: "PC-SVC-TITLE", subtitle: "PC-SVC-SUB", icon: IMG }],
      },
      logo_cloud: {
        enabled: true,
        heading: "PC-LOGO-HEADING",
        logos: [{ name: "PC-LOGO-NAME", image: IMG }],
      },
    });

    const main = page.locator("main");
    await expect(main).toContainText("PC-BRAND-HEADING");
    await expect(main).toContainText("PC-BRAND-BODY");
    await expect(main).toContainText("PC-SVC-TITLE");
    await expect(main).toContainText("PC-SVC-SUB");
    await expect(main).toContainText("PC-LOGO-HEADING");
    await expect(main.locator(`img[src="${IMG}"]`).first()).toBeVisible();
  });

  test("collection promo tiles render image, title, button label and link", async ({ page }) => {
    await gotoHome(page, "glowing", {
      collection_promo: {
        enabled: true,
        tiles: [
          {
            image: IMG,
            title: "PC-TILE-TITLE",
            buttonLabel: "PC-TILE-BTN",
            buttonLink: "/collections/pc-marker",
          },
        ],
      },
    });

    const main = page.locator("main");
    await expect(main).toContainText("PC-TILE-TITLE");
    const btn = main.locator("a", { hasText: "PC-TILE-BTN" });
    await expect(btn).toHaveAttribute("href", "/store/fixture-shop/collections/pc-marker");
    await expect(main.locator(`img[src="${IMG}"]`)).toBeVisible();
  });

  test("newsletter renders copy, button and colours", async ({ page }) => {
    await gotoHome(page, "glowing", {
      newsletter: {
        enabled: true,
        heading: "PC-NEWS-HEADING",
        subheading: "PC-NEWS-SUB",
        buttonLabel: "PC-NEWS-BTN",
        backgroundColor: "#112233",
        textColor: "#FEF08A",
      },
    });

    const section = page.locator("main section", { hasText: "PC-NEWS-HEADING" });
    await expect(section).toContainText("PC-NEWS-SUB");
    await expect(section.locator("button", { hasText: "PC-NEWS-BTN" })).toBeVisible();

    const styles = await section.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color };
    });
    expect(styles.bg).toBe("rgb(17, 34, 51)");
    expect(styles.color).toBe("rgb(254, 240, 138)");
  });

  test("social grid renders heading, handle and all six images", async ({ page }) => {
    await gotoHome(page, "glowing", {
      social_gallery: {
        enabled: true,
        heading: "PC-SOCIAL-HEADING",
        instagramHandle: "PC-SOCIAL-HANDLE",
        image1: IMG,
        image2: IMG,
        image3: IMG,
        image4: IMG,
        image5: IMG,
        image6: IMG,
      },
    });

    const main = page.locator("main");
    await expect(main).toContainText("PC-SOCIAL-HEADING");
    await expect(main).toContainText("PC-SOCIAL-HANDLE");
    await expect(main.locator(`img[src="${IMG}"]`)).toHaveCount(6);
  });

  test("footer shows the store name, description, copyright and honours showSocialLinks", async ({ page }) => {
    await gotoHome(page, "glowing", {
      footer: {
        brandName: "PC-GLOW-FOOTER",
        brandDescription: "PC-GLOW-DESC",
        copyrightText: "PC-GLOW-COPY",
        showSocialLinks: false,
      },
    });
    const footer = page.locator("footer");
    // One store name (Brand and logo) in all 9 themes; the footer's brandName field is owner-hidden.
    await expect(footer).not.toContainText("PC-GLOW-FOOTER");
    await expect(footer).toContainText("Fixture Studio");
    await expect(footer).toContainText("PC-GLOW-DESC");
    await expect(footer).toContainText("PC-GLOW-COPY");
    await expect(footer.locator('a[href*="instagram.com"]')).toHaveCount(0);

    await gotoHome(page, "glowing", {
      footer: { brandName: "PC-GLOW-FOOTER", showSocialLinks: true },
    });
    await expect(page.locator("footer").locator('a[href*="instagram.com"]')).toHaveCount(1);
  });
});
