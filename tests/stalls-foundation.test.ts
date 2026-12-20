import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateBuyerProtectionPence,
  calculateSingleItemTotals,
  calculateStallOrderTotals,
  formatGBP,
  poundsToPence,
  stallHeadlinePrice,
} from "@/lib/stalls/pricing";
import { isAllowedStallAssetUrl, safeCssUrl } from "@/lib/stalls/look";
import {
  getPinActionState,
  getStallPlanLimits,
  shouldShowStallItemNudge,
  validateStallItemForPlan,
} from "@/lib/stalls/plans";
import { validateStallSlug } from "@/lib/stalls/slug";
import { buildSocialProfileUrl, sanitizeSvgMarkup } from "@/lib/stalls/social";
import { encodeQr, qrMaskBit } from "@/lib/stalls/qr";
import { isThemeShownForPlan } from "@/lib/billing/plans";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";

test("Buyer Protection maths matches every founder and mockup example to the penny", () => {
  // Replay Rack single item: £48.00 + £3.99 postage -> fee £2.90, total £54.89
  const rrSingle = calculateSingleItemTotals(48, 3.99);
  assert.equal(rrSingle.buyerProtectionPence, 290);
  assert.equal(rrSingle.totalPence, 5489);
  assert.equal(formatGBP(rrSingle.totalPence), "£54.89");
  assert.equal(rrSingle.sellerReceivesPence, 5199);

  // Static FM single item: £26.00 + £3.49 postage -> fee £1.80, total £31.29
  const sfmSingle = calculateSingleItemTotals(26, 3.49);
  assert.equal(sfmSingle.buyerProtectionPence, 180);
  assert.equal(sfmSingle.totalPence, 3129);

  // Replay Rack bundle: £48 + £18 items, £3.99 postage -> fee £3.80, total £73.79
  const rrBundle = calculateStallOrderTotals([
    { pricePence: poundsToPence(48), quantity: 1, postagePence: poundsToPence(3.99) },
    { pricePence: poundsToPence(18), quantity: 1, postagePence: poundsToPence(3.99) },
  ]);
  assert.equal(rrBundle.itemSubtotalPence, 6600);
  assert.equal(rrBundle.buyerProtectionPence, 380);
  assert.equal(rrBundle.totalPence, 7379);

  // Static FM bundle: £26 + £24 items, £3.49 postage -> fee £3.00, total £56.49
  const sfmBundle = calculateStallOrderTotals([
    { pricePence: poundsToPence(26), quantity: 1, postagePence: poundsToPence(3.49) },
    { pricePence: poundsToPence(24), quantity: 1, postagePence: poundsToPence(3.49) },
  ]);
  assert.equal(sfmBundle.itemSubtotalPence, 5000);
  assert.equal(sfmBundle.buyerProtectionPence, 300);
  assert.equal(sfmBundle.totalPence, 5649);

  assert.equal(calculateBuyerProtectionPence(0), 0);

  // All-in sale "was" price always exceeds all-in "now" price (never compares £21.50 against raw £20)
  const nowHeadline = stallHeadlinePrice(20);
  const wasHeadline = stallHeadlinePrice(25);
  assert.equal(formatGBP(nowHeadline.allInPence), "£21.50");
  assert.equal(formatGBP(wasHeadline.allInPence), "£26.75");
  assert.ok(wasHeadline.allInPence > nowHeadline.allInPence);
});

test("Stall asset URL allowlist permits /themes and Supabase storage, rejects external trackers", () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const warnings: string[] = [];
  const origWarn = console.warn;
  console.warn = (...args: unknown[]) => warnings.push(args.map(String).join(" "));
  try {
    assert.equal(isAllowedStallAssetUrl("/themes/replay-rack/banner.png"), true);
    assert.equal(
      isAllowedStallAssetUrl("https://cxxejzrxeqydygwxpalz.supabase.co/storage/v1/object/public/store-assets/a.jpg"),
      true
    );
    assert.ok(
      warnings.some((w) => w.includes("NEXT_PUBLIC_SUPABASE_URL is unset")),
      "should log a server warning when falling back to *.supabase.co"
    );
    assert.equal(isAllowedStallAssetUrl("https://tracker.evil.example/pixel.gif"), false);
    assert.equal(isAllowedStallAssetUrl("http://cxxejzrxeqydygwxpalz.supabase.co/storage/v1/object/public/a.jpg"), false);
    assert.equal(isAllowedStallAssetUrl("/themes/../etc/passwd"), false);
    assert.equal(safeCssUrl("https://tracker.evil.example/pixel.gif"), "");
    assert.equal(safeCssUrl("/themes/replay-rack/banner.png"), 'url("/themes/replay-rack/banner.png")');
  } finally {
    console.warn = origWarn;
    if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
  }
});

