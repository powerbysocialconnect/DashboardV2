import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildBuyerPagesUrl,
  getBuyerPagesOrigin,
  isPlatformControlPlaneHost,
  resolveBuyerPagesLink,
} from "../lib/stores/routing";
import {
  deriveOrderBuyerToken,
  hashBuyerAccessToken,
  verifyBuyerAccessTokenHash,
} from "../lib/stalls/moneyRules";
import {
  buildStallOrderStatusUrl,
  resolveStallDisplayName,
  sendStallNewOrderEmails,
  sendStallOrderRefundedEmail,
  sendStallOrderShippedEmail,
  type StallEmailSender,
} from "../lib/stalls/orderEmails";
import {
  greetingFirstName,
  renderDelivered,
  renderOrderConfirmation,
  renderRefunded,
  renderShipped,
  renderStallWelcome,
  safeLogoUrl,
} from "../lib/email/render";
import { absolutizeLogoUrl, resolveStallLogoUrl } from "../lib/stalls/logo";
import { sendResendEmail } from "../lib/email/resend";

type SentMail = Parameters<StallEmailSender>[0];

function makeFakeAdmin(tables: Record<string, Record<string, unknown> | null>): SupabaseClient {
  return {
    from(table: string) {
      const row = tables[table] ?? null;
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: row, error: null }),
        single: async () => ({ data: row, error: null }),
      };
      return chain;
    },
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: null }, error: null }),
      },
    },
  } as unknown as SupabaseClient;
}

test("isPlatformControlPlaneHost distinguishes platform hosts from stalls and custom domains", () => {
  const root = "pixeocommerce.com";
  assert.equal(isPlatformControlPlaneHost("dashboard.pixeocommerce.com", root), true);
  assert.equal(isPlatformControlPlaneHost("www.pixeocommerce.com", root), true);
  assert.equal(isPlatformControlPlaneHost("pixeocommerce.com", root), true);
  assert.equal(isPlatformControlPlaneHost("admin.pixeocommerce.com", root), true);
  assert.equal(isPlatformControlPlaneHost("demos.pixeocommerce.com", root), true);
  assert.equal(isPlatformControlPlaneHost("preview-123.vercel.app", root), true);
  assert.equal(isPlatformControlPlaneHost("localhost:3000", root), true);
  assert.equal(isPlatformControlPlaneHost("127.0.0.1:3000", root), true);

  // Stall subdomains and custom domains are NOT control-plane hosts.
  assert.equal(isPlatformControlPlaneHost("lafamous.pixeocommerce.com", root), false);
  assert.equal(isPlatformControlPlaneHost("popparcel.pixeocommerce.com", root), false);
  assert.equal(isPlatformControlPlaneHost("lafamous.co.uk", root), false);
  assert.equal(isPlatformControlPlaneHost("lafamous.localhost:3000", root), false);
});

test("getBuyerPagesOrigin and buildBuyerPagesUrl always point to dashboard.<root> in production", () => {
  const opts = { rootDomain: "pixeocommerce.com", appUrl: "" };
  for (const host of [
    "dashboard.pixeocommerce.com",
    "www.pixeocommerce.com",
    "pixeocommerce.com",
    "lafamous.pixeocommerce.com",
    "lafamous.co.uk",
  ]) {
    assert.equal(getBuyerPagesOrigin(host, opts), "https://dashboard.pixeocommerce.com", host);
    assert.equal(
      buildBuyerPagesUrl("/buying/orders/ord-1", host, opts),
      "https://dashboard.pixeocommerce.com/buying/orders/ord-1",
      host
    );
  }
  assert.equal(
    getBuyerPagesOrigin("preview-xyz.vercel.app", opts),
    "https://preview-xyz.vercel.app"
  );
  assert.equal(
    getBuyerPagesOrigin("lafamous.localhost:3017", { ...opts, protocol: "http:" }),
    "http://localhost:3017"
  );
  assert.equal(
    getBuyerPagesOrigin("localhost:3000", { ...opts, protocol: "http:" }),
    "http://localhost:3000"
  );
});

