import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getAllThemes, getThemeByCode } from "@/lib/themes/registry";
import {
  sanitizeStoredConfig,
  validateThemeConfig,
  type ValidationError,
} from "@/lib/themes/validateThemeConfig";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import {
  extractStoredSectionOrder,
  normalizeSectionOrder,
  orderThemeSections,
} from "@/lib/themes/sectionOrder";
import { extractRawSiteContent } from "@/lib/themes/siteStarterLayout";
import { getStoreEntitlements } from "@/lib/billing/enforcement";
import { getThemeAccess, type ThemeAccess } from "@/lib/billing/plans";
import {
  buildThemeAccessMap,
  readThemePlanRequirements,
} from "@/lib/billing/themePlanRequirements";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import type { ThemeConfigData } from "@/lib/themes/types";
import { applyThemeStarterPages } from "@/lib/themes/applyThemeStarterPages";

const SAFE_LOGO_URL_RE = /^(\/(?![/\\])[^\s]*|https?:\/\/[^\s]+)$/;

/**
 * Theme access for one plan, from templates.required_subscription_plans
 * (getThemeAccess rule). The editor lock, the theme list badges and the save
 * check all read this, so they cannot disagree.
 */
export async function loadThemeAccessForPlan(
  admin: SupabaseClient,
  planSlug: string | null | undefined
): Promise<{ themeAccess: Record<string, ThemeAccess>; themePlans: Record<string, string | null> }> {
  const themes = getAllThemes();
  const requirements = await readThemePlanRequirements(admin, themes);
  const themeAccess = buildThemeAccessMap(planSlug, requirements, themes);
  const themePlans: Record<string, string | null> = {};
  for (const [code, access] of Object.entries(themeAccess)) {
    themePlans[code] = access.requiredPlan;
  }
  return { themeAccess, themePlans };
}

