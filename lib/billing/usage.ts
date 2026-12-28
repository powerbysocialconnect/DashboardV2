import type { SupabaseClient } from "@supabase/supabase-js";
import { sendResendEmail } from "@/lib/email/resend";
import { getPlan } from "./plans";
import { normalizePlanSlug, resolveStorePlan } from "./resolveStorePlan";
import { isUnlimitedItemsStore } from "./enforcement";
import { readKeptItemLimit, withKeptItemLimit } from "./keptItemLimit";

export const FAIR_USE_BANDWIDTH_GB = 2000;

export type UsageAlertState = "none" | "warn" | "limit";

export interface UsageMetric {
  used: number;
  limit: number | null;
  alert: UsageAlertState;
}

export interface BandwidthUsageMetric extends UsageMetric {
  estimated: true;
}

export interface StoreUsageSummary {
  products: UsageMetric;
  pages: UsageMetric;
  storageMb: UsageMetric;
  bandwidthGb: BandwidthUsageMetric;
}

/**
 * Estimated transfer weight per storefront page render (bytes).
 * Core: lightweight storefront shell + CSS + hero assets (~185 KB).
 * Glowing: editorial theme + richer typography/imagery (~320 KB).
 * Beauty Klub: measured locally on a production build (/theme-preview, showcase data, cold cache)
 *   at 0.91x Glowing (1.36 MB vs 1.49 MB encoded), scaled from the Glowing estimate (~295 KB).
 */
export const THEME_PAGE_WEIGHT_BYTES: Record<string, number> = {
  core: 185_000,
  glowing: 320_000,
  "beauty-klub": 295_000,
};

export function getThemePageWeightBytes(themeCode?: string | null): number {
  const key = (themeCode || "core").toLowerCase().trim();
  return THEME_PAGE_WEIGHT_BYTES[key] ?? THEME_PAGE_WEIGHT_BYTES.core;
}

export function getAlertState(used: number, limit: number | null): UsageAlertState {
  if (limit === null || limit <= 0) return "none";
  const ratio = used / limit;
  if (ratio >= 1) return "limit";
  if (ratio >= 0.8) return "warn";
  return "none";
}

export function getMonthWindow(now = new Date()): {
  monthStart: string;
  monthEnd: string;
  monthKey: string;
} {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const start = new Date(Date.UTC(year, month, 1));
  const end = new Date(Date.UTC(year, month + 1, 1));
  const monthStart = start.toISOString().slice(0, 10);
  const monthEnd = end.toISOString().slice(0, 10);
  return {
    monthStart,
    monthEnd,
    monthKey: monthStart.slice(0, 7),
  };
}

export function computeUsageSummary(input: {
  planSlug: string | null | undefined;
  productCount: number;
  pageCount: number;
  storageMb: number;
  estBandwidthBytes: number;
  extraBandwidthGb?: number;
  /** An admin lifted this stall's item cap (stores.unlimited_items): no product limit, no alerts. */
  unlimitedProducts?: boolean;
  /** Recorded at a Pro stall's upgrade: raises the Entry Store plan's product limit. */
  keptItemLimit?: number | null;
}): StoreUsageSummary {
  const plan = getPlan(input.planSlug);
  const productsLimit =
    input.unlimitedProducts === true ? null : withKeptItemLimit(normalizePlanSlug(input.planSlug), plan.maxProducts, input.keptItemLimit);
  const pagesLimit = plan.maxPages;
  const storageLimit = plan.maxStorageMb;
  const bandwidthLimit =
    plan.maxBandwidthGbMonthly === null
      ? null
      : plan.maxBandwidthGbMonthly + Math.max(0, input.extraBandwidthGb ?? 0);

  const productsUsed = Math.max(0, input.productCount);
  const pagesUsed = Math.max(0, input.pageCount);
  const storageUsed = Number(Math.max(0, input.storageMb).toFixed(2));
  const bandwidthUsed = Number(
    (Math.max(0, input.estBandwidthBytes) / (1024 * 1024 * 1024)).toFixed(3)
  );

  return {
    products: {
      used: productsUsed,
      limit: productsLimit,
      alert: getAlertState(productsUsed, productsLimit),
    },
    pages: {
      used: pagesUsed,
      limit: pagesLimit,
      alert: getAlertState(pagesUsed, pagesLimit),
    },
    storageMb: {
      used: storageUsed,
      limit: storageLimit,
      alert: getAlertState(storageUsed, storageLimit),
    },
    bandwidthGb: {
      used: bandwidthUsed,
      limit: bandwidthLimit,
      estimated: true,
      alert: getAlertState(bandwidthUsed, bandwidthLimit),
    },
  };
}

