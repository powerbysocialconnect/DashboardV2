/**
 * Prepares smaller WebP copies (-w640.webp, -w1080.webp) for existing live
 * STALL photos in the Supabase `products` bucket.
 *
 * SAFETY:
 * - Defaults to --dry-run (reads only, uploads nothing, updates nothing).
 * - Only touches stall stores (never Store/marketplace stores).
 * - Supports --store <id> to run on a single stall first (e.g. La Famous).
 * - Writes a JSON backup of old/new image_url & image_urls before updating.
 * - Re-reads each row right before updating and skips it if the owner edited it.
 * - Keeps original photos in storage (never deletes them).
 * - Supports --restore <backup.json> to revert product URLs to their originals.
 * - Pass --apply ONLY after explicit founder approval.
 *
 * Usage:
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --dry-run
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --dry-run --store <store_id>
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --apply --store <store_id> [--backup file.json]
 *   npx tsx scripts/backfill-stall-photo-sizes.ts --restore <backup.json>
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { isStallStore } from "../lib/stalls/plans";
import {
  STALL_PHOTO_CACHE_CONTROL,
  STALL_PHOTO_VARIANT_WIDTHS,
  hasStallPhotoVariants,
  stallPhotoVariantPath,
} from "../lib/stalls/photoVariants";

function getArgValue(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return null;
  const val = process.argv[idx + 1];
  return val && !val.startsWith("--") ? val : null;
}

const apply = process.argv.includes("--apply");
const restoreFile = getArgValue("--restore");
const onlyStoreId = getArgValue("--store");
const backupFileArg = getArgValue("--backup");

if (apply && restoreFile) {
  console.error("Cannot combine --apply and --restore");
  process.exit(1);
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PAGE_SIZE = 500;
const PUBLIC_PREFIX = "/storage/v1/object/public/products/";

if (!supabaseUrl || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

interface BackupEntry {
  id: string;
  storeId: string | null;
  oldImageUrl: string | null;
  newImageUrl: string | null;
  oldImageUrls: string[] | null;
  newImageUrls: string[] | null;
}

interface ProductRow {
  id: string;
  store_id: string | null;
  image_url: string | null;
  image_urls: string[] | null;
  item_option_photos?: unknown;
}

function sameUrls(
  aUrl: string | null,
  aArr: string[] | null,
  bUrl: string | null,
  bArr: string[] | null
): boolean {
  return aUrl === bUrl && JSON.stringify(aArr ?? null) === JSON.stringify(bArr ?? null);
}

async function fetchStallStoreIds(): Promise<string[]> {
  let query = admin
    .from("stores")
    .select("id, lane, current_plan_name, branding");
  if (onlyStoreId) {
    query = query.eq("id", onlyStoreId);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).filter((s) => isStallStore(s)).map((s) => s.id as string);
}

async function fetchProductsForStores(storeIds: string[]): Promise<ProductRow[]> {
  if (storeIds.length === 0) return [];
  const rows: ProductRow[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("products")
      .select("id, store_id, image_url, image_urls, item_option_photos")
      .in("store_id", storeIds)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...(data as ProductRow[]));
    if (data.length < PAGE_SIZE) break;
  }

  return rows;
}

async function runRestore(filePath: string) {
  const abs = path.resolve(filePath);
  const raw = fs.readFileSync(abs, "utf8");
  const entries = JSON.parse(raw) as BackupEntry[];
  console.log(`Mode: RESTORE from ${abs} (${entries.length} rows)`);

  let restored = 0;
  let failed = 0;
  for (const entry of entries) {
    const { error } = await admin
      .from("products")
      .update({
        image_url: entry.oldImageUrl,
        image_urls: entry.oldImageUrls,
      })
      .eq("id", entry.id);
    if (error) {
      console.warn(`  restore failed for product ${entry.id}: ${error.message}`);
      failed++;
    } else {
      restored++;
    }
  }
  console.log(`Restore done. Restored rows: ${restored}, failed: ${failed}`);
}

function collectOptionPhotoUrls(value: unknown): string[] {
  const found: string[] = [];
  if (!value || typeof value !== "object") return found;
  const photos = (value as Record<string, unknown>).photos;
  if (!photos || typeof photos !== "object") return found;
  for (const arr of Object.values(photos as Record<string, unknown>)) {
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === "string") found.push(item);
      }
    }
  }
  return found;
}

async function measureUrlBytes(url: string): Promise<number | null> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok) {
      const len = Number(head.headers.get("content-length") ?? "");
      if (Number.isFinite(len) && len > 0) return len;
    }
    const get = await fetch(url);
    if (!get.ok) return null;
    const buf = Buffer.from(await get.arrayBuffer());
    return buf.length;
  } catch {
    return null;
  }
}

async function estimateVariantBytes(url: string): Promise<{
  orig: number;
  base1600: number;
  w1080: number;
  w640: number;
} | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const input = Buffer.from(await res.arrayBuffer());
    const [baseBuf, w1080Buf, w640Buf] = await Promise.all([
      sharp(input).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
      sharp(input).rotate().resize({ width: 1080, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
      sharp(input).rotate().resize({ width: 640, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
    ]);
    return {
      orig: input.length,
      base1600: baseBuf.length,
      w1080: w1080Buf.length,
      w640: w640Buf.length,
    };
  } catch {
    return null;
  }
}

async function checkExtraReferences(
  storeIds: string[],
  candidateUrls: Set<string>
): Promise<{ optionPhotoRefs: number; variantRefs: number; themeConfigRefs: number }> {
  let optionPhotoRefs = 0;
  let variantRefs = 0;
  let themeConfigRefs = 0;

  if (storeIds.length === 0 || candidateUrls.size === 0) {
    return { optionPhotoRefs, variantRefs, themeConfigRefs };
  }

  // Variants
  const { data: variants } = await admin
    .from("product_variants")
    .select("image_url, product_id")
    .not("image_url", "is", null)
    .limit(5000);
  for (const v of variants ?? []) {
    if (typeof v.image_url === "string" && candidateUrls.has(v.image_url)) {
      variantRefs++;
    }
  }

  // Theme configs
  const { data: configs } = await admin
    .from("store_theme_configs")
    .select("store_id, theme_settings, homepage_layout, draft_theme_settings, draft_homepage_layout")
    .in("store_id", storeIds);
  for (const cfg of configs ?? []) {
    const text = JSON.stringify({
      theme_settings: cfg.theme_settings ?? null,
      homepage_layout: cfg.homepage_layout ?? null,
      draft_theme_settings: cfg.draft_theme_settings ?? null,
      draft_homepage_layout: cfg.draft_homepage_layout ?? null,
    });
    for (const url of candidateUrls) {
      if (text.includes(url)) themeConfigRefs++;
    }
  }

  return { optionPhotoRefs, variantRefs, themeConfigRefs };
}

function fmtKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function run() {
  if (restoreFile) {
    await runRestore(restoreFile);
    return;
  }

  console.log(
    `Mode: ${apply ? "APPLY (will upload & update DB)" : "DRY-RUN (read-only)"} | Scope: ${
      onlyStoreId ? `stall ${onlyStoreId}` : "all stalls"
    }`
  );

  const stallStoreIds = await fetchStallStoreIds();
  if (stallStoreIds.length === 0) {
    console.log("No matching stall stores found.");
    return;
  }

  const products = await fetchProductsForStores(stallStoreIds);
  const allCandidateUrls = new Set<string>();
  let optionPhotoRefs = 0;

  let planned = 0;
  let uploaded = 0;
  let updatedRows = 0;
  let skippedChangedRows = 0;
  let failedImages = 0;
  let totalOrigBytes = 0;
  let totalBase1600Bytes = 0;
  let totalW1080Bytes = 0;
  let totalW640Bytes = 0;

  const backupEntries: BackupEntry[] = [];
  const backupPath = apply
    ? path.resolve(
        backupFileArg ?? `scripts/backfill-stall-photo-sizes-backup-${Date.now()}.json`
      )
    : null;

  for (const row of products) {
    const origImageUrl = typeof row.image_url === "string" ? row.image_url : null;
    const origImageUrls = Array.isArray(row.image_urls) ? [...row.image_urls] : null;

    const optionUrls = collectOptionPhotoUrls(row.item_option_photos);
    const candidates = new Set<string>();
    if (origImageUrl) candidates.add(origImageUrl);
    if (origImageUrls) {
      for (const u of origImageUrls) {
        if (typeof u === "string") candidates.add(u);
      }
    }

    for (const u of optionUrls) {
      if (u.includes(PUBLIC_PREFIX)) optionPhotoRefs++;
    }

    const replacements = new Map<string, string>();

    for (const url of candidates) {
      if (!url.includes(PUBLIC_PREFIX)) continue;
      if (hasStallPhotoVariants(url)) continue;
      const objectPath = url.split(PUBLIC_PREFIX)[1]?.split("?")[0];
      if (!objectPath || !/\.(webp|jpe?g|png)$/i.test(objectPath)) continue;

      allCandidateUrls.add(url);
      planned++;
      const newBasePath = objectPath.replace(/\.(webp|jpe?g|png)$/i, "-sz.webp");

      if (!apply) {
        const est = await estimateVariantBytes(url);
        if (est) {
          totalOrigBytes += est.orig;
          totalBase1600Bytes += est.base1600;
          totalW1080Bytes += est.w1080;
          totalW640Bytes += est.w640;
          console.log(
            `[DRY] ${objectPath}: ${fmtKb(est.orig)} -> 1600w ${fmtKb(est.base1600)}, 1080w ${fmtKb(
              est.w1080
            )}, 640w ${fmtKb(est.w640)}`
          );
        } else {
          const fallbackBytes = await measureUrlBytes(url);
          if (fallbackBytes) totalOrigBytes += fallbackBytes;
          console.log(`[DRY] ${objectPath} -> ${newBasePath} (+w640, +w1080)`);
        }
        continue;
      }

      console.log(`[APPLY] ${objectPath} -> ${newBasePath} (+w640, +w1080)`);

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
      // Original photos are NEVER deleted from storage.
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
      const {
        data: { publicUrl },
      } = admin.storage.from("products").getPublicUrl(newBasePath);
      replacements.set(url, publicUrl);
    }

    if (!apply || replacements.size === 0) continue;

    // Re-read just before updating so we never overwrite a concurrent owner edit.
    const { data: fresh, error: freshErr } = await admin
      .from("products")
      .select("image_url, image_urls")
      .eq("id", row.id)
      .maybeSingle();
    if (freshErr || !fresh) {
      console.warn(`  skipped product ${row.id}: could not re-read row`);
      skippedChangedRows++;
      continue;
    }
    const freshImageUrl = typeof fresh.image_url === "string" ? fresh.image_url : null;
    const freshImageUrls = Array.isArray(fresh.image_urls) ? fresh.image_urls : null;
    if (!sameUrls(origImageUrl, origImageUrls, freshImageUrl, freshImageUrls)) {
      console.warn(`  skipped product ${row.id}: photos changed while script ran`);
      skippedChangedRows++;
      continue;
    }

    const nextImageUrl = origImageUrl
      ? (replacements.get(origImageUrl) ?? origImageUrl)
      : origImageUrl;
    const nextImageUrls = origImageUrls
      ? origImageUrls.map((u) => (typeof u === "string" ? (replacements.get(u) ?? u) : u))
      : origImageUrls;

    const patch: Record<string, unknown> = {};
    if (nextImageUrl !== origImageUrl) patch.image_url = nextImageUrl;
    if (nextImageUrls && JSON.stringify(nextImageUrls) !== JSON.stringify(origImageUrls)) {
      patch.image_urls = nextImageUrls;
    }

    if (Object.keys(patch).length > 0) {
      backupEntries.push({
        id: row.id,
        storeId: row.store_id,
        oldImageUrl: origImageUrl,
        newImageUrl: nextImageUrl,
        oldImageUrls: origImageUrls,
        newImageUrls: nextImageUrls,
      });
      if (backupPath) {
        fs.writeFileSync(backupPath, JSON.stringify(backupEntries, null, 2), "utf8");
      }

      const { error: updErr } = await admin.from("products").update(patch).eq("id", row.id);
      if (updErr) {
        console.warn(`  DB update failed for product ${row.id}: ${updErr.message}`);
        failedImages += replacements.size;
      } else {
        updatedRows++;
      }
    }
  }

  const refs = await checkExtraReferences(stallStoreIds, allCandidateUrls);
  console.log(
    `Extra URL references found: item_option_photos=${optionPhotoRefs}, product_variants.image_url=${refs.variantRefs}, store_theme_configs=${refs.themeConfigRefs}`
  );
  if (!apply && totalOrigBytes > 0) {
    console.log(
      `Weight estimate: orig=${fmtKb(totalOrigBytes)} | 1600w=${fmtKb(
        totalBase1600Bytes
      )} | 1080w=${fmtKb(totalW1080Bytes)} | 640w=${fmtKb(totalW640Bytes)}`
    );
  }
  console.log(
    `Done. Stall stores: ${stallStoreIds.length}, products scanned: ${products.length}, planned images: ${planned}, uploaded objects: ${uploaded}, updated rows: ${updatedRows}, skipped changed rows: ${skippedChangedRows}, failed images: ${failedImages}${
      backupPath && backupEntries.length > 0 ? `, backup: ${backupPath}` : ""
    }`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
