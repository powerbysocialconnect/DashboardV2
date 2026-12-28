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
import { defaultThemeCodeForPlan, getThemeAccess, isHeadlessStore, type ThemeAccess } from "@/lib/billing/plans";
import {
  buildThemeAccessMap,
  readThemePlanRequirements,
} from "@/lib/billing/themePlanRequirements";
import { resolveStorePlan } from "@/lib/billing/resolveStorePlan";
import { logStoreAction } from "@/lib/admin/logStoreAction";
import type { ThemeConfigData, ThemeDefinition } from "@/lib/themes/types";
import { applyThemeStarterPages } from "@/lib/themes/applyThemeStarterPages";
import { applyStallPlanToConfig } from "@/lib/stalls/look";
import { getStallPlanTier, isStallStore, readStallUpgrade, stallHasFeature } from "@/lib/stalls/plans";
import { ANNOUNCEMENT_BAR_REQUIRES_PRO_ERROR } from "@/lib/stalls/discounts";
import { findStallButtonViolation } from "@/lib/stalls/buttonTiers";
import { stallThemeGate } from "@/lib/stalls/themeGate";
import { stallRulesFor } from "@/lib/stalls/upgraded";

/**
 * Stalls only: keeps what the stall's plan may change and drops the rest, so an API call cannot give
 * a Basic stall a Plus look. The stall's plan decides, not who is editing. Other sites pass through.
 */
export function keepWithinStallPlan(
  store: Parameters<typeof isStallStore>[0],
  themeDef: ThemeDefinition,
  config: {
    tokens: Record<string, unknown>;
    sections: Record<string, Record<string, unknown>>;
    sectionOrder?: unknown;
  }
) {
  const rules = store && stallRulesFor(store, themeDef.code);
  if (!isStallStore(rules)) return config;
  const order = Array.isArray(config.sectionOrder)
    ? config.sectionOrder.filter((id): id is string => typeof id === "string")
    : null;
  return applyStallPlanToConfig(
    themeDef,
    { tokens: config.tokens, sections: config.sections, sectionOrder: order },
    rules?.current_plan_name
  );
}

/**
 * Stalls only: a request that asks for a button style or button pack the stall's plan does not include
 * is refused, not quietly trimmed, so an API call gets a clear answer. Sending the theme's own default
 * back is not a choice. Other sites pass through.
 */
export function stallButtonTierRefusal(
  store: Parameters<typeof isStallStore>[0],
  themeDef: ThemeDefinition,
  tokens: Record<string, unknown> | undefined
): { ok: false; status: 403; error: string; requiresUpgrade: true; requiredPlan: "Stall Plus" | "Stall Pro" } | null {
  const rules = store && stallRulesFor(store, themeDef.code);
  if (!isStallStore(rules) || !tokens) return null;
  const defaults: Partial<Record<"buttonStyle" | "buttonPack", string>> = {};
  for (const t of themeDef.editableTokens ?? []) {
    if ((t.key === "buttonStyle" || t.key === "buttonPack") && typeof t.defaultValue === "string") defaults[t.key] = t.defaultValue;
  }
  const violation = findStallButtonViolation(getStallPlanTier(rules?.current_plan_name), tokens, defaults);
  if (!violation) return null;
  return {
    ok: false,
    status: 403,
    error: violation.message,
    requiresUpgrade: true,
    requiredPlan: violation.requiredTier === "pro" ? "Stall Pro" : "Stall Plus",
  };
}

/**
 * Stalls only: the announcement bar section is Pro-only. Refuses enabling or editing it on
 * Basic/Plus stalls while letting saves to other sections pass when announcement_bar is unchanged.
 */
