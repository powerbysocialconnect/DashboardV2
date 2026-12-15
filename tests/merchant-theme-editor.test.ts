import test from "node:test";
import assert from "node:assert/strict";
import {
  buildThemeAssetStoragePath,
  detectImageMagicBytes,
  MAX_THEME_ASSET_BYTES,
  validateThemeAssetBuffer,
} from "@/lib/themes/themeAssetUpload";
import {
  extractStoredSectionOrder,
  isSectionReorderable,
  normalizeSectionOrder,
  orderThemeSections,
} from "@/lib/themes/sectionOrder";
import { validateThemeConfig } from "@/lib/themes/validateThemeConfig";
import { saveStoreThemeEditorPayload } from "@/lib/themes/themeConfigService";
import { sanitizePreviewLogoUrl } from "@/lib/themes/previewAccess";
import { getThemeByCode } from "@/lib/themes/registry";
import {
  encodeCanvasToAllowedFile,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_RAW_IMAGE_INPUT_BYTES,
  validateClientImageFile,
} from "@/components/theme-editor/imageResize";
import {
  BUTTON_STYLE_OPTIONS,
  getFontOptionsForValue,
  resolveTokenColorDisplay,
} from "@/lib/themes/tokenFieldMeta";

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

test("validateThemeAssetBuffer accepts valid PNG, JPEG, and WebP magic bytes", () => {
  assert.equal(detectImageMagicBytes(PNG_BYTES), "image/png");
  assert.equal(detectImageMagicBytes(JPEG_BYTES), "image/jpeg");
  assert.equal(detectImageMagicBytes(WEBP_BYTES), "image/webp");

  const png = validateThemeAssetBuffer({ buffer: PNG_BYTES, contentType: "image/png" });
  assert.equal(png.ok, true);
  if (png.ok) assert.equal(png.ext, "png");

  const jpg = validateThemeAssetBuffer({ buffer: JPEG_BYTES, contentType: "image/jpeg" });
  assert.equal(jpg.ok, true);
  if (jpg.ok) assert.equal(jpg.ext, "jpg");

  const webp = validateThemeAssetBuffer({ buffer: WEBP_BYTES, contentType: "image/webp" });
  assert.equal(webp.ok, true);
  if (webp.ok) assert.equal(webp.ext, "webp");
});

test("validateThemeAssetBuffer rejects SVG, non-images, spoofed MIME, and oversized files", () => {
  const svg = validateThemeAssetBuffer({
    buffer: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
    contentType: "image/svg+xml",
  });
  assert.equal(svg.ok, false);
  if (!svg.ok) assert.equal(svg.status, 400);

  const textAsPng = validateThemeAssetBuffer({
    buffer: Buffer.from("not a real png file"),
    contentType: "image/png",
  });
  assert.equal(textAsPng.ok, false);
  if (!textAsPng.ok) assert.equal(textAsPng.status, 400);

  const wrongMime = validateThemeAssetBuffer({
    buffer: PNG_BYTES,
    contentType: "image/jpeg",
  });
  assert.equal(wrongMime.ok, false);

  const oversized = validateThemeAssetBuffer({
    buffer: Buffer.concat([PNG_BYTES, Buffer.alloc(MAX_THEME_ASSET_BYTES)]),
    contentType: "image/png",
  });
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.status, 413);
});

test("buildThemeAssetStoragePath forces store-scoped random paths and strips traversal", () => {
  const p1 = buildThemeAssetStoragePath({
    storeId: "11111111-2222-4333-8444-555555555555",
    sectionId: "../../other-store",
    fieldKey: "desktopImage",
    ext: "webp",
  });
  const p2 = buildThemeAssetStoragePath({
    storeId: "11111111-2222-4333-8444-555555555555",
    sectionId: "hero",
    fieldKey: "desktopImage",
    ext: "webp",
  });

  assert.match(p1, /^stores\/11111111-2222-4333-8444-555555555555\/theme\/[a-z0-9_-]+\.webp$/);
  assert.equal(p1.includes(".."), false);
  assert.notEqual(p1, p2);
});