test("resolveBuyerPagesLink avoids stall-host 404s and stays relative on buyer origin", () => {
  const opts = { rootDomain: "pixeocommerce.com", appUrl: "" };
  // SSR / before hydration: always external absolute URL so server and initial client match.
  assert.deepEqual(resolveBuyerPagesLink("/buying", null, opts), {
    href: "https://dashboard.pixeocommerce.com/buying",
    external: true,
  });
  // Stall hosts (production, custom domain, local subdomain): external absolute URL.
  assert.deepEqual(resolveBuyerPagesLink("/buying", "lafamousboutique-test.pixeocommerce.com", opts), {
    href: "https://dashboard.pixeocommerce.com/buying",
    external: true,
  });
  assert.deepEqual(resolveBuyerPagesLink("/buying", "lafamous.co.uk", opts), {
    href: "https://dashboard.pixeocommerce.com/buying",
    external: true,
  });
  assert.deepEqual(resolveBuyerPagesLink("/buying", "lafamousboutique-test.localhost:5432", { ...opts, protocol: "http:" }), {
    href: "http://localhost:5432/buying",
    external: true,
  });
  // Buyer-pages origins: relative path so Next.js client navigation keeps working.
  assert.deepEqual(resolveBuyerPagesLink("/buying", "dashboard.pixeocommerce.com", opts), {
    href: "/buying",
    external: false,
  });
  assert.deepEqual(resolveBuyerPagesLink("/buying", "localhost:5432", { ...opts, protocol: "http:" }), {
    href: "/buying",
    external: false,
  });
  assert.deepEqual(resolveBuyerPagesLink("/buying", "preview-xyz.vercel.app", opts), {
    href: "/buying",
    external: false,
  });
});

test("deriveOrderBuyerToken is deterministic, secret-gated, and hash-verifiable", () => {
  const secret = "test-secret-with-at-least-16-chars";
  const t1 = deriveOrderBuyerToken("ord-1", secret);
  const t1Again = deriveOrderBuyerToken("ord-1", secret);
  const t2 = deriveOrderBuyerToken("ord-2", secret);
  assert.ok(t1 && t2);
  assert.equal(t1, t1Again);
  assert.notEqual(t1, t2);
  assert.equal(verifyBuyerAccessTokenHash(t1, hashBuyerAccessToken(t1)), true);
  assert.equal(verifyBuyerAccessTokenHash(t2, hashBuyerAccessToken(t1)), false);
  assert.equal(deriveOrderBuyerToken("ord-1", "short"), null);
});

test("buildStallOrderStatusUrl omits paid=1 and falls back to dashboard buying page without token", () => {
  const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const prevRootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN;
  delete process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_ROOT_DOMAIN = "pixeocommerce.com";
  try {
    const url = buildStallOrderStatusUrl({
      stallOrigin: "https://lafamous.pixeocommerce.com",
      orderId: "ord-123",
      buyerToken: "tok_abc",
      rootDomain: "pixeocommerce.com",
    });
    assert.equal(url, "https://lafamous.pixeocommerce.com/stall-order/ord-123?token=tok_abc");
    assert.equal(url.includes("paid=1"), false);

    const fallback = buildStallOrderStatusUrl({
      stallOrigin: "https://lafamous.pixeocommerce.com",
      orderId: "ord-123",
      buyerToken: null,
      rootDomain: "pixeocommerce.com",
    });
    assert.equal(fallback, "https://dashboard.pixeocommerce.com/buying/orders/ord-123");
  } finally {
    if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    if (prevRootDomain === undefined) delete process.env.NEXT_PUBLIC_ROOT_DOMAIN;
    else process.env.NEXT_PUBLIC_ROOT_DOMAIN = prevRootDomain;
  }
});

