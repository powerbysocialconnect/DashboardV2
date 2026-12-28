import type { SupabaseClient } from "@supabase/supabase-js";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { CLAIMED_SAMPLE_COLUMNS, isQuotaError, SAMPLE_CLAIM_QUOTA_MESSAGE, shouldClearDemoFlag } from "@/lib/commerce/demoGuard";
import { slugifyHandle } from "./parsers";
import { deleteImportedImages, rehostImportImage } from "./imageRehost";
import type {
  ImportCheckSummary,
  ImportDuplicateMode,
  ImportFailedPhotoEntry,
  ImportMethod,
  NormalizedImportProduct,
  ParsedImportBundle,
} from "./types";

const STEP_BATCH_SIZE = 10;
const RUNNING_LOCK_STALE_MS = 60_000;
const MAX_TRACKED_FAILED_PHOTO_ENTRIES = 50;

export function readFailedPhotosFromSummary(summary: unknown): {
  failedPhotoCount: number;
  failedPhotos: ImportFailedPhotoEntry[];
} {
  if (!summary || typeof summary !== "object") {
    return { failedPhotoCount: 0, failedPhotos: [] };
  }
  const obj = summary as Record<string, unknown>;
  const rawList = Array.isArray(obj.failedPhotos) ? obj.failedPhotos : [];
  const failedPhotos: ImportFailedPhotoEntry[] = rawList
    .filter(
      (entry): entry is ImportFailedPhotoEntry =>
        Boolean(entry) &&
        typeof entry === "object" &&
        typeof (entry as ImportFailedPhotoEntry).productName === "string" &&
        typeof (entry as ImportFailedPhotoEntry).count === "number"
    )
    .slice(0, MAX_TRACKED_FAILED_PHOTO_ENTRIES);
  const failedPhotoCount =
    typeof obj.failedPhotoCount === "number" && obj.failedPhotoCount >= 0
      ? obj.failedPhotoCount
      : failedPhotos.reduce((sum, item) => sum + item.count, 0);
  return { failedPhotoCount, failedPhotos };
}

/**
 * Pure helper for building the safe update payload when duplicateMode === "update".
 * Intentionally omits status, active, visibility, category_id, image_url, image_urls,
 * and variants so updating an existing product never unpublishes a live product, never
 * points it at import-owned categories/storage files that Undo might delete, and never
 * wipes variants tied to orders.
 */
export function buildImportProductUpdateFields(prod: NormalizedImportProduct) {
  return {
    name: prod.name,
    description: prod.description || null,
    price: prod.price,
    compare_at_price: prod.compareAtPrice ?? null,
    sale_price: prod.salePrice ?? null,
    stock: prod.stock,
    sku: prod.sku ?? null,
    barcode: prod.barcode ?? null,
    brand: prod.brand ?? null,
    tags: prod.tags,
    weight: prod.weight ?? null,
    track_inventory: prod.trackInventory,
    meta_title: prod.metaTitle ?? null,
    meta_description: prod.metaDescription ?? null,
  };
}

/** The update for a row that already exists. A sample the file really changes becomes the owner's own product. */
export function importUpdateForRow(existing: Record<string, unknown>, prod: NormalizedImportProduct) {
  const fields = buildImportProductUpdateFields(prod);
  const claims = existing.is_demo === true && shouldClearDemoFlag(existing, fields);
  return { fields: claims ? { ...fields, ...CLAIMED_SAMPLE_COLUMNS } : fields, claims };
}

/**
 * Pure helper for building the insert payload for a newly imported product.
 */
