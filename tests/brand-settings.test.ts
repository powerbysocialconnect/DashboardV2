import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  planBrandUpdate,
  resolveBrowserIcon,
  cleanStoreName,
  cleanImageUrl,
  readBrowserIcon,
} from "@/lib/stores/brandSettings";
import { isLeavingLink } from "@/lib/dashboard/useUnsavedChangesWarning";

const store = {
  name: "Kai",
  logo_url: "/logo.png",
  branding: { hidePlatformBadge: true, accentColor: "#111111", faviconUrl: "/old-icon.png" },
  social_links: { instagram: "https://instagram.com/kai" },
};

test("saving brand ignores colours, sections and hero fields", () => {
  const r = planBrandUpdate(store, {
    name: "New Name",
    tokens: { primary: "#f00" },
    sections: [{ id: "x" }],
    heroImage: "/h.png",
    theme_settings: {},
  });
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.update), ["name"]);
});

test("only changed fields are written", () => {
  const r = planBrandUpdate(store, { logoUrl: "/new.png" });
  assert.ok(r.ok);
  assert.deepEqual(r.update, { logo_url: "/new.png" });
});

test("browser icon keeps other branding keys and can be removed", () => {
  const set = planBrandUpdate(store, { faviconUrl: "/icon.png" });
  assert.ok(set.ok);
  assert.deepEqual(set.update.branding, { hidePlatformBadge: true, accentColor: "#111111", faviconUrl: "/icon.png" });
  const removed = planBrandUpdate(store, { faviconUrl: "" });
  assert.ok(removed.ok);
  assert.deepEqual(removed.update.branding, { hidePlatformBadge: true, accentColor: "#111111" });
});

test("browser icon falls back to logo then null", () => {
  assert.equal(resolveBrowserIcon(store), "/old-icon.png");
  assert.equal(resolveBrowserIcon({ logo_url: "/logo.png", branding: {} }), "/logo.png");
  assert.equal(resolveBrowserIcon({ logo_url: null, branding: null }), null);
  assert.equal(resolveBrowserIcon({ logo_url: "javascript:alert(1)", branding: {} }), null);
  assert.equal(readBrowserIcon({}), "");
});

test("validation", () => {
  assert.equal(cleanStoreName("a").ok, false);
  assert.equal(cleanStoreName("x".repeat(81)).ok, false);
  const ok = cleanStoreName("  My   Shop ");
  assert.ok(ok.ok && ok.value === "My Shop");
  assert.equal(cleanImageUrl("javascript:alert(1)", "Logo").ok, false);
  assert.equal(cleanImageUrl("//evil.com/a.png", "Logo").ok, false);
  assert.equal(planBrandUpdate(store, { logoUrl: "data:text/html,x" }).ok, false);
});

test("leaving-link detection", () => {
  const here = "http://s.localhost/dashboard/settings/brand";
  assert.equal(isLeavingLink({ href: here + "#top" }, here), false);
  assert.equal(isLeavingLink({ href: "http://s.localhost/dashboard/theme" }, here), true);
  assert.equal(isLeavingLink({ href: "http://x.com/", target: "_blank" }, here), false);
});

const read = (p: string) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("each setting has one home", () => {
  const settings = read("app/dashboard/settings/page.tsx");
  assert.ok(!/logoUrl|handleLogoUpload|logo_url/.test(settings), "Store details has no logo fields");
  assert.ok(!/setName\(|name="name"/.test(settings), "Store details has no store name field");
  assert.ok(settings.includes("/dashboard/settings/brand"));
  const editor = read("components/theme-editor/ThemeEditor.tsx");
  assert.ok(!editor.includes("ImageUploadField"), "editor has no upload field");
  assert.ok(editor.includes("StoreLogoLink"));
  const themes = read("app/dashboard/theme/page.tsx");
  assert.ok(!themes.includes("MerchantBrandingCard"));
  assert.ok(themes.includes("SitePageContentCard"));
  const card = read("components/dashboard/BrandSettingsCard.tsx");
  assert.ok(!/theme_settings|\btokens\b/.test(card), "brand card has no theme fields");
});

test("brand route never touches theme configs for writes", () => {
  const route = read("app/api/dashboard/stores/[id]/brand/route.ts");
  assert.ok(!/from\("store_theme_configs"\)\s*\.(update|upsert|insert)/.test(route));
  assert.ok(!/\.(update|upsert)\([^)]*theme_settings/.test(route));
});

test("theme service no longer writes the logo", () => {
  const svc = read("lib/themes/themeConfigService.ts");
  assert.ok(!/\.update\(\{[^}]*logo_url/.test(svc.replace(/\/\/.*$/gm, "")));
});

test("plans: editor has no plan gate on colours", () => {
  const editor = read("components/theme-editor/ThemeEditor.tsx");
  assert.ok(!/themeCustomization/.test(editor));
});