const samplePaidOrder = {
  id: "11111111-2222-3333-4444-555555555555",
  store_id: "store-1",
  created_at: "2026-12-21T12:00:00.000Z",
  fulfilled_at: "2026-12-21T15:00:00.000Z",
  status: "paid",
  payment_status: "paid",
  payout_status: "held",
  currency: "GBP",
  subtotal: 58.5,
  discount_amount: 6.5,
  discount_minor: 650,
  shipping_cost: 4.49,
  buyer_protection_fee_minor: 343,
  tax_minor: 0,
  total: 66.42,
  refunded_amount: 66.42,
  shipping_carrier: "Royal Mail",
  shipping_service_name: "Royal Mail Tracked 48",
  tracking_number: "RM123456789GB",
  address: {
    name: "Jane Buyer",
    email: "buyer@example.com",
    line1: "1 High Street",
    city: "London",
    postal_code: "SW1A 1AA",
    country: "GB",
  },
  products: [
    {
      product_id: "p1",
      name: "Vera Blazer Dress",
      variant_label: "Black / M",
      quantity: 1,
      price: 65,
      digital: true,
    },
  ],
};

const sampleStore = {
  id: "store-1",
  name: "La Famous Boutique",
  subdomain: "lafamous",
  logo_url: null,
  contact_email: "seller@example.com",
  owner_id: "owner-1",
  custom_storefront_url: null,
};

test("sendStallNewOrderEmails renders stall copy, variant, discount, postage, BP fee, digital notice, and deterministic idempotency keys", async () => {
  const sent: SentMail[] = [];
  const admin = makeFakeAdmin({
    orders: samplePaidOrder,
    stores: sampleStore,
    profiles: { email: "seller@example.com" },
  });

  const deps = {
    getBuyerToken: async () => "tok_secure_123",
    getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
    sendEmail: async (mail: SentMail) => {
      sent.push(mail);
      return { ok: true as const, id: `msg-${sent.length}` };
    },
  };

  const first = await sendStallNewOrderEmails(
    admin,
    { orderId: samplePaidOrder.id, buyerEmail: "buyer@example.com", buyerName: "Jane Buyer" },
    deps
  );
  assert.equal(first.ok, true);
  assert.equal(first.buyerSent, true);
  assert.equal(first.sellerSent, true);
  assert.equal(sent.length, 2);

  const buyerMail = sent.find((m) => m.to === "buyer@example.com")!;
  const sellerMail = sent.find((m) => m.to === "seller@example.com")!;

  assert.equal(buyerMail.idempotencyKey, `stall-order-confirm/${samplePaidOrder.id}`);
  assert.equal(sellerMail.idempotencyKey, `stall-merchant-alert/${samplePaidOrder.id}`);
  assert.ok(buyerMail.text.includes("Black / M"));
  assert.ok(buyerMail.text.includes("Discount: −£6.50"));
  assert.ok(buyerMail.text.includes("Delivery: £4.49"));
  assert.ok(buyerMail.text.includes("Buyer Protection: £3.43"));
  assert.ok(buyerMail.text.includes("Total: £66.42"));
  assert.ok(buyerMail.text.includes("Digital downloads:"));
  assert.ok(buyerMail.text.includes("https://lafamous.pixeocommerce.com/stall-order/11111111-2222-3333-4444-555555555555?token=tok_secure_123"));
  assert.equal(buyerMail.text.includes("paid=1"), false);
  assert.ok(buyerMail.html.includes("Stall information"));
  assert.equal(buyerMail.html.includes("Shop information"), false);
  assert.ok(sellerMail.text.includes("/dashboard/stall/orders"));
  assert.ok(sellerMail.text.includes("stall dashboard"));

  // Retry uses the exact same idempotency keys (Resend deduplicates, never sends twice).
  await sendStallNewOrderEmails(
    admin,
    { orderId: samplePaidOrder.id, buyerEmail: "buyer@example.com", buyerName: "Jane Buyer" },
    deps
  );
  assert.equal(sent[2].idempotencyKey, buyerMail.idempotencyKey);
  assert.equal(sent[3].idempotencyKey, sellerMail.idempotencyKey);
});