export function buildImportProductInsertFields(
  prod: NormalizedImportProduct,
  categoryIds: string[],
  rehostedImages: string[],
  publishImmediately: boolean
) {
  return {
    name: prod.name,
    description: prod.description || null,
    price: prod.price,
    compare_at_price: prod.compareAtPrice ?? null,
    sale_price: prod.salePrice ?? null,
    stock: prod.stock,
    sku: prod.sku ?? null,
    barcode: prod.barcode ?? null,
    brand: prod.brand ?? null,
    product_type: "physical" as const,
    tags: prod.tags,
    weight: prod.weight ?? null,
    track_inventory: prod.trackInventory,
    status: publishImmediately ? "active" : "draft",
    active: publishImmediately,
    visibility: "visible",
    meta_title: prod.metaTitle ?? null,
    meta_description: prod.metaDescription ?? null,
    category_id: categoryIds[0] ?? null,
    image_url: rehostedImages[0] ?? null,
    image_urls: rehostedImages,
    variants: null,
  };
}

export function buildPlanCapCheck(opts: {
  maxProducts: number | null;
  currentProducts: number;
  incomingProducts: number;
}) {
  if (opts.maxProducts === null) {
    return {
      maxProducts: null,
      currentProducts: opts.currentProducts,
      remainingSlots: null,
      exceedsCap: false,
      message: null,
    };
  }
  const remainingSlots = Math.max(0, opts.maxProducts - opts.currentProducts);
  const exceedsCap = opts.incomingProducts > remainingSlots;
  const message = exceedsCap
    ? remainingSlots === 0
      ? `Your plan fits ${opts.maxProducts} products and your store already has ${opts.currentProducts}. Upgrade your plan to import more.`
      : `Your plan fits ${opts.maxProducts} products (${remainingSlots} spaces left); ${opts.incomingProducts} found. Import the first ${remainingSlots} or upgrade.`
    : null;

  return {
    maxProducts: opts.maxProducts,
    currentProducts: opts.currentProducts,
    remainingSlots,
    exceedsCap,
    message,
  };
}

/**
 * Stages a parsed import in `store_imports` + `store_import_items` and returns the
 * Check-step summary (counts, 5 preview cards, duplicates, plan product cap, warnings).
 */
export async function stageStoreImportCheck(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    actorUserId: string;
    method: ImportMethod;
    bundle: ParsedImportBundle;
    sourceUrl?: string | null;
    fileName?: string | null;
  }
): Promise<ImportCheckSummary> {
  const [{ data: store }, { data: existingProducts }] = await Promise.all([
    admin
      .from("stores")
      .select("id, current_plan_name, currency")
      .eq("id", opts.storeId)
      .single(),
    admin
      .from("products")
      .select("id, sku, handle")
      .eq("store_id", opts.storeId),
  ]);

  const entitlements = await getStoreEntitlements(
    admin,
    opts.storeId,
    resolveStorePlan(store ?? {}).slug
  );

  const existingSkus = new Set<string>();
  const existingHandles = new Set<string>();
  for (const p of (existingProducts ?? []) as Array<{ sku?: string | null; handle?: string | null }>) {
    if (p.sku?.trim()) existingSkus.add(p.sku.trim().toLowerCase());
    if (p.handle?.trim()) existingHandles.add(p.handle.trim().toLowerCase());
  }

  let duplicateCount = 0;
  let imageCount = 0;
  for (const p of opts.bundle.products) {
    imageCount += p.imageUrls.length;
    const skuHit = p.sku && existingSkus.has(p.sku.toLowerCase());
    const handleHit = p.handle && existingHandles.has(p.handle.toLowerCase());
    if (skuHit || handleHit) duplicateCount += 1;
  }

  const planLimit = buildPlanCapCheck({
    maxProducts: entitlements.maxProducts,
    currentProducts: (existingProducts ?? []).length,
    incomingProducts: opts.bundle.products.length,
  });

  const storeCurrency = ((store as { currency?: string | null } | null)?.currency || "GBP").toUpperCase();
  const currencyWarning =
    opts.bundle.sourceCurrency && opts.bundle.sourceCurrency.toUpperCase() !== storeCurrency
      ? `Your export uses ${opts.bundle.sourceCurrency.toUpperCase()}, while your store uses ${storeCurrency}. Prices will be imported as numbers without currency conversion.`
      : null;

  const warnings = [...opts.bundle.warnings];
  if (currencyWarning) warnings.push(currencyWarning);

  const previewCards = opts.bundle.products.slice(0, 5).map((p) => ({
    externalKey: p.externalKey,
    name: p.name,
    price: p.price,
    imageUrl: p.imageUrls[0] ?? null,
    category: p.categories[0] ?? null,
    variantCount: p.variants.length,
  }));

  const { data: impRow, error: impErr } = await admin
    .from("store_imports")
    .insert({
      store_id: opts.storeId,
      source: opts.bundle.source,
      method: opts.method,
      status: "ready",
      source_url: opts.sourceUrl ?? null,
      file_name: opts.fileName ?? null,
      total_items: opts.bundle.products.length,
      warnings,
      summary: {
        categoryCount: opts.bundle.categories.length,
        imageCount,
        duplicateCount,
        planLimit,
        currencyWarning,
      },
      created_by: opts.actorUserId,
    })
    .select("id")
    .single();

  if (impErr || !impRow) {
    throw new Error(impErr?.message || "Failed to create import job.");
  }

  // Stage items in batches of 200 to stay well within PostgREST payload size
  const seenKeys = new Set<string>();
  const itemRows = opts.bundle.products.map((prod, idx) => {
    let key = prod.externalKey || `row-${idx + 1}`;
    if (seenKeys.has(key)) {
      key = `${key}-${idx + 1}`;
    }
    seenKeys.add(key);
    return {
      import_id: impRow.id,
      store_id: opts.storeId,
      position: idx,
      external_key: key,
      item_type: "product",
      status: "pending",
      payload: prod,
    };
  });

  for (let i = 0; i < itemRows.length; i += 200) {
    const chunk = itemRows.slice(i, i + 200);
    const { error: itemErr } = await admin.from("store_import_items").insert(chunk);
    if (itemErr) {
      throw new Error(`Failed to stage import items: ${itemErr.message}`);
    }
  }

  return {
    importId: impRow.id,
    source: opts.bundle.source,
    method: opts.method,
    storeCurrency,
    productCount: opts.bundle.products.length,
    categoryCount: opts.bundle.categories.length,
    imageCount,
    duplicateCount,
    planLimit,
    currencyWarning,
    warnings,
    previewCards,
    detectedHeaders: opts.bundle.detectedHeaders,
  };
}

