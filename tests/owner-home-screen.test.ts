import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
  afterInstallPrompt,
  OWNER_APPLE_ICON_HREF,
  OWNER_MANIFEST_HREF,
  backTarget,
  installMode,
  isOwnerAppPath,
  isOwnerHomePath,
  ownerHomeFor,
} from "../lib/dashboard/homeScreen";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const IPHONE_INSTAGRAM = `${IPHONE_SAFARI} Instagram 350.0.0.0.0`;
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const ANDROID_WEBVIEW = ANDROID_CHROME.replace("Pixel 9)", "Pixel 9; wv)");
const IPAD =
  "Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const DESKTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const base = { standalone: false, installed: false, hasPrompt: false };

test("iPhone gets the Share steps, never a prompt", () => {
  assert.equal(installMode({ ...base, userAgent: IPHONE_SAFARI }), "ios-steps");
  assert.equal(installMode({ ...base, userAgent: IPHONE_SAFARI, hasPrompt: true }), "ios-steps");
});

test("Android Chrome opens the real prompt when the browser gave one, menu steps when not", () => {
  assert.equal(installMode({ ...base, userAgent: ANDROID_CHROME, hasPrompt: true }), "prompt");
  assert.equal(installMode({ ...base, userAgent: ANDROID_CHROME }), "android-steps");
});

test("browsers inside other apps say plainly that they cannot add to the home screen", () => {
  assert.equal(installMode({ ...base, userAgent: IPHONE_INSTAGRAM }), "unsupported");
  assert.equal(installMode({ ...base, userAgent: ANDROID_WEBVIEW, hasPrompt: true }), "unsupported");
});

test("nothing shows on tablets, desktops, or once opened from the home screen", () => {
  assert.equal(installMode({ ...base, userAgent: IPAD }), "hidden");
  assert.equal(installMode({ ...base, userAgent: DESKTOP }), "hidden");
  assert.equal(installMode({ ...base, userAgent: IPHONE_SAFARI, standalone: true }), "hidden");
  assert.equal(installMode({ ...base, userAgent: ANDROID_CHROME, hasPrompt: true, installed: true }), "hidden");
});

test("only dashboard screens count as the owner app", () => {
  assert.equal(isOwnerAppPath("/dashboard"), true);
  assert.equal(isOwnerAppPath("/dashboard/stall/items"), true);
  for (const path of ["/", "/login", "/store/shop", "/theme-preview/core", "/admin", "/dashboardx", "/product/1", null, undefined]) {
    assert.equal(isOwnerAppPath(path), false, String(path));
  }
});

test("the card shows on each shell's first screen only, and back goes to the right home", () => {
  assert.equal(isOwnerHomePath("/dashboard"), true);
  assert.equal(isOwnerHomePath("/dashboard/"), true);
  assert.equal(isOwnerHomePath("/dashboard/stall"), true);
  assert.equal(isOwnerHomePath("/dashboard/orders"), false);
  assert.equal(isOwnerHomePath("/dashboard/stall/items"), false);
  assert.equal(ownerHomeFor("/dashboard/stall/items"), "/dashboard/stall");
  assert.equal(ownerHomeFor("/dashboard/products"), "/dashboard");
  assert.equal(backTarget(5, "/dashboard/products"), "history");
  assert.equal(backTarget(1, "/dashboard/products"), "/dashboard");
  assert.equal(backTarget(1, "/dashboard/stall/orders"), "/dashboard/stall");
});

