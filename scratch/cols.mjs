import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
const env = Object.fromEntries(fs.readFileSync(".env.preview.local","utf8").split(/\r?\n/).filter(l=>l.includes("=")&&!l.startsWith("#")).map(l=>[l.slice(0,l.indexOf("=")),l.slice(l.indexOf("=")+1).replace(/^"|"$/g,"")]));
const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
for (const col of ["content_doc","content_json","nav_order","footer_order","seo_title","page_type"]) {
  const r = await c.from("store_pages").select(col).limit(1);
  console.log(col, r.error ? "MISSING: "+r.error.message : "ok");
}
