/**
 * Scaffolds a new theme under `themes/<code>/`.
 *
 * Store theme:   npm run theme:new -- <code>
 * Website theme: npm run theme:new -- <code> --website [--name "Studio North"]
 *
 * --website copies the Portfolio website theme (pages, menu, website wording, sample data,
 * photos, button colours) and wires it into the shared lists, so the new theme passes
 * theme:contract before any change. Steps: Shared/PixeoCommerce/NEW_WEBSITE_THEME.md.
 * --out <dir> writes somewhere else (tests); --no-wire leaves the shared lists alone.
 */

import fs from "node:fs";
import path from "node:path";
import {
  WEBSITE_TEMPLATE_CODE,
  isTemplateFileCopied,
  rewriteWebsiteThemeSource,
  websiteThemeNames,
  templateFileName,
  websiteThemeReadme,
  wireLiveRules,
  wireThemeTier,
  wireThemeViews,
// Node's strip-types loader needs the explicit `.ts` extension; the bundler-style
// tsconfig rejects it, so the directive keeps `tsc --noEmit` quiet.
// @ts-ignore TS5097
} from "../lib/themes/websiteThemeKit.ts";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const VALUE_OPTIONS = new Set(["--name", "--out"]);
const rawCode = args.find((a, i) => !a.startsWith("--") && !VALUE_OPTIONS.has(args[i - 1] ?? ""));

if (!rawCode || !/^[a-z](?:[a-z0-9]|-[a-z0-9])*$/.test(rawCode)) {
  console.error("Usage: npm run theme:new -- <lowercase-code> [--website] [--name \"Shown Name\"]");
  console.error("Code must start with a-z and use only lowercase letters, digits, and single hyphens (e.g. market).");
  process.exit(1);
}

if (flag("website")) {
  createWebsiteTheme(rawCode);
  process.exit(0);
}

function copyTree(
  from: string,
  to: string,
  map: (file: string, buf: Buffer) => Buffer | string | null,
  rename: (name: string) => string = (name) => name
) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, rename(entry.name));
    if (entry.isDirectory()) copyTree(src, dest, map, rename);
    else {
      const out = map(src, fs.readFileSync(src));
      if (out !== null) fs.writeFileSync(dest, out);
    }
  }
}

function createWebsiteTheme(code: string) {
  const n = websiteThemeNames(code, option("name"));
  const out = path.resolve(option("out") ?? ROOT);
  const themeDir = path.join(out, "themes", code);
  const imageDir = path.join(out, "public", "themes", code);
  for (const dir of [themeDir, imageDir]) {
    if (fs.existsSync(dir)) {
      console.error(`Already exists: ${path.relative(out, dir)}`);
      process.exit(1);
    }
  }

  copyTree(path.join(ROOT, "themes", WEBSITE_TEMPLATE_CODE), themeDir, (file, buf) => {
    if (!isTemplateFileCopied(file)) return null;
    if (!/\.(tsx?|css|md)$/.test(file)) return buf;
    return rewriteWebsiteThemeSource(buf.toString("utf8"), n, file);
  }, (name) => templateFileName(name, n));
  fs.writeFileSync(path.join(themeDir, "README.md"), websiteThemeReadme(n), "utf8");
  copyTree(path.join(ROOT, "public", "themes", WEBSITE_TEMPLATE_CODE), imageDir, (_f, buf) => buf);

  const wired: string[] = [];
  if (!flag("no-wire")) {
    const wire = (rel: string, fn: (src: string) => string) => {
      const file = path.join(out, rel);
      const before = fs.readFileSync(file, "utf8");
      const after = fn(before);
      if (after !== before) {
        fs.writeFileSync(file, after, "utf8");
        wired.push(rel);
      }
    };
    wire("components/portfolio/themeViews.ts", (s) => wireThemeViews(s, n));
    wire("lib/themes/liveHonestWords.ts", (s) => wireLiveRules(s, n));
    wire("lib/billing/plans.ts", (s) => wireThemeTier(s, n));
  }

  console.log(`Made the "${n.name}" website theme at themes/${code}/ with photos in public/themes/${code}/.`);
  if (wired.length) console.log(`Wired into: ${wired.join(", ")}`);
  console.log("Next: npm run theme:registry && npm run theme:check");
  console.log(`Then with npm run dev running: npm run theme:layout -- --theme ${code}`);
  console.log("Steps and rules: Shared/PixeoCommerce/NEW_WEBSITE_THEME.md");
}

const code = rawCode;
const pascal = code
  .split("-")
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join("");

const targetDir = path.join(ROOT, "themes", code);
if (fs.existsSync(targetDir)) {
  console.error(`Theme folder already exists: themes/${code}/`);
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });

