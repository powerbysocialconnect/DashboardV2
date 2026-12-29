/**
 * Theme contract gate.
 *
 * Walks every `themes/<code>/definition.ts`, then checks that each declared
 * merchant-editable section/field is actually rendered by the storefront code.
 * Run by `npm run theme:contract`, which `theme:check` calls before prebuild.
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";
import {
  validateThemeContract,
  type ThemeContractField,
  type ThemeContractSection,
// Node's strip-types loader needs the explicit `.ts` extension; the bundler-style
// tsconfig rejects it, so the directive keeps `tsc --noEmit` quiet.
// @ts-ignore TS5097
} from "../lib/themes/contract.ts";

const ROOT = process.cwd();
const THEMES_DIR = path.join(ROOT, "themes");
const PAGE_BLOCKS = "components/themes/sections/page_blocks/index.tsx";
const FRAME = "components/themes/shared/ThemeFrame.tsx";
const TEXT_BLOCK = "components/themes/sections/page_blocks/TextBlock.tsx";
const IMAGE_TEXT_BLOCK = "components/themes/sections/page_blocks/ImageTextBlock.tsx";
const CTA_BLOCK = "components/themes/sections/page_blocks/CTABlock.tsx";
const SPACER_BLOCK = "components/themes/sections/page_blocks/SpacerBlock.tsx";
const SECTION_RENDERER = "components/themes/sections/SectionRenderer.tsx";

/** Section type -> files whose source must read its fields. */
const SECTION_SOURCES: Record<string, string[]> = {
  announcement_bar: [FRAME, PAGE_BLOCKS],
  hero: ["components/themes/sections/hero/index.tsx"],
  featured_products: ["components/themes/sections/featured_products/index.tsx"],
  category_grid: ["components/themes/sections/category_grid/index.tsx"],
  brand_statement: ["components/themes/sections/brand_statement/index.tsx"],
  newsletter: [
    "components/themes/sections/newsletter/index.tsx",
    "lib/themes/newsletterTarget.ts",
  ],
  service_features: [PAGE_BLOCKS],
  logo_cloud: [PAGE_BLOCKS],
  collection_promo: [PAGE_BLOCKS],
  promo_tiles: [PAGE_BLOCKS],
  promotional_banner: [PAGE_BLOCKS],
  social_grid: [PAGE_BLOCKS],
  social_gallery: [PAGE_BLOCKS],
  text: [PAGE_BLOCKS, TEXT_BLOCK],
  rich_text: [PAGE_BLOCKS, TEXT_BLOCK],
  image_text: [PAGE_BLOCKS, IMAGE_TEXT_BLOCK],
  image_with_text: [PAGE_BLOCKS, IMAGE_TEXT_BLOCK],
  faq: [PAGE_BLOCKS],
  faq_accordion: [PAGE_BLOCKS],
  faq_rows: [PAGE_BLOCKS],
  contact_form: [PAGE_BLOCKS],
  cta_banner: [PAGE_BLOCKS, CTA_BLOCK],
  testimonials: [PAGE_BLOCKS],
  spacer: [PAGE_BLOCKS, SPACER_BLOCK],
};

function evaluateModule(defPath: string): Record<string, any> {
  const source = fs.readFileSync(defPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} as Record<string, any> };
  const localRequire = (specifier: string) => {
    const resolved = specifier.startsWith("@/")
      ? path.join(ROOT, specifier.slice(2))
      : path.resolve(path.dirname(defPath), specifier);
    const candidates = [
      resolved,
      `${resolved}.ts`,
      `${resolved}.tsx`,
      path.join(resolved, "index.ts"),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        if (candidate.endsWith(".ts") || candidate.endsWith(".tsx")) {
          const subSrc = fs.readFileSync(candidate, "utf8");
          const subOut = ts.transpileModule(subSrc, {
            compilerOptions: {
              module: ts.ModuleKind.CommonJS,
              target: ts.ScriptTarget.ES2020,
              esModuleInterop: true,
            },
          }).outputText;
          const subMod = { exports: {} };
          const fn = new vm.Script(
            `(function(exports, require, module) {\n${subOut}\n})`
          ).runInThisContext();
          fn(subMod.exports, localRequire, subMod);
          return subMod.exports;
        }
        return require(candidate);
      }
    }
    return {};
  };

  const fn = new vm.Script(
    `(function(exports, require, module) {\n${transpiled}\n})`
  ).runInThisContext();
  fn(mod.exports, localRequire, mod);

  return mod.exports;
}

function evaluateDefinition(defPath: string): Record<string, any> {
  const exp = evaluateModule(defPath);
  return exp.theme || exp.default || exp;
}