export function stallAnnouncementBarRefusal(
  store: Parameters<typeof isStallStore>[0],
  incomingSections: Record<string, Record<string, unknown>> | undefined,
  existingSections?: Record<string, Record<string, unknown>> | null
): { ok: false; status: 403; error: string; requiresUpgrade: true; requiredPlan: "Stall Pro" } | null {
  if (!isStallStore(store) || stallHasFeature(store?.current_plan_name, "announcementBar")) {
    return null;
  }
  const nextBar = incomingSections?.announcement_bar;
  if (!nextBar || typeof nextBar !== "object") return null;
  const prevBar =
    existingSections?.announcement_bar && typeof existingSections.announcement_bar === "object"
      ? existingSections.announcement_bar
      : null;

  // Allow if identical to what was already stored (editor sends back all sections on every save).
  if (prevBar && JSON.stringify(nextBar) === JSON.stringify(prevBar)) {
    return null;
  }

  // Enabling it on Basic/Plus is always refused; editing text/link while trying to save it is also refused.
  const enabling = nextBar.enabled === true;
  const prevEnabled = prevBar?.enabled === true;
  const changedFields =
    !prevBar ||
    String(nextBar.text ?? "") !== String(prevBar.text ?? "") ||
    String(nextBar.linkLabel ?? "") !== String(prevBar.linkLabel ?? "") ||
    String(nextBar.linkUrl ?? "") !== String(prevBar.linkUrl ?? "");

  if ((enabling && !prevEnabled) || (enabling && changedFields) || (!prevBar && enabling) || (prevBar && changedFields && nextBar.enabled !== false)) {
    return {
      ok: false,
      status: 403,
      error: ANNOUNCEMENT_BAR_REQUIRES_PRO_ERROR,
      requiresUpgrade: true,
      requiredPlan: "Stall Pro",
    };
  }
  return null;
}

const SAFE_LOGO_URL_RE = /^(\/(?![/\\])[^\s]*|https?:\/\/[^\s]+)$/;

/**
 * Theme access for one plan, from templates.required_subscription_plans
 * (getThemeAccess rule). The editor lock, the theme list badges and the save
 * check all read this, so they cannot disagree.
 */