test("normalizeSectionOrder pins header/announcement top, footer bottom, and reorders body", () => {
  const glowing = getThemeByCode("glowing")!;
  assert.ok(glowing);
  assert.equal(isSectionReorderable({ type: "header" }), false);
  assert.equal(isSectionReorderable({ type: "announcement_bar" }), false);
  assert.equal(isSectionReorderable({ type: "footer" }), false);
  assert.equal(isSectionReorderable({ type: "hero" }), true);

  const normalized = normalizeSectionOrder(glowing, [
    "footer", // ignored from body
    "newsletter",
    "hero",
    "unknown_section",
    "newsletter", // duplicate ignored
  ]);

  assert.equal(normalized[0], "announcement_bar");
  assert.equal(normalized[1], "header");
  assert.equal(normalized[2], "newsletter");
  assert.equal(normalized[3], "hero");
  assert.equal(normalized[normalized.length - 1], "footer");

  const orderedDefs = orderThemeSections(glowing, normalized);
  assert.equal(orderedDefs.length, glowing.editableSections.length);

  const extracted = extractStoredSectionOrder(glowing, { sectionOrder: normalized }, []);
  assert.deepEqual(extracted, normalized);
});

test("validateThemeConfig rejects javascript: and protocol-relative // URLs", () => {
  const glowing = getThemeByCode("glowing")!;
  const bad = validateThemeConfig(glowing, {
    tokens: {},
    sections: {
      hero: {
        desktopImage: "//evil.example/track.png",
        ctaLink: "javascript:alert(1)",
      },
    },
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length >= 2, true);

  const good = validateThemeConfig(glowing, {
    tokens: {},
    sections: {
      hero: {
        desktopImage: "https://example.com/banner.webp",
        ctaLink: "/collections/all",
      },
    },
  });
  assert.equal(good.valid, true);
});

test("saveStoreThemeEditorPayload enforces plan theme gate for merchants and allows admin", async () => {
  const updates: Array<{ table: string; patch: Record<string, unknown> }> = [];
  const fakeAdmin: any = {
    rpc: async () => ({ data: null, error: null }),
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return {
                maybeSingle: async () => {
                  if (table === "stores") {
                    return {
                      data: {
                        id: "store-1",
                        owner_id: "user-1",
                        subdomain: "demo",
                        logo_url: null,
                        current_plan_name: "starter",
                        public_status: "live",
                      },
                      error: null,
                    };
                  }
                  if (table === "store_theme_configs") {
                    return {
                      data: {
                        id: "cfg-1",
                        theme_code: "core",
                        theme_settings: null,
                        homepage_layout: [],
                      },
                      error: null,
                    };
                  }
                  return { data: null, error: null };
                },
              };
            },
          };
        },
        update(patch: Record<string, unknown>) {
          updates.push({ table, patch });
          return { eq: async () => ({ error: null }) };
        },
        insert: async () => ({ error: null }),
      };
    },
  };

  // Merchant on starter plan trying to switch to rosethimble (tier 2) -> 403
  const blocked = await saveStoreThemeEditorPayload(fakeAdmin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: false,
    themeCode: "rosethimble",
    tokens: {},
    sections: {},
  });
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.status, 403);
    assert.equal(blocked.requiresUpgrade, true);
  }

  // Merchant on starter plan saving core with an old logoUrl in the body -> ok, logo NOT changed
  // (the logo belongs to Brand and logo)
  const allowed = await saveStoreThemeEditorPayload(fakeAdmin, {
    storeId: "store-1",
    actorUserId: "user-1",
    isAdmin: false,
    themeCode: "core",
    tokens: { background: "#FFFFFF" },
    sections: { announcement_bar: { enabled: true, text: "Spring Sale" } },
    logoUrl: "https://example.com/logo.webp",
  });
  assert.equal(allowed.ok, true);
  assert.equal(
    updates.some((u) => u.table === "stores" && "logo_url" in u.patch),
    false
  );

  // Admin can save rosethimble for the same store -> ok
  const adminAllowed = await saveStoreThemeEditorPayload(fakeAdmin, {
    storeId: "store-1",
    actorUserId: "admin-1",
    isAdmin: true,
    themeCode: "rosethimble",
    tokens: {},
    sections: {},
  });
  assert.equal(adminAllowed.ok, true);
});

