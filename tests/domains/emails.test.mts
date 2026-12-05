import test from "node:test";
import assert from "node:assert/strict";
import {
  addressLines,
  buildPalette,
  contrastRatio,
  moneyRows,
  renderMerchantAlert,
  renderOrderConfirmation,
  renderShipped,
  renderWelcome,
  safeLogoUrl,
  shortOrderNumber,
  type ConfirmationInput,
} from "../../lib/email/render.ts";

const brand = {
  name: "Nyla <Clothing>",
  accent: "#9C354A",
  helpEmail: "owner@example.com",
  storefrontUrl: "https://nyla.example",
};
const order: ConfirmationInput = {
  brand,
  orderNumber: shortOrderNumber("abcdef12-0000-0000-0000-000000000000"),
  orderedAt: "2026-12-05T10:00:00Z",
  customerName: "Jamie Morgan",
  currency: "GBP",
  items: [{ name: "Tee <script>", variant: "Black / M", quantity: 1, lineTotal: 29 }],
  subtotal: 29,
  shippingCost: 4,
  discountAmount: 0,
  tax: 0,
  total: 33,
  payment: "Card",
};

test("confirmation: short number, escaping, missing rows hidden, no VAT at zero", () => {
  const email = renderOrderConfirmation(order);
  assert.match(email.subject, /^Order #ABCDEF12 confirmed/);
  assert.ok(!email.html.includes("<script>"));
  assert.ok(email.html.includes("Nyla &lt;Clothing&gt;"));
  for (const absent of ["VAT", "Shipping address", "Billing address", "Expected delivery", "View your order"]) {
    assert.ok(!email.html.includes(absent) && !email.text.includes(absent), absent);
  }
  assert.ok(email.html.includes("Visit store"));
  assert.ok(email.html.includes("Powered by"));
  assert.ok(email.text.includes("Total: £33.00"));
});

test("help link and button are hidden without an email; badge can be switched off", () => {
  const email = renderOrderConfirmation({ ...order, brand: { ...brand, helpEmail: null, showPlatformBadge: false } });
  assert.ok(!email.html.includes("Help with order"));
  assert.ok(!email.html.includes("mailto:"));
  assert.ok(!email.html.includes("Powered by"));
});

test("subtotal hidden when missing; VAT labelled included or added", () => {
  assert.deepEqual(moneyRows({ ...order, subtotal: null, shippingCost: null }), []);
  assert.equal(moneyRows({ ...order, tax: 5.5 }).at(-1)?.[0], "VAT included");
  assert.equal(moneyRows({ ...order, tax: 5, total: 38 }).at(-1)?.[0], "VAT");
});

test("logo accepts https PNG/JPG only", () => {
  assert.ok(safeLogoUrl("https://x.example/a/logo.PNG?v=1"));
  assert.ok(safeLogoUrl("https://x.example/logo.jpeg"));
  for (const bad of ["https://x.example/logo.svg", "http://x.example/logo.png", "javascript:alert(1)", "", null]) {
    assert.equal(safeLogoUrl(bad), null);
  }
});

test("palette keeps contrast for pale, dark and unusable accents", () => {
  for (const accent of ["#9C354A", "#FFE66D", "#000000", "#00FFFF", "#FFFFFF", "nonsense", null]) {
    const p = buildPalette(accent);
    assert.ok(contrastRatio(p.action, "#FFFFFF") >= 4.5, `action ${accent}`);
    assert.ok(contrastRatio(p.accent, p.tint) >= 3, `progress ${accent}`);
    assert.ok(contrastRatio(p.darkAccent, "#292C2F") >= 4.5, `dark ${accent}`);
    assert.ok(contrastRatio(p.darkAccent, "#17191B") >= 4.5, `dark button ${accent}`);
  }
});

test("merchant alert carries no address or payment details", () => {
  const email = renderMerchantAlert({
    brand,
    orderNumber: "#ABCDEF12",
    currency: "GBP",
    items: order.items,
    customerEmail: "jamie@example.com",
    total: 33,
    dashboardUrl: "https://dashboard.example/dashboard/orders",
  });
  assert.ok(!/address|Payment|ending in/i.test(email.text));
  assert.ok(email.html.includes("Open in dashboard"));
});

test("shipped: tracking link when entered, otherwise visit store and no number", () => {
  const base = { brand, orderNumber: "#ABCDEF12", currency: "GBP", items: order.items };
  const tracked = renderShipped({ ...base, trackingNumber: "AB123", trackingUrl: "https://carrier.example/AB123" });
  assert.ok(tracked.html.includes("Track your parcel") && tracked.text.includes("AB123"));
  const bare = renderShipped({ ...base, trackingUrl: "javascript:alert(1)" });
  assert.ok(!bare.html.includes("javascript:") && !bare.text.includes("Tracking number"));
  assert.ok(bare.html.includes("Visit store"));
});

test("welcome is PixeoCommerce branded; address needs a street line", () => {
  const email = renderWelcome({ storeName: "Willow", dashboardUrl: "https://dashboard.example/dashboard" });
  assert.ok(email.html.includes("https://www.pixeocommerce.com/PixeoLogo.png"));
  assert.ok(!email.html.includes("Powered by"));
  assert.ok(!/#(E9F1F9|285D97|173F6D|9DC7F5)/i.test(email.html), "no blue in the welcome email");
  for (const [fg, bg] of [["#FFFFFF", "#111111"], ["#111111", "#F7F3EE"], ["#625F5B", "#F7F3EE"], ["#17191B", "#F4B6A6"], ["#F4B6A6", "#292C2F"]]) {
    assert.ok(contrastRatio(fg, bg) >= 4.5, `${fg} on ${bg}`);
  }
  assert.equal(addressLines("J", { country: "GB", postal_code: "N1" }), null);
  assert.deepEqual(addressLines("J", { line1: "1 Road", city: "London", country: "GB" }), ["J", "1 Road", "London", "United Kingdom"]);
});

test("current logo in store footers; no subject carries a literal Subject: label", () => {
  const base = { brand, orderNumber: "#ABCDEF12", currency: "GBP", items: order.items };
  const emails = [
    renderOrderConfirmation(order),
    renderMerchantAlert({ ...base, total: 33, dashboardUrl: "https://dashboard.example" }),
    renderShipped(base),
    renderWelcome({ storeName: "Willow", dashboardUrl: "https://dashboard.example" }),
  ];
  for (const email of emails) {
    assert.ok(email.html.includes("/PixeoLogo.png"), email.subject);
    assert.ok(!email.html.includes("PixeoCommercelogo"), email.subject);
    assert.ok(!/subject\s*:/i.test(`${email.subject}
${email.text}`), email.subject);
  }
});