export async function loadStoreThemeEditorPayload(
  admin: SupabaseClient,
  storeId: string
) {
  const [
    { data: store },
    { data: themeConfig },
    { data: categories },
    { data: products },
  ] = await Promise.all([
    admin
      .from("stores")
      .select("id, name, subdomain, logo_url, current_plan_name, public_status, currency")
      .eq("id", storeId)
      .maybeSingle(),
    admin
      .from("store_theme_configs")
      .select("*")
      .eq("store_id", storeId)
      .maybeSingle(),
    admin
      .from("categories")
      .select("id, name")
      .eq("store_id", storeId)
      .eq("active", true)
      .order("name"),
    admin
      .from("products")
      .select("id, name, category_id, price, image_urls, product_variants(price, active)")
      .eq("store_id", storeId)
      .eq("active", true)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (!store) {
    return null;
  }

  const entitlements = await getStoreEntitlements(
    admin,
    storeId,
    resolveStorePlan(store).slug
  );

  const { themeAccess, themePlans } = await loadThemeAccessForPlan(admin, entitlements.planSlug);

  const themeCode = themeConfig?.theme_code || "core";
  const themeDef = getThemeByCode(themeCode) || null;

  if (!themeDef) {
    return {
      storeId: store.id,
      storeName: store.name,
      subdomain: store.subdomain,
      logoUrl: store.logo_url || "",
      planSlug: entitlements.planSlug,
      themeAccess,
      themePlans,
      themeConfig,
      themeCode,
      themeDefinition: null,
      resolvedConfig: null,
      sectionOrder: [] as string[],
      categories: categories || [],
      products: products || [],
    };
  }

  const storedSettings = themeConfig?.theme_settings as ThemeConfigData | null;
  const sanitized = storedSettings
    ? sanitizeStoredConfig(themeDef, {
        tokens: storedSettings.tokens,
        sections: storedSettings.sections,
      })
    : null;

  const resolvedConfig = mergeThemeConfigWithDefaults(themeDef, sanitized);
  const sectionOrder = extractStoredSectionOrder(
    themeDef,
    storedSettings,
    themeConfig?.homepage_layout
  );

  return {
    storeId: store.id,
    storeName: store.name,
    subdomain: store.subdomain,
    logoUrl: store.logo_url || "",
    planSlug: entitlements.planSlug,
    themeAccess,
    themePlans,
    themeConfig,
    themeCode,
    themeDefinition: themeDef,
    resolvedConfig,
    sectionOrder,
    categories: categories || [],
    products: products || [],
    currency: store.currency || "GBP",
  };
}

export type SaveThemeConfigResult =
  | { ok: true; themeCode: string; sectionOrder: string[] }
  | {
      ok: false;
      status: number;
      error: string;
      details?: ValidationError[];
      requiresUpgrade?: boolean;
      requiredPlan?: string;
    };

export async function saveStoreThemeEditorPayload(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    actorUserId: string;
    isAdmin: boolean;
    themeCode: unknown;
    tokens?: Record<string, unknown>;
    sections?: Record<string, Record<string, unknown>>;
    sectionOrder?: unknown;
    logoUrl?: unknown;
  }
): Promise<SaveThemeConfigResult> {
  const { storeId, actorUserId, isAdmin } = opts;

  if (!opts.themeCode || typeof opts.themeCode !== "string") {
    return { ok: false, status: 400, error: "themeCode is required" };
  }

  const normalizedThemeCode = opts.themeCode.toLowerCase().trim();
  const themeDef = getThemeByCode(normalizedThemeCode);
  if (!themeDef) {
    return { ok: false, status: 400, error: `Unknown theme: ${opts.themeCode}` };
  }

  const { data: store } = await admin
    .from("stores")
    .select("id, owner_id, subdomain, logo_url, current_plan_name, public_status")
    .eq("id", storeId)
    .maybeSingle();

  if (!store) {
    return { ok: false, status: 404, error: "Store not found" };
  }

  if (!isAdmin) {
    const entitlements = await getStoreEntitlements(
      admin,
      storeId,
      resolveStorePlan(store).slug
    );
    const requirements = await readThemePlanRequirements(admin, getAllThemes());
    const access = getThemeAccess(
      entitlements.planSlug,
      themeDef.code,
      requirements[themeDef.code]
    );
    if (!access.allowed) {
      const requiredPlan = access.requiredPlan || "a higher plan";
      return {
        ok: false,
        status: 403,
        error: access.requiredPlan
          ? `The ${themeDef.name} theme requires ${access.requiredPlan} or higher.`
          : `The ${themeDef.name} theme is not included in your plan.`,
        requiresUpgrade: true,
        requiredPlan,
      };
    }
  }

  // Validate logoUrl if explicitly provided
  let nextLogoUrl: string | undefined;
  if (opts.logoUrl !== undefined) {
    if (opts.logoUrl === null || opts.logoUrl === "") {
      nextLogoUrl = "";
    } else if (typeof opts.logoUrl === "string") {
      const trimmed = opts.logoUrl.trim();
      if (trimmed.length > 0 && !SAFE_LOGO_URL_RE.test(trimmed)) {
        return {
          ok: false,
          status: 422,
          error: "Validation failed",
          details: [
            {
              path: "logoUrl",
              message: "Store Logo is not a valid URL (must start with / or http)",
            },
          ],
        };
      }
      nextLogoUrl = trimmed;
    } else {
      return {
        ok: false,
        status: 422,
        error: "Validation failed",
        details: [{ path: "logoUrl", message: "Store Logo must be a string URL" }],
      };
    }
  }

  const validation = validateThemeConfig(themeDef, {
    tokens: opts.tokens || {},
    sections: opts.sections || {},
  });

  if (!validation.valid) {
    return {
      ok: false,
      status: 422,
      error: "Validation failed",
      details: validation.errors,
    };
  }

  const normalizedOrder = normalizeSectionOrder(themeDef, opts.sectionOrder);
  const orderedDefs = orderThemeSections(themeDef, normalizedOrder);
  const orderedHomepageLayout = orderedDefs.map((def) => ({
    id: def.id,
    type: def.type,
    ...(validation.sanitized.sections[def.id] || {}),
  }));

  const { data: existing } = await admin
    .from("store_theme_configs")
    .select("id, theme_code, theme_settings, homepage_layout")
    .eq("store_id", storeId)
    .maybeSingle();

  const existingSiteContent = extractRawSiteContent(existing?.theme_settings);
  const existingSettingsRecord =
    existing?.theme_code === themeDef.code &&
    existing?.theme_settings &&
    typeof existing.theme_settings === "object" &&
    !Array.isArray(existing.theme_settings)
      ? (existing.theme_settings as Record<string, unknown>)
      : null;

  const configPayload: ThemeConfigData & {
    siteContent?: Record<string, unknown>;
    productPage?: Record<string, unknown>;
    cartDrawer?: Record<string, unknown>;
    reviewsEnabled?: boolean;
  } = {
    themeCode: themeDef.code,
    version: themeDef.version,
    tokens: validation.sanitized.tokens,
    sections: validation.sanitized.sections,
    sectionOrder: normalizedOrder,
  };

  if (existingSettingsRecord) {
    if (
      existingSettingsRecord.productPage &&
      typeof existingSettingsRecord.productPage === "object" &&
      !Array.isArray(existingSettingsRecord.productPage)
    ) {
      configPayload.productPage = existingSettingsRecord.productPage as Record<string, unknown>;
    }
    if (
      existingSettingsRecord.cartDrawer &&
      typeof existingSettingsRecord.cartDrawer === "object" &&
      !Array.isArray(existingSettingsRecord.cartDrawer)
    ) {
      configPayload.cartDrawer = existingSettingsRecord.cartDrawer as Record<string, unknown>;
    }
    if (typeof existingSettingsRecord.reviewsEnabled === "boolean") {
      configPayload.reviewsEnabled = existingSettingsRecord.reviewsEnabled;
    }
  }

  if (existingSiteContent) {
    configPayload.siteContent = existingSiteContent;
    (configPayload.sections as Record<string, unknown>).site_content = existingSiteContent;
  }

  if (existing) {
    const { error } = await admin
      .from("store_theme_configs")
      .update({
        theme_code: themeDef.code,
        theme_settings: configPayload,
        homepage_layout: orderedHomepageLayout,
        updated_at: new Date().toISOString(),
      })
      .eq("store_id", storeId);

    if (error) throw error;
  } else {
    const { error } = await admin.from("store_theme_configs").insert({
      store_id: storeId,
      theme_code: themeDef.code,
      theme_settings: configPayload,
      homepage_layout: orderedHomepageLayout,
    });

    if (error) throw error;
  }

  // Sync single-source-of-truth logo to stores.logo_url if provided
  if (nextLogoUrl !== undefined) {
    const { error: logoErr } = await admin
      .from("stores")
      .update({ logo_url: nextLogoUrl || null })
      .eq("id", storeId);
    if (logoErr) throw logoErr;
  }

  await logStoreAction(admin, {
    store_id: storeId,
    action: "theme_config_updated",
    details: {
      actor_role: isAdmin ? "admin" : "merchant",
      theme_code: themeDef.code,
      section_order: normalizedOrder,
      logo_url: nextLogoUrl !== undefined ? nextLogoUrl || null : store.logo_url || null,
      before: existing
        ? { theme_code: existing.theme_code, theme_settings: existing.theme_settings }
        : null,
      after: { theme_code: themeDef.code, theme_settings: configPayload },
    },
    performed_by: actorUserId,
  });

  if (existing?.theme_code !== themeDef.code) {
    await applyThemeStarterPages(admin, storeId, themeDef.code);
  }

  if (store.subdomain) {
    try {
      revalidatePath(`/store/${store.subdomain}`, "layout");
    } catch {
      // Safe outside Next.js request lifecycle (e.g. unit tests)
    }
  }

  return { ok: true, themeCode: themeDef.code, sectionOrder: normalizedOrder };
}
