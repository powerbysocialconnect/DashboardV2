/**
 * PixeoCommerce Theme Check
 *
 * Scans `themes/**` and `components/themes/**` for forbidden hardcoded values
 * (hex/rgb/hsl colours, Tailwind palette classes, currency literals, placeholder URLs,
 * and hand-built /store/ links).
 *
 * Opt-out on a specific line (or the preceding line) with: // pc-allow: <reason>
 * Pass --allow-legacy-glowing during Phase 5 prebuild (removed in Phase 6).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ALLOW_LEGACY_GLOWING = process.argv.includes("--allow-legacy-glowing");

interface Finding {
  file: string;
  line: number;
  rule: string;
  snippet: string;
  legacyGlowing: boolean;
}

interface AllowedLine {
  file: string;
  line: number;
  reason: string;
}

const RULES: { name: string; regex: RegExp }[] = [
  { name: "hex-color", regex: /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/ },
  { name: "rgb-hsl-color", regex: /\b(?:rgba?|hsla?)\s*\(/i },
  {
    name: "tailwind-palette-class",
    regex:
      /\b(?:bg|text|border|ring|from|to|via)-(?:black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?(?:\/\d+)?\b/,
  },
  { name: "tailwind-arbitrary-hex", regex: /\b(?:bg|text|border)-\[#/ },
  { name: "currency-literal", regex: /['"](?:USD|GBP|EUR)['"]|[£€$]\d/ },
  { name: "stock-image-url", regex: /via\.placeholder\.com|images\.unsplash\.com/i },
  { name: "hand-built-store-link", regex: /[`'"]\/store\// },
];

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (entry.isFile()) {
      const rel = path.relative(ROOT, full).replace(/\\/g, "/");
      if (rel.endsWith(".generated.ts")) continue;
      if (rel.endsWith("/definition.ts") || rel.endsWith("/fixture.ts") || rel.endsWith("/showcase.ts")) continue;
      if (rel.endsWith(".tsx") || rel.endsWith(".ts")) {
        out.push(full);
      }
    }
  }
  return out;
}

const PREVIEW_WIDTH = 1600;
const PREVIEW_HEIGHT = 1000;
const PREVIEW_MAX_BYTES = 600 * 1024;

/**
 * Picker screenshots: every theme needs the same 1600x1000 PNG (<= 600 KB) in `themes/<code>/` and
 * `public/themes/<code>/`. Regenerate with `npm run theme:previews`.
 */
function checkPreviewImages(): string[] {
  const problems: string[] = [];
  const themesDir = path.join(ROOT, "themes");
  const codes = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(themesDir, e.name, "definition.ts")))
    .map((e) => e.name)
    .sort();

  for (const code of codes) {
    const pkgPath = path.join(themesDir, code, "preview.png");
    const pubPath = path.join(ROOT, "public", "themes", code, "preview.png");
    const pkgRel = `themes/${code}/preview.png`;
    const pubRel = `public/themes/${code}/preview.png`;
    const missing = [
      [pkgPath, pkgRel],
      [pubPath, pubRel],
    ].filter(([file]) => !fs.existsSync(file));
    for (const [, rel] of missing) problems.push(`${rel} is missing`);
    if (missing.length > 0) continue;

    const pkg = fs.readFileSync(pkgPath);
    const pub = fs.readFileSync(pubPath);
    const hash = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
    if (hash(pkg) !== hash(pub)) {
      problems.push(`${pkgRel} and ${pubRel} are not identical (run npm run theme:previews)`);
    }

    for (const [buf, rel] of [
      [pkg, pkgRel],
      [pub, pubRel],
    ] as [Buffer, string][]) {
      const isPng = buf.length > 24 && buf.toString("ascii", 1, 4) === "PNG";
      if (!isPng) {
        problems.push(`${rel} is not a PNG`);
        continue;
      }
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      if (width !== PREVIEW_WIDTH || height !== PREVIEW_HEIGHT) {
        problems.push(`${rel} is ${width}x${height}, expected ${PREVIEW_WIDTH}x${PREVIEW_HEIGHT}`);
      }
      if (buf.length > PREVIEW_MAX_BYTES) {
        problems.push(`${rel} is ${Math.round(buf.length / 1024)} KB, max ${PREVIEW_MAX_BYTES / 1024} KB`);
      }
    }
  }
  return problems;
}

function checkShopPageRegistration(): string[] {
  const problems: string[] = [];
  const themesDir = path.join(ROOT, "themes");
  const codes = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const code of codes) {
    const defPath = path.join(themesDir, code, "definition.ts");
    if (!fs.existsSync(defPath)) continue;
    const defText = fs.readFileSync(defPath, "utf8");
    const isStallTheme = /\bstallOnly\s*:\s*true\b/.test(defText) || defText.includes("createStallThemeDefinition");
    if (!isStallTheme) continue;
    const usesShared = defText.includes("createStallThemeDefinition");
    const hasExplicitShop = defText.includes('id: "shop_page"') || defText.includes("id: 'shop_page'");
    if (!usesShared && !hasExplicitShop) {
      problems.push(`${code} does not register a shop_page (/shop) section`);
    }
  }
  return problems;
}

