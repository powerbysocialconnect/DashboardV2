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
      if (rel.endsWith("/definition.ts") || rel.endsWith("/fixture.ts")) continue;
      if (rel.endsWith(".tsx") || rel.endsWith(".ts")) {
        out.push(full);
      }
    }
  }
  return out;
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

  if (blockingFindings.length > 0) {
    console.error("Blocking findings:");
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