test("encodeCanvasToAllowedFile handles Safari PNG fallback and oversized PNG JPEG re-encode", async () => {
  assert.equal(MAX_THEME_ASSET_BYTES, 4 * 1024 * 1024);
  assert.equal(MAX_IMAGE_UPLOAD_BYTES, 4 * 1024 * 1024);

  const original = new File([PNG_BYTES], "hero-banner.png", { type: "image/png" });

  // Safari ignores image/webp and returns image/png -> File must be .png + image/png
  const safariPng = await encodeCanvasToAllowedFile(
    async () => new Blob([PNG_BYTES], { type: "image/png" }),
    original,
    1024
  );
  assert.equal(safariPng.type, "image/png");
  assert.equal(safariPng.name, "hero-banner.png");

  // Safari PNG exceeds limit -> falls back to JPEG under limit
  const bigPng = new Blob([PNG_BYTES, new Uint8Array(2048)], { type: "image/png" });
  const smallJpeg = new Blob([JPEG_BYTES], { type: "image/jpeg" });
  const safariFallbackJpeg = await encodeCanvasToAllowedFile(
    async (mime) => (mime === "image/webp" ? bigPng : smallJpeg),
    new File([new Uint8Array(2048)], "photo.jpg", { type: "image/jpeg" }),
    1024
  );
  assert.equal(safariFallbackJpeg.type, "image/jpeg");
  assert.equal(safariFallbackJpeg.name, "photo.jpg");

  // Still over limit even after JPEG fallback -> throws instead of sending oversized file
  const hugeBlob = new Blob([JPEG_BYTES, new Uint8Array(4096)], { type: "image/jpeg" });
  await assert.rejects(
    () =>
      encodeCanvasToAllowedFile(
        async () => hugeBlob,
        new File([new Uint8Array(4096)], "huge.jpg", { type: "image/jpeg" }),
        1024
      ),
    /upload limit/i
  );
});