function checkEditorSectionMarkers(): string[] {
  const problems: string[] = [];
  const themesDir = path.join(ROOT, "themes");
  const codes = fs
    .readdirSync(themesDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(themesDir, e.name, "definition.ts")))
    .map((e) => e.name)
    .sort();

  for (const code of codes) {
    const defText = fs.readFileSync(path.join(themesDir, code, "definition.ts"), "utf8");
    const isStallTheme = /\bstallOnly\s*:\s*true\b/.test(defText) || defText.includes("createStallThemeDefinition");
    if (!isStallTheme) continue;

    const files = walk(path.join(themesDir, code)).filter((f) => f.endsWith(".tsx"));
    for (const file of files) {
      const rel = path.relative(ROOT, file).replace(/\\/g, "/");
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.includes("data-pc-section=")) continue;
        // Look at the enclosing opening JSX tag (up to 6 lines before/after)
        const windowStart = Math.max(0, i - 4);
        const windowEnd = Math.min(lines.length, i + 5);
        const snippet = lines.slice(windowStart, windowEnd).join(" ");
        if (!snippet.includes("data-editor-section") && !snippet.includes("...shell(")) {
          problems.push(`${rel}:${i + 1} has data-pc-section without data-editor-section`);
        }
      }
    }
  }
  return problems;
}

function main() {
  const files = [
    ...walk(path.join(ROOT, "themes")),
    ...walk(path.join(ROOT, "components", "themes")),
  ];

  const findings: Finding[] = [];
  const allowed: AllowedLine[] = [];

  for (const file of files) {
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    // tokens.ts holds CORE_DEFAULT_TOKENS; storefrontLogo.ts is class-only
    if (rel === "components/themes/shared/tokens.ts") continue;

    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    const isLegacyGlowing = rel.startsWith("components/themes/glowing/");

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const prevLine = i > 0 ? lines[i - 1] : "";
      const allowMatch =
        line.match(/\/\/\s*pc-allow:\s*(.+)$/) ||
        prevLine.match(/\/\/\s*pc-allow:\s*(.+)$/);

      if (allowMatch) {
        allowed.push({ file: rel, line: i + 1, reason: allowMatch[1].trim() });
        continue;
      }

      // Skip pure import lines
      if (/^\s*import\s/.test(line)) continue;

      for (const rule of RULES) {
        if (rule.regex.test(line)) {
          findings.push({
            file: rel,
            line: i + 1,
            rule: rule.name,
            snippet: line.trim().slice(0, 100),
            legacyGlowing: isLegacyGlowing,
          });
        }
      }
    }
  }

  const coreFindings = findings.filter((f) => f.file.startsWith("themes/core/"));
  const blockingFindings = ALLOW_LEGACY_GLOWING
    ? findings.filter((f) => !f.legacyGlowing)
    : findings;

  console.log(
    `theme:check scanned ${files.length} files — total findings: ${findings.length} (themes/core: ${coreFindings.length}, pc-allow: ${allowed.length})`
  );

  if (allowed.length > 0) {
    console.log("pc-allow exceptions:");
    for (const a of allowed) {
      console.log(`  ${a.file}:${a.line} — ${a.reason}`);
    }
  }

  const previewProblems = checkPreviewImages();
  if (previewProblems.length > 0) {
    console.error("Theme preview image problems:");
    for (const problem of previewProblems) console.error(`  ${problem}`);
  } else {
    console.log("theme:check preview images: all themes have identical 1600x1000 PNGs within 600 KB");
  }

  const editorMarkerProblems = checkEditorSectionMarkers();
  if (editorMarkerProblems.length > 0) {
    console.error("Missing data-editor-section markers in stall themes:");
    for (const problem of editorMarkerProblems) console.error(`  ${problem}`);
  } else {
    console.log("theme:check editor markers: all stall theme sections carry data-editor-section");
  }

  const shopPageProblems = checkShopPageRegistration();
  if (shopPageProblems.length > 0) {
    console.error("Missing shop_page (/shop) registration in stall themes:");
    for (const problem of shopPageProblems) console.error(`  ${problem}`);
  } else {
    console.log("theme:check shop page: all stall themes register /shop");
  }

  if (blockingFindings.length > 0 || previewProblems.length > 0 || editorMarkerProblems.length > 0 || shopPageProblems.length > 0) {
    if (blockingFindings.length > 0) console.error("Blocking findings:");
    for (const f of blockingFindings.slice(0, 60)) {
      console.error(`  ${f.file}:${f.line} [${f.rule}] ${f.snippet}`);
    }
    if (blockingFindings.length > 60) {
      console.error(`  ...and ${blockingFindings.length - 60} more`);
    }
    process.exit(1);
  }
}

main();