test("sendStallNewOrderEmails skips auto-refunded orders and swallows mail failures", async () => {
  const sent: SentMail[] = [];
  const refundedAdmin = makeFakeAdmin({
    orders: { ...samplePaidOrder, payout_status: "refunded" },
    stores: sampleStore,
    profiles: { email: "seller@example.com" },
  });
  const skipped = await sendStallNewOrderEmails(
    refundedAdmin,
    { orderId: samplePaidOrder.id, buyerEmail: "buyer@example.com" },
    {
      sendEmail: async (m) => {
        sent.push(m);
        return { ok: true, id: "x" };
      },
    }
  );
  assert.equal(skipped.buyerSent, false);
  assert.equal(skipped.sellerSent, false);
  assert.equal(sent.length, 0);

  const paidAdmin = makeFakeAdmin({
    orders: samplePaidOrder,
    stores: sampleStore,
    profiles: { email: "seller@example.com" },
  });
  const failed = await sendStallNewOrderEmails(
    paidAdmin,
    { orderId: samplePaidOrder.id, buyerEmail: "buyer@example.com" },
    {
      getBuyerToken: async () => "tok_123",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      sendEmail: async () => ({ ok: false, error: "Resend 503" }),
    }
  );
  assert.equal(failed.ok, true);
  assert.equal(failed.buyerSent, false);
  assert.equal(failed.sellerSent, false);
});

test("sendStallOrderShippedEmail and sendStallOrderRefundedEmail render tracking and refund details", async () => {
  const sent: SentMail[] = [];
  const admin = makeFakeAdmin({
    orders: samplePaidOrder,
    stores: sampleStore,
    profiles: { email: "seller@example.com" },
  });
  const deps = {
    getBuyerToken: async () => "tok_secure_123",
    getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
    sendEmail: async (mail: SentMail) => {
      sent.push(mail);
      return { ok: true as const, id: `msg-${sent.length}` };
    },
  };

  assert.equal(await sendStallOrderShippedEmail(admin, samplePaidOrder.id, deps), true);
  assert.equal(
    await sendStallOrderRefundedEmail(admin, { orderId: samplePaidOrder.id, refundAmount: 66.42, refundId: "re_1" }, deps),
    true
  );

  const shipped = sent[0];
  const refunded = sent[1];
  assert.ok(shipped.text.includes("RM123456789GB"));
  assert.ok(shipped.text.includes("Royal Mail"));
  assert.ok(shipped.idempotencyKey.startsWith(`stall-order-shipped/${samplePaidOrder.id}/`));
  assert.ok(refunded.text.includes("£66.42"));
  assert.equal(refunded.idempotencyKey, `stall-order-refunded/${samplePaidOrder.id}/full`);
  assert.ok(shipped.text.includes("View your order:"));
  assert.ok(shipped.html.includes("View your order"));
});

test("buyer emails never expose owner login email and never send token to custom_storefront_url", async () => {
  const sent: SentMail[] = [];
  const admin = makeFakeAdmin({
    orders: samplePaidOrder,
    stores: {
      ...sampleStore,
      contact_email: null,
      custom_storefront_url: "https://headless-outside.example",
    },
    profiles: { email: "owner-login@private.example" },
  });

  await sendStallNewOrderEmails(
    admin,
    { orderId: samplePaidOrder.id, buyerEmail: "buyer@example.com", buyerName: "Jane Buyer" },
    {
      getBuyerToken: async () => "tok_secret_xyz",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      retryDelaysMs: [0, 0],
      sendEmail: async (mail: SentMail) => {
        sent.push(mail);
        return { ok: true as const, id: `msg-${sent.length}` };
      },
    }
  );

  const buyerMail = sent.find((m) => m.to === "buyer@example.com")!;
  const sellerMail = sent.find((m) => m.to === "owner-login@private.example")!;
  assert.ok(sellerMail, "seller alert still goes to owner login email");
  assert.equal(buyerMail.html.includes("owner-login@private.example"), false);
  assert.equal(buyerMail.text.includes("owner-login@private.example"), false);
  assert.equal(buyerMail.html.includes("headless-outside.example"), false);
  assert.equal(buyerMail.text.includes("headless-outside.example"), false);
  assert.ok(buyerMail.html.includes("Help with order"));
  assert.ok(buyerMail.html.includes("https://lafamous.pixeocommerce.com/stall-order/"));
});

