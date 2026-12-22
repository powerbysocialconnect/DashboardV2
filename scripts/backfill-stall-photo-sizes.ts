/**
 * Prepares smaller WebP copies (-w640.webp, -w1080.webp) for existing live
 * stall photos in the Supabase `products` bucket.
 *
 * SAFETY: Defaults to --dry-run (reads only, uploads nothing, updates nothing).
 * Pass --apply ONLY after explicit founder approval.
 *
 * Usage:
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --dry-run
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --apply
 */
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import {
  STALL_PHOTO_CACHE_CONTROL,
  STALL_PHOTO_VARIANT_WIDTHS,
  hasStallPhotoVariants,
  stallPhotoVariantPath,
} from "../lib/stalls/photoVariants";

const apply = process.argv.includes("--apply");
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

async function run() {
  console.log(`Mode: ${apply ? "APPLY (will upload & update DB)" : "DRY-RUN (read-only)"}`);
  const { data: products, error } = await admin
    .from("products")
    .select("id, store_id, image_url, image_urls")
    .limit(500);
  if (error) throw error;

  let planned = 0;
  let uploaded = 0;

  for (const row of products ?? []) {
    const urls: string[] = Array.isArray(row.image_urls) ? row.image_urls : [];
    if (row.image_url && !urls.includes(row.image_url)) urls.unshift(row.image_url);

    for (const url of urls) {
      if (typeof url !== "string" || !url.includes("/storage/v1/object/public/products/")) continue;
      if (hasStallPhotoVariants(url)) continue;
      const objectPath = url.split("/storage/v1/object/public/products/")[1]?.split("?")[0];
      if (!objectPath || !/\.(webp|jpe?g|png)$/i.test(objectPath)) continue;
      planned++;
      const newBasePath = objectPath.replace(/\.(webp|jpe?g|png)$/i, "-sz.webp");
      console.log(`[${apply ? "APPLY" : "DRY"}] ${objectPath} -> ${newBasePath} (+w640, +w1080)`);
      if (!apply) continue;

      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`  skipped (HTTP ${res.status}): ${url}`);
        continue;
      }
      const input = Buffer.from(await res.arrayBuffer());
      const fullBuf = await sharp(input).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const { error: baseErr } = await admin.storage.from("products").upload(newBasePath, fullBuf, {
        contentType: "image/webp",
        cacheControl: STALL_PHOTO_CACHE_CONTROL,
        upsert: true,
      });
      if (baseErr) {
        console.warn(`  base upload failed: ${baseErr.message}`);
        continue;
      }
      uploaded++;
      for (const width of STALL_PHOTO_VARIANT_WIDTHS) {
        const variantPath = stallPhotoVariantPath(newBasePath, width);
        const buf = await sharp(input).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
        const { error: vErr } = await admin.storage.from("products").upload(variantPath, buf, {
          contentType: "image/webp",
          cacheControl: STALL_PHOTO_CACHE_CONTROL,
          upsert: true,
        });
        if (vErr) console.warn(`  variant ${variantPath} failed: ${vErr.message}`);
        else uploaded++;
      }
    }
  }
  console.log(`Done. Planned images: ${planned}, uploaded objects: ${uploaded}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
