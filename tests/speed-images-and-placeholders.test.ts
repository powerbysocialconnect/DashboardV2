import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  STALL_PHOTO_CACHE_CONTROL,
  hasStallPhotoVariants,
  makeStallUploadFileName,
  stallPhotoSrcSet,
  stallPhotoVariantUrl,
} from "../lib/stalls/photoVariants";

test("photoVariants builds zero-cost responsive srcSet only for -sz uploads", () => {
  const legacy = "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/old-123.webp";
  const sized = "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/new-123-sz.webp";

  assert.equal(hasStallPhotoVariants(legacy), false);
  assert.equal(stallPhotoSrcSet(legacy), undefined);
  assert.equal(hasStallPhotoVariants(sized), true);
  assert.equal(stallPhotoVariantUrl(sized, 640), "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/new-123-sz-w640.webp");
  assert.equal(
    stallPhotoSrcSet(sized),
    "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/new-123-sz-w640.webp 640w, " +
      "https://abc.supabase.co/storage/v1/object/public/products/stores/s1/new-123-sz-w1080.webp 1080w, " +
      `${sized} 1600w`
  );
  assert.equal(makeStallUploadFileName("abc-123", "webp", true), "abc-123-sz.webp");
  assert.equal(makeStallUploadFileName("abc-123", "webp", false), "abc-123.webp");
  assert.equal(STALL_PHOTO_CACHE_CONTROL, "31536000");
});

test("every public theme preview.png has a smaller preview-thumb.webp sibling", () => {
  const root = path.resolve(process.cwd(), "public/themes");
  let checked = 0;
  for (const entry of fs.readdirSync(root)) {
    const png = path.join(root, entry, "preview.png");
    if (!fs.existsSync(png)) continue;
    const thumb = path.join(root, entry, "preview-thumb.webp");
    assert.ok(fs.existsSync(thumb), `Missing preview-thumb.webp for theme ${entry}`);
    assert.ok(fs.statSync(thumb).size < fs.statSync(png).size, `Thumbnail should be smaller than PNG for ${entry}`);
    checked++;
  }
  assert.ok(checked >= 30, `Expected 30+ themes checked, got ${checked}`);
});

test("StallLoadState uses grey skeleton placeholders and respects reduced motion", () => {
  const shell = fs.readFileSync(path.resolve(process.cwd(), "components/stalls/StallDashboardShell.tsx"), "utf8");
  const css = fs.readFileSync(path.resolve(process.cwd(), "components/stalls/stall-dashboard.css"), "utf8");
  assert.equal(shell.includes('"Loading..."'), false);
  assert.ok(shell.includes("pc-sd-skel-stack"));
  assert.ok(css.includes("prefers-reduced-motion: reduce"));
});
