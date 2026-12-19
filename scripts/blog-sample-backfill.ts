/**
 * Gives existing sites the 3 sample blog posts, only when they have no posts at all.
 *
 * Usage (TEST database only):
 *   node --experimental-strip-types --import ./scripts/ts-test-register.mjs scripts/blog-sample-backfill.ts [subdomain] [--apply]
 * Without --apply it only lists what it would do. It refuses any database except pixeocommerce-test:
 * running it on the live database needs founder approval (supabase-live-migration-safety).
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { applySamplePosts } from "@/lib/blog/applySamplePosts";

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
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const query = db.from("stores").select("id, subdomain");
const { data: stores, error } = only ? await query.eq("subdomain", only) : await query;
if (error) throw new Error(error.message);
let given = 0;
for (const s of stores ?? []) {
  const { count } = await db.from("blog_posts").select("id", { head: true, count: "exact" }).eq("store_id", s.id);
  if (count) continue;
  if (!apply) {
    console.log("would add samples:", s.subdomain);
    continue;
  }
  const r = await applySamplePosts(db, s.id, { skipIfCategories: false });
  console.log(s.subdomain, r);
  given += r.created ? 1 : 0;
}
console.log(apply ? `done, ${given} sites got samples` : "dry run only, add --apply to write");