test("URL validators reject backslash-prefixed /\\evil.com paths", () => {
  assert.equal(sanitizePreviewLogoUrl("/\\evil.com/logo.png"), null);
  assert.equal(sanitizePreviewLogoUrl("//evil.com/logo.png"), null);
  assert.equal(sanitizePreviewLogoUrl("/uploads/logo.webp"), "/uploads/logo.webp");

  const glowing = getThemeByCode("glowing")!;
  const bad = validateThemeConfig(glowing, {
    tokens: {},
    sections: {
      hero: {
        desktopImage: "/\\evil.com/hero.png",
        ctaLink: "/\\evil.com",
      },
    },
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errors.length >= 2, true);
});

test("resolveTokenColorDisplay resolves color-mix border formulas to accurate swatch hex and auto state", () => {
  const glowingBorder = resolveTokenColorDisplay(
    "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    { background: "#F5F1EB", text: "#111111" }
  );
  assert.equal(glowingBorder.isAutoCss, true);
  assert.equal(glowingBorder.swatchHex, "#dedbd5");
  assert.equal(glowingBorder.autoLabel, "Auto (from text colour)");
  assert.equal(glowingBorder.canResetToAuto, true);

  const customHex = resolveTokenColorDisplay(
    "#b0a898",
    "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    { background: "#F5F1EB", text: "#111111" }
  );
  assert.equal(customHex.isAutoCss, false);
  assert.equal(customHex.swatchHex, "#b0a898");
  assert.equal(customHex.canResetToAuto, true);

  const plainHexDefault = resolveTokenColorDisplay("#CFC8B9", "#CFC8B9", {});
  assert.equal(plainHexDefault.isAutoCss, false);
  assert.equal(plainHexDefault.swatchHex, "#cfc8b9");
  assert.equal(plainHexDefault.canResetToAuto, false);
});

test("automatic var() colour defaults show the real theme colour, also when the saved value is empty", () => {
  const palette = { accent: "#F27BA8", text: "#111111", background: "#FFFFFF" };
  for (const value of ["var(--pc-accent)", "", undefined]) {
    const info = resolveTokenColorDisplay(value, "var(--pc-accent)", palette);
    assert.equal(info.isAutoCss, true);
    assert.equal(info.autoLabel, "Auto (accent colour)");
    assert.equal(info.swatchHex, "#f27ba8");
    assert.equal(info.canResetToAuto, true);
  }
  const textAuto = resolveTokenColorDisplay("", "var(--pc-text)", palette);
  assert.equal(textAuto.autoLabel, "Auto (text colour)");
  assert.equal(textAuto.swatchHex, "#111111");

  const custom = resolveTokenColorDisplay("#123456", "var(--pc-accent)", palette);
  assert.equal(custom.isAutoCss, false);
  assert.equal(custom.swatchHex, "#123456");
  assert.equal(custom.canResetToAuto, true);

  // An empty colour with no default shows the theme colour in use, never a black swatch.
  const plainEmpty = resolveTokenColorDisplay("", "", palette);
  assert.equal(plainEmpty.isAutoCss, true);
  assert.equal(plainEmpty.autoLabel, "Empty: theme colour is used");
  assert.notEqual(plainEmpty.swatchHex, "#000000");

  // An empty colour with a plain hex default keeps showing that default, not the theme colour.
  const hexDefault = resolveTokenColorDisplay("", "#abcdef", palette);
  assert.equal(hexDefault.swatchHex, "#abcdef");
  assert.equal(hexDefault.isAutoCss, false);
});

test("Design Token font picker and buttonStyle options stay valid and typo-safe", () => {
  assert.deepEqual(
    BUTTON_STYLE_OPTIONS.map((o) => o.value),
    ["solid", "outline", "pill"]
  );

  const opts = getFontOptionsForValue("Custom Brand Serif", "Inter");
  assert.equal(opts[0].value, "Custom Brand Serif");
  assert.equal(opts.some((o) => o.value === "Cormorant Garamond"), true);

  const glowing = getThemeByCode("glowing")!;
  const badButtonStyle = validateThemeConfig(glowing, {
    tokens: { buttonStyle: "rounded-typo" },
    sections: {},
  });
  assert.equal(badButtonStyle.valid, false);

  const goodButtonStyle = validateThemeConfig(glowing, {
    tokens: { buttonStyle: "outline" },
    sections: {},
  });
  assert.equal(goodButtonStyle.valid, true);
});

test("validateClientImageFile accepts normal phone photos up to 25 MB before resize", () => {
  assert.equal(MAX_RAW_IMAGE_INPUT_BYTES, 25 * 1024 * 1024);
  const phonePhoto = new File([new Uint8Array(7 * 1024 * 1024)], "IMG_4821.jpg", {
    type: "image/jpeg",
  });
  assert.equal(validateClientImageFile(phonePhoto), null);

  const tooHuge = new File([new Uint8Array(26 * 1024 * 1024)], "raw.png", {
    type: "image/png",
  });
  assert.match(validateClientImageFile(tooHuge) ?? "", /25 MB/i);
});

test("every theme's default settings pass the save validator (Save never fails on untouched defaults)", async () => {
  const { getAllThemes } = await import("@/lib/themes/registry");
  const { buildDefaultThemeConfig } = await import("@/lib/themes/resolveThemeConfig");
  const themes = getAllThemes();
  assert.ok(themes.length >= 8);
  for (const def of themes) {
    const defaults = buildDefaultThemeConfig(def);
    const result = validateThemeConfig(def, { tokens: defaults.tokens, sections: defaults.sections });
    assert.deepEqual(result.errors, [], `${def.code} defaults fail validation`);
    assert.equal(result.valid, true, def.code);
  }
});

test("section colour fields accept hex, empty and automatic theme colours only", () => {
  const def = getThemeByCode("beauty-klub")!;
  const check = (textColor: string) =>
    validateThemeConfig(def, { sections: { hero_wordmark: { textColor } } }).valid;
  assert.equal(check("var(--pc-accent)"), true);
  assert.equal(check("#F27BA8"), true);
  assert.equal(check(""), true);
  assert.equal(check("var(--evil)"), false);
  assert.equal(check("red; background:url(x)"), false);
  assert.equal(check("var(--pc-accent)) ; x"), false);
});