function pngSize(file: string): [number, number] {
  const buf = readFileSync(file);
  assert.equal(buf.subarray(1, 4).toString(), "PNG", `${file} is a PNG`);
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test("the manifest opens the dashboard full screen with real, correctly sized icons", () => {
  const manifest = JSON.parse(readFileSync("public/owner-app.webmanifest", "utf8"));
  assert.equal(manifest.name, "PixeoCommerce");
  assert.equal(manifest.start_url, "/dashboard");
  assert.equal(manifest.display, "standalone");
  // The start page must sit inside the scope, and the scope must keep public pages (theme previews, /store) outside it.
  assert.ok(manifest.start_url.startsWith(manifest.scope));
  assert.equal(manifest.scope, "/dashboard");
  const sizes: Record<string, [number, number]> = {};
  for (const icon of manifest.icons) {
    const [w, h] = pngSize(join("public", icon.src));
    assert.equal(`${w}x${h}`, icon.sizes, icon.src);
    sizes[`${icon.sizes}:${icon.purpose}`] = [w, h];
  }
  assert.ok(sizes["192x192:any"] && sizes["512x512:any"] && sizes["512x512:maskable"]);
  assert.deepEqual(pngSize(join("public", OWNER_APPLE_ICON_HREF)), [180, 180]);
  assert.equal(OWNER_MANIFEST_HREF, "/owner-app.webmanifest");
});

function sourceFiles(dirs: string[]): string[] {
  return dirs.flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(tsx?|mts|mjs|jsx?)$/.test(file))
      .map((file) => join(dir, file).replaceAll("\\", "/"))
  );
}

test("public sites and theme previews never carry the owner manifest, icon or prompt", () => {
  // Storefronts may ship their own brand icons; what must never appear outside the dashboard is OUR manifest, icon and prompt.
  const MARKERS = [/owner-app/, /beforeinstallprompt/, /HomeScreenProvider/, /home-screen\//, /lib\/dashboard\/homeScreen/];
  // Files allowed to know about the home screen: the dashboard layout, its shells, the home screen parts, their lib and the icon script.
  const allowed = new Set([
    "app/dashboard/layout.tsx",
    "components/dashboard/dashboard-shell.tsx",
    "components/stalls/StallDashboardShell.tsx",
    "lib/dashboard/homeScreen.ts",
  ]);
  const offenders = sourceFiles(["app", "components", "lib", "themes"])
    .filter((file) => !file.startsWith("components/dashboard/home-screen/"))
    .filter((file) => !allowed.has(file))
    .filter((file) => MARKERS.some((marker) => marker.test(readFileSync(file, "utf8"))));
  assert.deepEqual(offenders, []);

  // The shared root layout and the public routes carry no manifest metadata either.
  for (const file of ["app/layout.tsx", "proxy.ts", "next.config.mjs"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /manifest/i, file);
  }
  assert.equal(sourceFiles(["app"]).some((file) => /^app\/manifest\.|^app\/.*\/manifest\./.test(file)), false, "no Next manifest route");
});

test("only the dashboard layout mounts the home screen provider, and the shells only use it inside it", () => {
  const layout = readFileSync("app/dashboard/layout.tsx", "utf8");
  assert.match(layout, /<HomeScreenProvider>/);
  const users = sourceFiles(["app", "components"]).filter((file) => /HomeScreenProvider/.test(readFileSync(file, "utf8")));
  assert.deepEqual(users.sort(), ["app/dashboard/layout.tsx", "components/dashboard/home-screen/HomeScreenControls.tsx", "components/dashboard/home-screen/HomeScreenProvider.tsx"].sort());
});

test("no service worker, and nothing is cached offline", () => {
  const files = sourceFiles(["app", "components", "lib"]);
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /serviceWorker\.register|caches\.open/, file);
  }
  assert.equal(readdirSync("public").some((file) => /^(sw|service-worker)\.js$/.test(file)), false);
});