// Website theme rules (lib/themes/websiteContract.ts); loaded like a definition so its `@/` imports resolve.
const website = evaluateModule(path.join(ROOT, "lib/themes/websiteContract.ts")) as {
  validateWebsiteTheme: (def: Record<string, any>, files: Record<string, any>) => string[];
  imageSizeFromBytes: (b: Uint8Array) => { width: number; height: number } | null;
  allowedSourceLines: (files: Record<string, any>) => Array<{ file: string; line: number; reason: string }>;
};

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(full) : [full];
  });
}

const rel = (full: string) => path.relative(ROOT, full).split(path.sep).join("/");

function websiteFiles(code: string) {
  const at = (p: string) => path.join(ROOT, p);
  return {
    exists: (p: string) => fs.existsSync(at(p)),
    read: (p: string) => (fs.existsSync(at(p)) ? fs.readFileSync(at(p), "utf8") : null),
    imageSize: (p: string) => {
      try {
        const fd = fs.openSync(at(p), "r");
        const buf = Buffer.alloc(256 * 1024);
        const n = fs.readSync(fd, buf, 0, buf.length, 0);
        fs.closeSync(fd);
        return website.imageSizeFromBytes(buf.subarray(0, n));
      } catch {
        return null;
      }
    },
    themeImages: listFiles(at(`public/themes/${code}`))
      .filter((f) => /\.(jpe?g|png|webp|avif|gif)$/i.test(f))
      .map(rel),
    themeSources: listFiles(at(`themes/${code}`))
      .filter((f) => /\.(tsx?|css)$/.test(f) && !/[\\/](definition|liveRules)\.ts$/.test(f))
      .map((f) => ({ file: rel(f), text: fs.readFileSync(f, "utf8") })),
    list: (dir: string) => listFiles(at(dir)).map(rel),
  };
}

function readSource(files: string[]): string {
  return files
    .map((rel) => {
      const full = path.join(ROOT, rel);
      return fs.existsSync(full) ? fs.readFileSync(full, "utf8") : "";
    })
    .join("\n");
}

/** Renderer source inside a theme folder (definition and showcase data excluded). */
function themeSource(code: string): string {
  const dir = path.join(THEMES_DIR, code);
  if (!fs.existsSync(dir)) return "";
  const own = fs
    .readdirSync(dir)
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/^(definition|showcase|fixture)\.ts$/.test(f))
    .map((f) => fs.readFileSync(path.join(dir, f), "utf8"))
    .join("\n");
  // A theme built on a shared kit renders its sections from the kit folder.
  const kits = [...own.matchAll(/@\/components\/themes\/([a-z0-9-]+-kit)\//g)].map((m) => `components/themes/${m[1]}`);
  const shared = [...new Set(kits)].flatMap((kit) => listFiles(path.join(ROOT, kit)).filter((f) => /\.tsx?$/.test(f)).map(rel));
  // Stall themes read each section's background through the shared resolver, not in the kit itself.
  const stallLook = shared.some((f) => readSource([f]).includes("stallSectionBackground(")) ? ["lib/stalls/look.ts"] : [];
  return [own, readSource([...shared, ...stallLook])].join("\n");
}

function hasCase(source: string, type: string): boolean {
  const escaped = type.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`case\\s+["']${escaped}["']\\s*:`).test(source);
}