export async function loadThemeAccessForPlan(
  admin: SupabaseClient,
  planSlug: string | null | undefined,
  currentThemeCode?: string | null,
  headless?: boolean,
  storeId?: string | null
): Promise<{ themeAccess: Record<string, ThemeAccess>; themePlans: Record<string, string | null> }> {
  const themes = getAllThemes();
  const requirements = await readThemePlanRequirements(admin, themes);
  const themeAccess = buildThemeAccessMap(planSlug, requirements, themes, currentThemeCode, headless, storeId);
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
    { data: rawCategories },
    { data: products },
    { data: productCategoryLinks },
  ] = await Promise.all([
    admin
      .from("stores")
      .select("id, name, subdomain, logo_url, current_plan_name, public_status, currency, custom_storefront_url, lane, stall_upgrade, branding")
      .eq("id", storeId)
      .maybeSingle(),
    admin
      .from("store_theme_configs")
      .select("*")
      .eq("store_id", storeId)
      .maybeSingle(),
    admin
      .from("categories")
      .select("id, name, slug, image_url, active")
      .eq("store_id", storeId)
      .order("name"),
    admin
      .from("products")
      .select("id, name, category_id, price, image_urls, active, status, stock, product_variants(price, active), product_categories(category_id)")
      .eq("store_id", storeId)
      .order("created_at", { ascending: false })
      .limit(200),
    admin
      .from("products")
      .select("id, category_id, active, status, product_categories(category_id)")
      .eq("store_id", storeId)
      .eq("active", true),
  ]);

  // Count live products per category (primary category_id + join table, deduped per product).
  const categoryProductCounts = new Map<string, number>();
  for (const row of (productCategoryLinks ?? []) as Array<{
    id: string;
    category_id?: string | null;
    status?: string | null;
    product_categories?: Array<{ category_id?: string | null }> | null;
  }>) {
    if (row.status === "draft" || row.status === "archived") continue;
    const catIds = new Set<string>();
    if (row.category_id) catIds.add(row.category_id);
    if (Array.isArray(row.product_categories)) {
      for (const link of row.product_categories) {
        if (link?.category_id) catIds.add(link.category_id);
      }
    }
    for (const cid of catIds) {
      categoryProductCounts.set(cid, (categoryProductCounts.get(cid) ?? 0) + 1);
    }
  }

  const categories = (rawCategories ?? []).map((c: { id: string; name: string; slug?: string | null; image_url?: string | null; active?: boolean | null }) => ({
    id: c.id,
    name: c.name,
    slug: c.slug ?? null,
    image_url: c.image_url ?? null,
    active: c.active !== false,
    product_count: categoryProductCounts.get(c.id) ?? 0,
  }));

  if (!store) {
    return null;
  }

  const entitlements = await getStoreEntitlements(
    admin,
    storeId,
    resolveStorePlan(store).slug
  );

  const { themeAccess, themePlans } = await loadThemeAccessForPlan(admin, entitlements.planSlug, themeConfig?.theme_code, isHeadlessStore(store), store.id);
  // A store that was a stall can always go back to the design it had.
  const hadTheme = readStallUpgrade(store)?.theme;
  if (hadTheme && themeAccess[hadTheme]) {
    themeAccess[hadTheme] = { ...themeAccess[hadTheme], allowed: true, requiredPlan: null };
    themePlans[hadTheme] = null;
  }

  const themeCode = themeConfig?.theme_code || defaultThemeCodeForPlan(entitlements.planSlug);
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
  // A stall opens in the editor the way buyers see it on its plan.
  const shown = sanitized ? keepWithinStallPlan(store, themeDef, sanitized) : null;

  const resolvedConfig = mergeThemeConfigWithDefaults(themeDef, shown);
  const storedOrder = extractStoredSectionOrder(
    themeDef,
    storedSettings,
    themeConfig?.homepage_layout
  );
  const sectionOrder = normalizeSectionOrder(
    themeDef,
    keepWithinStallPlan(store, themeDef, { tokens: {}, sections: {}, sectionOrder: storedOrder }).sectionOrder
  );

  // Resolve draft state if present (never leaks to live storefront)
  const rawDraftSettings = (themeConfig?.draft_theme_settings ?? null) as
    | (ThemeConfigData & { logoUrl?: string | null })
    | null;
  const rawDraftThemeCode =
    typeof themeConfig?.draft_theme_code === "string" && themeConfig.draft_theme_code.trim()
      ? themeConfig.draft_theme_code.trim()
      : null;
  const hasDraft = Boolean(rawDraftSettings || rawDraftThemeCode);
  const draftThemeCode = hasDraft ? rawDraftThemeCode || themeCode : null;
  const draftThemeDef = draftThemeCode ? getThemeByCode(draftThemeCode) || themeDef : null;
  const draftSanitized =
    hasDraft && draftThemeDef && rawDraftSettings
      ? sanitizeStoredConfig(draftThemeDef, {
          tokens: rawDraftSettings.tokens,
          sections: rawDraftSettings.sections,
        })
      : null;
  const draftResolvedConfig =
    hasDraft && draftThemeDef
      ? mergeThemeConfigWithDefaults(
          draftThemeDef,
          draftSanitized ? keepWithinStallPlan(store, draftThemeDef, draftSanitized) : null
        )
      : null;
  const draftSectionOrder =
    hasDraft && draftThemeDef
      ? extractStoredSectionOrder(
          draftThemeDef,
          rawDraftSettings,
          themeConfig?.draft_homepage_layout
        )
      : null;
  // The logo belongs to Brand and logo, not to theme drafts. Older drafts may still
  // carry one; it is never shown or published.
  const draftLogoUrl = null;

  return {
    storeId: store.id,
    storeName: store.name,
    subdomain: store.subdomain,
    logoUrl: store.logo_url || "",
    planSlug: entitlements.planSlug,
    headless: isHeadlessStore(store),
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
    hasDraft,
    draftUpdatedAt: (themeConfig?.draft_updated_at as string | null) ?? null,
    publishedAt: (themeConfig?.published_at as string | null) ?? null,
    draftThemeCode,
    draftResolvedConfig,
    draftSectionOrder,
    draftLogoUrl,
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
    /** Ignored. The logo is changed only in Brand and logo. */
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
    .select("id, owner_id, subdomain, logo_url, current_plan_name, public_status, custom_storefront_url, lane, stall_upgrade, branding")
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
    // The saved theme stays editable even in the other lane; switching to another other-lane theme does not.
    const { data: savedConfig } = await admin
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", storeId)
      .maybeSingle();
    const stallGate = await stallThemeGate(admin, store, themeDef.code, savedConfig?.theme_code);
    if (stallGate.handled && !stallGate.allowed) {
      return {
        ok: false,
        status: stallGate.body.code === "THEME_NOT_AVAILABLE" ? 404 : 403,
        error: stallGate.body.error,
        requiresUpgrade: stallGate.body.requiresUpgrade,
        requiredPlan: stallGate.body.requiredPlan,
      };
    }
    const access = stallGate.handled
      ? { allowed: true as const, requiredPlan: null }
      : getThemeAccess(
          entitlements.planSlug,
          themeDef.code,
          requirements[themeDef.code],
          Boolean(themeDef.websiteOnly),
          savedConfig?.theme_code,
          isHeadlessStore(store)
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

  const refused = stallButtonTierRefusal(store, themeDef, opts.tokens);
  if (refused) return refused;

  const { data: existingForGate } = await admin
    .from("store_theme_configs")
    .select("theme_settings")
    .eq("store_id", storeId)
    .maybeSingle();
  const existingSectionsForGate =
    existingForGate?.theme_settings &&
    typeof existingForGate.theme_settings === "object" &&
    !Array.isArray(existingForGate.theme_settings)
      ? ((existingForGate.theme_settings as Record<string, unknown>).sections as
          | Record<string, Record<string, unknown>>
          | undefined) ?? null
      : null;
  const barRefused = stallAnnouncementBarRefusal(stallRulesFor(store, themeDef.code), opts.sections, existingSectionsForGate);
  if (barRefused) return barRefused;

  const allowed = keepWithinStallPlan(store, themeDef, {
    tokens: opts.tokens || {},
    sections: opts.sections || {},
    sectionOrder: opts.sectionOrder,
  });
  const validation = validateThemeConfig(themeDef, {
    tokens: allowed.tokens,
    sections: allowed.sections,
  });

  if (!validation.valid) {
    return {
      ok: false,
      status: 422,
      error: "Validation failed",
      details: validation.errors,
    };
  }

  const normalizedOrder = normalizeSectionOrder(themeDef, allowed.sectionOrder);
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

  const nowIso = new Date().toISOString();

  if (existing) {
    const { error } = await admin
      .from("store_theme_configs")
      .update({
        theme_code: themeDef.code,
        theme_settings: configPayload,
        homepage_layout: orderedHomepageLayout,
        draft_theme_code: null,
        draft_theme_settings: null,
        draft_homepage_layout: null,
        draft_updated_at: null,
        published_at: nowIso,
        updated_at: nowIso,
      })
      .eq("store_id", storeId);

    if (error) throw error;
  } else {
    const { error } = await admin.from("store_theme_configs").insert({
      store_id: storeId,
      theme_code: themeDef.code,
      theme_settings: configPayload,
      homepage_layout: orderedHomepageLayout,
      published_at: nowIso,
    });

    if (error) throw error;
  }

  await logStoreAction(admin, {
    store_id: storeId,
    action: "theme_config_updated",
    details: {
      actor_role: isAdmin ? "admin" : "merchant",
      theme_code: themeDef.code,
      section_order: normalizedOrder,
      logo_url: store.logo_url || null,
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

export type SaveThemeDraftResult =
  | { ok: true; hasDraft: true; draftUpdatedAt: string; themeCode: string; sectionOrder: string[] }
  | {
      ok: false;
      status: number;
      error: string;
      details?: ValidationError[];
      requiresUpgrade?: boolean;
      requiredPlan?: string;
    };

/**
 * Saves theme edits strictly to draft_* columns on store_theme_configs.
 * Never mutates published theme columns or stores.logo_url (the logo is not part of
 * a theme draft).
 */
export async function saveStoreThemeDraftPayload(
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
): Promise<SaveThemeDraftResult> {
  const { storeId, isAdmin } = opts;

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
    .select("id, owner_id, subdomain, logo_url, current_plan_name, public_status, custom_storefront_url, lane, stall_upgrade, branding")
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
    // The saved theme stays editable even in the other lane; switching to another other-lane theme does not.
    const { data: savedConfig } = await admin
      .from("store_theme_configs")
      .select("theme_code")
      .eq("store_id", storeId)
      .maybeSingle();
    const stallGate = await stallThemeGate(admin, store, themeDef.code, savedConfig?.theme_code);
    if (stallGate.handled && !stallGate.allowed) {
      return {
        ok: false,
        status: stallGate.body.code === "THEME_NOT_AVAILABLE" ? 404 : 403,
        error: stallGate.body.error,
        requiresUpgrade: stallGate.body.requiresUpgrade,
        requiredPlan: stallGate.body.requiredPlan,
      };
    }
    const access = stallGate.handled
      ? { allowed: true as const, requiredPlan: null }
      : getThemeAccess(
          entitlements.planSlug,
          themeDef.code,
          requirements[themeDef.code],
          Boolean(themeDef.websiteOnly),
          savedConfig?.theme_code,
          isHeadlessStore(store)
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

  const refused = stallButtonTierRefusal(store, themeDef, opts.tokens);
  if (refused) return refused;

  const { data: existingForGate } = await admin
    .from("store_theme_configs")
    .select("theme_settings")
    .eq("store_id", storeId)
    .maybeSingle();
  const existingSectionsForGate =
    existingForGate?.theme_settings &&
    typeof existingForGate.theme_settings === "object" &&
    !Array.isArray(existingForGate.theme_settings)
      ? ((existingForGate.theme_settings as Record<string, unknown>).sections as
          | Record<string, Record<string, unknown>>
          | undefined) ?? null
      : null;
  const barRefused = stallAnnouncementBarRefusal(stallRulesFor(store, themeDef.code), opts.sections, existingSectionsForGate);
  if (barRefused) return barRefused;

  const allowed = keepWithinStallPlan(store, themeDef, {
    tokens: opts.tokens || {},
    sections: opts.sections || {},
    sectionOrder: opts.sectionOrder,
  });
  const validation = validateThemeConfig(themeDef, {
    tokens: allowed.tokens,
    sections: allowed.sections,
  });

  if (!validation.valid) {
    return {
      ok: false,
      status: 422,
      error: "Validation failed",
      details: validation.errors,
    };
  }

  const normalizedOrder = normalizeSectionOrder(themeDef, allowed.sectionOrder);
  const orderedDefs = orderThemeSections(themeDef, normalizedOrder);
  const orderedHomepageLayout = orderedDefs.map((def) => ({
    id: def.id,
    type: def.type,
    ...(validation.sanitized.sections[def.id] || {}),
  }));

  const { data: existing } = await admin
    .from("store_theme_configs")
    .select("id, theme_code, theme_settings")
    .eq("store_id", storeId)
    .maybeSingle();

  const draftPayload: ThemeConfigData = {
    themeCode: themeDef.code,
    version: themeDef.version,
    tokens: validation.sanitized.tokens,
    sections: validation.sanitized.sections,
    sectionOrder: normalizedOrder,
  };

  const nowIso = new Date().toISOString();

  if (existing) {
    const { error } = await admin
      .from("store_theme_configs")
      .update({
        draft_theme_code: themeDef.code,
        draft_theme_settings: draftPayload,
        draft_homepage_layout: orderedHomepageLayout,
        draft_updated_at: nowIso,
      })
      .eq("store_id", storeId);

    if (error) throw error;
  } else {
    const { error } = await admin.from("store_theme_configs").insert({
      store_id: storeId,
      theme_code: defaultThemeCodeForPlan(resolveStorePlan(store).slug),
      theme_settings: {},
      homepage_layout: [],
      draft_theme_code: themeDef.code,
      draft_theme_settings: draftPayload,
      draft_homepage_layout: orderedHomepageLayout,
      draft_updated_at: nowIso,
    });

    if (error) throw error;
  }

  return {
    ok: true,
    hasDraft: true,
    draftUpdatedAt: nowIso,
    themeCode: themeDef.code,
    sectionOrder: normalizedOrder,
  };
}

/**
 * Publishes either an explicit validated body payload or the stored draft_* columns
 * to the live published columns. The store logo is never changed here (it belongs to
 * Brand and logo), so an older draft cannot bring back an old logo. Always runs full schema
 * validation and plan entitlement checks.
 */
export async function publishStoreThemeDraftPayload(
  admin: SupabaseClient,
  opts: {
    storeId: string;
    actorUserId: string;
    isAdmin: boolean;
    body?: {
      themeCode?: unknown;
      tokens?: Record<string, unknown>;
      sections?: Record<string, Record<string, unknown>>;
      sectionOrder?: unknown;
      logoUrl?: unknown;
    } | null;
  }
): Promise<
  | { ok: true; themeCode: string; sectionOrder: string[]; publishedAt: string }
  | {
      ok: false;
      status: number;
      error: string;
      details?: ValidationError[];
      requiresUpgrade?: boolean;
      requiredPlan?: string;
    }
> {
  const hasExplicitPayload = Boolean(
    opts.body && typeof opts.body.themeCode === "string" && opts.body.themeCode.trim()
  );

  let payloadToPublish: {
    themeCode: unknown;
    tokens?: Record<string, unknown>;
    sections?: Record<string, Record<string, unknown>>;
    sectionOrder?: unknown;
    logoUrl?: unknown;
  };

  if (hasExplicitPayload && opts.body) {
    payloadToPublish = {
      themeCode: opts.body.themeCode,
      tokens: opts.body.tokens,
      sections: opts.body.sections,
      sectionOrder: opts.body.sectionOrder,
    };
  } else {
    const { data: existing } = await admin
      .from("store_theme_configs")
      .select("draft_theme_code, draft_theme_settings, draft_homepage_layout")
      .eq("store_id", opts.storeId)
      .maybeSingle();

    const draftSettings = (existing?.draft_theme_settings ?? null) as
      | (ThemeConfigData & { logoUrl?: string })
      | null;
    const draftCode = existing?.draft_theme_code || draftSettings?.themeCode;

    if (!draftCode || !draftSettings) {
      return { ok: false, status: 400, error: "No draft changes to publish." };
    }

    payloadToPublish = {
      themeCode: draftCode,
      tokens: draftSettings.tokens,
      sections: draftSettings.sections as Record<string, Record<string, unknown>>,
      sectionOrder: draftSettings.sectionOrder,
    };
  }

  const saved = await saveStoreThemeEditorPayload(admin, {
    storeId: opts.storeId,
    actorUserId: opts.actorUserId,
    isAdmin: opts.isAdmin,
    ...payloadToPublish,
  });

  if (!saved.ok) {
    return saved;
  }

  return {
    ok: true,
    themeCode: saved.themeCode,
    sectionOrder: saved.sectionOrder,
    publishedAt: new Date().toISOString(),
  };
}

/**
 * Discards unpublished draft_* columns without touching the live store.
 */
export async function discardStoreThemeDraftPayload(
  admin: SupabaseClient,
  storeId: string
): Promise<{ ok: true; hasDraft: false }> {
  const { error } = await admin
    .from("store_theme_configs")
    .update({
      draft_theme_code: null,
      draft_theme_settings: null,
      draft_homepage_layout: null,
      draft_updated_at: null,
    })
    .eq("store_id", storeId);

  if (error) throw error;
  return { ok: true, hasDraft: false };
}