export function checkStorageLimit(
  planSlug: string | null | undefined,
  currentStorageMb: number,
  incomingFileBytes: number
):
  | { allowed: true }
  | {
      allowed: false;
      status: 403;
      code: "plan_limit";
      limit: number;
      used: number;
      plan: string;
      message: string;
    } {
  const plan = getPlan(planSlug);
  const incomingMb = Math.max(0, incomingFileBytes) / (1024 * 1024);
  const projectedMb = currentStorageMb + incomingMb;

  if (projectedMb > plan.maxStorageMb) {
    return {
      allowed: false,
      status: 403,
      code: "plan_limit",
      limit: plan.maxStorageMb,
      used: Number(currentStorageMb.toFixed(2)),
      plan: plan.name,
      message: `Storage limit reached (${plan.maxStorageMb} MB on ${plan.displayName}). Upgrade your plan to upload more files.`,
    };
  }

  return { allowed: true };
}

export async function getStoreStorageUsedMb(
  admin: SupabaseClient,
  storeId: string
): Promise<number> {
  const storesPrefix = `stores/${storeId}/`;
  const legacyPrefix = `${storeId}/`;
  let totalBytes = 0;

  try {
    const [productsRes, themeImagesRes, legacyImagesRes] = await Promise.all([
      admin
        .schema("storage")
        .from("objects")
        .select("metadata")
        .eq("bucket_id", "products")
        .like("name", `${storesPrefix}%`),
      admin
        .schema("storage")
        .from("objects")
        .select("metadata")
        .eq("bucket_id", "store-images")
        .like("name", `${storesPrefix}%`),
      admin
        .schema("storage")
        .from("objects")
        .select("metadata")
        .eq("bucket_id", "store-images")
        .like("name", `${legacyPrefix}%`),
    ]);

    if (!productsRes.error && Array.isArray(productsRes.data)) {
      const allRows = [
        ...productsRes.data,
        ...(!themeImagesRes.error && Array.isArray(themeImagesRes.data)
          ? themeImagesRes.data
          : []),
        ...(!legacyImagesRes.error && Array.isArray(legacyImagesRes.data)
          ? legacyImagesRes.data
          : []),
      ];
      for (const row of allRows) {
        const size = Number((row as { metadata?: { size?: number } })?.metadata?.size ?? 0);
        if (Number.isFinite(size) && size > 0) {
          totalBytes += size;
        }
      }
      return Number((totalBytes / (1024 * 1024)).toFixed(2));
    }
  } catch {
    // Fallback below
  }

  const buckets: Array<{ bucket: string; folder: string }> = [
    { bucket: "products", folder: `stores/${storeId}` },
    { bucket: "store-images", folder: `stores/${storeId}/theme` },
    { bucket: "store-images", folder: `${storeId}` },
  ];

  for (const { bucket, folder } of buckets) {
    try {
      const { data, error } = await admin.storage.from(bucket).list(folder, {
        limit: 1000,
      });
      if (!error && Array.isArray(data)) {
        for (const item of data) {
          const size = Number((item as { metadata?: { size?: number } })?.metadata?.size ?? 0);
          if (Number.isFinite(size) && size > 0) {
            totalBytes += size;
          }
        }
      }
    } catch {
      // Ignore storage query errors
    }
  }

  return Number((totalBytes / (1024 * 1024)).toFixed(2));
}

export async function getStoreUsage(
  admin: SupabaseClient,
  storeId: string,
  now = new Date()
): Promise<StoreUsageSummary> {
  const { monthStart, monthEnd } = getMonthWindow(now);

  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, current_plan_name")
    .eq("id", storeId)
    .maybeSingle();

  const planSlug = resolveStorePlan(store).slug ?? "none";

  const [productsRes, pagesRes, storageMb, dailyRes, creditsRes] = await Promise.all([
    // Sample products do not count towards the plan limit.
    admin.from("products").select("id", { count: "exact", head: true }).eq("store_id", storeId).not("is_demo", "is", true),
    admin.from("store_pages").select("id", { count: "exact", head: true }).eq("store_id", storeId),
    getStoreStorageUsedMb(admin, storeId),
    admin
      .from("store_usage_daily")
      .select("est_bytes")
      .eq("store_id", storeId)
      .gte("day", monthStart)
      .lt("day", monthEnd),
    admin
      .from("store_usage_credits")
      .select("extra_gb")
      .eq("store_id", storeId)
      .eq("month", monthStart),
  ]);

  const estBandwidthBytes = Array.isArray(dailyRes.data)
    ? dailyRes.data.reduce((sum, r) => sum + Number(r.est_bytes ?? 0), 0)
    : 0;
  const extraBandwidthGb = Array.isArray(creditsRes.data)
    ? creditsRes.data.reduce((sum, r) => sum + Number(r.extra_gb ?? 0), 0)
    : 0;

  return computeUsageSummary({
    planSlug,
    productCount: productsRes.count ?? 0,
    unlimitedProducts: await isUnlimitedItemsStore(admin, storeId),
    keptItemLimit: await readKeptItemLimit(admin, storeId),
    pageCount: 1 + (pagesRes.count ?? 0),
    storageMb,
    estBandwidthBytes,
    extraBandwidthGb,
  });
}

