import { planHasBlog } from "@/lib/blog/plan";
import { isBookingsLive } from "@/lib/bookings/live";
import { storeHasReviews } from "@/lib/reviews/plan";
import { checkoutPageActive } from "@/lib/stores/brandSettings";
import { SupabaseClient } from "@supabase/supabase-js";
import type {
  Store,
  StoreThemeConfig,
  ThemeSettings,
  HomepageSection,
  StoreSectionOverride,
} from "@/types/database";
import { getThemeByCode } from "@/lib/themes/registry";
import { mergeThemeConfigWithDefaults } from "@/lib/themes/resolveThemeConfig";
import { sanitizeStoredConfig } from "@/lib/themes/validateThemeConfig";
import { resolveThemeConfigLinks } from "@/lib/themes/resolveLinks";
import { extractStoredSectionOrder, orderThemeSections } from "@/lib/themes/sectionOrder";
import type { ThemeConfigData } from "@/lib/themes/types";
import { mapTokensToLegacyThemeSettings } from "@/components/themes/shared/tokens";
import { createAdminClient } from "@/lib/supabase/server";
import { defaultThemeCodeForPlan, getPlan } from "@/lib/billing/plans";
import { renderableStallThemeConfig } from "@/lib/stalls/downgrade";
import { isStallStore, stallHasFeature } from "@/lib/stalls/plans";
import { applyStallPlanToConfig } from "@/lib/stalls/look";
import { getStallPlanLimits } from "@/lib/stalls/plans";
import { loadPublicStall } from "@/lib/stalls/publicStall";
import { stallRenderThemeCode } from "@/lib/stalls/themeRender";
import { stallRulesFor } from "@/lib/stalls/upgraded";
import { PUBLIC_STORE_SELECT } from "./publicStoreFields";
import { readStoreThemeConfig } from "./readStoreThemeConfig";
import { buildV2EffectiveThemeSettings } from "./v2ThemeSettings";
import { isSiteModeSkippedSection, isSiteModeStore } from "@/lib/themes/siteMode";
import {
  extractRawSiteContent,
  getSiteStarterLayout,
  hasUsableBodySections,
} from "@/lib/themes/siteStarterLayout";

function getFallbackCoreConfig(): {
  settings: ThemeSettings;
  layout: HomepageSection[];
} {
  const coreDef = getThemeByCode("core");
  if (!coreDef) {
    return {
      settings: {
        primaryColor: "#000000",
        accentColor: "#000000",
        backgroundColor: "#FFFFFF",
        headingFont: "Inter",
        bodyFont: "Inter",
        buttonStyle: "square",
        logoAlignment: "center",
      },
      layout: [],
    };
  }
  const resolved = mergeThemeConfigWithDefaults(coreDef, { tokens: {}, sections: {} });
  return {
    settings: mapTokensToLegacyThemeSettings(resolved.tokens) as ThemeSettings,
    layout: mapResolvedSectionsToHomepageLayout(
      "core",
      resolved.sections as Record<string, Record<string, unknown>>
    ),
  };
}

function isSchemaDrivenThemeSettings(value: unknown): value is ThemeConfigData {
  if (!value || typeof value !== "object") return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.themeCode === "string" &&
    typeof rec.version === "number" &&
    typeof rec.tokens === "object" &&
    rec.tokens !== null &&
    typeof rec.sections === "object" &&
    rec.sections !== null
  );
}

function mapResolvedSectionsToHomepageLayout(
  themeCode: string,
  sections: Record<string, Record<string, unknown>>,
  sectionOrder?: string[]
): HomepageSection[] {
  const themeDef = getThemeByCode(themeCode);
  if (!themeDef) return [];

  const orderedDefs = orderThemeSections(themeDef, sectionOrder);
  return orderedDefs.map((def) => {
    const resolvedSection = sections[def.id] || {};
    return {
      id: def.id,
      type: def.type as HomepageSection["type"],
      variant: undefined,
      ...(resolvedSection as Record<string, unknown>),
    } as HomepageSection;
  });
}