test("sendStallOrderShippedEmail retries transient 503 with the same idempotency key", async () => {
  const attempts: string[] = [];
  const admin = makeFakeAdmin({
    orders: samplePaidOrder,
    stores: sampleStore,
    profiles: { email: "owner@example.com" },
  });

  const ok = await sendStallOrderShippedEmail(admin, samplePaidOrder.id, {
    getBuyerToken: async () => "tok_retry",
    getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
    retryDelaysMs: [0, 0],
    sendEmail: async (mail: SentMail) => {
      attempts.push(mail.idempotencyKey);
      if (attempts.length === 1) return { ok: false, error: "Temporary outage", status: 503, retryable: true };
      return { ok: true, id: "msg-retry-ok" };
    },
  });

  assert.equal(ok, true);
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0], attempts[1]);
});

test("real sendResendEmail retries 429 without a number in message and does not retry 422", async () => {
  const origFetch = globalThis.fetch;
  const origKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "re_test_dummy_key";

  try {
    // 429 whose JSON message contains NO digits -> must retry with same Idempotency-Key.
    const keys429: string[] = [];
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      keys429.push(headers.get("Idempotency-Key") || "");
      if (keys429.length === 1) {
        return new Response(JSON.stringify({ message: "Too many requests" }), { status: 429 });
      }
      return new Response(JSON.stringify({ id: "msg-after-429" }), { status: 200 });
    }) as typeof fetch;

    const admin = makeFakeAdmin({
      orders: samplePaidOrder,
      stores: sampleStore,
      profiles: { email: "owner@example.com" },
    });
    const ok429 = await sendStallOrderShippedEmail(admin, samplePaidOrder.id, {
      getBuyerToken: async () => "tok_429",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      retryDelaysMs: [0, 0],
      sendEmail: sendResendEmail,
    });
    assert.equal(ok429, true);
    assert.equal(keys429.length, 2);
    assert.equal(keys429[0], keys429[1]);

    // 422 validation error -> must NOT retry.
    let calls422 = 0;
    globalThis.fetch = (async () => {
      calls422 += 1;
      return new Response(JSON.stringify({ message: "Invalid recipient address" }), { status: 422 });
    }) as typeof fetch;

    const ok422 = await sendStallOrderShippedEmail(admin, samplePaidOrder.id, {
      getBuyerToken: async () => "tok_422",
      getStallOrigin: async () => "https://lafamous.pixeocommerce.com",
      retryDelaysMs: [0, 0],
      sendEmail: sendResendEmail,
    });
    assert.equal(ok422, false);
    assert.equal(calls422, 1);
  } finally {
    globalThis.fetch = origFetch;
    if (origKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = origKey;
  }
});

test("greetingFirstName skips honorific titles and title-cases the first name", () => {
  assert.equal(greetingFirstName("MR SAMUSI B SANNI"), "Samusi");
  assert.equal(greetingFirstName("Mrs. jane-marie smith"), "Jane-Marie");
  assert.equal(greetingFirstName("MS ALICE"), "Alice");
  assert.equal(greetingFirstName("miss clara"), "Clara");
  assert.equal(greetingFirstName("dr. bob jones"), "Bob");
  assert.equal(greetingFirstName("Mx Taylor"), "Taylor");
  assert.equal(greetingFirstName("Mr."), null);
  assert.equal(greetingFirstName("Dr"), null);
  assert.equal(greetingFirstName(""), null);
  assert.equal(greetingFirstName(null), null);
});

test("resolveStallDisplayName prefers theme display name over slug-like stores.name", () => {
  const themeSettings = {
    sections: {
      header: { stallName: "La Famous Boutique" },
      profile: { stallName: "Profile Name" },
    },
  };
  assert.equal(resolveStallDisplayName("Lafamousboutique", "lafamousboutique", themeSettings), "La Famous Boutique");
  assert.equal(
    resolveStallDisplayName("Lafamousboutique", "lafamousboutique", { sections: { profile: { stallName: "La Famous" } } }),
    "La Famous"
  );
  assert.equal(resolveStallDisplayName("Custom Display Name", "lafamousboutique", themeSettings), "Custom Display Name");
  assert.equal(resolveStallDisplayName("Lafamousboutique", "lafamousboutique", null), "Lafamousboutique");
  assert.equal(resolveStallDisplayName("", "lafamousboutique", null), "lafamousboutique");
});