export async function recordStorefrontPageView(
  admin: SupabaseClient,
  storeId: string,
  themeCode?: string | null
): Promise<void> {
  const bytes = getThemePageWeightBytes(themeCode);
  await admin.rpc("increment_store_usage", {
    p_store_id: storeId,
    p_bytes: bytes,
  });
}

export async function flagForAdminReview(
  admin: SupabaseClient,
  store: { id: string; name?: string | null; subdomain?: string | null; current_plan_name?: string | null },
  message: string,
  payload: { metric: string; used_gb: number; plan: string; reason: string },
  sendAdminEmail: typeof sendResendEmail = sendResendEmail
): Promise<void> {
  await admin.from("store_events").insert({
    store_id: store.id,
    source: "system",
    event_type: "usage.admin_review",
    event_status: "warning",
    payload,
  });

  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL || "support@pixeocommerce.com";
  await sendAdminEmail({
    to: adminEmail,
    subject: `[Admin Review] ${store.name || store.subdomain || store.id} bandwidth (${payload.used_gb} GB)`,
    text: message,
  });
}

export async function processDailyUsageAlerts(
  admin: SupabaseClient,
  now = new Date(),
  opts?: { sendAdminEmail?: typeof sendResendEmail }
): Promise<{ checked: number; alertsCreated: number }> {
  const sendAdminEmail = opts?.sendAdminEmail ?? sendResendEmail;
  const { monthStart, monthKey } = getMonthWindow(now);
  const { data: stores } = await admin
    .from("stores")
    .select("id, owner_id, name, subdomain, current_plan_name")
    .neq("public_status", "trashed")
    .limit(200);

  let checked = 0;
  let alertsCreated = 0;

  for (const store of stores || []) {
    checked++;
    const summary = await getStoreUsage(admin, store.id, now);
    const plan = getPlan(store.current_plan_name);

    const metrics: Array<{ key: string; used: number; limit: number | null }> = [
      { key: "products", used: summary.products.used, limit: summary.products.limit },
      { key: "pages", used: summary.pages.used, limit: summary.pages.limit },
      { key: "storage", used: summary.storageMb.used, limit: summary.storageMb.limit },
      { key: "bandwidth", used: summary.bandwidthGb.used, limit: summary.bandwidthGb.limit },
    ];

    for (const m of metrics) {
      if (m.key === "bandwidth" && m.limit === null) {
        if (m.used >= FAIR_USE_BANDWIDTH_GB) {
          const idempotencyKey = `usage:${store.id}:bandwidth:${monthKey}:fairuse`;
          const { data: inserted } = await admin
            .from("store_usage_alerts")
            .upsert(
              {
                idempotency_key: idempotencyKey,
                store_id: store.id,
                metric: m.key,
                month: monthStart,
                threshold: FAIR_USE_BANDWIDTH_GB,
              },
              { onConflict: "idempotency_key", ignoreDuplicates: true }
            )
            .select("idempotency_key");

          if (inserted && inserted.length > 0) {
            alertsCreated++;
            await flagForAdminReview(
              admin,
              store,
              `[usage] Store ${store.name || store.subdomain} reached ${m.used} GB estimated monthly bandwidth on ${plan.displayName} (fair-use threshold ${FAIR_USE_BANDWIDTH_GB} GB). Flagged for internal review.`,
              { metric: "bandwidth", used_gb: m.used, plan: plan.displayName, reason: "fair_use_2000gb" },
              sendAdminEmail
            );
          }
        }
        continue;
      }

      if (m.limit === null || m.limit <= 0) continue;
      const pct = Math.round((m.used / m.limit) * 100);
      const thresholds = m.key === "bandwidth" ? [80, 100, 150] : [80, 100];

      for (const threshold of thresholds) {
        if (pct < threshold) continue;
        const idempotencyKey = `usage:${store.id}:${m.key}:${monthKey}:${threshold}`;
        const { data: inserted } = await admin
          .from("store_usage_alerts")
          .upsert(
            {
              idempotency_key: idempotencyKey,
              store_id: store.id,
              metric: m.key,
              month: monthStart,
              threshold,
            },
            { onConflict: "idempotency_key", ignoreDuplicates: true }
          )
          .select("idempotency_key");

        if (!inserted || inserted.length === 0) continue;
        alertsCreated++;

        if (threshold === 150 && m.key === "bandwidth") {
          await flagForAdminReview(
            admin,
            store,
            `[usage] Store ${store.name || store.subdomain} reached ${pct}% (${m.used} GB) of estimated monthly bandwidth on ${plan.displayName}. Flagged for internal review.`,
            { metric: "bandwidth", used_gb: m.used, plan: plan.displayName, reason: "over_150_pct" },
            sendAdminEmail
          );
        } else {
          await admin.from("project_notes").insert({
            store_id: store.id,
            sender_role: "admin",
            sender_name: "PixeoCommerce",
            body: `You've used ${pct}% of your ${m.key} on ${plan.displayName}.`,
            is_read: false,
            is_urgent: threshold >= 100,
          });
        }
      }
    }
  }

  return { checked, alertsCreated };
}
