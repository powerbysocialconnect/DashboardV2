import test from "node:test";
import assert from "node:assert/strict";
import {
  STALL_IMAGE_SPECS,
  checkStallImageDimensions,
  computePhoneCropRect,
  resolveStallImageSpec,
} from "@/lib/stalls/imageSpecs";

test("resolves core stall upload slots with real CSS-derived numbers", () => {
  const banner = resolveStallImageSpec("bannerImage", "profile", "replay-rack");
  assert.equal(banner?.id, "banner");
  assert.equal(banner?.recommendedWidth, 1600);
  assert.equal(banner?.recommendedHeight, 520);
  assert.equal(banner?.cropDiagram?.desktopWidth, 1136);
  assert.equal(banner?.cropDiagram?.desktopHeight, 362);
  assert.equal(banner?.cropDiagram?.mobileWidth, 358);
  assert.equal(banner?.cropDiagram?.mobileHeight, 208);

  assert.equal(resolveStallImageSpec("bgPhotoUrl", "tokens")?.id, "pageBackground");
  assert.equal(resolveStallImageSpec("bgImage", "profile")?.id, "sectionBackground");
  assert.equal(resolveStallImageSpec("avatarImage", "profile")?.id, "avatar");
  assert.equal(resolveStallImageSpec("image", "pinned_item")?.id, "pinnedItem");
  assert.equal(resolveStallImageSpec("previewCover", "media_embed")?.id, "embedCover");
  assert.equal(resolveStallImageSpec("image", "catalog_items_0")?.id, "itemPhoto");
  assert.equal(resolveStallImageSpec("altImage", "catalog_items_0")?.id, "itemAltPhoto");
});

test("handles theme-specific ratios for Mochi Cat and Editorial Lookbook", () => {
  const mochiBanner = resolveStallImageSpec("bannerImage", "profile", "mochi-cat");
  assert.equal(mochiBanner?.recommendedWidth, 1000);
  assert.equal(mochiBanner?.recommendedHeight, 1000);

  const edItem = resolveStallImageSpec("image", "catalog_items_0", "editorial-lookbook");
  assert.equal(edItem?.aspectLabel, "4:5 portrait");
  assert.equal(edItem?.recommendedWidth, 1200);
  assert.equal(edItem?.recommendedHeight, 1500);
});

test("warns when an image is too small or wrong shape without using 'store'", () => {
  const banner = STALL_IMAGE_SPECS.banner;
  const warnings = checkStallImageDimensions(400, 400, banner);
  assert.deepEqual(
    warnings.map((w) => w.code),
    ["too_small", "wrong_shape"]
  );
  for (const w of warnings) {
    assert.ok(!w.message.toLowerCase().includes("store"));
    assert.ok(!w.message.toLowerCase().includes("shop"));
  }

  assert.deepEqual(checkStallImageDimensions(1600, 520, banner), []);
});

test("computes phone crop windows faithfully for left, center, and right focus", () => {
  const frame = STALL_IMAGE_SPECS.banner.cropDiagram!;
  const left = computePhoneCropRect(frame, "left");
  const center = computePhoneCropRect(frame, "center");
  const right = computePhoneCropRect(frame, "right");

  assert.equal(left.xPct, 0);
  assert.ok(center.xPct > 0);
  assert.ok(Math.abs(right.xPct + right.wPct - 100) < 0.001);
  assert.ok(Math.abs(left.wPct - center.wPct) < 0.001);
  assert.equal(left.hPct, 100);
});