test("Stall plan limits and server-side item validation enforce Basic / Plus / Pro rules", () => {
  assert.equal(getStallPlanLimits("stall-basic").maxItems, 10);
  assert.equal(getStallPlanLimits("stall-basic").maxPhotosPerItem, 4);
  assert.equal(getStallPlanLimits("stall-plus").maxItems, 40);
  assert.equal(getStallPlanLimits("stall-plus").maxPhotosPerItem, 8);
  assert.equal(getStallPlanLimits("stall-plus").maxPinnedItems, 3);
  assert.equal(getStallPlanLimits("stall-pro").maxItems, 75);
  assert.equal(getStallPlanLimits("stall-pro").maxPhotosPerItem, 12);
  assert.equal(getStallPlanLimits("stall-pro").maxPinnedItems, 10);

  // 80% nudge threshold
  assert.equal(shouldShowStallItemNudge(7, 10), false);
  assert.equal(shouldShowStallItemNudge(8, 10), true);
  assert.equal(shouldShowStallItemNudge(32, 40), true);

  // Basic rejections
  assert.equal(
    validateStallItemForPlan({
      planName: "stall-basic",
      isNewItem: true,
      existingItemCount: 10,
      existingPinnedCount: 0,
      photoCount: 2,
      itemType: "physical",
      hasSizeOrColourOptions: false,
      hasSalePrice: false,
      pinned: false,
    }).code,
    "ITEM_LIMIT_REACHED"
  );

  assert.equal(
    validateStallItemForPlan({
      planName: "stall-basic",
      isNewItem: true,
      existingItemCount: 2,
      existingPinnedCount: 0,
      photoCount: 5,
      itemType: "physical",
      hasSizeOrColourOptions: false,
      hasSalePrice: false,
      pinned: false,
    }).code,
    "PHOTO_LIMIT_EXCEEDED"
  );

  assert.equal(
    validateStallItemForPlan({
      planName: "stall-basic",
      isNewItem: true,
      existingItemCount: 2,
      existingPinnedCount: 0,
      photoCount: 2,
      itemType: "physical",
      hasSizeOrColourOptions: true,
      hasSalePrice: false,
      pinned: false,
    }).code,
    "OPTIONS_REQUIRE_PLUS"
  );

  assert.equal(
    validateStallItemForPlan({
      planName: "stall-basic",
      isNewItem: true,
      existingItemCount: 2,
      existingPinnedCount: 0,
      photoCount: 2,
      itemType: "physical",
      hasSizeOrColourOptions: false,
      hasSalePrice: true,
      pinned: false,
    }).code,
    "SALE_PRICE_REQUIRES_PLUS"
  );

  assert.equal(
    validateStallItemForPlan({
      planName: "stall-basic",
      isNewItem: true,
      existingItemCount: 2,
      existingPinnedCount: 0,
      photoCount: 2,
      itemType: "physical",
      hasSizeOrColourOptions: false,
      hasSalePrice: false,
      pinned: true,
    }).code,
    "PIN_REQUIRES_PLUS"
  );

  // Plus rejects digital and >3 pins
  assert.equal(
    validateStallItemForPlan({
      planName: "stall-plus",
      isNewItem: true,
      existingItemCount: 5,
      existingPinnedCount: 3,
      photoCount: 8,
      itemType: "physical",
      hasSizeOrColourOptions: true,
      hasSalePrice: true,
      pinned: true,
    }).code,
    "PIN_LIMIT_REACHED"
  );

  assert.equal(
    validateStallItemForPlan({
      planName: "stall-plus",
      isNewItem: true,
      existingItemCount: 5,
      existingPinnedCount: 1,
      photoCount: 8,
      itemType: "digital",
      hasSizeOrColourOptions: false,
      hasSalePrice: false,
      pinned: false,
    }).code,
    "DIGITAL_REQUIRES_PRO"
  );

  // Pro allows 12 photos, digital, options, sale price, and 10th pin
  assert.equal(
    validateStallItemForPlan({
      planName: "stall-pro",
      isNewItem: true,
      existingItemCount: 74,
      existingPinnedCount: 9,
      photoCount: 12,
      itemType: "digital",
      hasSizeOrColourOptions: true,
      hasSalePrice: true,
      pinned: true,
    }).ok,
    true
  );
});

test("Stall themes are strictly isolated to Stall owners", () => {
  assert.equal(isThemeShownForPlan("stall-basic", "replay-rack"), true);
  assert.equal(isThemeShownForPlan("stall-basic", "static-fm"), true);
  assert.equal(isThemeShownForPlan("stall-pro", "core"), false);
  assert.equal(isThemeShownForPlan("stall-pro", "groundwork"), false);
  assert.equal(isThemeShownForPlan("pro", "replay-rack"), false);
  assert.equal(isThemeShownForPlan("pro-site", "static-fm"), false);
  assert.equal(isThemeShownForPlan("custom", "replay-rack"), false);

  assert.equal(resolveStorePlan({ current_plan_name: "stall-basic" }).slug, "stall-basic");
  assert.equal(resolveStorePlan({ current_plan_name: "stall-plus" }).slug, "stall-plus");
  assert.equal(resolveStorePlan({ current_plan_name: "stall-pro" }).slug, "stall-pro");
});

