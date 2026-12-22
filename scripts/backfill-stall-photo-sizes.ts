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
const PAGE_SIZE = 500;
const PUBLIC_PREFIX = "/storage/v1/object/public/products/";

if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

async function fetchAllProducts() {
  const rows: Array<{
    id: string;
    store_id: string | null;
    image_url: string | null;
    image_urls: string[] | null;
  }> = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("products")
      .select("id, store_id, image_url, image_urls")
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }

  return rows;
}

async function run() {
  console.log(`Mode: ${apply ? "APPLY (will upload & update DB)" : "DRY-RUN (read-only)"}`);
  const products = await fetchAllProducts();

  let planned = 0;
  let uploaded = 0;
  let updatedRows = 0;
  let failedImages = 0;

  for (const row of products) {
    const origImageUrl = typeof row.image_url === "string" ? row.image_url : null;
    const origImageUrls = Array.isArray(row.image_urls) ? [...row.image_urls] : null;

    const candidates = new Set<string>();
    if (origImageUrl) candidates.add(origImageUrl);
    if (origImageUrls) {
      for (const u of origImageUrls) {
        if (typeof u === "string") candidates.add(u);
      }
    }

    const replacements = new Map<string, string>();

    for (const url of candidates) {
      if (!url.includes(PUBLIC_PREFIX)) continue;
      if (hasStallPhotoVariants(url)) continue;
      const objectPath = url.split(PUBLIC_PREFIX)[1]?.split("?")[0];
      if (!objectPath || !/\.(webp|jpe?g|png)$/i.test(objectPath)) continue;

      planned++;
      const newBasePath = objectPath.replace(/\.(webp|jpe?g|png)$/i, "-sz.webp");
      console.log(`[${apply ? "APPLY" : "DRY"}] ${objectPath} -> ${newBasePath} (+w640, +w1080)`);
      if (!apply) continue;

      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`  skipped (HTTP ${res.status}): ${url}`);
        failedImages++;
        continue;
      }

      const input = Buffer.from(await res.arrayBuffer());
      const fullBuf = await sharp(input)
        .rotate()
        .resize({ width: 1600, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();

      const preparedVariants = await Promise.all(
        STALL_PHOTO_VARIANT_WIDTHS.map(async (width) => {
          const variantPath = stallPhotoVariantPath(newBasePath, width);
          const buf = await sharp(input)
            .rotate()
            .resize({ width, withoutEnlargement: true })
            .webp({ quality: 80 })
            .toBuffer();
          return { variantPath, buf };
        })
      );

      // Upload variants first so "-sz" base is only published when all siblings succeed.
      const uploadedPaths: string[] = [];
      let variantFailed = false;
      for (const { variantPath, buf } of preparedVariants) {
        const { error: vErr } = await admin.storage.from("products").upload(variantPath, buf, {
          contentType: "image/webp",
          cacheControl: STALL_PHOTO_CACHE_CONTROL,
          upsert: true,
        });
        if (vErr) {
          console.warn(`  variant ${variantPath} failed: ${vErr.message}`);
          variantFailed = true;
          break;
        }
        uploadedPaths.push(variantPath);
      }

      if (variantFailed) {
        if (uploadedPaths.length > 0) {
          await admin.storage.from("products").remove(uploadedPaths).catch(() => {});
        }
        failedImages++;
        continue;
      }

      const { error: baseErr } = await admin.storage.from("products").upload(newBasePath, fullBuf, {
        contentType: "image/webp",
        cacheControl: STALL_PHOTO_CACHE_CONTROL,
        upsert: true,
      });
      if (baseErr) {
        console.warn(`  base upload failed: ${baseErr.message}`);
        await admin.storage.from("products").remove(uploadedPaths).catch(() => {});
        failedImages++;
        continue;
      }

      uploaded += uploadedPaths.length + 1;
      const { data: { publicUrl } } = admin.storage.from("products").getPublicUrl(newBasePath);
      replacements.set(url, publicUrl);
    }

    if (!apply || replacements.size === 0) continue;

    const nextImageUrl = origImageUrl ? (replacements.get(origImageUrl) ?? origImageUrl) : origImageUrl;
    const nextImageUrls = origImageUrls
      ? origImageUrls.map((u) => (typeof u === "string" ? (replacements.get(u) ?? u) : u))
      : origImageUrls;

    const patch: Record<string, unknown> = {};
    if (nextImageUrl !== origImageUrl) patch.image_url = nextImageUrl;
    if (nextImageUrls && JSON.stringify(nextImageUrls) !== JSON.stringify(origImageUrls)) {
      patch.image_urls = nextImageUrls;
    }

    if (Object.keys(patch).length > 0) {
      const { error: updErr } = await admin.from("products").update(patch).eq("id", row.id);
      if (updErr) {
        console.warn(`  DB update failed for product ${row.id}: ${updErr.message}`);
        failedImages += replacements.size;
      } else {
        updatedRows++;
      }
    }
  }

  console.log(
    `Done. Products scanned: ${products.length}, planned images: ${planned}, uploaded objects: ${uploaded}, updated rows: ${updatedRows}, failed images: ${failedImages}`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