test("email shell removes top accent arch, separates hero from canvas, and protects address lines", () => {
  const brand = {
    name: "La Famous Boutique",
    accent: "#DC2626",
    isStall: true,
    storefrontUrl: "https://lafamousboutique.com",
  };
  const confirmed = renderOrderConfirmation({
    brand,
    orderNumber: "#AB12CD34",
    orderedAt: "2026-12-22T09:00:00Z",
    customerName: "MR SAMUSI B SANNI",
    currency: "GBP",
    items: [{ name: "500GB SSD", quantity: 1, lineTotal: 0.3 }],
    total: 0.3,
    shippingAddress: ["MR SAMUSI B SANNI", "12 St Mary's Rd", "London, SW1A 1AA", "United Kingdom"],
    statusUrl: "https://lafamousboutique.com/stall-order/ord-1?token=tok",
  });
  const refunded = renderRefunded({
    brand,
    orderNumber: "#AB12CD34",
    currency: "GBP",
    refundAmount: 0.3,
    isFullRefund: true,
    statusUrl: "https://lafamousboutique.com/stall-order/ord-1?token=tok",
  });
  const shipped = renderShipped({
    brand,
    orderNumber: "#AB12CD34",
    orderedAt: "2026-12-22T09:00:00Z",
    shippedAt: "2026-12-22T12:00:00Z",
    currency: "GBP",
    items: [{ name: "500GB SSD", quantity: 1, lineTotal: 0.3 }],
    shippingAddress: ["MR SAMUSI B SANNI", "12 St Mary's Rd", "London, SW1A 1AA", "United Kingdom"],
    carrier: "Royal Mail",
    trackingNumber: "RM123456789GB",
    statusUrl: "https://lafamousboutique.com/stall-order/ord-1?token=tok",
  });
  const welcome = renderStallWelcome({
    stallName: "La Famous Boutique",
    firstName: "Samusi",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/stall",
    stallUrl: "https://lafamousboutique.com",
  });

  for (const mail of [confirmed, refunded, shipped, welcome]) {
    assert.equal(/border-top\s*:\s*5px/i.test(mail.html), false, "no top accent arch border");
    assert.equal(/border-radius\s*:\s*14px 14px 0 0/i.test(mail.html), false, "radius lives on shell only");
    assert.ok(mail.html.includes("border:1px solid #E3E0DA;border-radius:14px;"));
    assert.ok(mail.html.includes("background-color:#FFFDF9;border-bottom:1px solid #ECEAE4;"));
    assert.ok(mail.html.includes(".hero{background-color:#23262A!important;border-bottom-color:#34373C!important}"));
    assert.ok(mail.html.includes("u + #body a{color:inherit!important;text-decoration:none!important}"));
    assert.ok(mail.html.includes('id="body"'));
  }

  assert.ok(confirmed.text.includes("Thanks for your order, Samusi!"));
  assert.equal(confirmed.text.includes("MR!"), false);
  assert.ok(confirmed.html.includes('class="addr-line"'));
  assert.ok(confirmed.html.includes("12 St Mary&#39;s Rd"));
  assert.ok(confirmed.html.includes("SW1\u200cA 1\u200cAA"));
  assert.equal(confirmed.html.includes("&#3\u200c9;"), false);
  assert.equal(confirmed.html.includes("&#3&#8204;9;"), false);
  assert.ok(shipped.html.includes('class="addr-line"'));
});