test("Slug and social helpers validate and sanitize safely", () => {
  assert.equal(validateStallSlug("Replay Rack!").slug, "replay-rack");
  assert.equal(validateStallSlug("replayrack").valid, true);
  assert.equal(validateStallSlug("admin").valid, false);
  assert.equal(validateStallSlug("ab").valid, false);

  assert.equal(
    buildSocialProfileUrl("https://www.tiktok.com/@{handle}", "@replayrack"),
    "https://www.tiktok.com/@replayrack"
  );
  assert.equal(buildSocialProfileUrl("{handle}", "replayrack.co.uk/drops"), "https://replayrack.co.uk/drops");
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.co", "evil@site.com", "nodots"]) {
    assert.equal(buildSocialProfileUrl("{handle}", bad), null, bad);
  }
  assert.equal(
    sanitizeSvgMarkup('<svg viewBox="0 0 24 24" onclick="alert(1)"><script>x</script><circle cx="12" cy="12" r="5"/></svg>'),
    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/></svg>'
  );
  assert.equal(
    sanitizeSvgMarkup('<svg viewBox="0 0 24 24"><a href="https://x.test"><image href="//x.test/a.png"/></a><style>*{}</style><path style="x" fill="url(//x)" d="M0 0"/></svg>'),
    '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>'
  );
  assert.equal(sanitizeSvgMarkup("<img src=x onerror=alert(1)>"), "");
});

test("The stall QR code is a real, readable QR code", () => {
  for (const url of ["https://a.co", "https://replayrack.pixeocommerce.com", `https://${"a".repeat(32)}.pixeocommerce.com/product/abc`, "x".repeat(106)]) {
    const matrix = encodeQr(url);
    assert.ok(matrix, url);
    assert.equal(readQr(matrix), url);
  }
  assert.equal(encodeQr("x".repeat(107)), null);
});

/** Reads a matrix back the way a scanner does: format bits, mask, zigzag, blocks. */
function readQr(m: boolean[][]): string {
  const size = m.length;
  const version = (size - 17) / 4;
  const formatCells = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const format = formatCells.reduce((acc, [r, c]) => (acc << 1) | (m[r][c] ? 1 : 0), 0) ^ 0b101010000010010;
  assert.equal(format >> 13, 0, "error level M");
  const mask = (format >> 10) & 7;
  const reserved = (r: number, c: number) =>
    (r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9) || r === 6 || c === 6 ||
    (version > 1 && Math.abs(r - (size - 7)) <= 2 && Math.abs(c - (size - 7)) <= 2);
  const bits: number[] = [];
  let up = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const r = up ? size - 1 - i : i;
      for (const c of [right, right - 1]) if (!reserved(r, c)) bits.push(Number(m[r][c] !== qrMaskBit(mask, r, c)));
    }
    up = !up;
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  const [perBlock, blocks] = [[], [16, 1], [28, 1], [44, 1], [32, 2], [43, 2], [27, 4]][version];
  const data: number[] = [];
  for (let b = 0; b < blocks; b++) for (let i = 0; i < perBlock; i++) data.push(bytes[i * blocks + b]);
  const text = data.map((x) => x.toString(2).padStart(8, "0")).join("");
  assert.equal(text.slice(0, 4), "0100", "byte mode");
  const length = parseInt(text.slice(4, 12), 2);
  let out = "";
  for (let i = 0; i < length; i++) out += String.fromCharCode(parseInt(text.slice(12 + i * 8, 20 + i * 8), 2));
  return out;
}

test("getPinActionState handles Free locked, Plus/Pro pins-full, can_pin, and unpin", () => {
  // Pinned item can always be unpinned, even when pins are full or limit is 0.
  assert.deepEqual(getPinActionState({ pinned: true, maxPinnedItems: 3, pinnedCount: 3 }), { kind: "unpin" });
  assert.deepEqual(getPinActionState({ pinned: true, maxPinnedItems: 0, pinnedCount: 1 }), { kind: "unpin" });

  // Free (Basic) has 0 pins and gets the subtle Plus hint.
  assert.deepEqual(getPinActionState({ pinned: false, maxPinnedItems: 0, pinnedCount: 0 }), {
    kind: "locked",
    note: "Pins come with Plus.",
  });

  // Plus with room can still pin.
  assert.deepEqual(getPinActionState({ pinned: false, maxPinnedItems: 3, pinnedCount: 2 }), { kind: "can_pin" });

  // Plus full disables pinning with a clear note.
  assert.deepEqual(getPinActionState({ pinned: false, maxPinnedItems: 3, pinnedCount: 3 }), {
    kind: "full",
    note: "All 3 pins used. Unpin an item to pin this one.",
  });

  // Pro full uses the Pro limit in the note.
  assert.deepEqual(getPinActionState({ pinned: false, maxPinnedItems: 10, pinnedCount: 10 }), {
    kind: "full",
    note: "All 10 pins used. Unpin an item to pin this one.",
  });
});
