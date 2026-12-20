/**
 * Generates:
 *  - lib/themes/registry.generated.ts (no React imports; client-safe)
 *  - components/themes/layouts.generated.ts (layout map for ThemeRenderer & ThemeShell)
 *
 * Also runs build-time consistency checks across themes/*\/definition.ts:
 *  - duplicate theme codes
 *  - code !== folder name
 *  - missing version
 *  - missing variant file (when theme.variants is declared)
 *  - unprefixed non-standard token keys
 *  - registry entry with no layout (or folder with layout but no definition.ts)
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import ts from "typescript";

const ROOT = process.cwd();
const THEMES_DIR = path.join(ROOT, "themes");
const REGISTRY_OUT = path.join(ROOT, "lib", "themes", "registry.generated.ts");
const LAYOUTS_OUT = path.join(ROOT, "components", "themes", "layouts.generated.ts");

const STANDARD_TOKEN_KEYS = new Set([
  "background",
  "surface",
  "text",
  "muted",
  "accent",
  "accentText",
  "border",
  "headingFont",
  "bodyFont",
  "labelFont",
  "radius",
  "buttonStyle",
  "buttonPack",
  // Light/Dark switch of themes that ship a second palette (definition.colorModes)
  "colorMode",
  // Legacy v2 keys allowed during migration
  "primaryColor",
  "accentColor",
  "backgroundColor",
]);

/**
 * Extra look settings that every stall theme shares (components/themes/stall-kit/StallThemeDefinition.ts).
 * They have the same name in each stall theme on purpose, so a seller can change theme and keep their look.
 */
const STALL_TOKEN_KEYS = new Set([
  "headingColor", "priceColor", "cardBg", "soldBg", "soldText", "bannerBg", "bannerText",
  "shareBg", "shareText", "playerBg", "playerText", "footerBg", "footerText", "stockBg", "stockText",
  "openBg", "openText", "closedBg", "closedText", "bgTo", "headingStyle", "headingWeight", "cardStyle",
  "iconSet", "bannerHeight", "gridColumns", "spacing", "corners", "bgStyle", "bgPattern", "bgPhotoUrl",
]);

function evaluateDefinition(defPath: string): Record<string, any> {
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

  return mod.exports.theme || mod.exports.default || mod.exports.coreTheme || mod.exports;
}

