import test from "node:test";
import assert from "node:assert/strict";
import {
  formatStallPlanName,
  renderDisputeNotice,
  renderGiftExpired,
  renderGiftExpiring,
  renderGiftGranted,
  renderPayoutReleased,
  renderReviewRequest,
  renderStallModerationNotice,
  renderStallPlanChanged,
  renderStallWelcome,
  renderWelcome,
} from "@/lib/email/render";

const EMOJI_RE = /[\p{Extended_Pictographic}]/u;

function assertCleanEmail(email: { subject: string; html: string; text: string }) {
  assert.ok(email.subject.length > 0);
  assert.ok(email.html.startsWith("<!doctype html>"));
  assert.ok(email.text.length > 0);
  assert.ok(!EMOJI_RE.test(email.subject), `emoji in subject: ${email.subject}`);
  assert.ok(!EMOJI_RE.test(email.html), `emoji in html: ${email.subject}`);
  assert.ok(!EMOJI_RE.test(email.text), `emoji in text: ${email.subject}`);
}

test("formatStallPlanName converts raw plan slugs into readable labels", () => {
  assert.equal(formatStallPlanName("stall-basic"), "Stall Basic");
  assert.equal(formatStallPlanName("stall-plus"), "Stall Plus");
  assert.equal(formatStallPlanName("stall_pro"), "Stall Pro");
  assert.equal(formatStallPlanName(null), "Stall");
});

test("Stall welcome says stall, links to /dashboard/stall, and lists all four stall steps", () => {
  const email = renderStallWelcome({
    stallName: "Replay Rack",
    firstName: "Jamie",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/stall",
    stallUrl: "https://replay-rack.pixeocommerce.com",
  });
  assertCleanEmail(email);
  assert.match(email.subject, /stall/i);
  assert.ok(!/\bstore\b/i.test(email.subject));
  assert.ok(!/\bproduct\b/i.test(email.text));
  assert.match(email.html, /\/dashboard\/stall/);
  assert.match(email.text, /Add your items/);
  assert.match(email.text, /Connect Stripe payouts/);
  assert.match(email.text, /Set your postage/);
  assert.match(email.text, /Share your stall link/);
  // Existing website welcome remains untouched.
  const site = renderWelcome({
    storeName: "Studio North",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard",
    isWebsite: true,
  });
  assert.match(site.subject, /website/i);
});

test("Review request uses shared store shell with accent, logo, and help link", () => {
  const email = renderReviewRequest({
    brand: {
      name: "Replay Rack",
      logoUrl: "https://cdn.example.com/logo.png",
      accent: "#1B3E52",
      helpEmail: "help@replayrack.example",
      storefrontUrl: "https://replay-rack.pixeocommerce.com",
    },
    orderNumber: "PC-1042",
    productName: "Cobalt Track Jacket",
    reviewUrl: "https://replay-rack.pixeocommerce.com/product/jacket#write-review",
  });
  assertCleanEmail(email);
  assert.match(email.html, /https:\/\/cdn\.example\.com\/logo\.png/);
  assert.match(email.html, /help@replayrack\.example/);
  assert.match(email.html, /Write a review/);
  assert.match(email.html, /Powered by/);
});

test("Gift granted, expiring, and expired templates use readable plan names and upgrade links", () => {
  const granted = renderGiftGranted({
    stallName: "Replay Rack",
    firstName: "Jamie",
    planCode: "stall-plus",
    endsOn: "27 December 2026",
    note: "Enjoy launching!",
    dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/stall",
  });
  assertCleanEmail(granted);
  assert.match(granted.subject, /Stall Plus/);
  assert.ok(!granted.html.includes("stall-plus"));
  assert.match(granted.html, /Enjoy launching!/);

  const expiring = renderGiftExpiring({
    stallName: "Replay Rack",
    firstName: "Jamie",
    planCode: "stall-plus",
    endDate: "27 December 2026",
    upgradeUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan",
  });
  assertCleanEmail(expiring);
  assert.match(expiring.subject, /Stall Plus/);
  assert.ok(!expiring.html.includes("stall-plus"));
  assert.match(expiring.html, /\/dashboard\/stall\/plan/);

  const expired = renderGiftExpired({
    stallName: "Replay Rack",
    firstName: "Jamie",
    previousPlanCode: "stall-pro",
    hiddenItemsCount: 3,
    upgradeUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan",
  });
  assertCleanEmail(expired);
  assert.match(expired.html, /Stall Pro/);
  assert.match(expired.html, /3 items were hidden/);
});

test("Payout, dispute, plan change, and moderation templates render cleanly with escaped text", () => {
  const payout = renderPayoutReleased({
    stallName: "Replay Rack",
    firstName: "Jamie",
    amount: 42.5,
    currency: "GBP",
    orderNumber: "PC-1042",
    arrivalEstimate: "1 to 3 working days",
    payoutsUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/payouts",
  });
  assertCleanEmail(payout);
  assert.match(payout.subject, /£42\.50/);

  for (const status of ["opened", "under_review", "won", "lost"] as const) {
    const dispute = renderDisputeNotice({
      stallName: "Replay Rack",
      firstName: "Jamie",
      status,
      orderNumber: "PC-1042",
      amount: 48.59,
      currency: "GBP",
      reason: "Item not received",
      dueBy: "28 December 2026",
      dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/orders",
    });
    assertCleanEmail(dispute);
    assert.match(dispute.html, /PC-1042/);
  }

  for (const event of ["started", "changed", "cancelled"] as const) {
    const plan = renderStallPlanChanged({
      stallName: "Replay Rack",
      firstName: "Jamie",
      event,
      newPlanCode: "stall-pro",
      previousPlanCode: "stall-plus",
      priceLabel: "£19.99 / month",
      effectiveDate: "1 January 2027",
      billingUrl: "https://dashboard.pixeocommerce.com/dashboard/stall/plan",
    });
    assertCleanEmail(plan);
    assert.match(plan.html, /\/dashboard\/stall\/plan/);
  }

  for (const kind of ["warning", "paused", "closed", "payouts_frozen"] as const) {
    const mod = renderStallModerationNotice({
      stallName: "Replay Rack",
      firstName: "Jamie",
      kind,
      reason: "<script>alert(1)</script> Check listings",
      dashboardUrl: "https://dashboard.pixeocommerce.com/dashboard/stall",
    });
    assertCleanEmail(mod);
    assert.ok(!mod.html.includes("<script>alert(1)</script>"));
    assert.match(mod.html, /\/dashboard\/stall/);
  }
});
