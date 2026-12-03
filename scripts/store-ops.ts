/**
 * PixeoCommerce Store Ops CLI
 *
 * Usage:
 *   node --experimental-strip-types scripts/store-ops.ts <command> [args] [--apply]
 *
 * Commands:
 *   find "<query>"
 *   show <subdomain>
 *   pages:list <subdomain>
 *   pages:add <subdomain> --title "..." --slug "..." --file path.md|html [--header] [--footer] [--draft] [--apply]
 *   pages:update <subdomain> <slug> [--title "..."] [--file path] [--publish|--draft] [--apply]
 *   pages:unpublish <subdomain> <slug> [--apply]
 *   theme:set <subdomain> tokens.accent=#C0392B sections.hero.heading="..." [--apply]
 *   asset:upload <subdomain> <file> --field logo|hero|hero_mobile [--apply]
 *   message <subdomain> "<text>" [--apply]
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const nodeRequire = createRequire(import.meta.url);
const moduleCache = new Map<string, any>();

function loadTs(specifier: string, fromDir = ROOT): any {
  const resolved = specifier.startsWith("@/")
    ? path.join(ROOT, specifier.slice(2))
    : path.resolve(fromDir, specifier);
  const candidates = [resolved, `${resolved}.ts`, `${resolved}.tsx`, path.join(resolved, "index.ts")];
  const filePath = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  if (!filePath) return nodeRequire(specifier);
  if (moduleCache.has(filePath)) return moduleCache.get(filePath);

  const src = fs.readFileSync(filePath, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const mod = { exports: {} };
  moduleCache.set(filePath, mod.exports);
  const fn = new vm.Script(`(function(exports, require, module) {\n${out}\n})`).runInThisContext();
  fn(mod.exports, (req: string) => (req.startsWith(".") || req.startsWith("@/") ? loadTs(req, path.dirname(filePath)) : nodeRequire(req)), mod);
  moduleCache.set(filePath, mod.exports);
  return mod.exports;
}

const { findStores } = loadTs("@/lib/admin/findStore");
const { listStorePages, addStorePage, updateStorePage } = loadTs("@/lib/admin/storeOps/pages");
const { setStoreThemeFields } = loadTs("@/lib/admin/storeOps/theme");
const { uploadStoreAsset, validateStoreAsset } = loadTs("@/lib/admin/storeOps/assets");
const { logStoreAction } = loadTs("@/lib/admin/logStoreAction");

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function getArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function resolveSingleStore(admin: any, query: string) {
  const matches = await findStores(admin, query, { limit: 10 });
  if (matches.length === 0) {
    console.error(`No store found matching "${query}".`);
    process.exit(1);
  }
  const exact = matches.find(
    (m: any) => String(m.subdomain || "").toLowerCase() === query.trim().toLowerCase()
  );
  if (matches.length > 1 && !exact) {
    console.error(`Multiple stores matched "${query}". Please specify the exact subdomain:`);
    for (const m of matches) {
      console.error(`  - ${m.name} (${m.subdomain}) | ${m.ownerEmail || "no owner"} | ${m.liveUrl}`);
    }
    process.exit(1);
  }
  const s = exact || matches[0];
  console.log(`Store: ${s.name} (${s.subdomain}) | Owner: ${s.ownerEmail || "none"} | Live: ${s.liveUrl}`);
  return s;
}

function resolveActorId(apply: boolean): string {
  const envActor = process.env.CLI_ACTOR_ID?.trim();
  if (apply && !envActor) {
    console.error("CLI_ACTOR_ID env var must be set to your admin profile UUID when using --apply.");
    process.exit(1);
  }
  return envActor || "dry-run";
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const admin = createClient(url, serviceKey);
  const [, , cmd, ...rest] = process.argv;
  const apply = rest.includes("--apply");
  const dryRun = !apply;

  if (!cmd) {
    console.error("Missing command. Try: find, show, pages:list, pages:add, pages:update, pages:unpublish, theme:set, asset:upload, message");
    process.exit(1);
  }

  if (cmd === "find") {
    const q = rest[0] || "";
    const results = await findStores(admin, q);
    if (results.length === 0) {
      console.log(`No stores found for "${q}".`);
    } else {
      for (const s of results) {
        console.log(`${s.subdomain} | ${s.name} | ${s.ownerEmail || "no-owner"} | theme:${s.theme_code} | ${s.status} | ${s.liveUrl}`);
      }
    }
    return;
  }

  const target = rest[0];
  if (!target) {
    console.error(`Command "${cmd}" requires a store subdomain or query.`);
    process.exit(1);
  }

  const store = await resolveSingleStore(admin, target);
  const actorId = resolveActorId(apply);

  if (cmd === "show") {
    const [{ data: storeRow }, { data: themeRow }, pages] = await Promise.all([
      admin.from("stores").select("logo_url, custom_storefront_url").eq("id", store.id).single(),
      admin.from("store_theme_configs").select("theme_code, theme_settings").eq("store_id", store.id).maybeSingle(),
      listStorePages(admin, store.id),
    ]);
    console.log(JSON.stringify({
      store,
      logoUrl: storeRow?.logo_url || null,
      themeCode: themeRow?.theme_code || "core",
      themeSettings: themeRow?.theme_settings || null,
      pages,
    }, null, 2));
    return;
  }

  if (cmd === "pages:list") {
    const pages = await listStorePages(admin, store.id);
    for (const p of pages) {
      console.log(`${p.slug} | "${p.title}" | published=${p.is_published} | header=${p.show_in_header} | footer=${p.show_in_footer}`);
    }
    return;
  }

  if (cmd === "pages:add") {
    const title = getArg(rest, "--title") || "";
    const slug = getArg(rest, "--slug") || "";
    const filePath = getArg(rest, "--file");
    if (!title || !slug || !filePath) {
      console.error("pages:add requires --title, --slug, and --file");
      process.exit(1);
    }
    const content = fs.readFileSync(path.resolve(filePath), "utf8");
    const result = await addStorePage(admin, {
      storeId: store.id,
      title,
      slug,
      content,
      showInHeader: rest.includes("--header"),
      showInFooter: rest.includes("--footer"),
      isPublished: !rest.includes("--draft"),
      dryRun,
      actorId,
      actorLabel: "orion-cli",
    });
    console.log(dryRun ? "[DRY RUN]" : "[APPLIED]", JSON.stringify(result, null, 2));
    console.log(`Live URL: ${store.liveUrl}/${slug.replace(/^\/+/, "")}`);
    return;
  }

  if (cmd === "pages:update") {
    const slug = rest[1];
    if (!slug) {
      console.error("pages:update requires <subdomain> <slug>");
      process.exit(1);
    }
    const title = getArg(rest, "--title");
    const filePath = getArg(rest, "--file");
    const content = filePath ? fs.readFileSync(path.resolve(filePath), "utf8") : undefined;
    const isPublished = rest.includes("--publish") ? true : rest.includes("--draft") ? false : undefined;
    const result = await updateStorePage(admin, {
      storeId: store.id,
      slug,
      title,
      content,
      isPublished,
      dryRun,
      actorId,
      actorLabel: "orion-cli",
    });
    console.log(dryRun ? "[DRY RUN]" : "[APPLIED]", JSON.stringify({ before: result.before?.title, after: result.after?.title }, null, 2));
    console.log(`Live URL: ${store.liveUrl}/${slug.replace(/^\/+/, "")}`);
    return;
  }

  if (cmd === "pages:unpublish") {
    const slug = rest[1];
    if (!slug) {
      console.error("pages:unpublish requires <subdomain> <slug>");
      process.exit(1);
    }
    const result = await updateStorePage(admin, {
      storeId: store.id,
      slug,
      isPublished: false,
      dryRun,
      actorId,
      actorLabel: "orion-cli",
    });
    console.log(dryRun ? "[DRY RUN]" : "[APPLIED]", `Unpublished /${slug} (published: ${result.before?.is_published} -> false)`);
    return;
  }

  if (cmd === "theme:set") {
    const assignments: Record<string, string> = {};
    for (const arg of rest.slice(1)) {
      if (arg === "--apply") continue;
      const eq = arg.indexOf("=");
      if (eq === -1) continue;
      assignments[arg.slice(0, eq)] = arg.slice(eq + 1);
    }
    if (Object.keys(assignments).length === 0) {
      console.error("theme:set requires at least one key=value assignment (e.g. tokens.accent=#C0392B)");
      process.exit(1);
    }
    const result = await setStoreThemeFields(admin, {
      storeId: store.id,
      assignments,
      dryRun,
      actorId,
      actorLabel: "orion-cli",
    });
    console.log(dryRun ? "[DRY RUN]" : "[APPLIED]", JSON.stringify(result, null, 2));
    console.log(`Live URL: ${store.liveUrl}`);
    return;
  }

  if (cmd === "asset:upload") {
    const filePath = rest[1];
    const field = getArg(rest, "--field") || "logo";
    if (!filePath) {
      console.error("asset:upload requires <subdomain> <file> --field logo|hero|hero_mobile");
      process.exit(1);
    }
    const abs = path.resolve(filePath);
    const ext = path.extname(abs).toLowerCase();
    const contentType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const buffer = fs.readFileSync(abs);
    validateStoreAsset({ field, buffer, contentType });

    if (dryRun) {
      console.log(`[DRY RUN] Would upload ${abs} (${buffer.byteLength} bytes, ${contentType}) to field "${field}" on ${store.subdomain}`);
      return;
    }

    const uploaded = await uploadStoreAsset(admin, {
      storeId: store.id,
      field,
      buffer,
      contentType,
    });
    if (field === "logo") {
      const { error: logoErr } = await admin
        .from("stores")
        .update({ logo_url: uploaded.url })
        .eq("id", store.id);
      if (logoErr) throw logoErr;
    } else {
      const heroKey = field === "hero_mobile" ? "sections.hero.mobileImage" : "sections.hero.desktopImage";
      await setStoreThemeFields(admin, {
        storeId: store.id,
        assignments: { [heroKey]: uploaded.url, "sections.hero.enabled": "true" },
        dryRun: false,
        actorId,
        actorLabel: "orion-cli",
      });
    }
    await logStoreAction(admin, {
      store_id: store.id,
      action: "cli_asset_uploaded",
      details: { actor: "orion-cli", field, url: uploaded.url },
      performed_by: actorId,
    });
    console.log("[APPLIED]", uploaded);
    console.log(`Live URL: ${store.liveUrl}`);
    return;
  }

  if (cmd === "message") {
    const text = rest[1];
    if (!text) {
      console.error("message requires <subdomain> \"<text>\"");
      process.exit(1);
    }
    if (dryRun) {
      console.log(`[DRY RUN] Would post admin message to ${store.subdomain}: "${text}"`);
      return;
    }
    const { data: vf } = await admin
      .from("vision_forms")
      .select("id")
      .eq("store_id", store.id)
      .limit(1)
      .maybeSingle();

    const { error } = await admin.from("project_notes").insert({
      store_id: store.id,
      vision_form_id: vf?.id ?? null,
      sender_role: "admin",
      sender_id: actorId,
      message: text,
      is_read: false,
    });
    if (error) throw error;
    await logStoreAction(admin, {
      store_id: store.id,
      action: "cli_message_posted",
      details: { actor: "orion-cli", message: text },
      performed_by: actorId,
    });
    console.log(`[APPLIED] Posted message to ${store.subdomain}.`);
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