test("resolveStallLogoUrl and safeLogoUrl share storefront precedence and handle WebP/SVG", () => {
  const sampleSvg = "/themes/la-famous-boutique/logo/lafamous-editorial-serif-light.svg";
  const customPng = "https://abc.supabase.co/storage/v1/object/public/stores/logo.png";
  const customWebp = "https://abc.supabase.co/storage/v1/object/public/stores/logo.webp";

  // Custom theme profile avatar wins over stores.logo_url.
  assert.equal(
    resolveStallLogoUrl({ profileAvatar: customWebp, sampleAvatar: sampleSvg, storeLogoUrl: customPng, isSample: false }),
    customWebp
  );
  // Sample avatar is ignored on live stalls; falls back to stores.logo_url, then empty.
  assert.equal(
    resolveStallLogoUrl({ profileAvatar: sampleSvg, sampleAvatar: sampleSvg, storeLogoUrl: customPng, isSample: false }),
    customPng
  );
  assert.equal(
    resolveStallLogoUrl({ profileAvatar: sampleSvg, sampleAvatar: sampleSvg, storeLogoUrl: null, isSample: false }),
    ""
  );
  // Sample preview keeps sample avatar.
  assert.equal(
    resolveStallLogoUrl({ profileAvatar: sampleSvg, sampleAvatar: sampleSvg, storeLogoUrl: null, isSample: true }),
    sampleSvg
  );
  // Relative non-SVG paths absolutize against stall origin.
  assert.equal(
    absolutizeLogoUrl("/img/logo.png", "https://lafamousboutique.com"),
    "https://lafamousboutique.com/img/logo.png"
  );
  // safeLogoUrl: PNG passes, WebP on Supabase uses render endpoint without format param, SVG stays out.
  assert.equal(safeLogoUrl(customPng), customPng);
  assert.equal(
    safeLogoUrl(customWebp),
    "https://abc.supabase.co/storage/v1/render/image/public/stores/logo.webp?width=160&height=160&resize=contain"
  );
  assert.equal(safeLogoUrl(`https://lafamousboutique.com${sampleSvg}`), null);
  assert.equal(safeLogoUrl("https://other.example/logo.webp"), null);

  // All 4 buyer emails render a round 56px logo above the stall name text when a valid logo is present.
  const brandWithLogo = {
    name: "La Famous Boutique",
    logoUrl: customPng,
    accent: "#DC2626",
    isStall: true,
    storefrontUrl: "https://lafamousboutique.com",
  };
  const brandNoLogo = { ...brandWithLogo, logoUrl: null };
  const msgsWithLogo = [
    renderOrderConfirmation({
      brand: brandWithLogo,
      orderNumber: "#AB12CD34",
      currency: "GBP",
      items: [{ name: "Item", quantity: 1, lineTotal: 10 }],
      total: 10,
    }),
    renderShipped({
      brand: brandWithLogo,
      orderNumber: "#AB12CD34",
      currency: "GBP",
      items: [{ name: "Item", quantity: 1, lineTotal: 10 }],
    }),
    renderDelivered({
      brand: brandWithLogo,
      orderNumber: "#AB12CD34",
      currency: "GBP",
      items: [{ name: "Item", quantity: 1, lineTotal: 10 }],
    }),
    renderRefunded({
      brand: brandWithLogo,
      orderNumber: "#AB12CD34",
      currency: "GBP",
      refundAmount: 10,
      isFullRefund: true,
    }),
  ];
  for (const m of msgsWithLogo) {
    assert.ok(m.html.includes('width="56" height="56"'));
    assert.ok(m.html.includes("border-radius:50%"));
    assert.ok(m.html.includes("padding:8px"));
    assert.ok(m.html.includes("object-fit:contain"));
    assert.equal((m.html.match(new RegExp(customPng.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length, 1);
    assert.ok(m.html.includes(">La Famous Boutique</div>"));
  }
  const noLogoConfirmed = renderOrderConfirmation({
    brand: brandNoLogo,
    orderNumber: "#AB12CD34",
    currency: "GBP",
    items: [{ name: "Item", quantity: 1, lineTotal: 10 }],
    total: 10,
  });
  assert.equal(noLogoConfirmed.html.includes('width="56" height="56"'), false);
  assert.ok(noLogoConfirmed.html.includes(">La Famous Boutique</span>"));
});