function main() {
  const errors: string[] = [];
  const entries: {
    code: string;
    defImport: string;
    layoutImport: string;
    exportName: string;
  }[] = [];
  const seenCodes = new Set<string>();

  if (fs.existsSync(THEMES_DIR)) {
    const dirs = fs
      .readdirSync(THEMES_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const dir of dirs) {
      const folderPath = path.join(THEMES_DIR, dir);
      const defPath = path.join(folderPath, "definition.ts");
      const layoutPath = path.join(folderPath, "Layout.tsx");
      const headerPath = path.join(folderPath, "Header.tsx");
      const footerPath = path.join(folderPath, "Footer.tsx");

      const hasDef = fs.existsSync(defPath);
      const hasLayout =
        fs.existsSync(layoutPath) || (fs.existsSync(headerPath) && fs.existsSync(footerPath));

      if (!hasDef) {
        if (hasLayout) {
          errors.push(`themes/${dir}/ has layout files but no definition.ts`);
        }
        continue;
      }

      if (!hasLayout) {
        errors.push(`themes/${dir}/definition.ts has no Layout.tsx (or Header.tsx + Footer.tsx)`);
      }

      const def = evaluateDefinition(defPath);
      const code = def?.code;

      if (typeof code !== "string" || !code.trim()) {
        errors.push(`themes/${dir}/definition.ts is missing a valid string 'code'`);
        continue;
      }

      if (code !== dir) {
        errors.push(`themes/${dir}/definition.ts declares code "${code}" which does not match folder name "${dir}"`);
      }

      if (seenCodes.has(code)) {
        errors.push(`Duplicate theme code "${code}" found in themes/${dir}/definition.ts`);
      }
      seenCodes.add(code);

      if (typeof def.version !== "number" || !Number.isFinite(def.version)) {
        errors.push(`themes/${dir}/definition.ts is missing a numeric 'version'`);
      }

      const hasAnnouncementBar =
        Array.isArray(def.editableSections) &&
        def.editableSections.some(
          (s: any) => s && (s.type === "announcement_bar" || s.id === "announcement_bar")
        );
      if (!hasAnnouncementBar) {
        errors.push(
          `themes/${dir}/definition.ts must include createAnnouncementBarSection(...) in editableSections`
        );
      }

      for (const token of def.editableTokens || []) {
        if (def.stallOnly === true && STALL_TOKEN_KEYS.has(token.key)) continue;
        if (!STANDARD_TOKEN_KEYS.has(token.key) && !token.key.startsWith(`${code}_`)) {
          errors.push(
            `themes/${dir}/definition.ts token "${token.key}" is outside the shared vocabulary and must be prefixed with "${code}_"`
          );
        }
      }

      // Check optional variant file references if declared as string paths
      if (def.variants && typeof def.variants === "object") {
        for (const [sectionType, variantMap] of Object.entries(def.variants)) {
          if (variantMap && typeof variantMap === "object") {
            for (const [variantName, target] of Object.entries(variantMap)) {
              if (typeof target === "string") {
                const resolved = path.resolve(folderPath, target);
                const exists =
                  fs.existsSync(resolved) ||
                  fs.existsSync(`${resolved}.tsx`) ||
                  fs.existsSync(`${resolved}.ts`);
                if (!exists) {
                  errors.push(
                    `themes/${dir}/definition.ts variant "${sectionType}.${variantName}" points to missing file "${target}"`
                  );
                }
              }
            }
          }
        }
      }

      const safeIdent = `theme_${code.replace(/[^a-zA-Z0-9_]/g, "_")}`;
      entries.push({
        code,
        defImport: `@/themes/${dir}/definition`,
        layoutImport: fs.existsSync(layoutPath)
          ? `@/themes/${dir}/Layout`
          : `@/components/themes/core/CoreLayout`,
        exportName: safeIdent,
      });
    }
  }

  if (errors.length > 0) {
    console.error("Theme registry consistency check failed:");
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const registrySource = `// AUTO-GENERATED by scripts/gen-theme-registry.ts — do not edit by hand.
import type { ThemeDefinition } from "./types";
import { withButtonColours } from "./buttonColours";
import { withSectionColours } from "./sectionColours";
${entries
  .map((e) => `import * as ${e.exportName}_mod from "${e.defImport}";`)
  .join("\n")}

function pickTheme(mod: Record<string, any>): ThemeDefinition {
  // Every theme gets the site-wide button colours, per-button choices, and per-section colours the same way.
  return withSectionColours(withButtonColours(mod.theme || mod.default || mod.coreTheme || mod.glowingTheme));
}

const ALL_THEMES: Record<string, ThemeDefinition> = {
${entries
  .map((e) => `  "${e.code}": pickTheme(${e.exportName}_mod),`)
  .join("\n")}
};

// Draft (preview-only) themes can be opened while developing; production does not know them.
export const THEME_REGISTRY: Record<string, ThemeDefinition> = Object.fromEntries(
  Object.entries(ALL_THEMES).filter(([, t]) => !t.draft || process.env.NODE_ENV !== "production")
);

export const THEME_CODE_ALIASES: Record<string, string> = {
  portfolio: "groundwork",
};

export function resolveThemeCode(code: string): string {
  return THEME_CODE_ALIASES[code] ?? code;
}

export function getAllThemes(): ThemeDefinition[] {
  return Object.values(THEME_REGISTRY).filter((t) => !t.draft);
}

export function getThemeByCode(code: string): ThemeDefinition | undefined {
  return THEME_REGISTRY[resolveThemeCode(code)];
}

export function getThemeCodes(): string[] {
  return getAllThemes().map((t) => t.code);
}
`;

  const layoutsSource = `// AUTO-GENERATED by scripts/gen-theme-registry.ts — do not edit by hand.
"use client";

import type React from "react";
${entries
  .map((e) => `import ${e.exportName}_layout from "${e.layoutImport}";`)
  .join("\n")}

export const THEME_LAYOUTS: Record<string, React.ComponentType<any>> = {
${entries
  .map((e) => `  "${e.code}": ${e.exportName}_layout,`)
  .join("\n")}
};
`;

  fs.mkdirSync(path.dirname(REGISTRY_OUT), { recursive: true });
  fs.writeFileSync(REGISTRY_OUT, registrySource, "utf8");
  fs.mkdirSync(path.dirname(LAYOUTS_OUT), { recursive: true });
  fs.writeFileSync(LAYOUTS_OUT, layoutsSource, "utf8");
  console.log(`Generated theme registry (${entries.length} themes: ${entries.map((e) => e.code).join(", ")})`);
}

main();