function contractSection(
  code: string,
  section: any,
  rendererSource: string,
  stallOnly = false
): ThemeContractSection {
  const type = String(section?.type || section?.id || "");
  const base = {
    id: String(section?.id || type),
    type,
    fields: Array.isArray(section?.fields)
      ? (section.fields as ThemeContractField[])
      : [],
  };

  if (type === "header") {
    return {
      ...base,
      source: "",
      rendered: true,
      skipFieldCheck: true,
    };
  }

  if (type === "footer") {
    let file = `themes/${code}/Footer.tsx`;
    // Kit themes have no footer of their own: the kit's footer reads the fields.
    // A theme that imports a kit footer by name is checked against that one, not the first kit it imports.
    const own = themeSource(code);
    const kit = (own.match(/@\/components\/themes\/([a-z0-9-]+-kit)\/Footer["']/) || own.match(/@\/components\/themes\/([a-z0-9-]+-kit)\//))?.[1];
    if (kit && !fs.existsSync(path.join(ROOT, file))) file = `components/themes/${kit}/Footer.tsx`;
    const exists = fs.existsSync(path.join(ROOT, file));
    return { ...base, source: exists ? readSource([file]) : "", rendered: exists };
  }

  // The announcement bar renders in the shared frame, not SectionRenderer.
  // A theme may also render it itself (extra fields are read in the theme folder).
  if (type === "announcement_bar") {
    const source = readSource([FRAME, PAGE_BLOCKS]) + "\n" + themeSource(code);
    return {
      ...base,
      source,
      rendered: source.includes("AnnouncementBarSection"),
    };
  }

  const files = SECTION_SOURCES[type];
  if (!files) {
    // Theme-owned section types: rendered by a `case "<type>":` inside themes/<code>/.
    const local = themeSource(code);
    return { ...base, source: local, rendered: hasCase(local, type) };
  }

  // Stall themes resolve newsletter backgrounds via stallSectionBackground in lib/stalls/look.ts.
  const sectionFiles = type === "newsletter" && stallOnly ? [...files, "lib/stalls/look.ts"] : files;
  return {
    ...base,
    source: readSource(sectionFiles),
    rendered: hasCase(rendererSource, type) && files.some((f) => fs.existsSync(path.join(ROOT, f))),
  };
}

/**
 * Founder rule: every shop theme has the wishlist. These are not there yet; delete a line in the
 * commit that finishes its theme (the check fails while a finished theme is still listed).
 */
const WISHLIST_PENDING = new Set<string>([]);
// Core is the fallback theme, not one a shop picks, so like a website it needs no wishlist.
const WISHLIST_EXEMPT = new Set(["core"]);

/** What a shop theme still misses. Websites (site mode) never have a wishlist. */
function wishlistGaps(code: string, def: Record<string, any>): string[] {
  const source = themeSource(code);
  const header = (def.editableSections || []).find((s: any) => (s?.type || s?.id) === "header");
  const gaps: string[] = [];
  if (def.supportsWishlist !== true) gaps.push("supportsWishlist: true");
  if (def.supportsReviews !== true) gaps.push("supportsReviews: true");
  if (!header?.fields?.some((f: any) => f.key === "showWishlist")) gaps.push('the header "Show wishlist" toggle');
  if (!source.includes("<WishlistLink")) gaps.push("a header heart (WishlistLink)");
  if (!/\bwishlist:\s*[A-Z]\w*/.test(source)) gaps.push('its own wishlist page view (pageViews "wishlist")');
  return gaps;
}

function main() {
  const issues: string[] = [];
  const summaries: string[] = [];
  const allowed: string[] = [];
  const rendererSource = readSource([SECTION_RENDERER]);

  if (!fs.existsSync(THEMES_DIR)) {
    console.error("theme:contract - no themes directory found");
    process.exit(1);
  }

  const dirs = fs
    .readdirSync(THEMES_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const dir of dirs) {
    const defPath = path.join(THEMES_DIR, dir, "definition.ts");
    if (!fs.existsSync(defPath)) continue;

    const def = evaluateDefinition(defPath);
    const code = String(def.code || dir);
    const sections = (def.editableSections || []).map((section: unknown) =>
      contractSection(code, section, rendererSource, Boolean(def.stallOnly))
    );
    const fieldCount = sections.reduce(
      (sum: number, section: ThemeContractSection) => sum + section.fields.length,
      0
    );

    const themeIssues = validateThemeContract({
      code,
      sections,
      brandingSpec: def.brandingSpec || null,
    });
    issues.push(...themeIssues);
    if (def.websiteOnly) {
      const files = websiteFiles(code);
      issues.push(...website.validateWebsiteTheme(def, files));
      for (const a of website.allowedSourceLines(files)) {
        allowed.push(`${a.file}:${a.line} ${a.reason ? `(${a.reason})` : "(NO REASON: fails)"}`);
      }
    }

    // Draft themes are bases that no merchant can pick. Stall themes are micro-shops without a Store wishlist.
    if (!def.websiteOnly && !def.stallOnly && !def.draft && !WISHLIST_EXEMPT.has(dir)) {
      const gaps = wishlistGaps(dir, def);
      if (WISHLIST_PENDING.has(dir)) {
        if (gaps.length === 0) issues.push(`${code}: the wishlist is done, remove it from WISHLIST_PENDING`);
      } else if (gaps.length > 0) {
        issues.push(`${code}: shop theme without a full wishlist, missing ${gaps.join(", ")}`);
      }
    }

    summaries.push(
      `${code}: ${sections.length} sections, ${fieldCount} fields` +
        `${def.brandingSpec?.hero ? ", hero branding" : ", no hero"}` +
        `${def.websiteOnly ? ", website rules" : ""}`
    );
  }

  console.log(`theme:contract checked ${summaries.length} themes`);
  for (const summary of summaries) console.log(`  ${summary}`);
  // Every line a website theme keeps out of the wording and link checks, so a review sees each one.
  console.log(`website pc-allow lines: ${allowed.length}`);
  for (const line of allowed) console.log(`  ${line}`);

  if (issues.length > 0) {
    console.error("Theme contract failures:");
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exit(1);
  }
}

main();