test("saying no to Android's install prompt shows nothing, and the steps note is true either way", () => {
  assert.equal(afterInstallPrompt("dismissed"), "nothing");
  assert.equal(afterInstallPrompt("accepted"), "installed");
  const provider = readFileSync("components/dashboard/home-screen/HomeScreenProvider.tsx", "utf8");
  assert.match(provider, /afterInstallPrompt\(choice\.outcome\)/);
  // After a "no" the provider must not open the sheet; only a refused prompt() call may.
  assert.equal((provider.match(/setSheet\(\{ variant \}\)/g) ?? []).length, 2, "one for no prompt, one for a refused prompt");
  const sheet = readFileSync("components/dashboard/home-screen/HomeScreenSheet.tsx", "utf8");
  assert.doesNotMatch(sheet, /didn't offer/);
  assert.match(sheet, /You can also add it from your browser's menu\./);
});

test("scope stays /dashboard: buyer pages and previews share the dashboard's origin and must not open inside the owner app", () => {
  const manifest = JSON.parse(readFileSync("public/owner-app.webmanifest", "utf8"));
  assert.equal(manifest.scope, "/dashboard");
  assert.equal(manifest.id, "/dashboard");
  assert.equal(manifest.start_url, "/dashboard");
  // The reason: these customer-facing routes live on the same origin as the dashboard.
  for (const dir of ["app/buying", "app/stall-order", "app/stall-chat", "app/theme-preview"]) {
    assert.ok(readdirSync(dir).length > 0, dir);
  }
  // Public sites are the other origin: the platform host sends /store/<name> to <name>.<root domain>.
  assert.match(readFileSync("proxy.ts", "utf8"), /pathname\.startsWith\("\/store\/"\)[\s\S]*NextResponse\.redirect/);
});

test("standalone mode never edits the viewport meta, and no leftover safe-area padding is applied", () => {
  const provider = readFileSync("components/dashboard/home-screen/HomeScreenProvider.tsx", "utf8");
  assert.doesNotMatch(provider, /viewport/i);
  assert.match(provider, /dataset\.pcStandalone = "true"/);
  assert.match(provider, /delete root\.dataset\.pcStandalone/);
  const css = readFileSync("components/dashboard/home-screen/home-screen.css", "utf8");
  // Only the steps sheet may use a safe-area inset; page and body padding would leave a gap without edge to edge.
  assert.deepEqual(css.match(/env\(safe-area-inset-[a-z]+\)/g), ["env(safe-area-inset-bottom)"]);
  assert.doesNotMatch(css, /html\[data-pc-standalone\] body/);
});

test("sticky page headers stop under the Back bar, but not inside their own scroll areas", () => {
  const css = readFileSync("components/dashboard/home-screen/home-screen.css", "utf8");
  assert.match(css, /\.pc-hs-back\[data-variant="store"\] ~ #main-content:not\(:has\(\[data-own-back\]\)\)\s+\.sticky\.top-0:not\(:is\([^)]*\.overflow-auto[^)]*\[role="dialog"\][^)]*table\) \*\)\s*\{\s*top: calc\(var\(--pc-hs-banner, 0px\) \+ 44px\);/);
  assert.match(css, /@media \(min-width: 768px\)\s*\{\s*\.pc-hs-back\[data-variant="stall"\] ~ #main-content:not\(:has\(\[data-own-back\]\)\) \.has-savebar > \.pc-sd-savebar\s*\{\s*top: 108px;/);
  assert.match(css, /\.pc-hs-back \{[^}]*top: var\(--pc-hs-banner, 0px\);/);
});

test("pages with their own back control hide the Back bar, and only those", () => {
  const css = readFileSync("components/dashboard/home-screen/home-screen.css", "utf8");
  assert.match(css, /\*:has\(> #main-content \[data-own-back\]\) > \.pc-hs-back\s*\{\s*display: none;/);
  // Sticky offsets for the Back bar apply only where the bar shows.
  assert.match(css, /#main-content:not\(:has\(\[data-own-back\]\)\)\s+\.sticky\.top-0/);
  const marked = sourceFiles(["app", "components"]).filter((file) => /data-own-back/.test(readFileSync(file, "utf8")));
  for (const file of [
    "app/dashboard/products/new/page.tsx",
    "app/dashboard/products/[id]/page.tsx",
    "app/dashboard/products/attributes/page.tsx",
    "app/dashboard/settings/product-tabs/page.tsx",
    "app/dashboard/settings/storefront-content/page.tsx",
    "app/dashboard/projects/page.tsx",
    "app/dashboard/stall/orders/page.tsx",
    "app/dashboard/stall/messages/page.tsx",
    "components/dashboard/pages/PageEditor.tsx",
    "components/dashboard/blog/PostEditor.tsx",
    "components/bookings/OwnerBookingParts.tsx",
    "components/stalls/StallDashboardShell.tsx",
    "components/theme-editor/ThemeEditor.tsx",
  ]) {
    assert.ok(marked.includes(file), `${file} marks its own back control`);
  }
  // Screens without a back control of their own keep the Back bar, so nobody is left without a way back.
  for (const file of ["app/dashboard/orders/[id]/page.tsx", "app/dashboard/stall/items/new/page.tsx", "app/dashboard/discounts/page.tsx", "app/dashboard/page.tsx"]) {
    assert.equal(marked.includes(file), false, file);
  }
  // Public pages and previews never carry the marker.
  assert.deepEqual(marked.filter((file) => /^app\/(store|theme-preview|buying|stalls|login|register)\//.test(file)), []);
});

test("the bookings back button hides the Back bar, so there are not two", () => {
  const parts = readFileSync("components/bookings/OwnerBookingParts.tsx", "utf8");
  assert.match(parts, /className="ob-back" data-own-back/);
});

test("stall messages: the Back bar returns from 1081px, where the two panes show and its own Back to inbox is hidden", () => {
  const css = readFileSync("components/dashboard/home-screen/home-screen.css", "utf8");
  assert.match(css, /@media \(min-width: 1081px\)\s*\{\s*\*:has\(> #main-content \.pc-owner-back\.is-inbox\) > \.pc-hs-back\s*\{\s*display: flex;/);
  // The own control really is hidden on wide screens, which is why the bar must come back.
  const stall = readFileSync("components/stalls/stall-admin.css", "utf8");
  assert.match(stall, /\.pc-owner-back\.is-inbox\s*\{\s*display: none;/);
  // Same switch point in both files: one pane at a time up to 1080px, so there is always exactly one back control.
  assert.match(stall, /@media \(max-width: 1080px\)\s*\{\s*\.pc-owner-msgs\s*\{\s*display: block;/);
  assert.match(stall, /@media \(max-width: 1080px\)[\s\S]*?\.pc-owner-msgs\.is-list \.pc-owner-thread-wrap,\s*\.pc-owner-msgs\.is-thread \.pc-owner-inbox\s*\{\s*display: none;[\s\S]*?\.pc-owner-back\.is-inbox\s*\{\s*display: inline-flex;/);
});

test("stall Add item: Condition can be cleared with Choose, and a missing saved category still shows", () => {
  const form = readFileSync("components/stalls/StallAddItemForm.tsx", "utf8");
  assert.match(form, /value=\{form\.condition \|\| NO_CHOICE\}/);
  assert.match(form, /update\(\{ condition: value === NO_CHOICE \? "" : value \}\)/);
  assert.match(form, /\{ value: NO_CHOICE, label: "Choose" \}, \.\.\.stallConditionChoices\(item\?\.condition\)\.map/);
  // The placeholder value is never sent: the request body still reads form.condition.
  assert.match(form, /stallItemPayload\(form,/);
  assert.match(readFileSync("lib/stalls/itemForm.ts", "utf8"), /condition: form\.condition,/);
  assert.match(form, /savedCategoryMissing \? \[\{ value: form\.category, label: form\.category \}\]/);
  // Publishing without a condition is still refused by the server.
  const input = readFileSync("lib/stalls/itemInput.ts", "utf8");
  assert.match(input, /CONDITION_NEEDED = "Choose the condition of your item\."/);
  assert.match(input, /!digital && body\.condition === "" && savedCondition !== "" && body\.status !== "draft"\) return fail\(CONDITION_NEEDED\)/);
});