/** The in-memory theme row for a website that has none yet; null when the plan's default is Core. Never written. */
export function virtualDefaultThemeConfig(
  storeId: string,
  planName: string | null | undefined
): StoreThemeConfig | null {
  const code = defaultThemeCodeForPlan(planName);
  if (code === "core") return null;
  const def = getThemeByCode(code);
  if (!def) return null;
  const now = new Date(0).toISOString();
  return {
    id: "",
    store_id: storeId,
    theme_code: code,
    theme_settings: { themeCode: code, version: def.version, tokens: {}, sections: {} } as unknown as ThemeSettings,
    homepage_layout: [],
    custom_css: null,
    created_at: now,
    updated_at: now,
  } as StoreThemeConfig;
}

export interface StoreConfig {
  store: Store;
  themeConfig: StoreThemeConfig | null;
  effectiveThemeSettings: ThemeSettings;
  effectiveHomepageLayout: HomepageSection[];
  /** Per-store section overrides for the active theme (published only) */
  sectionOverrides: StoreSectionOverride[];
  isUsingNewConfig: boolean;
}

/**
 * Fetches store config with fallback to old branding fields.
 * If store_theme_configs exists for the store, uses it.
 * Otherwise, falls back to stores.branding JSON and defaults.
 */
export async function getStoreConfig(
  supabase: SupabaseClient,
  storeId: string
): Promise<StoreConfig | null> {
  const { data: store, error: storeError } = await supabase
    .from("stores")
    .select(PUBLIC_STORE_SELECT)
    .eq("id", storeId)
    .maybeSingle();

  // A read error (for example a statement timeout) is not "no store": throw so the error page can retry.
  if (storeError) throw storeError;
  if (!store) return null;

  // The public gate above runs on the caller's client. Theme configs and plan
  // columns (current_plan_name) are not readable by anon, so read them with the
  // service-role client and pass only derived flags to the browser.
  const adminClient = createAdminClient();
  const [storedThemeConfig, { data: adminStoreMeta }] = await Promise.all([
    readStoreThemeConfig(adminClient, storeId),
    adminClient
      .from("stores")
      .select("current_plan_name, lane, branding, stall_upgrade, reviews_addon_active, bookings_addon_active, bookings_addon_admin_grant")
      .eq("id", storeId)
      .maybeSingle(),
  ]);
  const plan = getPlan(adminStoreMeta?.current_plan_name);
  // A website with no saved theme row shows the website lane's entry theme (Groundwork), not Core, until
  // the owner first saves. Stores and both-lane plans keep Core. A saved row always wins.
  // A store that was a stall reads its stall design with the stall plan it had.
  const savedOrDefault = storedThemeConfig ?? virtualDefaultThemeConfig(storeId, adminStoreMeta?.current_plan_name);
  const stallRules = stallRulesFor(
    {
      id: storeId,
      lane: (adminStoreMeta as { lane?: string | null } | null)?.lane,
      current_plan_name: adminStoreMeta?.current_plan_name ?? null,
      branding: adminStoreMeta?.branding as Record<string, unknown> | null | undefined,
      stall_upgrade: (adminStoreMeta as { stall_upgrade?: unknown } | null)?.stall_upgrade,
    },
    savedOrDefault?.theme_code
  );
  // A store-plan shop with no saved row has nothing to render from: themeConfig stays null and it shows Core.
  // A stall that left Pro while on a Pro-only theme renders the free default (lib/stalls/downgrade.ts).
  const baseThemeConfig = savedOrDefault && renderableStallThemeConfig(savedOrDefault, stallRules.current_plan_name);
  // A stall never shows a paid theme it has no right to (refunded or disputed): shoppers see the starter theme
  // and the saved design is kept.
  const renderCode = baseThemeConfig
    ? await stallRenderThemeCode(adminClient, stallRules, baseThemeConfig.theme_code)
    : null;
  const themeConfig =
    baseThemeConfig && renderCode && renderCode !== baseThemeConfig.theme_code
      ? { ...baseThemeConfig, theme_code: renderCode, theme_settings: { themeCode: renderCode, version: 1, tokens: {}, sections: {} } }
      : baseThemeConfig;
  const storeBranding = (adminStoreMeta?.branding ?? (store as any).branding ?? {}) as Record<string, unknown>;
  const siteMode = isSiteModeStore({
    ...(store as Record<string, unknown>),
    current_plan_name: adminStoreMeta?.current_plan_name ?? null,
    branding: storeBranding,
  });
  const showPlatformBadge =
    !plan.features.removeBranding || !Boolean(storeBranding.hidePlatformBadge);
  // Plan AND owner setting, decided here on the server so the browser never sees the plan itself.
  const checkoutPageOn = checkoutPageActive(adminStoreMeta?.current_plan_name, storeBranding);
  // Lets a footer keep its Blog link on every page, including ones that are not sent the plan.
  const blogOnPlan = planHasBlog(adminStoreMeta?.current_plan_name);
  // Shared server-side rule: website + Bookings add-on + booking_settings.enabled.
  // Never queries booking_settings for stalls, stores, or websites without the add-on.
  const bookingsLive = await isBookingsLive(adminClient, {
    id: storeId,
    lane: (adminStoreMeta as { lane?: string | null } | null)?.lane,
    current_plan_name: adminStoreMeta?.current_plan_name ?? null,
    branding: storeBranding,
    bookings_addon_active: adminStoreMeta?.bookings_addon_active ?? false,
    bookings_addon_admin_grant: adminStoreMeta?.bookings_addon_admin_grant ?? false,
  });
  // Server-derived plan/add-on gate for customer product reviews (never leaks current_plan_name to browser).
  const reviewsAllowed = storeHasReviews({
    current_plan_name: adminStoreMeta?.current_plan_name ?? null,
    reviews_addon_active: (adminStoreMeta as { reviews_addon_active?: boolean | null } | null)?.reviews_addon_active ?? false,
  });

  // Start section overrides read in parallel with theme link resolution and public stall read.
  let overridesPromise: PromiseLike<StoreSectionOverride[]> = Promise.resolve([]);
  if (storedThemeConfig) {
    const overrideThemeCode = themeConfig?.theme_code;
    if (overrideThemeCode) {
      overridesPromise = supabase
        .from("store_section_overrides")
        .select("*")
        .eq("store_id", storeId)
        .eq("theme_code", overrideThemeCode)
        .eq("is_draft", false)
        .then(({ data: overrides }) => {
          let list = (overrides || []) as StoreSectionOverride[];
          if (isStallStore(stallRules) && !stallHasFeature(stallRules.current_plan_name, "announcementBar")) {
            list = list.filter((ov) => ov.section_type !== "announcement_bar");
          }
          return list;
        });
    }
  }

  if (themeConfig) {
    const rawThemeSettings = themeConfig.theme_settings as unknown;
    const activeThemeCode = themeConfig.theme_code;

    // V2 schema-driven settings: { themeCode, version, tokens, sections }
    if (isSchemaDrivenThemeSettings(rawThemeSettings)) {
      const themeDef = getThemeByCode(activeThemeCode);

      if (themeDef) {
        const stored = sanitizeStoredConfig(themeDef, {
          tokens: rawThemeSettings.tokens,
          sections: rawThemeSettings.sections as Record<string, Record<string, unknown>>,
        });
        // A stall only shows what its plan may change, also after it moves to a smaller plan.
        const sanitized = themeDef.stallOnly
          ? { ...stored, ...applyStallPlanToConfig(themeDef, stored, stallRules.current_plan_name) }
          : stored;
        const resolved = mergeThemeConfigWithDefaults(themeDef, sanitized);
        const [resolvedSections, resolvedStoredSections, stall, sectionOverrides] = await Promise.all([
          resolveThemeConfigLinks(
            adminClient,
            store.id,
            adminStoreMeta?.current_plan_name ?? null,
            resolved.sections as Record<string, Record<string, unknown>>,
            { isStall: Boolean(themeDef.stallOnly) }
          ),
          resolveThemeConfigLinks(
            adminClient,
            store.id,
            adminStoreMeta?.current_plan_name ?? null,
            sanitized.sections as Record<string, Record<string, unknown>>,
            { isStall: Boolean(themeDef.stallOnly) }
          ),
          themeDef.stallOnly ? loadPublicStall(adminClient, store.id) : Promise.resolve(null),
          overridesPromise,
        ]);

        const fallback = getFallbackCoreConfig();
        const mappedSettings = buildV2EffectiveThemeSettings({
          fallbackSettings: fallback.settings,
          resolvedTokens: resolved.tokens,
          resolvedSections,
          storedSections: resolvedStoredSections,
          rawThemeSettings: rawThemeSettings as unknown as Record<string, unknown>,
          showPlatformBadge,
          checkoutPageActive: checkoutPageOn,
        });

        const storedOrder = extractStoredSectionOrder(
          themeDef,
          rawThemeSettings,
          themeConfig.homepage_layout
        );
        const sectionOrder =
          themeDef.stallOnly && !getStallPlanLimits(stallRules.current_plan_name).allowFullCustomisation
            ? undefined
            : storedOrder;
        const mappedLayout = mapResolvedSectionsToHomepageLayout(
          activeThemeCode,
          resolvedSections,
          sectionOrder
        );
        const siteContent = extractRawSiteContent(rawThemeSettings);
        const filteredLayout = siteMode
          ? mappedLayout.filter((s) => !isSiteModeSkippedSection(s?.type))
          : mappedLayout;
        const effectiveHomepageLayout = siteMode
          ? hasUsableBodySections(filteredLayout, true)
            ? filteredLayout
            : [...filteredLayout, ...getSiteStarterLayout(store as Record<string, unknown>, siteContent)]
          : filteredLayout.length > 0
          ? filteredLayout
          : fallback.layout;

        return {
          store: (stall ? { ...store, stall } : store) as unknown as Store,
          themeConfig: themeConfig as StoreThemeConfig,
          effectiveThemeSettings: { ...mappedSettings, ...(themeDef.stallOnly ? resolved.tokens : {}), blogOnPlan, bookingsLive, reviewsAllowed } as ThemeSettings,
          effectiveHomepageLayout,
          sectionOverrides,
          isUsingNewConfig: true,
        };
      }
    }

    // Legacy settings shape fallback
    const sectionOverrides = await overridesPromise;
    const fallback = getFallbackCoreConfig();
    const siteContent = extractRawSiteContent(rawThemeSettings);
    const legacyRawLayout = (themeConfig.homepage_layout as HomepageSection[]) || [];
    const legacyFiltered = siteMode
      ? legacyRawLayout.filter((s) => !isSiteModeSkippedSection(s?.type))
      : legacyRawLayout;
    const effectiveHomepageLayout = siteMode
      ? hasUsableBodySections(legacyFiltered, true)
        ? legacyFiltered
        : [...legacyFiltered, ...getSiteStarterLayout(store as Record<string, unknown>, siteContent)]
      : legacyFiltered.length > 0
      ? legacyFiltered
      : fallback.layout;

    return {
      store: store as unknown as Store,
      themeConfig: themeConfig as StoreThemeConfig,
      effectiveThemeSettings: {
        ...fallback.settings,
        ...(rawThemeSettings as ThemeSettings),
        showPlatformBadge,
        checkoutPageActive: checkoutPageOn,
        blogOnPlan,
        bookingsLive,
        reviewsAllowed,
      } as ThemeSettings,
      effectiveHomepageLayout,
      sectionOverrides,
      isUsingNewConfig: true,
    };
  }

  // Fallback: derive settings from old branding field
  const fallback = getFallbackCoreConfig();
  const branding = (store.branding as Record<string, unknown>) || {};
  const fallbackSettings: ThemeSettings & { showPlatformBadge?: boolean; checkoutPageActive?: boolean; blogOnPlan?: boolean; bookingsLive?: boolean; reviewsAllowed?: boolean } = {
    ...fallback.settings,
    primaryColor:
      (branding.primaryColor as string) || fallback.settings.primaryColor,
    accentColor:
      (branding.accentColor as string) || fallback.settings.accentColor,
    showPlatformBadge,
    checkoutPageActive: checkoutPageOn,
    blogOnPlan,
    bookingsLive,
    reviewsAllowed,
  };

  return {
    store: store as unknown as Store,
    themeConfig: null,
    effectiveThemeSettings: fallbackSettings,
    effectiveHomepageLayout: siteMode
      ? getSiteStarterLayout(store as Record<string, unknown>)
      : fallback.layout,
    sectionOverrides: [],
    isUsingNewConfig: false,
  };
}

export async function getStoreConfigBySubdomain(
  supabase: SupabaseClient,
  subdomain: string
): Promise<StoreConfig | null> {
  const { data: store } = await supabase
    .from("stores")
    .select(PUBLIC_STORE_SELECT)
    .eq("subdomain", subdomain)
    .single();

  if (!store) return null;
  return getStoreConfig(supabase, store.id);
}
