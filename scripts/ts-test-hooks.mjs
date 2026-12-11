// Resolve hooks so `node --experimental-strip-types --test` can load app modules:
//   - "@/x"            → <repo>/x(.ts|.tsx|/index.ts)
//   - "./x" (no ext)   → ./x.ts | ./x.tsx | ./x/index.ts
// Usage: node --experimental-strip-types --import ./scripts/ts-test-register.mjs --test <files>
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXTS = [".ts", ".tsx", ".mts", "/index.ts", "/index.tsx"];

function tryFile(base) {
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTS) {
    const p = base + ext;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  let base = null;
  if (specifier.startsWith("@/")) {
    base = path.join(ROOT, specifier.slice(2));
  } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
  }
  if (base) {
    const file = tryFile(base);
    if (file) return next(pathToFileURL(file).href, context);
  }
  try {
    return await next(specifier, context);
  } catch (err) {
    // Packages such as `next` ship extension-ful entrypoints and no ESM "exports"
    // map for subpaths, so retry the bare specifier with ".js".
    if (!base && err?.code === "ERR_MODULE_NOT_FOUND" && !specifier.endsWith(".js")) {
      return next(`${specifier}.js`, context);
    }
    throw err;
  }
}

// Node strips types from .ts only, so compile .tsx components (layouts, dashboard widgets) here.
export async function load(url, context, next) {
  // Stylesheets are the bundler's job; tests only need the import to succeed.
  if (url.endsWith(".css")) return { format: "module", source: "export default {};", shortCircuit: true };
  if (!url.startsWith("file:") || !url.endsWith(".tsx")) return next(url, context);
  const { outputText } = ts.transpileModule(await readFile(fileURLToPath(url), "utf8"), {
    fileName: fileURLToPath(url),
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  return { format: "module", source: outputText, shortCircuit: true };
}