fs.writeFileSync(
  path.join(targetDir, "definition.ts"),
  `import type { ThemeDefinition } from "@/lib/themes/types";
import {
  createAnnouncementBarSection,
  createHeaderSection,
  createFeaturedProductsSection,
  createFooterSection,
} from "@/lib/themes/sectionBuilders";

export const theme: ThemeDefinition = {
  code: "${code}",
  name: "${pascal}",
  version: 1,
  description: "${pascal} storefront theme.",

  editableTokens: [
    { key: "background", label: "Background Color", type: "color", defaultValue: "#FFFFFF" },
    { key: "surface", label: "Surface Color", type: "color", defaultValue: "#F5F5F5" },
    { key: "text", label: "Text Color", type: "color", defaultValue: "#111111" },
    { key: "muted", label: "Muted Text Color", type: "color", defaultValue: "#6B7280" },
    { key: "accent", label: "Accent Color", type: "color", defaultValue: "#111111" },
    { key: "accentText", label: "Accent Text Color", type: "color", defaultValue: "#FFFFFF" },
    {
      key: "border",
      label: "Border Color",
      type: "color",
      defaultValue: "color-mix(in srgb, var(--pc-text) 10%, transparent)",
    },
    { key: "headingFont", label: "Heading Font", type: "font", defaultValue: "Inter" },
    { key: "bodyFont", label: "Body Font", type: "font", defaultValue: "Inter" },
    { key: "radius", label: "Corner Radius (px)", type: "text", defaultValue: "8" },
    { key: "buttonStyle", label: "Button Style", type: "text", defaultValue: "solid" },
  ],

  editableSections: [
    createAnnouncementBarSection({ defaultEnabled: false }),
    createHeaderSection({ defaultLogoText: "", defaultSticky: true, supportsToggle: false }),
    createFeaturedProductsSection({ defaultHeading: "Featured Products", defaultLimit: 12, defaultColumns: "4" }),
    createFooterSection({ defaultBrandName: "", defaultBrandDescription: "", defaultCopyright: "", supportsToggle: false }),
  ],
};

export default theme;
`,
  "utf8"
);

fs.writeFileSync(
  path.join(targetDir, "Header.tsx"),
  `"use client";

import React from "react";
import Link from "next/link";
import { Menu, Search, ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";
import { STOREFRONT_LOGO_HEADER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useUI } from "@/packages/pixeo-theme-sdk/src/hooks/useUI";
import { useCart } from "@/packages/pixeo-theme-sdk/src/hooks/useCart";
import { useStorefront, useStoreLink, useUIStrings } from "@/components/themes/shared/ThemeFrame";

export default function ${pascal}Header() {
  const { store, headerPages, sections } = useStorefront();
  const getStoreLink = useStoreLink();
  const t = useUIStrings();
  const { openCart, openSidebar, openSearch } = useUI();
  const { itemCount } = useCart();

  const headerSection = sections?.find((s: any) => s.type === "header") || {};
  const isSticky = headerSection.sticky !== false;
  const storeName = store?.name || headerSection.logoText || "";

  return (
    <header
      className={cn(
        "z-40 w-full border-b border-[var(--pc-border)] bg-[color-mix(in_srgb,var(--pc-bg)_95%,transparent)] backdrop-blur-sm",
        isSticky ? "sticky top-0" : "relative"
      )}
    >
      <div className="max-w-[1600px] mx-auto h-16 md:h-20 px-4 md:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={openSidebar}
            aria-label={t.menu}
            className="p-2 -ml-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Menu className="w-5 h-5" />
          </button>
          <nav className="hidden md:flex items-center gap-6">
            {headerPages.slice(0, 4).map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(\`/\${page.slug}\`)}
                className="text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)] transition-colors"
              >
                {page.title}
              </Link>
            ))}
          </nav>
        </div>

        <Link href={getStoreLink("/")} className="min-w-0 flex items-center justify-center">
          {store?.logo_url ? (
            <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_HEADER_CLASSES} />
          ) : (
            <span className="pc-heading text-lg md:text-2xl font-bold uppercase tracking-wider text-[var(--pc-text)] truncate">
              {storeName}
            </span>
          )}
        </Link>

        <div className="flex items-center gap-2 md:gap-4">
          <button
            type="button"
            onClick={openSearch}
            aria-label={t.searchProducts}
            className="p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={openCart}
            aria-label={t.shoppingCart}
            className="relative p-2 text-[var(--pc-text)] hover:opacity-60 transition-opacity"
          >
            <ShoppingBag className="w-5 h-5" />
            {itemCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--pc-accent)] text-[var(--pc-accent-text)] text-[10px] font-bold flex items-center justify-center">
                {itemCount}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
`,
  "utf8"
);

