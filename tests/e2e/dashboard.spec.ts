import { test, expect, Page } from "@playwright/test";
import { assertLocalStack, DASHBOARD_URL } from "./fixtures/env";
import { seed } from "./fixtures/seed";

test.beforeAll(() => assertLocalStack());

async function signIn(page: Page, email: string, password: string) {
  await page.goto(`${DASHBOARD_URL}/login`);
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.getByRole("button", { name: /sign in|log in/i }).first().click();
}

test("owner signs in and reaches the dashboard", async ({ page }) => {
  await signIn(page, seed.ownerEmail, seed.ownerPassword());
  await expect(page).toHaveURL(/\/dashboard/);
});

test("admin signs in and is offered the admin dashboard", async ({ page }) => {
  await signIn(page, seed.adminEmail, seed.adminPassword());
  // Admins get a dashboard picker instead of an automatic redirect.
  await expect(page.getByRole("button", { name: /admin/i }).first()).toBeVisible();
  await page.getByRole("button", { name: /admin/i }).first().click();
  await expect(page).toHaveURL(/\/admin/);
});

test("owner adds a product with a variant, then edits it", async ({ page }) => {
  const name = `E2E Tee ${Date.now()}`;
  await signIn(page, seed.ownerEmail, seed.ownerPassword());
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto(`${DASHBOARD_URL}/dashboard/products/new`);
  await page.getByPlaceholder("Product name").fill(name);
  await page.getByPlaceholder("Describe your product...").fill("Created by the e2e suite.");
  await page.getByPlaceholder("0.00").first().fill("20");
  // Option groups start empty; the "e.g. Size" input renders only after adding one.
  await page.getByRole("button", { name: /add option/i }).click();
  await page.getByPlaceholder("e.g. Size").fill("Size");
  const choice = page.getByPlaceholder("Type a choice and press Enter").first();
  await choice.fill("M");
  await choice.press("Enter");
  await choice.fill("L");
  await choice.press("Enter");
  // Variants are only written on save if they were generated into the form first.
  await page.getByRole("button", { name: /create all variants/i }).click();
  await page.getByRole("button", { name: /save|create|add product/i }).first().click();

  // Saving redirects to the products list.
  await expect(page).toHaveURL(/\/dashboard\/products\/?$/);
  const row = page.locator("tr", { hasText: name }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText(/2 variants/i);

  // Edit: the pencil button in the row's actions cell opens the edit page.
  await row.locator("td").last().locator("button").first().click();
  await expect(page).toHaveURL(/\/dashboard\/products\/[^/]+$/);
  const renamed = `${name} (edited)`;
  await expect(page.getByPlaceholder("Product name")).toHaveValue(name);
  await page.getByPlaceholder("Product name").fill(renamed);
  await page.getByRole("button", { name: /save/i }).first().click();
  await expect(page.locator("tr", { hasText: renamed }).first()).toBeVisible();
});

// TODO: per-product override + inherit is NOT covered yet (needs the product custom-content UI selectors).
test("owner saves Storefront Content", async ({ page }) => {
  await signIn(page, seed.ownerEmail, seed.ownerPassword());
  await expect(page).toHaveURL(/\/dashboard/);

  await page.goto(`${DASHBOARD_URL}/dashboard/settings/storefront-content`);
  const heading = page.getByText(/storefront content/i).first();
  await expect(heading).toBeVisible();
  await page.getByRole("button", { name: /save/i }).first().click();
  await expect(page.getByText(/saved|updated/i).first()).toBeVisible();
});
