/**
 * Gives existing Portfolio websites the 4 sample projects, only when they have no projects at all.
 *
 * Usage (TEST database only):
 *   node --experimental-strip-types --import ./scripts/ts-test-register.mjs scripts/portfolio-sample-backfill.ts [subdomain] [--apply]
 * Without --apply it only lists what it would do. Refuses any database except pixeocommerce-test.
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { applySampleProjects } from "@/lib/portfolio/applySampleProjects";

const TEST_REF = "cxxejzrxeqydygwxpalz";
const env: Record<string, string> = {};
for (const file of [".env.preview.local", ".env.local"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
    if (m && !(m[1] in env)) env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
if (!env.NEXT_PUBLIC_SUPABASE_URL?.includes(TEST_REF)) {
  console.error("Refusing to run: this is not the pixeocommerce-test database.");
  process.exit(2);
}

const apply = process.argv.includes("--apply");
const only = process.argv.slice(2).find((a) => !a.startsWith("--"));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const query = db.from("stores").select("id, subdomain");
const { data: stores, error } = only ? await query.eq("subdomain", only) : await query;
if (error) throw new Error(error.message);

let given = 0;
for (const s of stores ?? []) {
  const { data: cfg } = await db
    .from("store_theme_configs")
    .select("theme_code")
    .eq("store_id", s.id)
    .maybeSingle();
  if (cfg?.theme_code !== "portfolio" && cfg?.theme_code !== "groundwork") continue;

  const { count } = await db
    .from("store_projects")
    .select("id", { head: true, count: "exact" })
    .eq("store_id", s.id);
  if (count) continue;

  if (!apply) {
    console.log("would add sample projects:", s.subdomain);
    continue;
  }
  const r = await applySampleProjects(db, s.id, { themeCode: cfg.theme_code });
  console.log(s.subdomain, r);
  given += r.created ? 1 : 0;
}
console.log(apply ? `done, ${given} websites got sample projects` : "dry run only, add --apply to write");