fs.writeFileSync(
  path.join(targetDir, "Footer.tsx"),
  `"use client";

import React from "react";
import Link from "next/link";
import { STOREFRONT_LOGO_FOOTER_CLASSES } from "@/components/themes/core/storefrontLogo";
import { useStorefront, useStoreLink } from "@/components/themes/shared/ThemeFrame";

export default function ${pascal}Footer() {
  const { store, footerPages, sections } = useStorefront();
  const getStoreLink = useStoreLink();

  const footerSection = sections?.find((s: any) => s.type === "footer") || {};
  const storeName = footerSection.brandName || store?.name || "";
  const description = footerSection.brandDescription || store?.footer_description || "";
  const copyrightText =
    footerSection.copyrightText || \`© \${new Date().getFullYear()} \${storeName}\`;

  return (
    <footer className="border-t border-[var(--pc-border)] bg-[var(--pc-surface)] py-16">
      <div className="max-w-4xl mx-auto px-4 text-center space-y-6">
        <div className="flex justify-center">
          <Link href={getStoreLink("/")}>
            {store?.logo_url ? (
              <img src={store.logo_url} alt={storeName} className={STOREFRONT_LOGO_FOOTER_CLASSES} />
            ) : (
              <span className="pc-heading text-lg font-bold uppercase tracking-wider text-[var(--pc-text)]">
                {storeName}
              </span>
            )}
          </Link>
        </div>
        {description && (
          <p className="text-sm text-[var(--pc-muted)] max-w-xl mx-auto leading-relaxed">
            {description}
          </p>
        )}
        {footerPages.length > 0 && (
          <div className="flex flex-wrap justify-center gap-6">
            {footerPages.map((page) => (
              <Link
                key={page.slug}
                href={getStoreLink(\`/\${page.slug}\`)}
                className="text-xs uppercase tracking-[0.15em] text-[var(--pc-muted)] hover:text-[var(--pc-text)]"
              >
                {page.title}
              </Link>
            ))}
          </div>
        )}
        <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--pc-muted)]">
          {copyrightText}
        </p>
      </div>
    </footer>
  );
}
`,
  "utf8"
);

fs.writeFileSync(
  path.join(targetDir, "Layout.tsx"),
  `"use client";

import React from "react";
import { ThemeFrame, type ThemeLayoutProps } from "@/components/themes/shared/ThemeFrame";
import { SectionRenderer } from "@/components/themes/sections/SectionRenderer";
import ${pascal}Header from "./Header";
import ${pascal}Footer from "./Footer";

export default function ${pascal}Layout(props: ThemeLayoutProps) {
  const { products = [], categories = [], store, sections = [], children } = props;
  const currency = store?.currency;
  const subdomain = store?.subdomain || "";
  const activeSections =
    Array.isArray(sections) && sections.length > 0
      ? sections
      : [{ type: "featured_products", enabled: true, limit: 12, columns: "4" }];

  return (
    <ThemeFrame
      {...props}
      themeCode="${code}"
      sections={activeSections}
      header={${pascal}Header}
      footer={${pascal}Footer}
    >
      {children ??
        activeSections.map((section: any, idx: number) => (
          <SectionRenderer
            key={section.id || \`\${section.type}-\${idx}\`}
            section={section}
            products={products}
            categories={categories}
            currency={currency}
            subdomain={subdomain}
          />
        ))}
    </ThemeFrame>
  );
}
`,
  "utf8"
);

fs.writeFileSync(
  path.join(targetDir, "fixture.ts"),
  `import { buildThemeFixture } from "@/tests/themes/fixture";

export function get${pascal}Fixture() {
  return buildThemeFixture({ currency: "GBP" });
}
`,
  "utf8"
);

fs.writeFileSync(
  path.join(targetDir, "README.md"),
  `# ${pascal} Theme (\`${code}\`)

- **Look:** Token-driven storefront theme built on \`ThemeFrame\`.
- **Target merchants:** General retail / studio storefronts.
- **Tokens:** Uses the 11 shared \`--pc-*\` tokens in \`definition.ts\`.
- **Sections:** \`announcement_bar\`, \`header\`, \`featured_products\`, \`footer\`.
- **Hero is optional:** this scaffold has no hero. If you add \`createHeroSection(...)\`, you must also add \`brandingSpec.hero\`; if you remove the hero, omit \`brandingSpec.hero\`. \`npm run theme:contract\` enforces the match.
- **Field contract:** every merchant-editable field must be read by the renderer for its section type. Do not declare a field the theme does not render; remove it from the definition instead. Repeater item fields are checked too. Header fields are skipped because the header is global.
- **Known limits:** Custom section variants can be added under \`themes/${code}/sections/\`.
`,
  "utf8"
);

console.log(`Scaffolded theme at themes/${code}/ — run "npm run theme:registry" to register it.`);