async function ensureCategoryPath(
  admin: SupabaseClient,
  storeId: string,
  importId: string,
  categoryPath: string,
  cache: Map<string, string>
): Promise<string | null> {
  const segments = categoryPath
    .split(">")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return null;

  let parentId: string | null = null;
  let runningKey = "";

  for (const seg of segments) {
    const slug = slugifyHandle(seg);
    runningKey = runningKey ? `${runningKey}>${slug}` : slug;
    const cached = cache.get(runningKey);
    if (cached) {
      parentId = cached;
      continue;
    }

    const { data: existing } = await admin
      .from("categories")
      .select("id")
      .eq("store_id", storeId)
      .ilike("name", seg)
      .maybeSingle();

    if (existing?.id) {
      cache.set(runningKey, existing.id);
      parentId = existing.id;
      continue;
    }

    const { data: created, error } = await admin
      .from("categories")
      .insert({
        store_id: storeId,
        name: seg,
        slug,
        active: true,
        parent_id: parentId,
        import_id: importId,
      })
      .select("id")
      .single();

    if (error || !created) {
      // Handle race or slug conflict by looking up by slug
      const { data: bySlug } = await admin
        .from("categories")
        .select("id")
        .eq("store_id", storeId)
        .eq("slug", slug)
        .maybeSingle();
      if (bySlug?.id) {
        cache.set(runningKey, bySlug.id);
        parentId = bySlug.id;
        continue;
      }
      return parentId;
    }

    cache.set(runningKey, created.id);
    parentId = created.id;
  }

  return parentId;
}

/**
 * Processes the next chunk (up to 10 pending items) of a staged store import.
 * Idempotent per item; safe to pause and resume if the owner closes the tab.
 */
export async function runStoreImportStep(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    importId: string;
    isAdmin: boolean;
    duplicateMode?: ImportDuplicateMode;
    publishImmediately?: boolean;
    maxItemsToImport?: number | null;
  }
) {
  const { data: imp, error: impErr } = await admin
    .from("store_imports")
    .select("*")
    .eq("id", opts.importId)
    .eq("store_id", opts.storeId)
    .maybeSingle();

  if (impErr || !imp) {
    return { ok: false as const, status: 404, error: "Import job not found." };
  }

  const existingSummary =
    imp.summary && typeof imp.summary === "object"
      ? (imp.summary as Record<string, unknown>)
      : {};
  const existingFailedPhotoState = readFailedPhotosFromSummary(existingSummary);

  if (imp.status === "completed" || imp.status === "undone") {
    return {
      ok: true as const,
      done: true,
      status: imp.status,
      processed: imp.processed_items,
      total: imp.total_items,
      createdCount: imp.created_count,
      updatedCount: imp.updated_count,
      skippedCount: imp.skipped_count,
      failedCount: imp.failed_count,
      imagesUploaded: imp.images_uploaded,
      failedPhotoCount: existingFailedPhotoState.failedPhotoCount,
      failedPhotos: existingFailedPhotoState.failedPhotos,
      redirectsCreated: imp.redirects_created,
      failedItems: [],
    };
  }

  const duplicateMode: ImportDuplicateMode = opts.duplicateMode ?? imp.duplicate_mode ?? "skip";
  const publishImmediately =
    opts.publishImmediately !== undefined ? opts.publishImmediately : Boolean(imp.publish_immediately);

  // Atomic step lock: prevent two tabs from running the same import chunk concurrently.
  // Allows taking over if a previous tab crashed and left status='running' for > 60s.
  const staleCutoff = new Date(Date.now() - RUNNING_LOCK_STALE_MS).toISOString();
  const { data: claimed, error: lockErr } = await admin
    .from("store_imports")
    .update({
      status: "running",
      duplicate_mode: duplicateMode,
      publish_immediately: publishImmediately,
      started_at: imp.started_at ?? new Date().toISOString(),
    })
    .eq("id", opts.importId)
    .eq("store_id", opts.storeId)
    .or(`status.neq.running,updated_at.lt.${staleCutoff}`)
    .select("id")
    .maybeSingle();

  if (lockErr || !claimed) {
    return {
      ok: false as const,
      status: 409,
      error: "This import is already running in another tab. Wait a moment and try again.",
    };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, current_plan_name")
    .eq("id", opts.storeId)
    .single();
  const entitlements = await getStoreEntitlements(
    admin,
    opts.storeId,
    resolveStorePlan(store ?? {}).slug
  );

  // Respect optional maxItemsToImport cap (e.g. "Import the first N" when plan cap exceeded)
  const remainingCap =
    typeof opts.maxItemsToImport === "number" && opts.maxItemsToImport > 0
      ? Math.max(0, opts.maxItemsToImport - (imp.created_count + imp.updated_count))
      : null;

  const batchLimit = remainingCap !== null ? Math.min(STEP_BATCH_SIZE, remainingCap) : STEP_BATCH_SIZE;

  const { data: pendingItems } =
    batchLimit > 0
      ? await admin
          .from("store_import_items")
          .select("id, position, external_key, payload")
          .eq("import_id", opts.importId)
          .eq("status", "pending")
          .order("position", { ascending: true })
          .limit(batchLimit)
      : { data: [] };

  const items = (pendingItems ?? []) as Array<{
    id: string;
    position: number;
    external_key: string;
    payload: NormalizedImportProduct;
  }>;

  if (items.length === 0) {
    // Mark remaining pending items skipped if capped
    if (remainingCap === 0) {
      await admin
        .from("store_import_items")
        .update({ status: "skipped", error_message: "Skipped due to plan product limit." })
        .eq("import_id", opts.importId)
        .eq("status", "pending");
    }

    const { data: failedRows } = await admin
      .from("store_import_items")
      .select("id, external_key, error_message, payload")
      .eq("import_id", opts.importId)
      .eq("status", "failed")
      .limit(50);

    await admin
      .from("store_imports")
      .update({ status: "completed", finished_at: new Date().toISOString() })
      .eq("id", opts.importId);

    return {
      ok: true as const,
      done: true,
      status: "completed",
      processed: imp.processed_items,
      total: imp.total_items,
      createdCount: imp.created_count,
      updatedCount: imp.updated_count,
      skippedCount: imp.skipped_count,
      failedCount: imp.failed_count,
      imagesUploaded: imp.images_uploaded,
      failedPhotoCount: existingFailedPhotoState.failedPhotoCount,
      failedPhotos: existingFailedPhotoState.failedPhotos,
      redirectsCreated: imp.redirects_created,
      failedItems: (failedRows ?? []).map((f: { id: string; external_key: string; error_message: string | null; payload: { name?: string } }) => ({
        id: f.id,
        name: f.payload?.name || f.external_key,
        reason: f.error_message || "Could not import this product.",
      })),
    };
  }

  let createdDelta = 0;
  let updatedDelta = 0;
  let skippedDelta = 0;
  let failedDelta = 0;
  let imagesDelta = 0;
  let failedPhotosDelta = 0;
  const newFailedPhotos: ImportFailedPhotoEntry[] = [];
  let redirectsDelta = 0;
  let quotaPaused = false;

  const categoryCache = new Map<string, string>();
  const imageCache = new Map<string, string>();

  for (const item of items) {
    const prod = item.payload;
    try {
      // Duplicate check: SKU first, then handle
      let existingId: string | null = null;
      if (prod.sku) {
        const { data: bySku } = await admin
          .from("products")
          .select("id")
          .eq("store_id", opts.storeId)
          .eq("sku", prod.sku)
          .maybeSingle();
        if (bySku?.id) existingId = bySku.id;
      }
      if (!existingId && prod.handle) {
        const { data: byHandle } = await admin
          .from("products")
          .select("id")
          .eq("store_id", opts.storeId)
          .eq("handle", prod.handle)
          .maybeSingle();
        if (byHandle?.id) existingId = byHandle.id;
      }

      if (existingId && duplicateMode === "skip") {
        await admin
          .from("store_import_items")
          .update({ status: "skipped", created_entity_id: existingId })
          .eq("id", item.id);
        skippedDelta += 1;
        continue;
      }

      const isUpdatingExisting = Boolean(existingId && duplicateMode === "update");

      // Re-host images into store-images bucket only for NEW products.
      // Existing products keep their own images so Undo can never break them.
      const rehostedImages: string[] = [];
      let productFailedPhotos = 0;
      if (!isUpdatingExisting) {
        for (const srcUrl of prod.imageUrls.slice(0, 10)) {
          const res = await rehostImportImage(admin, {
            storeId: opts.storeId,
            importId: opts.importId,
            sourceUrl: srcUrl,
            planSlug: entitlements.planSlug,
            enforceStorageQuota: !opts.isAdmin,
            uploadedCache: imageCache,
          });
          if (res.ok) {
            rehostedImages.push(res.url);
            if (!res.deduped) imagesDelta += 1;
          } else if (res.quotaExceeded) {
            quotaPaused = true;
            break;
          } else {
            productFailedPhotos += 1;
          }
        }
      }

      if (quotaPaused) {
        await admin
          .from("store_imports")
          .update({ status: "paused" })
          .eq("id", opts.importId);
        break;
      }

      if (productFailedPhotos > 0) {
        failedPhotosDelta += productFailedPhotos;
        newFailedPhotos.push({ productName: prod.name, count: productFailedPhotos });
      }

      // Resolve / create categories only for NEW products (skip on update so Undo can never
      // remove categories that an existing owner product was pointed at).
      const categoryIds: string[] = [];
      if (!isUpdatingExisting) {
        for (const catPath of prod.categories) {
          const catId = await ensureCategoryPath(
            admin,
            opts.storeId,
            opts.importId,
            catPath,
            categoryCache
          );
          if (catId && !categoryIds.includes(catId)) {
            categoryIds.push(catId);
          }
        }
      }

      let productId: string;
      let finalHandle: string | null = prod.handle ?? null;

      if (isUpdatingExisting && existingId) {
        const { data: existing, error: readErr } = await admin
          .from("products")
          .select("*")
          .eq("id", existingId)
          .eq("store_id", opts.storeId)
          .single();
        if (readErr || !existing) throw new Error(readErr?.message || "Failed to update product.");
        const { fields: updateFields, claims } = importUpdateForRow(existing, prod);
        const { data: updated, error: updErr } = await admin
          .from("products")
          .update(updateFields)
          .eq("id", existingId)
          .eq("store_id", opts.storeId)
          .select("id, handle")
          .single();
        if (claims && isQuotaError(updErr)) throw new Error(SAMPLE_CLAIM_QUOTA_MESSAGE);
        if (updErr || !updated) throw new Error(updErr?.message || "Failed to update product.");
        productId = updated.id;
        finalHandle = updated.handle ?? finalHandle;
        updatedDelta += 1;
      } else {
        const insertFields = buildImportProductInsertFields(
          prod,
          categoryIds,
          rehostedImages,
          publishImmediately
        );
        const { data: created, error: insErr } = await admin
          .from("products")
          .insert({
            store_id: opts.storeId,
            handle: prod.handle ?? null,
            import_id: opts.importId,
            ...insertFields,
          })
          .select("id, handle")
          .single();
        if (insErr || !created) {
          throw new Error(insErr?.message || "Failed to create product.");
        }
        productId = created.id;
        finalHandle = created.handle ?? finalHandle;
        createdDelta += 1;
      }

      // Sync product_categories only for newly created products
      if (!isUpdatingExisting && categoryIds.length > 0) {
        await admin.from("product_categories").delete().eq("product_id", productId);
        await admin.from("product_categories").insert(
          categoryIds.map((catId) => ({ product_id: productId, category_id: catId }))
        );
      }

      // Save relational options + variants atomically via existing save_product_variants RPC
      // Skip on update so existing products that may have orders never lose their variants.
      if (!isUpdatingExisting && prod.options.length > 0 && prod.variants.length > 0) {
        const pGroups = prod.options.map((o) => ({
          name: o.name,
          attribute_id: null,
          values: o.values.map((v) => ({ value: v, attribute_value_id: null })),
        }));
        const pVariants = prod.variants.map((v) => ({
          options: v.options,
          sku: v.sku ?? null,
          price: v.price,
          compare_at_price: v.compareAtPrice ?? null,
          sale_price: v.salePrice ?? null,
          stock: v.stock,
          image_url: v.imageUrl ? imageCache.get(v.imageUrl) ?? null : null,
          active: true,
          is_default: Boolean(v.isDefault),
          barcode: v.barcode ?? null,
          weight: v.weight ?? null,
        }));

        const { error: varErr } = await admin.rpc("save_product_variants", {
          p_product_id: productId,
          p_groups: pGroups,
          p_variants: pVariants,
        });
        if (varErr) {
          throw new Error(`Product saved, but variants failed: ${varErr.message}`);
        }
      }

      // Create automatic old-link redirects (/products/<old> -> /product/<new>)
      if (finalHandle && prod.oldPaths.length > 0) {
        const toPath = `/product/${finalHandle}`;
        for (const fromPath of prod.oldPaths) {
          if (!fromPath.startsWith("/") || fromPath === toPath) continue;
          const { error: redErr } = await admin.from("store_redirects").upsert(
            {
              store_id: opts.storeId,
              from_path: fromPath,
              to_path: toPath,
              import_id: opts.importId,
            },
            { onConflict: "store_id,from_path", ignoreDuplicates: true }
          );
          if (!redErr) redirectsDelta += 1;
        }
      }

      await admin
        .from("store_import_items")
        .update({
          status: existingId ? "updated" : "created",
          created_entity_id: productId,
          error_message: null,
        })
        .eq("id", item.id);
    } catch (err: unknown) {
      failedDelta += 1;
      await admin
        .from("store_import_items")
        .update({
          status: "failed",
          error_message: err instanceof Error ? err.message : "Could not import this product.",
        })
        .eq("id", item.id);
    }
  }

  const nextProcessed =
    imp.processed_items + createdDelta + updatedDelta + skippedDelta + failedDelta;
  const { count: remainingCount } = await admin
    .from("store_import_items")
    .select("id", { count: "exact", head: true })
    .eq("import_id", opts.importId)
    .eq("status", "pending");

  const done = !quotaPaused && (remainingCount ?? 0) === 0;
  // Release the running lock to "paused" between chunks so the next step call can claim it
  // and so PausedImportBanner detects an unfinished import if the owner closes the tab.
  const nextStatus = done ? "completed" : "paused";

  const nextFailedPhotoCount = existingFailedPhotoState.failedPhotoCount + failedPhotosDelta;
  const nextFailedPhotos = [...existingFailedPhotoState.failedPhotos, ...newFailedPhotos].slice(
    0,
    MAX_TRACKED_FAILED_PHOTO_ENTRIES
  );
  const nextSummary =
    failedPhotosDelta > 0
      ? {
          ...existingSummary,
          failedPhotoCount: nextFailedPhotoCount,
          failedPhotos: nextFailedPhotos,
        }
      : existingSummary;

  await admin
    .from("store_imports")
    .update({
      status: nextStatus,
      processed_items: nextProcessed,
      created_count: imp.created_count + createdDelta,
      updated_count: imp.updated_count + updatedDelta,
      skipped_count: imp.skipped_count + skippedDelta,
      failed_count: imp.failed_count + failedDelta,
      images_uploaded: imp.images_uploaded + imagesDelta,
      redirects_created: imp.redirects_created + redirectsDelta,
      ...(failedPhotosDelta > 0 ? { summary: nextSummary } : {}),
      ...(done ? { finished_at: new Date().toISOString() } : {}),
    })
    .eq("id", opts.importId);

  const { data: failedRows } = done
    ? await admin
        .from("store_import_items")
        .select("id, external_key, error_message, payload")
        .eq("import_id", opts.importId)
        .eq("status", "failed")
        .limit(50)
    : { data: [] };

  return {
    ok: true as const,
    done,
    pausedByQuota: quotaPaused,
    status: nextStatus,
    processed: nextProcessed,
    total: imp.total_items,
    createdCount: imp.created_count + createdDelta,
    updatedCount: imp.updated_count + updatedDelta,
    skippedCount: imp.skipped_count + skippedDelta,
    failedCount: imp.failed_count + failedDelta,
    imagesUploaded: imp.images_uploaded + imagesDelta,
    failedPhotoCount: nextFailedPhotoCount,
    failedPhotos: nextFailedPhotos,
    redirectsCreated: imp.redirects_created + redirectsDelta,
    failedItems: (failedRows ?? []).map((f: { id: string; external_key: string; error_message: string | null; payload: { name?: string } }) => ({
      id: f.id,
      name: f.payload?.name || f.external_key,
      reason: f.error_message || "Could not import this product.",
    })),
  };
}

/**
 * Undoes an import: removes ONLY products, categories, redirects, and storage images
 * created by this import_id (never touches the owner's own items).
 * Checks every delete error; products tied to orders (FK 23503) are skipped and reported
 * clearly, and the import is marked "undone" only when every imported item was removed.
 */
export async function undoStoreImport(
  admin: SupabaseClient,
  opts: { storeId: string; importId: string }
) {
  const { data: imp, error: impErr } = await admin
    .from("store_imports")
    .select("id, status")
    .eq("id", opts.importId)
    .eq("store_id", opts.storeId)
    .maybeSingle();

  if (impErr || !imp) {
    return { ok: false as const, status: 404, error: "Import not found." };
  }

  // Fetch products created by this import so we can delete each safely and report FK-protected ones
  const { data: importedProducts, error: prodFetchErr } = await admin
    .from("products")
    .select("id")
    .eq("store_id", opts.storeId)
    .eq("import_id", opts.importId);

  if (prodFetchErr) {
    return { ok: false as const, status: 500, error: "Could not read imported products to undo." };
  }

  let removedProducts = 0;
  let keptProductsWithOrders = 0;
  let unexpectedProductErrors = 0;

  for (const row of importedProducts ?? []) {
    const { error: delErr } = await admin
      .from("products")
      .delete()
      .eq("id", row.id)
      .eq("store_id", opts.storeId)
      .eq("import_id", opts.importId);

    if (!delErr) {
      removedProducts += 1;
    } else if (delErr.code === "23503") {
      // Product is referenced by an order (foreign key constraint) — keep it
      keptProductsWithOrders += 1;
    } else {
      unexpectedProductErrors += 1;
    }
  }

  // Delete categories created by this import (skip any still referenced by kept products)
  const { data: importedCats, error: catFetchErr } = await admin
    .from("categories")
    .select("id")
    .eq("store_id", opts.storeId)
    .eq("import_id", opts.importId);

  if (catFetchErr) {
    return { ok: false as const, status: 500, error: "Could not read imported categories to undo." };
  }

  let removedCategories = 0;
  let unexpectedCategoryErrors = 0;
  for (const cat of importedCats ?? []) {
    const { error: catDelErr } = await admin
      .from("categories")
      .delete()
      .eq("id", cat.id)
      .eq("store_id", opts.storeId)
      .eq("import_id", opts.importId);

    if (!catDelErr) {
      removedCategories += 1;
    } else if (catDelErr.code !== "23503") {
      unexpectedCategoryErrors += 1;
    }
  }

  // Delete redirects created by this import
  const { data: deletedRedirects, error: redDelErr } = await admin
    .from("store_redirects")
    .delete()
    .eq("store_id", opts.storeId)
    .eq("import_id", opts.importId)
    .select("id");

  if (redDelErr) {
    return { ok: false as const, status: 500, error: "Could not remove imported redirects." };
  }

  // Only reclaim storage images when no imported products remain (otherwise kept products
  // with orders would lose their photos).
  const canDeleteImages = keptProductsWithOrders === 0 && unexpectedProductErrors === 0;
  const removedImages = canDeleteImages
    ? await deleteImportedImages(admin, opts.storeId, opts.importId)
    : 0;

  if (unexpectedProductErrors > 0 || unexpectedCategoryErrors > 0) {
    return {
      ok: false as const,
      status: 500,
      error: "Some imported items could not be removed. Please try Undo again.",
    };
  }

  const fullyUndone = keptProductsWithOrders === 0;
  if (fullyUndone) {
    const { error: markErr } = await admin
      .from("store_imports")
      .update({ status: "undone", undone_at: new Date().toISOString() })
      .eq("id", opts.importId);
    if (markErr) {
      return { ok: false as const, status: 500, error: "Items were removed, but import status could not be updated." };
    }
  }

  const message =
    keptProductsWithOrders > 0
      ? `Removed ${removedProducts} products, ${removedCategories} categories, and ${deletedRedirects?.length ?? 0} links. ${keptProductsWithOrders} ${keptProductsWithOrders === 1 ? "product has" : "products have"} orders and ${keptProductsWithOrders === 1 ? "was" : "were"} kept.`
      : `Import undone. Removed ${removedProducts} products, ${removedCategories} categories, and ${removedImages} images.`;

  return {
    ok: true as const,
    fullyUndone,
    removedProducts,
    keptProductsWithOrders,
    removedCategories,
    removedRedirects: deletedRedirects?.length ?? 0,
    removedImages,
    message,
  };
}

/**
 * Publishes all draft products created by a given import ("Show these on your store").
 */
export async function publishImportedProducts(
  admin: SupabaseClient,
  opts: { storeId: string; importId: string }
) {
  const { data: updated, error } = await admin
    .from("products")
    .update({ status: "active", active: true })
    .eq("store_id", opts.storeId)
    .eq("import_id", opts.importId)
    .select("id");

  if (error) {
    return { ok: false as const, status: 500, error: error.message };
  }

  return { ok: true as const, publishedCount: updated?.length ?? 0 };
}
